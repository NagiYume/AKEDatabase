"""Disposable, content-checked outputs. Never a VFS or publication receipt."""
from __future__ import annotations

import hashlib
import json
import os
from pathlib import Path
import sqlite3
import sys
import zlib

from .file_copy import is_directory_link, is_linked_file
from .file_facts import file_digest


def fingerprint(*parts) -> bytes:
    return hashlib.sha256(json.dumps(parts, ensure_ascii=False, separators=(',', ':'),
                                     sort_keys=True).encode('utf-8')).digest()


def parser_identity(*files: Path) -> str:
    return fingerprint(sys.version, [(p.name, file_digest(p, 'sha256'))
                                     for p in (Path(__file__), *files)]).hex()


class ExtractCache:
    """Keep at most one successful result per logical name, not per version."""

    def __init__(self, work: Path | None, dataset: str, log):
        self.db = None
        self.log = log
        self.hits = self.writes = 0
        if work is None or os.environ.get('AKE_DISABLE_EXTRACT_CACHE') == '1':
            return
        root = work / '.ake-cache'
        path = root / (dataset + '.sqlite3')
        try:
            root.mkdir(parents=True, exist_ok=True)
            if (is_directory_link(root) or root.resolve().parent != work.resolve()
                    or any(is_linked_file(root / (path.name + suffix))
                           for suffix in ('', '-journal', '-shm', '-wal'))):
                raise OSError('unsafe cache path')
            self.db = sqlite3.connect(path, timeout=0.1)
            self.db.execute('CREATE TABLE IF NOT EXISTS outputs('
                            'name TEXT PRIMARY KEY, identity BLOB, digest BLOB, payload BLOB)')
        except (sqlite3.Error, OSError) as exc:
            self._disable(exc)

    def _disable(self, exc):
        if self.db is not None:
            self.db.close()
            self.db = None
        self.log(f'解析缓存不可用，继续正常解析：{exc}')

    def get(self, name: str, identity: bytes) -> bytes | None:
        if self.db is None:
            return None
        try:
            row = self.db.execute('SELECT digest,payload FROM outputs WHERE name=? AND identity=?',
                                  (name, identity)).fetchone()
            if row is not None:
                digest, payload = row
                if hashlib.sha256(identity + name.encode() + payload).digest() == digest:
                    data = zlib.decompress(payload)
                    self.hits += 1
                    return data
                self.log(f'解析缓存摘要不匹配，重新解析：{name}')
        except (sqlite3.Error, zlib.error, TypeError) as exc:
            self._disable(exc)
        return None

    def put(self, name: str, identity: bytes, data: bytes):
        if self.db is None:
            return
        try:
            payload = zlib.compress(data, level=1)
            digest = hashlib.sha256(identity + name.encode() + payload).digest()
            self.db.execute('INSERT OR REPLACE INTO outputs VALUES(?,?,?,?)',
                            (name, identity, digest, payload))
            self.writes += 1
            if self.writes % 512 == 0:
                self.db.commit()
        except sqlite3.Error as exc:
            self._disable(exc)

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc, tb):
        if self.db is not None:
            try:
                if exc_type is None:
                    self.db.commit()
            except sqlite3.Error as error:
                self._disable(error)
            finally:
                if self.db is not None:
                    self.db.close()
                    self.db = None
