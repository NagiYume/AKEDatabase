"""Shared Windows extraction receipts. No raw resources or machine paths in cloud snapshots."""
from contextlib import closing
import hashlib
import json
from pathlib import PurePosixPath
import re
import sqlite3
from time import time_ns
from urllib.parse import quote

from ake_tool.errors import ValidationError
from ake_tool.file_copy import is_linked_file
from ake_tool.public_http import read_public_bytes
from ake_tool.tool_cloud import BASE

LOCAL = 'extraction-index.sqlite3'
REMOTE = 'extraction-index.json.zst'
LIMIT = 256 * 1024 * 1024


def key(row):
    if row['kind'] == 'table':
        return row['sourceMd5'] + '/' + str(row['sourceSize'])
    return row['sourcePath'].replace('\\', '/').casefold() + '/' + str(row['sourceSize'])


def output_key(row):
    path = row['outputPath']
    if (not isinstance(path, str) or any(c in path for c in '\\:\0')
            or any(p in ('', '.', '..') for p in path.split('/'))):
        raise ValidationError('解析索引输出路径不安全')
    if row['kind'] == 'image' and path.startswith('images/assets/') and path.lower().endswith('.png'):
        return 'public/' + path
    if row['kind'] == 'table' and path.startswith('TableCfg/') and path.endswith('.json'):
        if not re.fullmatch(r'\d+\.\d+\.\d+@[a-zA-Z0-9._-]+', row['version']):
            raise ValidationError('表格版本无效')
        remote_version = row.get('outputVersion', row['version'])
        if not re.fullmatch(r'\d+\.\d+\.\d+@[a-zA-Z0-9._-]+', remote_version):
            raise ValidationError('远端表格版本无效')
        return 'public/' + remote_version.replace('@', '/') + '/' + path
    raise ValidationError('解析索引类型或输出路径无效')


def validate(row):
    from .image_selection import GROUP
    if row.get('parser') == GROUP and row.get('kind') == 'image':
        if (not isinstance(row.get('sourcePath'), str) or not row['sourcePath']
                or type(row.get('sourceSize')) is not int or row['sourceSize'] < 0
                or not re.fullmatch('[a-f0-9]{64}', row['inputDigest'])
                or row.get('status') not in ('mapped', 'unresolved') or not isinstance(row['textures'], list)):
            raise ValidationError('无效的间接纹理记录')
        for item in row['textures']:
            output_key(dict(kind='image', outputPath=item['outputPath']))
        return
    output_key(row)
    if (not isinstance(row['sourcePath'], str) or not row['sourcePath']
            or type(row['sourceSize']) is not int or row['sourceSize'] < 0
            or type(row['outputSize']) is not int or not 0 < row['outputSize'] <= LIMIT
            or not re.fullmatch('[a-f0-9]{32}', row['outputMd5'])
            or not isinstance(row['parser'], str) or row.get('status') != 'success'):
        raise ValidationError('无效的解析记录')
    if row['kind'] == 'table':
        if not re.fullmatch('[a-f0-9]{32}', row['sourceMd5']) or not int(row['sourceMd5'], 16):
            raise ValidationError('表格正文摘要无效')
    else:
        from ake_tool.native_asset_map import AssetEntry, texture_path
        if (type(row['pathId']) is not int or not -(1 << 63) <= row['pathId'] < 1 << 63
                or not re.fullmatch('[a-f0-9]{1,16}', row['objectHash'])):
            raise ValidationError('无效的纹理 Map 记录')
        entry = AssetEntry(row['name'], row['sourcePath'], '', row['pathId'], 28, row['objectHash'], 0)
        if 'images/' + texture_path(entry) != row['outputPath']:
            raise ValidationError('图片输出与 Map 不一致')


def encode(rows):
    import zstandard
    doc = {'schemaVersion': 1, 'platform': 'Windows', 'records': rows}
    raw = json.dumps(doc, ensure_ascii=False, sort_keys=True, separators=(',', ':')).encode()
    if len(raw) > LIMIT:
        raise ValidationError('解析索引超过容量限制')
    return zstandard.ZstdCompressor(level=8, write_checksum=True).compress(raw)


def decode(blob):
    import zstandard
    size = zstandard.frame_content_size(blob)
    if not 0 < size <= LIMIT:
        raise ValidationError('解析索引长度异常')
    doc = json.loads(zstandard.ZstdDecompressor().decompress(blob, max_output_size=LIMIT))
    if doc.get('schemaVersion') != 1 or doc.get('platform') != 'Windows' or not isinstance(doc.get('records'), list):
        raise ValidationError('不支持的解析索引')
    for row in doc['records']:
        validate(row)
    return doc['records']


