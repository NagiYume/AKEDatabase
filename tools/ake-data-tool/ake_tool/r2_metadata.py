from __future__ import annotations

import configparser
import hashlib
import json
import re
from typing import Any

from .errors import ValidationError


class R2Metadata:
    def __init__(self, config, token, capture_rclone):
        try:
            from boto3 import client
        except ImportError as exc:
            raise ValidationError("缺少 boto3，请运行 setup-venv.bat 更新桌面工具依赖") from exc
        from botocore.config import Config
        from botocore.exceptions import ClientError

        remote = config.r2_remote
        result = capture_rclone(["config", "show", remote])
        settings = configparser.ConfigParser(interpolation=None)
        if result.returncode == 0:
            try:
                settings.read_string(result.stdout)
            except configparser.Error:
                raise ValidationError("无法读取当前 rclone R2 配置") from None
        section = settings[remote] if remote in settings else {}
        endpoint = section.get("endpoint", "").rstrip("/")
        if not re.fullmatch(r"https://[a-z0-9.-]+\.r2\.cloudflarestorage\.com", endpoint):
            raise ValidationError("当前 rclone 远端未配置有效的 Cloudflare R2 S3 endpoint")
        access_key = section.get("access_key_id")
        secret_key = section.get("secret_access_key")
        credentials = {}
        if access_key or secret_key:
            if not access_key or not secret_key:
                raise ValidationError("当前 rclone 远端的 R2 凭据不完整")
            credentials = {"aws_access_key_id": access_key, "aws_secret_access_key": secret_key,
                           "aws_session_token": section.get("session_token")}
        elif section.get("env_auth", "").lower() != "true":
            raise ValidationError("当前 rclone 远端未配置 R2 凭据")
        self.bucket = config.r2_bucket
        self.token = token
        self.client_error = ClientError
        self.client = client(
            "s3", endpoint_url=endpoint, region_name=section.get("region") or "auto", **credentials,
            config=Config(connect_timeout=config.request_timeout, read_timeout=config.request_timeout,
                          request_checksum_calculation="when_required",
                          response_checksum_validation="when_required",
                          retries={"total_max_attempts": config.retries, "mode": "standard"}),
        )

    def read(self, key: str, *, allow_missing: bool = False) -> tuple[dict[str, Any], str | None]:
        self.token.raise_if_cancelled()
        try:
            response = self.client.get_object(Bucket=self.bucket, Key=key)
        except self.client_error as exc:
            if allow_missing and exc.response["Error"]["Code"] in ("NoSuchKey", "404"):
                return {}, None
            raise
        with response["Body"] as body:
            try:
                value = json.load(body)
            except (UnicodeError, ValueError) as exc:
                raise ValidationError(f"R2 {key} 不是有效 JSON") from exc
        if not isinstance(value, dict):
            raise ValidationError(f"R2 {key} 根节点不是对象")
        return value, response["ETag"]

    def write(self, key: str, value: dict[str, Any], etag: str | None) -> bool:
        self.token.raise_if_cancelled()
        try:
            self.client.put_object(
                Bucket=self.bucket, Key=key, ContentType="application/json",
                CacheControl="no-cache, max-age=0",
                Body=json.dumps(value, ensure_ascii=False, separators=(",", ":")).encode("utf-8"),
                **({"IfMatch": etag} if etag is not None else {"IfNoneMatch": "*"}),
            )
        except self.client_error as exc:
            if exc.response["ResponseMetadata"]["HTTPStatusCode"] in (409, 412):
                return False
            raise
        return True

    def table_record(self, version: str, root: str) -> dict[str, Any]:
        prefix = root + "/"
        files = {}
        paginator = self.client.get_paginator("list_objects_v2")
        for page in paginator.paginate(Bucket=self.bucket, Prefix=prefix):
            for item in page.get("Contents", []):
                self.token.raise_if_cancelled()
                path = item["Key"][len(prefix):]
                if not path.endswith(".json"):
                    continue
                md5 = item["ETag"].strip('"')
                if not re.fullmatch(r"[0-9a-f]{32}", md5):
                    response = self.client.get_object(Bucket=self.bucket, Key=item["Key"], IfMatch=item["ETag"])
                    digest = hashlib.md5()
                    with response["Body"] as body:
                        for chunk in iter(lambda: body.read(1024 * 1024), b""):
                            self.token.raise_if_cancelled()
                            digest.update(chunk)
                    md5 = digest.hexdigest()
                files[path] = {"size": item["Size"], "md5": md5, "version": version}
        if not files:
            raise ValidationError(f"R2 版本没有可索引的 TableCfg 文件：{version}")
        return {"root": root, "files": dict(sorted(files.items()))}
