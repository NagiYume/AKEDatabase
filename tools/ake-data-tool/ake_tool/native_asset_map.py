"""MessagePack asset maps used by the image history service.

Wire layout is [game_type, [[name, container, source, path_id, type,
hash, offset], ...]].  Large maps may be wrapped in MessagePack-CSharp's
LZ4 block-array extension (type 98).  This module does not infer hashes.
"""
from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path, PurePosixPath
import re

from .errors import ValidationError


@dataclass(frozen=True, slots=True)
class AssetEntry:
    name: str
    container: str
    source: str
    path_id: int
    type: int
    hash: str
    offset: int


def read_map(path: Path, expected_count: int | None = None, *, hashes: set[str] | None = None):
    import lz4.block
    import msgpack

    outer = msgpack.unpackb(path.read_bytes(), raw=False, strict_map_key=False)
    if (isinstance(outer, list) and len(outer) >= 2
            and isinstance(outer[0], msgpack.ExtType) and outer[0].code == 98):
        unpacker = msgpack.Unpacker(raw=False, max_buffer_size=0)
        unpacker.feed(outer[0].data)
        sizes = list(unpacker)
        if len(sizes) != len(outer) - 1 or any(type(n) is not int or n < 0 or n > 1024 * 1024 * 1024 for n in sizes):
            raise ValueError('Invalid asset map compressed block sizes')
        reader = msgpack.Unpacker(raw=False, max_buffer_size=0)
        for size, block in zip(sizes, outer[1:]):
            if not isinstance(block, bytes):
                raise ValueError('Invalid asset map compressed block')
            decoded = lz4.block.decompress(block, uncompressed_size=size)
            if len(decoded) != size:
                raise ValueError('Asset map block size mismatch')
            reader.feed(decoded)
        if reader.read_array_header() != 2:
            raise ValueError('Invalid asset map root')
        game = reader.unpack()
        count = reader.read_array_header()
        rows = (reader.unpack() for _ in range(count))
    elif isinstance(outer, list) and len(outer) == 2 and isinstance(outer[1], list):
        reader = None
        game, rows = outer
        count = len(rows)
    else:
        raise ValueError('Invalid asset map root')
    if type(game) is not int:
        raise ValueError('Invalid asset map root')
    if expected_count is not None and count != expected_count:
        raise ValueError('Asset map entry count differs from manifest')
    result = []
    valid = re.compile(r'^[0-9a-f]{1,16}$')
    for row in rows:
        if (not isinstance(row, list) or len(row) != 7
                or any(not isinstance(row[i], str) for i in (0, 1, 2, 5))
                or any(type(row[i]) is not int for i in (3, 4, 6))):
            raise ValueError('Invalid asset map entry')
        if hashes is None:
            result.append(AssetEntry(*row))
        else:
            value = row[5].strip().lower()
            if valid.fullmatch(value):
                hashes.add(value)
    if reader is not None and reader.tell() != sum(sizes):
        raise ValueError('Unexpected trailing asset map data')
    return game, result


def texture_path(entry: AssetEntry) -> str:
    name = entry.name
    if not name or name in ('.', '..') or any(c in name for c in '/\\:*?"<>|\r\n'):
        raise ValidationError(f'不安全的图片名称：{name}')
    container = PurePosixPath(entry.container.replace('\\', '/'))
    if (not container.parts or container.parts[0].casefold() != 'assets'
            or '..' in container.parts or ':' in str(container)):
        raise ValidationError(f'不安全的容器路径：{entry.container}')
    return (container.parent / (name + '.png')).as_posix()


def validate_delta_outputs(path: Path, count: int, paths: list[str]) -> int:
    """Only textures yield PNGs. Colliding names retain the first output."""
    game, entries = read_map(path, count)
    if game != 35:
        raise ValidationError('差分 Map 游戏类型不匹配')
    expected = set()
    textures = 0
    for entry in entries:
        if entry.type == 28:
            textures += 1
            expected.add(texture_path(entry).casefold())
    if len(paths) != len(expected) or {p.casefold() for p in paths} != expected:
        raise ValidationError('差分 Map 的纹理路径与实际导出文件不一致')
    return textures


def write_map(path: Path, game_type: int, entries: list[AssetEntry]):
    import lz4.block
    import msgpack

    packer = msgpack.Packer(use_bin_type=True)
    raw = bytearray(packer.pack_array_header(2) + packer.pack(game_type) + packer.pack_array_header(len(entries)))
    blocks, sizes = [], bytearray()

    def compress(chunk):
        sizes.extend(packer.pack(len(chunk)))
        blocks.append(lz4.block.compress(chunk, store_size=False))

    for e in entries:
        raw.extend(packer.pack((e.name, e.container, e.source, e.path_id, e.type, e.hash, e.offset)))
        while len(raw) >= 32768:
            compress(bytes(raw[:32768]))
            del raw[:32768]
    if not blocks and len(raw) < 64:
        path.write_bytes(raw)
        return
    if raw:
        compress(bytes(raw))
    with path.open('wb') as output:
        output.write(packer.pack_array_header(len(blocks) + 1))
        output.write(packer.pack(msgpack.ExtType(98, bytes(sizes))))
        for block in blocks:
            output.write(packer.pack(block))


def object_hash(raw: bytes) -> str:
    """SDK hashes the serialized object bytes with XXH64 and seed zero."""
    import xxhash

    return format(xxhash.xxh64_intdigest(raw, seed=0), 'x')


def delta_entries(current: list[AssetEntry], histories: list[list[AssetEntry]]):
    valid = re.compile(r'^[0-9a-f]{1,16}$')
    old_hashes = {entry.hash.strip().lower() for history in histories for entry in history
                  if valid.fullmatch(entry.hash.strip().lower())}
    delta = []
    skipped = invalid = 0
    for entry in current:
        value = entry.hash.strip().lower()
        if not valid.fullmatch(value):
            invalid += 1
            delta.append(entry)
        elif value in old_hashes:
            skipped += 1
        else:
            delta.append(entry)
    return delta, len(old_hashes), skipped, invalid