class ExtractionIndex:
    def __init__(self, cfg, token, log, *, online=False, version=None):
        self.cfg, self.token, self.log = cfg, token, log
        self.path = cfg.work_root / LOCAL
        self.pending = {}
        self.online = online
        self.remote_failures = 0
        self.version = version

    def __enter__(self):
        self.path.parent.mkdir(parents=True, exist_ok=True)
        if any(is_linked_file(self.path.with_name(self.path.name + s)) for s in ('', '-journal', '-shm', '-wal')):
            raise ValidationError('解析索引拒绝链接文件')
        self.db = sqlite3.connect(self.path, timeout=15)
        self.db.execute('''CREATE TABLE IF NOT EXISTS records (
            kind TEXT, lookup TEXT, parser TEXT, source TEXT, data TEXT,
            PRIMARY KEY(kind,lookup,parser)) WITHOUT ROWID''')
        self.db.execute('CREATE TABLE IF NOT EXISTS metadata (name TEXT PRIMARY KEY, value TEXT)')
        previous = self.db.execute("SELECT value FROM metadata WHERE name='checked'").fetchone()
        if self.online and (not previous or previous[0] != self.version):
            try:
                blob = read_public_bytes(BASE + REMOTE + f"?rev={time_ns()}", self.cfg.request_timeout, retries=2)
                digest = hashlib.sha256(blob).hexdigest()
                if not self.db.execute("SELECT 1 FROM metadata WHERE name='cloud' AND value=?", (digest,)).fetchone():
                    self.import_snapshot(blob)
                if self.version:
                    with self.db:
                        self.db.execute("INSERT OR REPLACE INTO metadata VALUES('checked',?)", (self.version,))
            except Exception as exc:
                self.log(f'云端解析索引读取失败，继续本地判断 · {exc}')
        return self

    def import_snapshot(self, blob):
        rows = decode(blob)
        with self.db:
            self.db.executemany('INSERT OR REPLACE INTO records VALUES(?,?,?,?,?)', map(self._values, rows))
            self.db.execute("INSERT OR REPLACE INTO metadata VALUES('cloud',?)", (hashlib.sha256(blob).hexdigest(),))
        self.log(f'已读取云端解析索引 {len(rows)} 项')

    @staticmethod
    def _values(row):
        return row['kind'], key(row), row['parser'], row['sourcePath'], json.dumps(row, ensure_ascii=False)

    def put(self, row):
        validate(row)
        identity = (row['kind'], key(row), row['parser'])
        if not row.get('published') and 'outputMd5' in row:
            old = self.db.execute('SELECT data FROM records WHERE kind=? AND lookup=? AND parser=?',
                                  identity).fetchone()
            if old:
                previous = json.loads(old[0])
                if (previous.get('published') and previous['outputMd5'] == row['outputMd5']
                        and previous['outputPath'] == row['outputPath']):
                    row = dict(row, published=True, outputVersion=previous.get('outputVersion', previous['version']))
        self.pending[identity] = row

    def commit(self):
        with self.db:
            self.db.executemany("DELETE FROM records WHERE kind='image' AND source=? AND parser=?",
                                ((r['sourcePath'], r['parser']) for r in self.pending.values() if r['kind']=='image'))
            self.db.executemany('INSERT OR REPLACE INTO records VALUES(?,?,?,?,?)',
                                map(self._values, self.pending.values()))
        self.pending.clear()

    def __exit__(self, exc_type, *_):
        try:
            if exc_type is None:
                self.commit()
        finally:
            self.db.close()

    def rows(self):
        return [json.loads(row[0]) for row in self.db.execute('SELECT data FROM records ORDER BY kind,lookup,parser')]

    def image_signatures(self):
        return {(source.replace(chr(92), '/').casefold(), parser): (size, digest)
                for source, parser, size, digest in self.db.execute(
                    "SELECT source,parser,json_extract(data,'$.sourceSize'),json_extract(data,'$.inputDigest') "
                    "FROM records WHERE kind='image'")}

    def lookup(self, kind, identity, parser):
        self.token.raise_if_cancelled()
        found = self.db.execute('SELECT data FROM records WHERE kind=? AND lookup=? AND parser=?',
                                (kind, identity, parser)).fetchone()
        if not found:
            return None
        row = json.loads(found[0])
        validate(row)
        root = self.cfg.public_root
        path = root / PurePosixPath(row['outputPath'])
        data = None
        try:
            if (path.is_file() and path.resolve() == path and root in path.parents
                    and not is_linked_file(path) and path.stat().st_size == row['outputSize']):
                data = path.read_bytes()
        except OSError:
            pass
        if data and hashlib.md5(data).hexdigest() == row['outputMd5']:
            return row, data
        if self.online and row.get('published') and self.remote_failures < 3:
            try:
                data = read_public_bytes(BASE + quote(output_key(row)), self.cfg.request_timeout, retries=1)
                if len(data) == row['outputSize'] and hashlib.md5(data).hexdigest() == row['outputMd5']:
                    return row, data
            except OSError:
                pass
            self.remote_failures += 1
        return None


