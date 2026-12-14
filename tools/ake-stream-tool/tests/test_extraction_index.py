"""Unified extraction index round trips, output verification and public download fallback."""
import hashlib
import io
import json
from pathlib import Path
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import Mock, patch

from ake_stream import session
from ake_stream.desktop_tasks import PROFILES, Options, Worker
from ake_tool.config import AppConfig
from ake_tool.errors import ValidationError
from ake_stream.extraction_index import ExtractionIndex, table_row, image_row, key, encode, decode, merge_snapshot
from ake_tool.models import CancellationToken
from ake_tool.native_asset_map import AssetEntry
from ake_tool.tool_cloud import apply, document, refresh


class IndexTests(unittest.TestCase):
    def setUp(self):
        work = tempfile.TemporaryDirectory()
        self.addCleanup(work.cleanup)
        root = Path(work.name).resolve()
        self.cfg = AppConfig(image_work_dir=str(root), public_dir=str(root / 'public'))
        self.token = CancellationToken()
        self.table = dict(table_row('1.7.2@12-1', 'Data/TableCfg/A.bytes', 4,
                                    '1' * 32, 'A.json', 2, hashlib.md5(b'{}').hexdigest(), 'parser'),
                          published=True)
        tex = AssetEntry('Icon', 'assets/ui/icon.png', 'a.chk', -4, 28, 'd431', 12)
        self.image = dict(image_row('1.7.2@12-1', tex, 60, 3, hashlib.md5(b'png').hexdigest(),
                                    'example.ab', '2' * 32), published=True)

    def test_one_snapshot_can_restore_both_kinds(self):
        rows = [self.table, self.image]
        with ExtractionIndex(self.cfg, self.token, self.fail) as index:
            for row in rows:
                index.put(row)
        with ExtractionIndex(self.cfg, self.token, self.fail) as index:
            snapshot = encode(index.rows())
        self.assertEqual(len(decode(snapshot)), 2)
        self.cfg.image_work_dir = str(self.cfg.work_root / 'empty')
        path = self.cfg.public_root / self.table['outputPath']
        path.parent.mkdir(parents=True)
        path.write_bytes(b'{}')
        with patch('ake_stream.extraction_index.read_public_bytes', side_effect=[snapshot, b'png', b'xx']) as fetch:
            with ExtractionIndex(self.cfg, self.token, lambda _: None, online=True, version='1.7.2@12-1') as index:
                self.assertEqual(index.lookup('table', key(self.table), 'parser')[1], b'{}')
                self.assertIsNone(index.lookup('table', key(self.table), 'new-parser'))
                self.assertEqual(index.lookup('image', 'assets/ui/icon.png/60', self.image['parser'])[1], b'png')
                self.assertIsNone(index.lookup('image', 'assets/ui/icon.png/61', self.image['parser']))
                path.write_bytes(b'[]')
                self.assertIsNone(index.lookup('table', key(self.table), 'parser'))
                self.assertEqual(fetch.call_count, 3)

    def test_snapshot_rejects_unsafe_path_and_rollback(self):
        with self.assertRaises(ValidationError):
            decode(encode([dict(self.table, outputPath='TableCfg/../test.json')]))
        with self.assertRaises(ValidationError), ExtractionIndex(self.cfg, self.token, self.fail) as index:
            index.put(self.image)
            index.put(dict(self.table, status='partial'))
        with ExtractionIndex(self.cfg, self.token, self.fail) as index:
            self.assertEqual(index.rows(), [])

    def test_cloud_merge_keeps_other_kind(self):
        client = Mock()
        current = encode([self.image])
        client.get_object.side_effect = lambda **kwargs: {'ETag': 'etag', 'Body': io.BytesIO(current)}
        def put(**kwargs):
            nonlocal current
            self.assertEqual(kwargs['IfMatch'], 'etag')
            current = kwargs['Body']
        client.put_object.side_effect = put
        merge_snapshot(SimpleNamespace(client=client, bucket='test', client_error=ValueError), [self.table])
        self.assertEqual({row['kind'] for row in decode(current)}, {'image', 'table'})

    def test_cloud_settings_exclude_local_paths_and_side_effects(self):
        doc = document(self.cfg)
        doc['settings'].update(download_concurrency=12, public_dir='ignored', watch_upload_r2=True)
        with patch('ake_tool.tool_cloud.read_public_bytes', return_value=json.dumps(doc).encode()):
            refresh(self.cfg)
        self.assertEqual(self.cfg.download_concurrency, 12)
        self.assertFalse(self.cfg.watch_upload_r2)
        self.assertNotEqual(self.cfg.public_dir, 'ignored')
        doc['settings']['retries'] = -1
        with self.assertRaises(ValidationError):
            apply(self.cfg, doc)

    def test_only_table_and_image_allowed(self):
        self.assertEqual(set(PROFILES), {'table', 'image', 'image_full'})
        for kind in ('json', 'globalbuff', 'prefab'):
            with self.assertRaises(ValidationError):
                session.run(kind, self.cfg.work_root)
            with self.assertRaises(ValidationError):
                Worker(Options(self.cfg.work_root), 'watch', [kind])
