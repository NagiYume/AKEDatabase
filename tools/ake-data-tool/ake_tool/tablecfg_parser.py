"""Local TableCfg transport and Spark decoding, independent of beyond-sdk.

Protocol reference: export_tablecfg.py supplied for read-only inspection.
Spark carries its own field definitions; no game-table allowlist is used.
"""
from __future__ import annotations

import base64
import struct
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from .blc import NeedsRuntime, read_index
from .errors import ValidationError
from .models import CancellationToken


TABLE_BLOCK = "42A8FCA6"
_NUMBERS = {code: struct.Struct("<" + code) for code in "BHiIqQfd"}
_SCALARS = {1: "B", 2: "i", 4: "f", 6: "i"}
PC_KEY = base64.b64decode("6VsxesT4KFadI6hr8nHctT6Eb6dckk1nHbqOOPTKUuE=")


def require_crypto() -> None:
    try:
        from cryptography.hazmat.primitives.ciphers import Cipher, algorithms
    except ImportError as exc:
        raise ValidationError("TableCfg Python 解析需要 cryptography，请安装工具 requirements.txt") from exc


def decrypt(payload: bytes, nonce: bytes, token: CancellationToken, key=PC_KEY) -> bytes:
    from cryptography.hazmat.primitives.ciphers import Cipher, algorithms

    if len(nonce) != 12:
        raise ValidationError("TableCfg ChaCha20 nonce 长度错误")
    # Same 16-byte state as openssl enc -chacha20: counter=1 + VFS nonce.
    cipher = Cipher(algorithms.ChaCha20(key, struct.pack("<I", 1) + nonce), None)
    context = cipher.decryptor()
    result = bytearray()
    for start in range(0, len(payload), 1024 * 1024):
        token.raise_if_cancelled()
        result.extend(context.update(payload[start:start + 1024 * 1024]))
    result.extend(context.finalize())
    return bytes(result)


class BinaryCursor:
    def __init__(self, payload: bytes, token: CancellationToken) -> None:
        self.payload = payload
        self.position = 0
        self.token = token

    def move(self, position: int) -> None:
        if not 0 <= position <= len(self.payload):
            raise ValidationError(f"二进制偏移越界：{position}/{len(self.payload)}")
        self.position = position

    def read(self, length: int) -> bytes:
        self.token.raise_if_cancelled()
        end = self.position + length
        if length < 0 or end > len(self.payload):
            raise ValidationError(f"二进制数据截断：{self.position} + {length}")
        result = self.payload[self.position:end]
        self.position = end
        return result

    def number(self, code: str) -> Any:
        self.token.raise_if_cancelled()
        fmt = _NUMBERS[code]
        start = self.position
        if start + fmt.size > len(self.payload):
            raise ValidationError(f"二进制数据截断：{start} + {fmt.size}")
        self.position += fmt.size
        return fmt.unpack_from(self.payload, start)[0]

    def count(self) -> int:
        value = self.number("i")
        if not 0 <= value <= len(self.payload):
            raise ValidationError(f"非法集合长度：{value}")
        return value

    def align(self, boundary: int = 4) -> None:
        # A final packed bool can have virtual padding outside the buffer.
        self.position = (self.position + boundary - 1) // boundary * boundary

    def text(self, prefixed: bool = False) -> str:
        if prefixed:
            return self.read(self.number("H")).decode("utf-8")
        end = self.payload.find(b"\0", self.position)
        if end < 0:
            raise ValidationError(f"字符串缺少终止符：{self.position}")
        return self.read(end - self.position + 1)[:-1].decode("utf-8")


@dataclass(frozen=True)
class SparkField:
    name: str
    kind: int
    type_hash: int | None = None
    item: SparkField | None = None
    key: SparkField | None = None
    value: SparkField | None = None