def table_row(version, source, size, md5, relative, length, digest, parser):
    return dict(kind='table', version=version, sourcePath=source, sourceSize=size,
                sourceMd5=md5, outputPath='TableCfg/' + relative, outputSize=length,
                outputMd5=digest, status='success', parser=parser)


def image_row(version, entry, size, length, digest, bundle, bundle_md5):
    from ake_tool.native_asset_map import texture_path
    return dict(kind='image', version=version, sourcePath=entry.container.replace('\\', '/'),
                sourceSize=size, outputPath='images/' + texture_path(entry),
                outputSize=length, outputMd5=digest, name=entry.name, pathId=entry.path_id,
                objectHash=entry.hash, bundle=bundle, bundleMd5=bundle_md5,
                status='success', parser='texture2d-png-v1')


def version_id(latest):
    return latest.seed.seed_version + '@' + latest.hotfix.parts['main'].version


def merge_snapshot(metadata, changes):
    # Never overwrite a concurrent export.
    for _ in range(3):
        etag = None
        try:
            response = metadata.client.get_object(Bucket=metadata.bucket, Key=REMOTE)
            with closing(response['Body']) as body:
                before = body.read()
            etag = response['ETag']
            existing = decode(before)
        except metadata.client_error as exc:
            if exc.response['Error']['Code'] not in ('NoSuchKey', '404'):
                raise
            existing = []
        rows = {(r['kind'], key(r), r['parser']): r for r in existing}
        dirty = False
        for row in changes:
            validate(row)
            if row.get('published') is not True:
                raise ValidationError('不能发布未经资产清单确认的记录')
            k = (row['kind'], key(row), row['parser'])
            if rows.get(k) != row:
                rows[k] = row
                dirty = True
        if not dirty:
            return
        payload = encode(list(rows.values()))
        try:
            metadata.client.put_object(Bucket=metadata.bucket, Key=REMOTE, Body=payload,
                                       ContentType='application/zstd', CacheControl='no-cache, max-age=0',
                                       **({'IfMatch': etag} if etag else {'IfNoneMatch': '*'}))
        except metadata.client_error as exc:
            if exc.response['ResponseMetadata']['HTTPStatusCode'] in (409, 412):
                continue
            raise
        with closing(metadata.client.get_object(Bucket=metadata.bucket, Key=REMOTE)['Body']) as body:
            if body.read() == payload:
                return
    raise ValidationError('远端解析索引持续变化，未能同步')


def sync_tables(manager, parent, version, expected):
    # Only AKEStreamTool calls this after publishing the verified TableCfg inventory.
    from dataclasses import replace
    from ake_tool.models import ProgressEvent
    if not (parent / LOCAL).is_file():
        return
    cfg = replace(manager.config, image_work_dir=str(parent))
    try:
        updates = []
        with ExtractionIndex(cfg, manager.token, lambda _: None) as index:
            for row in index.rows():
                if row['kind'] != 'table' or row['version'] != version:
                    continue
                file = expected.get(row['outputPath'].removeprefix('TableCfg/'))
                if file and (file['md5'], file['size']) == (row['outputMd5'], row['outputSize']):
                    updates.append(dict(row, published=True, outputVersion=version))
            if not updates:
                return
            merge_snapshot(manager.metadata, updates)
            for row in updates:
                index.put(row)
        manager.progress(ProgressEvent('upload', f'流式索引已更新 {len(updates)} 张表'))
    except Exception as exc:
        manager.progress(ProgressEvent('upload', f'表格发布成功，流式索引未同步 · {exc}', level='warning'))
