"""Shared non-secret preferences. Never accept paths or permission to publish from the network."""
from dataclasses import replace
import json

from time import time_ns
from .errors import ValidationError
from .public_http import read_public_bytes

KEY = 'tool-config.json'
BASE = 'https://data.akedata.wiki/'
LIMITS = dict(download_concurrency=(1, 64), upload_concurrency=(1, 64), request_timeout=(1, 600),
              retries=(1, 12), watch_interval=(1, 86400), image_parse_workers=(1, 32),
              image_bundle_cache_gib=(0, 256))


def document(cfg):
    return {'schemaVersion': 1, 'settings': {k: getattr(cfg, k) for k in LIMITS},
            'strictRanges': bool(cfg.stream_options.get('strict', False)),
            'imageProfiles': 'asset-sync-index.json#imageParsingConfigs'}


def apply(cfg, doc):
    if (not isinstance(doc, dict) or doc.get('schemaVersion') != 1
            or not isinstance(doc.get('settings'), dict) or type(doc.get('strictRanges')) is not bool):
        raise ValidationError('共享云端配置格式无效')
    for name, (low, high) in LIMITS.items():
        value = doc['settings'].get(name)
        if type(value) is not int or not low <= value <= high:
            raise ValidationError(f'共享云端配置字段无效 {name}')
    for name in LIMITS:
        setattr(cfg, name, doc['settings'][name])
    cfg.stream_options = dict(cfg.stream_options, strict=doc['strictRanges'])
    cfg._cloud_document = doc
    cfg._cloud_status = '已读取云端共享配置'
    return cfg


def refresh(cfg):
    try:
        raw = read_public_bytes(BASE + KEY + f"?rev={time_ns()}", min(cfg.request_timeout, 8), retries=1)
        apply(cfg, json.loads(raw))
    except Exception as exc:
        cfg._cloud_status = f'云端配置读取失败，使用本地缓存 · {exc}'
    return cfg


def sync(cfg, original):
    from .models import CancellationToken
    from .release import ReleaseManager
    next_doc = document(cfg)
    apply(replace(cfg), next_doc)
    manager = ReleaseManager(cfg, CancellationToken(), lambda _: None)
    try:
        metadata = manager.metadata
        remote, tag = metadata.read(KEY, allow_missing=True)
        if remote != next_doc:
            if remote and remote != original:
                raise ValidationError('云端共享配置已变化，请重新读取后再同步')
            if not metadata.write(KEY, next_doc, tag) or metadata.read(KEY)[0] != next_doc:
                raise ValidationError('云端共享配置更新冲突，请重新读取')
        return apply(cfg, next_doc)
    finally:
        manager.client.session.close()
