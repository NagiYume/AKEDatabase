"""Latest-only search references. No staging file or persistent search cache."""
from __future__ import annotations

import base64
import hashlib
import json
import re
from datetime import datetime, timezone

from botocore.exceptions import ClientError

ROOT = "public/search"
NAME = "references.json"
KEY = f"{ROOT}/{NAME}"
INDEX = "asset-sync-index.json"


def build_references(root, files, token):
    references = {}

    def visit(node, path):
        if isinstance(node, dict):
            if "text" in node and "id" in node:
                key = str(node["id"])
                if key != "0" and re.fullmatch(r"-?\d+", key):
                    references.setdefault(key, []).append(path)
            for key, value in node.items():
                if isinstance(value, (dict, list)):
                    visit(value, [*path, key])
        elif isinstance(node, list):
            for i, value in enumerate(node):
                visit(value, [*path, i])

    for name, record in sorted(files.items()):
        token.raise_if_cancelled()
        if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*\.json", name):
            raise ValueError(f"Unsupported search table path: {name}")
        table = name[:-5]
        if table.startswith("I18nTextTable_") or table == "I18nHotFix":
            continue
        data = (root / name).read_bytes()
        if len(data) != record["size"] or hashlib.md5(data).hexdigest() != record["md5"]:
            raise ValueError(f"Search source differs from published TableCfg: {name}")
        visit(json.loads(data), [table])
    if not references:
        raise ValueError("Empty TableCfg search index")
    return json.dumps(references, ensure_ascii=False, separators=(",", ":")).encode()


def publish_search(client, bucket, root, version, record, token):
    def read(key):
        token.raise_if_cancelled()
        response = client.get_object(Bucket=bucket, Key=key)
        with response["Body"] as body:
            return json.load(body), response["ETag"]

    def check_latest():
        manifest, _ = read("manifest.json")
        if manifest["latest"] != version:
            raise ValueError("Latest changed during search publication")

    def current():
        try:
            return client.head_object(Bucket=bucket, Key=KEY)["ETag"]
        except ClientError as exc:
            if exc.response["ResponseMetadata"]["HTTPStatusCode"] == 404:
                return None
            raise

    payload = build_references(root, record["files"], token)
    digest = hashlib.md5(payload)
    info = {"size": len(payload), "md5": digest.hexdigest()}
    target = f'"{info["md5"]}"'
    previous = current()
    for _ in range(4):
        index, etag = read(INDEX)
        if (index.get("schemaVersion") != 2 or not index.get("revision")
                or index["tableCfgData"]["versions"].get(version) != record):
            raise ValueError("Published TableCfg index differs from search source")
        group = index.setdefault("searchData", {"root": ROOT, "files": {}})
        if group["root"] != ROOT or not isinstance(group["files"], dict):
            raise ValueError("Invalid searchData file index")
        check_latest()
        if previous != target:
            token.raise_if_cancelled()
            client.put_object(
                Bucket=bucket, Key=KEY, Body=payload, ContentType="application/json",
                ContentMD5=base64.b64encode(digest.digest()).decode(), CacheControl="no-cache",
                **({"IfMatch": previous} if previous else {"IfNoneMatch": "*"}))
            previous = target
        if current() != target:
            raise ValueError("Search file changed before index commit")
        if group["files"].get(NAME) == info:
            return info
        group["files"][NAME] = info
        index["revision"] = index["updatedAt"] = datetime.now(timezone.utc).isoformat()
        check_latest()
        try:
            client.put_object(
                Bucket=bucket, Key=INDEX, IfMatch=etag, ContentType="application/json",
                CacheControl="no-cache, max-age=0",
                Body=json.dumps(index, ensure_ascii=False, separators=(",", ":")).encode())
        except ClientError as exc:
            if exc.response["ResponseMetadata"]["HTTPStatusCode"] in (409, 412):
                continue
            raise
        verified, _ = read(INDEX)
        if verified["searchData"]["files"].get(NAME) != info or current() != target:
            raise ValueError("Search index readback failed")
        return info
    raise ValueError("Asset index changed repeatedly during search publication")