class SparkDecoder(BinaryCursor):
    def __init__(self, payload: bytes, token: CancellationToken) -> None:
        super().__init__(payload, token)
        self.beans: dict[int, list[SparkField]] = {}
        self.enums: dict[int, dict[int, str]] = {}
        self.active_beans: set[tuple[int, int]] = set()

    def scalar_definition(self, name: str, kind: int) -> SparkField:
        if not 0 <= kind <= 8:
            raise ValidationError(f"不支持的 Spark 元素类型：{kind} ({name})")
        type_hash = None
        if kind in (6, 8):
            self.align()
            type_hash = self.number("i")
        return SparkField(name, kind, type_hash)

    def definition(self, name: str, kind: int) -> SparkField:
        if kind == 9:
            return SparkField(name, kind, item=self.scalar_definition(name, self.number("B")))
        if kind == 10:
            key_kind, value_kind = self.number("B"), self.number("B")
            key = self.scalar_definition(name, key_kind)
            value = self.scalar_definition(name, value_kind)
            return SparkField(name, kind, key=key, value=value)
        return self.scalar_definition(name, kind)

    def indirect(self, callback: Any, empty: Any = None) -> Any:
        offset = self.number("i")
        if offset == -1:
            return empty
        saved = self.position
        self.move(offset)
        try:
            return callback()
        finally:
            self.move(saved)

    def scalar(self, field: SparkField) -> Any:
        kind = field.kind
        if kind == 0:
            return bool(self.number("B"))
        if kind in _SCALARS:
            return self.number(_SCALARS[kind])
        if kind in (3, 5):
            self.align(8)
            return self.number("q" if kind == 3 else "d")
        if kind == 7:
            return self.indirect(self.text, "")
        if kind == 8:
            return self.indirect(lambda: self.bean(field.type_hash))
        raise ValidationError(f"不支持的 Spark 标量：{kind} ({field.name})")

    def array(self, field: SparkField) -> list[Any]:
        assert field.item is not None
        return [self.scalar(field.item) for _ in range(self.count())]

    def mapping(self, field: SparkField) -> dict[str, Any]:
        assert field.key is not None and field.value is not None
        if field.key.kind not in (2, 3, 7):
            raise ValidationError(f"不支持的 Spark Map 键类型：{field.key.kind}")
        size = self.count()
        self.move(self.position + size * 8)  # Skip lookup index without copying it.
        result = {}
        for _ in range(size):
            key = str(self.scalar(field.key))
            value = self.scalar(field.value)
            if field.value.kind == 0:
                self.align()
            elif field.value.kind == 6:
                if field.value.type_hash not in self.enums:
                    raise ValidationError(f"缺少 Spark 枚举定义：{field.value.type_hash}")
                value = self.enums[field.value.type_hash].get(value, str(value))
            if key in result:
                raise ValidationError(f"重复 Spark Map 键：{key}")
            result[key] = value
        return result

    def bean(self, type_hash: int | None) -> dict[str, Any]:
        if type_hash not in self.beans:
            raise ValidationError(f"缺少 Spark Bean 定义：{type_hash}")
        marker = (type_hash, self.position)
        if marker in self.active_beans:
            raise ValidationError(f"Spark Bean 指针循环：{marker}")
        self.active_beans.add(marker)
        try:
            fields = self.beans[type_hash]
            result = {}
            for index, field in enumerate(fields):
                if field.kind == 9:
                    value = self.indirect(lambda: self.array(field))
                elif field.kind == 10:
                    value = self.indirect(lambda: self.mapping(field))
                else:
                    value = self.scalar(field)
                    if field.kind == 0 and (index == len(fields) - 1 or fields[index + 1].kind != 0):
                        self.align()
                if field.name in result:
                    raise ValidationError(f"重复 Spark 字段：{field.name}")
                result[field.name] = value
            return result
        finally:
            self.active_beans.remove(marker)

    def decode(self) -> Any:
        definitions, root, data = (self.number("i") for _ in range(3))
        self.move(definitions)
        for _ in range(self.count()):
            kind = self.number("B")
            self.align()
            type_hash = self.number("i")
            self.text()
            self.align()
            size = self.count()
            if kind == 8:
                fields = []
                for _ in range(size):
                    name = self.text()
                    fields.append(self.definition(name, self.number("B")))
                registry, definition = self.beans, fields
            elif kind == 6:
                values = {}
                for _ in range(size):
                    name = self.text()
                    self.align()
                    values[self.number("i")] = name
                registry, definition = self.enums, values
            else:
                raise ValidationError(f"不支持的 Spark 定义类型：{kind}")
            if type_hash in registry and registry[type_hash] != definition:
                raise ValidationError(f"冲突的 Spark 类型定义：{type_hash}")
            registry[type_hash] = definition
        self.move(root)
        kind, name = self.number("B"), self.text()
        field = self.definition(name, kind)
        self.move(data)
        if kind == 8:
            return self.bean(field.type_hash)
        if kind == 10:
            return self.mapping(field)
        raise ValidationError(f"不支持的 Spark 根类型：{kind} ({name})")


@dataclass(frozen=True)
class TableEntry:
    name: str
    chunk: Path
    offset: int
    length: int
    encrypted: bool
    seed: int
    content_md5: bytes = b""


def read_table_index(block: Path, token: CancellationToken, *, key=PC_KEY) -> tuple[int, list[TableEntry]]:
    def make(name, chunk, offset, length, encrypted, seed, md5, patch, version):
        return TableEntry(name, chunk, offset, length, encrypted, seed, md5)

    return read_index(block, key, lambda data, nonce, k: decrypt(data, nonce, token, k),
                      make, group=TABLE_BLOCK, kind=18, token=token)


def runtime_table_key(config, latest, client, downloader, token, progress):
    """Use the same version-scoped, isolated Windows host as image extraction."""
    from .image_assets import ImageAssetPipeline

    pipeline = ImageAssetPipeline(config, progress, token, client, downloader)
    runtime = pipeline._prepare_runtime(latest, 'unpack')
    encoded = pipeline._resolve_vfs_key(latest, runtime, 'unpack', describe_vfs=True)
    return base64.b64decode(encoded, validate=True)


def open_table(block, token, resolve_key, reader=read_table_index):
    try:
        version, entries = reader(block, token)
        return version, entries, PC_KEY
    except NeedsRuntime:
        if resolve_key is None:
            raise
        key = resolve_key(block)
        if key == PC_KEY:
            raise
        version, entries = reader(block, token, key=key)
        return version, entries, key
