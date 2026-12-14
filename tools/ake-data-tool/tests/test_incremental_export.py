import json
import os
from pathlib import Path
import sys
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import Mock, patch

from ake_tool.errors import ValidationError
from ake_tool.extract_cache import ExtractCache
from ake_tool.image_bundle_cache import bundle_results
from ake_tool.image_parallel import MappedHashes, shared_hashes
from ake_tool.models import CancellationToken
from ake_tool.native_asset_map import AssetEntry, read_map, validate_delta_outputs, write_map
from ake_tool.tablecfg_parser import BinaryCursor
from ake_tool.unpacker import _encode_table


class IncrementalExportTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve()
        override = patch.dict(os.environ, {'AKE_DISABLE_EXTRACT_CACHE': '0'})
        override.start()
        self.addCleanup(override.stop)

    def test_cache_is_disposable_and_bound_to_input(self):
        log = Mock()
        with ExtractCache(self.root, 'sample', log) as cache:
            cache.put('a', b'v1', b'payload')
        with ExtractCache(self.root, 'sample', log) as cache:
            self.assertEqual(cache.get('a', b'v1'), b'payload')
            self.assertIsNone(cache.get('a', b'v2'))
            cache.db.execute('UPDATE outputs SET payload=?', (b'corrupt',))
            self.assertIsNone(cache.get('a', b'v1'))
            log.assert_called_once()
        with patch.dict(os.environ, {'AKE_DISABLE_EXTRACT_CACHE': '1'}):
            with ExtractCache(self.root, 'sample', log) as cache:
                self.assertIsNone(cache.db)

    def test_table_output_preserves_format_and_bounds(self):
        token = CancellationToken()
        data = {'test': ['\u6d4b\u8bd5', True, None, 2.5] * 4096}
        expected = json.dumps(data, ensure_ascii=False, indent=2) + '\n'
        self.assertEqual(_encode_table(json.dumps(data).encode(), token), expected.encode())
        with self.assertRaises(ValidationError):
            BinaryCursor(b'abc', token).number('I')

    def test_staged_json_retries_failures_and_invalidates_runtime(self):
        from ake_tool.json_host import export_json
        from ake_tool.json_host.schemas import Schema
        from ake_tool.json_host.vfs import Entry

        runtime = self.root / 'runtime'
        for name in export_json.REQUIRED_RUNTIME:
            path = runtime / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(b'dummy')
        chunk = self.root / 'input.chk'
        chunk.write_bytes(b'{}XX')
        entries = [Entry(f'Data/Json/AIConfig/{i}.json', chunk, 2 * i, 2, False, 0, b'', 0, 3)
                   for i in range(2)]
        vfs = Mock()
        vfs.block.return_value = entries
        host = Mock(root=runtime)
        host.common_key.return_value = bytes(32)

        def run(number, failures, hits):
            output = self.root / str(number)
            args = export_json.make_parser().parse_args([
                '-i', str(self.root), '-o', str(output), '--runtime-root', str(runtime),
                '--worker-index', '0', '--worker-count', '1', '--staged-export'])
            self.assertEqual(export_json.worker(args), int(bool(failures)))
            report = json.loads((output / 'export-report-0.json').read_bytes())
            self.assertEqual(report['reused'], hits)
            self.assertEqual(report['failed'], failures)
            self.assertEqual((output / 'data/Json/AIConfig/0.json').read_bytes(), b'{}')

        with patch.dict(sys.modules, {'ake_tool.json_host.runtime': SimpleNamespace(Host=lambda *_: host)}), \
                patch.object(export_json, 'Vfs', return_value=vfs), \
                patch.object(export_json, '_HOST_LIFETIME', []), \
                patch.object(export_json, 'route', return_value=Schema('AIConfig', encoding='raw')):
            run(1, [entries[1].name], 0)
            run(2, [entries[1].name], 1)
            chunk.write_bytes(b'{}[]')
            run(3, [], 1)
            (runtime / 'GameAssembly.dll').write_bytes(b'new-runtime')
            run(4, [], 0)

    def test_delta_distinguishes_objects_from_pngs(self):
        path = self.root / 'delta.map'
        script = AssetEntry('script', 'assets/a.prefab', 'one.chk', 1, 114, 'af', 1)
        texture = AssetEntry('icon', 'assets/a.prefab', 'one.chk', 2, 28, 'aa', 2)
        write_map(path, 35, [script])
        self.assertEqual(validate_delta_outputs(path, 1, []), 0)
        write_map(path, 35, [script, texture, texture])
        self.assertEqual(validate_delta_outputs(path, 3, ['assets/icon.png']), 2)
        for wrong in ([], ['assets/wrong.png'], ['assets/icon.png', 'assets/extra.png']):
            with self.assertRaises(ValidationError):
                validate_delta_outputs(path, 3, wrong)

    def test_large_map_matches_prior_wire_format(self):
        import lz4.block
        import msgpack
        path = self.root / 'large.map'
        rows = [['name', 'assets/a.prefab', 'one.chk', i, 28, format(i, 'x'), i] for i in range(2000)]
        raw = msgpack.packb([35, rows], use_bin_type=True)
        chunks = [raw[i:i + 32768] for i in range(0, len(raw), 32768)]
        sizes = b''.join(msgpack.packb(len(chunk)) for chunk in chunks)
        blocks = [lz4.block.compress(chunk, store_size=False) for chunk in chunks]
        expected = msgpack.packb([msgpack.ExtType(98, sizes), *blocks], use_bin_type=True)
        entries = [AssetEntry(*row) for row in rows]
        write_map(path, 35, entries)
        self.assertEqual(path.read_bytes(), expected)
        self.assertEqual(read_map(path, len(rows)), (35, entries))
        hashes = set()
        read_map(path, len(rows), hashes=hashes)
        self.assertEqual(hashes, {row[5] for row in rows})

    def test_shared_hashes_do_not_normalize_leading_zeroes(self):
        old = {format(i, 'x') for i in range(16384)} | {'0ffff', 'ffffffffffffffff'}
        shared = MappedHashes(shared_hashes(old, self.root))
        self.addCleanup(shared.values.release)
        for value in ('0', 'ff', 'ffff', 'ffffffffffffffff'):
            self.assertEqual(value in shared, value in old)

    def test_bundle_dependencies_relocation_and_history(self):
        bundles = [SimpleNamespace(name=name) for name in ('root', 'dep')]
        entries = {b.name: SimpleNamespace(name=b.name, chunk=self.root / (b.name + '.chk'),
                                           offset=10, md5=b'a' * 16, size=77) for b in bundles}
        vfs = SimpleNamespace(path=self.root, _bundle_entry=entries.__getitem__,
                              catalog=SimpleNamespace(bundles=bundles, dependency_closure=lambda _: bundles))
        pool = Mock()
        def run(old):
            dep = entries['dep']
            item = AssetEntry('image', 'assets/a.prefab', dep.chunk.name, 1, 28, 'af', dep.offset)
            pool.submit.return_value.result.return_value = ([(item, None)], {}, 1, (0, 0), {}, {}, {})
            with ExtractCache(self.root, 'images', print) as cache:
                jobs = iter([(1, 0, [item.container])])
                [(_, result)] = bundle_results(pool, jobs, 1, vfs, old, cache, 'parser')
                self.assertEqual(result[0], [(item, None)])

        run({'af'})
        entries['dep'].offset = 500
        entries['dep'].chunk = self.root / 'moved.chk'
        run({'af'})
        self.assertEqual(pool.submit.call_count, 1)
        entries['dep'].md5 = b'b' * 16
        run({'af'})
        self.assertEqual(pool.submit.call_count, 2)
        run({'bb'})
        self.assertEqual(pool.submit.call_count, 3)
