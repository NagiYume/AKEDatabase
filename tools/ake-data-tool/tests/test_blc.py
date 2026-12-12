"""Offline BLC wire fixtures. No game files, native hosts or network required."""
import hashlib
from pathlib import Path
import struct
import tempfile
import unittest
from unittest.mock import Mock, patch
import zlib

from ake_tool import blc
from ake_tool.errors import CancelledError
from ake_tool.json_host.vfs import Vfs, crypt
from ake_tool.models import CancellationToken
from ake_tool.tablecfg_parser import PC_KEY, TABLE_BLOCK, open_table, read_table_index
from ake_tool.unpacker import PythonTableUnpacker


def fixture(root, fmt, cw, fw, *, key=PC_KEY, extra=b'', bad_reference=False, tag=0):
    group = root / 'VFS' / TABLE_BLOCK
    group.mkdir(parents=True, exist_ok=True)
    path = group / (TABLE_BLOCK + '.blc')
    nonce = struct.pack('<IQ', 3, 321)
    chunk = bytes(range(16))
    bodies = [b'{"x":1}', b'{"a":22}']
    stored = [crypt(b, struct.pack('<IQ', 3, i), key) for i, b in enumerate(bodies)]
    # Legal unused bytes between indexed entries.
    raw = stored[0] + b'gap' + stored[1]
    (group / (chunk.hex().upper() + '.chk')).write_bytes(raw)
    b = bytearray(b'' if fmt == 3 else struct.pack('<I', fmt))
    b += struct.pack('<I', 123456) + extra
    b += struct.pack('<H5s4siIQBI', 5, b'Table', bytes.fromhex(TABLE_BLOCK), -1, 2, len(raw), 18, 1)
    b += struct.pack('<16s16sQB', chunk, hashlib.md5(raw).digest(), len(raw), 18)
    b += bytes(cw) + struct.pack('<I', 2)
    for i, body in enumerate(bodies):
        name = f'Data/TableCfg/T{i}.bytes'.encode()
        b += struct.pack('<H', len(name)) + name
        b += struct.pack('<8x16s16sQQBBQ', bytes(16) if bad_reference else chunk,
                         hashlib.md5(body).digest(), 0 if not i else len(bodies[0]) + 3, len(body), 18, 1, i)
        b += tag.to_bytes(fw, 'little')
    if fmt == 3:
        b += struct.pack('<I', 3)
    b += struct.pack('<QH', 123, 0)
    b += struct.pack('<I', zlib.crc32(b))
    path.write_bytes(nonce + crypt(bytes(b), nonce, key))
    return path


class BlcTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name).resolve()
        self.token = CancellationToken()

    def test_known_layouts_never_probe_or_require_chk(self):
        for fmt, width in [(3, 0), (4, 4), (5, 8)]:
            path = fixture(self.root, fmt, width, width)
            next(path.parent.glob('*.chk')).unlink()
            with self.subTest(fmt=fmt):
                version, rows = read_table_index(path, self.token)
                self.assertEqual((version, len(rows), rows[1].offset), (3, 2, 10))
                self.assertEqual(Vfs(self.root, PC_KEY).block('Table')[1].seed, 1)

    def test_infer_unknown_and_unchanged_version(self):
        for fmt, cw, fw, extra in [(6, 8, 16, bytes(4)), (5, 12, 4, b''), (7, 0, 0, b'')]:
            with self.subTest(fmt=fmt):
                path = fixture(self.root, fmt, cw, fw, extra=extra)
                log = Mock()
                with blc.index_session(self.root, self.root, log):
                    rows = read_table_index(path, self.token)[1]
                    self.assertEqual(rows[1].seed, 1)
                    self.assertEqual(Vfs(self.root, PC_KEY).block('Table')[0].read(PC_KEY), b'{"x":1}')
                self.assertTrue(any((self.root / '.ake-cache' / 'blc-layouts').glob('*.json')))
                log.assert_called()

    def test_bad_crc_never_reaches_runtime_or_probe(self):
        path = fixture(self.root, 5, 8, 8)
        data = bytearray(path.read_bytes())
        data[-1] ^= 1
        path.write_bytes(data)
        resolve = Mock()
        with self.assertRaisesRegex(blc.BlcError, 'CRC'):
            open_table(path, self.token, resolve)
        resolve.assert_not_called()

    def test_failed_proof_never_teaches_or_reuses_a_layout(self):
        path = fixture(self.root, 6, 8, 16)
        with blc.index_session(self.root, self.root, Mock()):
            read_table_index(path, self.token)
        chk = next(path.parent.glob('*.chk'))
        chk.write_bytes(bytes(chk.stat().st_size))
        with blc.index_session(self.root, self.root, Mock()), self.assertRaisesRegex(blc.BlcError, 'MD5'):
            read_table_index(path, self.token)

    def test_no_guess_for_invalid_reference_or_patch_semantics(self):
        for kwargs in [dict(bad_reference=True), dict(tag=37)]:
            path = fixture(self.root, 5, 8, 8, **kwargs)
            with self.subTest(kwargs=kwargs), self.assertRaises(blc.BlcError):
                read_table_index(path, self.token)

    def test_cancelled_and_truncated(self):
        path = fixture(self.root, 6, 4, 4)
        self.token.cancel()
        with self.assertRaises(CancelledError):
            read_table_index(path, self.token)
        path.write_bytes(b'short')
        with self.assertRaises(blc.BlcError):
            read_table_index(path, CancellationToken())

    def test_runtime_key_applies_to_both_index_and_payload(self):
        inputs = self.root / 'inputs'
        key = bytes(range(32))
        fixture(inputs, 5, 8, 8, key=key)
        resolve = Mock(return_value=key)
        output = PythonTableUnpacker().unpack(inputs, self.root / 'output', self.token, resolve_key=resolve)
        self.assertIn('"a": 22', (output / 'TableCfg' / 'T1.json').read_text())
        resolve.assert_called_once()

    def test_ambiguous_parse_is_rejected_before_reading_body(self):
        path = fixture(self.root, 6, 8, 8)
        probe = Mock()
        with patch.object(blc, '_parse', return_value=([], [])), \
                blc.index_session(self.root, self.root, Mock(), probe=probe), \
                self.assertRaisesRegex(blc.NeedsRuntime, '多种布局'):
            read_table_index(path, self.token)
        probe.assert_not_called()

    def test_pool_is_optional_only_when_absent(self):
        vfs = Vfs(self.root, PC_KEY)
        vfs.cache['JsonData'] = []
        self.assertEqual(vfs.stage_string_pool(self.root / 'pool'), 0)
        entry = Mock()
        entry.name = 'Data/Json/StringPool/StringPool0.byte'
        vfs.cache['JsonData'] = [entry]
        with self.assertRaisesRegex(ValueError, 'StringPoolHashIndex'):
            vfs.stage_string_pool(self.root / 'pool')
