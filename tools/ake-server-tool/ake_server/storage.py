from __future__ import annotations

import base64
import copy
import hashlib
import json
import re
import stat
import time
import threading
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path, PurePosixPath

import boto3
from botocore.config import Config
from botocore.exceptions import BotoCoreError, ClientError

from .common import now, read_json
from .vendor.search_index import publish_search


ASSET_INDEX_KEY = "asset-sync-index.json"


def _protect_copy_destination(params, **kwargs):
    # R2 uses a separate, signed destination condition for CopyObject.
    params["headers"]["cf-copy-destination-if-none-match"] = "*"


class UploadReader:
    def __init__(self, stream, token, progress):
        self.stream, self.token, self.progress = stream, token, progress

    def read(self, size=-1):
        self.token.raise_if_cancelled()
        data = self.stream.read(size)
        self.progress(self.stream.tell())
        return data

    def __getattr__(self, name):
        return getattr(self.stream, name)


class Storage:
    def __init__(self, config, emit):
        auth = read_json(Path(config["credentials_file"]))
        endpoint = auth["endpoint"].rstrip("/")
        if not re.fullmatch(r"https://[a-z0-9.-]+\.r2\.cloudflarestorage\.com", endpoint):
            raise ValueError("Invalid R2 endpoint")
        self.bucket = config["bucket"]
        self.emit = emit
        self.upload_concurrency = config.get("upload_concurrency", 32)
        if type(self.upload_concurrency) is not int or not 1 <= self.upload_concurrency <= 64:
            raise ValueError("upload_concurrency must be an integer from 1 to 64")
        self.client = boto3.client(
            "s3", endpoint_url=endpoint, region_name="auto",
            aws_access_key_id=auth["access_key_id"],
            aws_secret_access_key=auth["secret_access_key"],
            config=Config(connect_timeout=10, read_timeout=60,
                          max_pool_connections=72,
                          retries={"max_attempts": 3, "mode": "standard"},
                          request_checksum_calculation="when_required",
                          response_checksum_validation="when_required"))
        self.client.meta.events.register("before-call.s3.CopyObject", _protect_copy_destination)

    def manifest(self):
        # Auth/network/404 errors must not be treated as an empty existing bucket.
        response = self.client.get_object(Bucket=self.bucket, Key="manifest.json")
        with response["Body"] as body:
            data = json.loads(body.read())
        if not isinstance(data, dict) or not isinstance(data.get("versions"), list):
            raise ValueError("Invalid remote manifest")
        return data, response["ETag"]

    def asset_index(self):
        response = self.client.get_object(Bucket=self.bucket, Key=ASSET_INDEX_KEY)
        with response["Body"] as body:
            data = json.load(body)
        if (not isinstance(data, dict) or data.get("schemaVersion") != 2
                or not data.get("revision") or not isinstance(data.get("datasets"), dict)):
            raise ValueError("Invalid remote asset index")
        if "tableCfgData" in data and (not isinstance(data["tableCfgData"], dict)
                or not isinstance(data["tableCfgData"].get("versions"), dict)):
            raise ValueError("Invalid TableCfg asset index")
        return data, response["ETag"]

    @staticmethod
    def table_record(plan):
        version = plan["version"]
        return {"root": plan["prefix"].rstrip("/"), "files": {
            item["name"]: {"size": item["size"], "md5": item["md5"], "version": version}
            for item in sorted(plan["files"], key=lambda item: item["name"])
        }}

    def commit_table_index(self, records, token, manifest_etag=None):
        for _ in range(4):
            token.raise_if_cancelled()
            index, etag = self.asset_index()
            versions = index.setdefault("tableCfgData", {"versions": {}})["versions"]
            changes = {version: record for version, record in records.items()
                       if versions.get(version) != record}
            if not changes:
                return index["revision"]
            versions.update(changes)
            index["revision"] = index["updatedAt"] = datetime.now(timezone.utc).isoformat()
            if manifest_etag and self.manifest()[1] != manifest_etag:
                raise ValueError("Manifest changed during TableCfg indexing")
            token.raise_if_cancelled()
            try:
                self.client.put_object(
                    Bucket=self.bucket, Key=ASSET_INDEX_KEY,
                    Body=json.dumps(index, ensure_ascii=False, separators=(",", ":")).encode(),
                    ContentType="application/json", CacheControl="no-cache, max-age=0", IfMatch=etag)
            except ClientError as exc:
                if exc.response["ResponseMetadata"]["HTTPStatusCode"] in (409, 412):
                    continue
                raise
            verified, _ = self.asset_index()
            actual = verified.get("tableCfgData", {}).get("versions", {})
            if any(actual.get(version) != record for version, record in records.items()):
                raise ValueError("TableCfg asset index readback failed")
            return verified["revision"]
        raise ValueError("Asset index changed repeatedly; publication deferred")

    def published_table_records(self, manifest, token):
        records = {}
        for version in manifest["versions"]:
            token.raise_if_cancelled()
            version_id = version["id"]
            root = version["tableCfgPath"]
            if (not re.fullmatch(r"\d+\.\d+\.\d+@[A-Za-z0-9][A-Za-z0-9._-]*", version_id)
                    or version_id in records or root != f"public/{version_id.replace('@', '/')}/TableCfg"):
                raise ValueError(f"Invalid TableCfg manifest entry: {version_id}")
            prefix = root + "/"
            files = []
            for name, item in self.objects(prefix).items():
                token.raise_if_cancelled()
                if not name.endswith(".json"):
                    continue
                if not self.is_table_path(name):
                    raise ValueError(f"Unsafe published TableCfg path: {name}")
                md5 = item["ETag"].strip('"')
                if not re.fullmatch(r"[0-9a-f]{32}", md5):
                    response = self.client.get_object(Bucket=self.bucket, Key=prefix + name,
                                                      IfMatch=item["ETag"])
                    checksum = hashlib.md5()
                    with response["Body"] as body:
                        for chunk in iter(lambda: body.read(1024 * 1024), b""):
                            token.raise_if_cancelled()
                            checksum.update(chunk)
                    md5 = checksum.hexdigest()
                files.append({"name": name, "size": item["Size"], "md5": md5})
            if not files:
                raise ValueError(f"No published TableCfg files: {version_id}")
            records[version_id] = self.table_record({"version": version_id, "prefix": prefix, "files": files})
        return records

    def objects(self, prefix):
        self.check_prefix(prefix)
        output = {}
        for page in self.client.get_paginator("list_objects_v2").paginate(
                Bucket=self.bucket, Prefix=prefix):
            for item in page.get("Contents", []):
                output[item["Key"][len(prefix):]] = item
        return output

    @staticmethod
    def check_prefix(prefix):
        if not re.fullmatch(r"public/\d+\.\d+\.\d+/[0-9A-Za-z._-]+/TableCfg/", prefix):
            raise ValueError("Write outside TableCfg scope refused")

    @staticmethod
    def is_table_path(name):
        relative = PurePosixPath(name)
        return (not relative.is_absolute() and ".." not in relative.parts and "\\" not in name
                and relative.as_posix() == name and relative.suffix == ".json")

    def compare(self, plan):
        for item in plan["files"]:
            name = item["name"]
            if not self.is_table_path(name):
                raise ValueError("Unsafe TableCfg object path")
        objects = self.objects(plan["prefix"])
        expected = {item["name"]: item for item in plan["files"]}
        if not expected or len(expected) != len(plan["files"]):
            raise ValueError("Empty or duplicate TableCfg plan")
        if set(objects) - set(expected):
            raise ValueError("Remote version contains unexpected files; refusing overwrite")
        missing = []
        for name, item in expected.items():
            remote = objects.get(name)
            if remote is None:
                missing.append(name)
                continue
            if remote["Size"] != item["size"]:
                raise ValueError(f"Remote file size conflict: {name}")
            etag = remote["ETag"].strip('"')
            if etag == item["md5"]:
                continue
            # Multipart ETags are not MD5: stream and compare actual content.
            response = self.client.get_object(Bucket=self.bucket, Key=plan["prefix"] + name)
            checksum = hashlib.sha256()
            with response["Body"] as body:
                for chunk in iter(lambda: body.read(1024 * 1024), b""):
                    checksum.update(chunk)
            if checksum.hexdigest() != item["sha256"]:
                raise ValueError(f"Remote content conflict: {name}")
        return missing

    def _copy_sources(self, manifest, destination):
        # A previous published directory is optional. Its contents never define the new file list.
        versions = manifest.get("versions", [])
        for record in sorted(versions, key=lambda v: v.get("id") != manifest.get("latest")):
            path = record.get("tableCfgPath")
            if not isinstance(path, str) or path + "/" == destination:
                continue
            prefix = path + "/"
            try:
                self.check_prefix(prefix)
                if ".." in prefix.split("/"):
                    continue
                objects = self.objects(prefix)
            except (ValueError, ClientError, BotoCoreError):
                self.emit("upload", "历史目录不可用，使用本地文件上传")
                return {}
            sources = {}
            for name, obj in objects.items():
                etag = obj["ETag"].strip('"')
                if self.is_table_path(name) and re.fullmatch(r"[0-9a-f]{32}", etag):
                    sources[obj["Size"], etag] = prefix + name
            return sources
        return {}

    def _copy_table(self, source, destination, md5):
        try:
            self.client.copy_object(
                Bucket=self.bucket, Key=destination, CopySource={"Bucket": self.bucket, "Key": source},
                CopySourceIfMatch=f'"{md5}"', MetadataDirective="REPLACE",
                ContentType="application/json", CacheControl="public, max-age=31536000, immutable")
            return True
        except (ClientError, BotoCoreError):
            # Conditional PUT also handles a concurrent writer or an ambiguous copy response.
            return False

    def publish(self, plan, root, token, replay_etags=None, checkpoint=None, skip_names=None, *,
                missing=None, manifest=None):
        concurrency = self.upload_concurrency  # Snapshot for this batch; controls affect the next batch.
        self.check_prefix(plan["prefix"])
        # Normal publication already listed objects in the same cycle. Replay starts a new operation.
        missing = set(self.compare(plan) if missing is None or replay_etags is not None else missing)
        if root.is_symlink() or not root.is_dir():
            raise ValueError("Unsafe TableCfg export directory")
        root = root.resolve()
        sent, uploaded, started = 0, 0, time.monotonic()
        copied = copied_bytes = fallbacks = 0
        sources = (self._copy_sources(manifest, plan["prefix"])
                   if missing and manifest and replay_etags is None else {})
        total_bytes = sum(item["size"] for item in plan["files"])
        pending = [(index, item) for index, item in enumerate(plan["files"], 1)
                   if (item["name"] not in (skip_names or set()) if replay_etags is not None
                       else item["name"] in missing)]
        completed_count = len(plan["files"]) - len(pending)
        completed_bytes = total_bytes - sum(item["size"] for _, item in pending)
        iterator = iter(pending)
        mutex = threading.RLock()
        active = {}
        failures = []
        halted = threading.Event()

        def emit_progress(message, index, item, position):
            self.emit("upload", message, current=completed_count, total=len(plan["files"]),
                      progress_unit="files", file_name=item["name"], file_index=completed_count,
                      file_total=len(plan["files"]), file_bytes=position, file_size=item["size"],
                      bytes_current=completed_bytes + sum(v["bytes"] for v in active.values()), bytes_total=total_bytes,
                      upload_concurrency=concurrency,
                      active_files=[dict(value) for value in active.values()])

        def upload_loop():
            nonlocal sent, uploaded, completed_bytes, completed_count
            nonlocal copied, copied_bytes, fallbacks
            try:
                while not halted.is_set():
                    token.raise_if_cancelled()
                    with mutex:
                        task = next(iterator, None)
                    if task is None:
                        return
                    index, item = task
                    path = root / item["name"]
                    info = path.lstat()
                    if (not stat.S_ISREG(info.st_mode) or info.st_nlink != 1 or info.st_size != item["size"]
                            or not self.is_table_path(item["name"]) or path.resolve() != path):
                        raise ValueError("Publish artifact changed")
                    def progress(position):
                        with mutex:
                            active[item["name"]] = {"name": item["name"], "index": index,
                                "bytes": min(position, item["size"]), "size": item["size"]}
                            emit_progress(f"并发上传 / Uploading ({completed_count}/{len(plan['files'])} completed)", index, item, position)
                    progress(0)
                    source = sources.get((item["size"], item["md5"]))
                    did_copy = bool(source and self._copy_table(source, plan["prefix"] + item["name"], item["md5"]))
                    wrote = True
                    if not did_copy:
                        token.raise_if_cancelled()
                        with path.open("rb") as stream:
                            try:
                                self.client.put_object(
                                    Bucket=self.bucket, Key=plan["prefix"] + item["name"], Body=UploadReader(stream, token, progress),
                                    ContentLength=item["size"], ContentType="application/json",
                                    ContentMD5=base64.b64encode(bytes.fromhex(item["md5"])).decode(),
                                    CacheControl="public, max-age=31536000, immutable",
                                    **({"IfNoneMatch": "*"} if replay_etags is None
                                       else {"IfMatch": replay_etags[item["name"]]}))
                            except ClientError as exc:
                                if replay_etags is not None or exc.response["ResponseMetadata"]["HTTPStatusCode"] != 412:
                                    raise
                                wrote = False
                    with mutex:
                        if source and not did_copy:
                            fallbacks += 1
                        if did_copy:
                            copied += 1
                            copied_bytes += item["size"]
                        elif wrote:
                            if checkpoint:
                                checkpoint(item["name"])
                            sent += item["size"]
                            uploaded += 1
                        active.pop(item["name"], None)
                        completed_bytes += item["size"]
                        completed_count += 1
                        emit_progress(f"上传完成 / Uploaded {item['name']} ({completed_count}/{len(plan['files'])})", index, item, item["size"])
            except Exception as exc:
                with mutex:
                    failures.append(exc)
                    halted.set()

        with ThreadPoolExecutor(max_workers=concurrency, thread_name_prefix="table-upload") as pool:
            futures = [pool.submit(upload_loop) for _ in range(concurrency)]
            for future in futures:
                future.result()
        if failures:
            raise failures[0]
        token.raise_if_cancelled()
        self.emit("verify_upload", "正在核对远端文件 / Verifying uploaded objects")
        if self.compare(plan):
            raise ValueError("Incomplete upload; manifest not committed")
        return {"upload_bytes": sent, "uploaded_files": uploaded,
                "copied_files": copied, "copied_bytes": copied_bytes, "copy_fallbacks": fallbacks,
                "upload_concurrency": concurrency,
                "upload_seconds": round(time.monotonic() - started, 3)}

    def commit(self, plan, token, *, table_root, replay=False):
        manifest = self._commit_manifest(plan, token, replay)
        if manifest["latest"] == plan["version"]:
            self.emit("commit", "正在同步全站搜索反向索引 / Publishing search references")
            publish_search(self.client, self.bucket, table_root, plan["version"], self.table_record(plan), token)
        return manifest

    def _commit_manifest(self, plan, token, replay):
        self.emit("commit", "正在提交版本清单 / Committing version manifest")
        index_record = {plan["version"]: self.table_record(plan)}
        index_committed = False
        # Compare-and-swap protects sharedRevision and concurrent manifest writers.
        for _ in range(4):
            token.raise_if_cancelled()
            previous, etag = self.manifest()
            existing = next((v for v in previous["versions"] if v.get("id") == plan["version"]), None)
            if existing:
                if existing.get("tableCfgPath") != plan["prefix"].rstrip("/"):
                    raise ValueError("Manifest path conflict")
            if replay and (not existing or previous.get("latest") != plan["version"]):
                raise ValueError("Replay requires the existing latest version")
            if not index_committed:
                self.commit_table_index(index_record, token, manifest_etag=etag)
                index_committed = True
            if existing and not replay:
                return previous  # Preserve the actual latest for historical versions.
            updated = copy.deepcopy(previous)
            game, hotfix = plan["version"].split("@", 1)
            record = {**(existing or {}), "id": plan["version"], "gameVersion": game,
                "hotfixVersion": hotfix, "tableCfgPath": plan["prefix"].rstrip("/"), "publishedAt": now()}
            if replay:
                updated["versions"] = [record if v.get("id") == plan["version"] else v
                                       for v in updated["versions"]]
            else:
                updated["versions"].insert(0, record)
            updated["latest"] = plan["version"]
            updated["updatedAt"] = now()
            token.raise_if_cancelled()
            try:
                self.client.put_object(Bucket=self.bucket, Key="manifest.json",
                    Body=(json.dumps(updated, ensure_ascii=False, indent=2) + "\n").encode(),
                    ContentType="application/json", CacheControl="no-cache, max-age=0", IfMatch=etag)
            except ClientError as exc:
                if exc.response["ResponseMetadata"]["HTTPStatusCode"] == 412:
                    continue
                raise
            verified, _ = self.manifest()
            if not any(v.get("id") == plan["version"] and
                       v.get("tableCfgPath") == plan["prefix"].rstrip("/") for v in verified["versions"]):
                raise ValueError("Manifest readback failed")
            self.emit("commit", "版本清单回读通过 / Manifest readback verified", current=1, total=1, progress_unit="steps")
            return verified
        raise ValueError("Manifest changed repeatedly; publication deferred")
