"""Synthetic VFS fixtures. All HTTP operations are replaced by local responses."""
import hashlib
import io
from contextlib import nullcontext
import json
import os
from pathlib import Path
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import Mock, patch

from ake_stream.acquisition import Resources, Span, windows_for
from ake_stream.downloader import StreamDownloader
from ake_stream.session import StreamJob, run
from ake_stream.tables import export_tables
from ake_stream.views import prepare_view
from ake_tool.errors import CancelledError, ValidationError
from ake_tool.json_host.vfs import crypt
from ake_tool.models import CancellationToken, DownloadEntry
from ake_tool.tablecfg_parser import TableEntry


def resource(name, data):
    return DownloadEntry(name, len(data), hashlib.md5(data).hexdigest())


def response(payload, start=None, total=None):
    headers = {} if start is None else {'Content-Range': f'bytes {start}-{start+len(payload)-1}/{total}'}
    reply = Mock(status_code=200 if start is None else 206, headers=headers)
    reply.iter_content.return_value = [payload]
    return nullcontext(reply)


class StreamTests(unittest.TestCase):
    def setUp(self):
        environment = patch.dict(os.environ, {'AKE_DISABLE_EXTRACT_CACHE': '0'})
        environment.start()
        self.addCleanup(environment.stop)
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.work = Path(tmp.name).resolve()
        self.manager = StreamDownloader(concurrency=2, retries=0, strict_ranges=True)
        self.addCleanup(self.manager.session.close)
        self.session = Mock()
        self.session.get.side_effect = AssertionError('unexpected network access')
        self.manager._worker_session = lambda: nullcontext(self.session)
        self.token = CancellationToken()
        self.updater = StreamJob(self.work, None, self.manager, self.token)
        self.part = SimpleNamespace(path='https://invalid.example', version='12')
        self.key = bytes(range(32))

    def resources(self, name, payload):
        root = Path(tempfile.mkdtemp(dir=self.work))
        entry = resource(name, payload)
        latest = SimpleNamespace(seed=SimpleNamespace(game_version='2', seed_version='2.0'),
                                 hotfix=SimpleNamespace(res_version='12', parts={'main': self.part, 'initial': self.part}))
        plan = dict(entries=[entry], entry_parts={name: self.part}, sources={name: ('remote', None)}, latest=latest)
        return Resources(self.updater, plan, root, self.key), root / name

    def test_coalescing_and_strict_gaps(self):
        spans = [Span(Path('A.chk'), i, 4, b'x' * 16, None) for i in (8, 0, 12)]
        self.assertEqual([(s, e) for s, e, _ in windows_for(spans, 4)], [(0, 16)])
        self.assertEqual([(s, e) for s, e, _ in windows_for(spans, 4, True)], [(0, 4), (8, 16)])

    def test_range_rejects_ignored_wrong_encoded_and_short_responses(self):
        entry = DownloadEntry('a.chk', 10)
        for status, interval, coding, data in (
            (200, 'bytes 2-4/10', 'identity', b'abc'),
            (206, 'bytes 3-5/10', 'identity', b'abc'),
            (206, 'bytes 2-4/11', 'identity', b'abc'),
            (206, 'bytes 2-4/10', 'gzip', b'abc'),
            (206, 'bytes 2-4/10', 'identity', b'ab'),
            (206, 'bytes 2-4/10', 'identity', b'abcd'),
        ):
            with self.subTest(status=status, interval=interval, coding=coding, data=data):
                response = Mock(status_code=status, headers={'Content-Range': interval, 'Content-Encoding': coding})
                response.iter_content.return_value = [data]
                session = Mock()
                session.get.return_value = nullcontext(response)
                with self.assertRaises(ValidationError):
                    self.manager.read_range(session, self.part.path, entry, 2, 5, io.BytesIO(), self.token)

    def test_different_version_and_nonce_reuse_plaintext(self):
        data = b'A' * (1024 ** 2 + 12)
        nonce = b'a' * 12
        encrypted = crypt(data, nonce, self.key)
        resources, path = self.resources('VFS/775A31D1/ABC.chk', b'head' + encrypted)
        span = Span(path, 4, len(data), hashlib.md5(data).digest(), nonce)
        self.session.get.side_effect = [response(encrypted, 4, len(data) + 4)]
        self.assertEqual(dict(resources.resolve([span]))[span.identity].read_bytes(), data)
        self.assertFalse(path.exists())
        other, new_path = self.resources('VFS/775A31D1/DEF.chk', b'-' + crypt(data, b'b'*12, self.key))
        new = Span(new_path, 1, len(data), span.md5, b'b'*12)
        self.assertEqual(dict(other.resolve([new]))[new.identity].read_bytes(), data)
        self.assertEqual(other.counts['raw_hits'], 1)
        self.session.get.assert_called_once()

    def test_strict_failure_then_optional_verified_full_fallback(self):
        resources, path = self.resources('VFS/775A31D1/ABC.chk', b'headbody')
        span = Span(path, 4, 4, hashlib.md5(b'body').digest(), None)
        self.session.get.side_effect = [response(b'headbody')]
        with self.assertRaises(ValidationError):
            list(resources.resolve([span]))
        self.assertFalse(resources.path(span).exists())
        self.manager.strict_ranges = False
        self.session.get.side_effect = [response(b'fail', 4, 8), response(b'headbody')]
        self.assertEqual(dict(resources.resolve([span]))[span.identity].read_bytes(), b'body')
        self.assertEqual(self.manager.stats['fallbacks'], 1)
        self.assertEqual(self.manager.stats['full_bytes'], 8)
        self.assertFalse(list(self.work.rglob('*.chk')))
        self.assertFalse((self.work / 'vfs-versions.json').exists())

    def test_damaged_cache_and_cancel(self):
        resources, path = self.resources('VFS/775A31D1/ABC.chk', b'headbody')
        span = Span(path, 4, 4, hashlib.md5(b'body').digest(), None)
        cache = resources.path(span)
        cache.parent.mkdir(parents=True)
        cache.write_bytes(b'bad!')
        self.session.get.side_effect = [response(b'body', 4, 8)]
        self.assertEqual(dict(resources.resolve([span]))[span.identity].read_bytes(), b'body')
        self.token.cancel()
        with self.assertRaises(CancelledError):
            list(resources.resolve([span]))
        self.session.get.assert_called_once()

    def test_renamed_and_removed_tables_without_any_chunks(self):
        data = b'abcdabcd'
        resources, path = self.resources('VFS/42A8FCA6/ABC.chk', data)
        digest = hashlib.md5(b'abcd').digest()
        entries = [TableEntry(f'Data/TableCfg/{name}.bytes', path, at, 4, False, 0, digest)
                   for name, at in [('A', 0), ('B', 4)]]
        self.session.get.side_effect = [response(b'abcd', 0, 8)]
        first = self.work / 'first'
        with patch('ake_stream.tables.read_table_index', return_value=(3, entries)), \
                patch('ake_tool.unpacker._encode_table', return_value=b'{}') as decode:
            export_tables(resources, first)
            decode.assert_called_once()
        self.assertEqual({p.name for p in first.iterdir()}, {'A.json', 'B.json'})
        resources.path(Span.from_entry(entries[0], 3)).unlink()
        next_job, other = self.resources('VFS/42A8FCA6/DEF.chk', b'--abcd')
        renamed = TableEntry('Data/TableCfg/C.bytes', other, 2, 4, False, 0, digest)
        second = self.work / 'second'
        with patch('ake_stream.tables.read_table_index', return_value=(3, [renamed])), \
                patch('ake_tool.unpacker._encode_table', side_effect=AssertionError('unexpected decode')):
            export_tables(next_job, second)
        self.assertEqual([p.name for p in second.iterdir()], ['C.json'])
        self.assertEqual(next_job.counts['reused_tables'], 1)
        self.session.get.assert_called_once()
        self.assertFalse((self.work / 'VFS').exists())

    def test_partial_json_view_reads_only_selected_range(self):
        resources, path = self.resources('VFS/775A31D1/ABC.chk', b'....json....')
        path.parent.mkdir(parents=True)
        item = SimpleNamespace(chunk=path, offset=4, length=4, md5=hashlib.md5(b'json').digest(),
                               seed=0, encrypted=False)
        self.session.get.side_effect = [response(b'json', 4, 12)]
        with patch('ake_stream.views._json_inputs', return_value=[item]), patch('ake_stream.views.mark_sparse'):
            prepare_view(resources, 'json', 'schema')
        self.assertEqual(self.session.get.call_args.kwargs['headers']['Range'], 'bytes=4-7')
        self.assertEqual(path.read_bytes(), bytes(4) + b'json')
        self.assertTrue((resources.stage / 'ready.json').is_file())
        self.assertFalse((self.work / 'vfs-versions.json').exists())

    def test_only_missing_content_in_mixed_chunk(self):
        resources, path = self.resources('VFS/775A31D1/ABC.chk', b'aabbcc')
        spans = [Span(path, i, 2, hashlib.md5(body).digest(), None)
                 for i, body in [(0, b'aa'), (2, b'bb'), (4, b'cc')]]
        old_path = self.work / 'old.bin'
        old_path.write_bytes(b'bb')
        old = Span(old_path, 0, 2, spans[1].md5, None)
        self.session.get.side_effect = [response(b'aa', 0, 6), response(b'cc', 4, 6)]
        results = dict(resources.resolve(spans, lambda: iter([old])))
        self.assertEqual([results[s.identity].read_bytes() for s in spans], [b'aa', b'bb', b'cc'])
        self.assertEqual(self.manager.stats['range_bytes'], 4)
        self.assertEqual(resources.counts['baseline_entries'], 1)
        self.assertEqual(old_path.read_bytes(), b'bb')

    def test_truncated_index_location_fails_before_network(self):
        resources, path = self.resources('VFS/775A31D1/ABC.chk', b'short')
        invalid = Span(path, 1, 5, b'x'*16, None)
        with self.assertRaises(ValidationError):
            list(resources.resolve([invalid]))
        self.session.get.assert_not_called()

    def test_new_layout_proves_target_offsets_even_with_cached_plaintext(self):
        from ake_tool.blc import Sample
        from ake_stream.views import _materialize
        body = b'abcd'
        target, path = self.resources('VFS/775A31D1/C.chk', b'x' + body + b'y')
        path.parent.mkdir(parents=True)
        digest = hashlib.md5(body).digest()
        sample = Sample(path, 1, len(body), False, 0, 3, digest)
        span = Span.from_entry(sample)
        target._save(span, io.BytesIO(body), 1)
        self.session.get.side_effect = [response(body, 1, 6)]
        target.probe(sample, self.key, self.token)
        self.assertEqual(self.session.get.call_args.kwargs['headers']['Range'], 'bytes=1-4')
        self.assertEqual(target.counts['layout_samples'], 1)
        target.probe(sample, self.key, self.token, same_index=True)
        self.assertEqual(target.counts['layout_sample_hits'], 1)
        with patch('ake_stream.views.mark_sparse'):
            coverage = _materialize(target, [sample])
        self.assertEqual(path.read_bytes(), b'\x00' + body)
        self.assertEqual(coverage['VFS/775A31D1/C.chk'], [[1, len(body), digest.hex()]])
        self.session.get.assert_called_once()

    def test_invalid_layout_probe_never_falls_back_to_whole_chunk(self):
        from ake_tool.blc import Sample
        target, path = self.resources('VFS/775A31D1/C.chk', b'xabcd')
        sample = Sample(path, 1, 4, False, 0, 3, hashlib.md5(b'abcd').digest())
        self.session.get.side_effect = [response(b'junk', 1, 5)]
        with self.assertRaises(ValidationError):
            target.probe(sample, self.key, self.token)
        self.session.get.assert_called_once()
        self.assertEqual(target.samples, [])
        self.assertFalse(target.path(Span.from_entry(sample)).exists())

    def test_table_job_without_vfs_reuses_output_and_keeps_last_good_receipt(self):
        prefix = 'VFS/42A8FCA6/'
        index = resource(prefix + '42A8FCA6.blc', b'index')
        chunk = resource(prefix + 'ABC.chk', b'headbody')
        client = Mock()
        client.get_latest.return_value = SimpleNamespace(
            seed=SimpleNamespace(game_version='2', seed_version='2.0'),
            hotfix=SimpleNamespace(res_version='12', parts={'main': self.part, 'initial': self.part}))
        client.download_index.return_value = (None, {'files': [vars(index), vars(chunk)]})
        self.session.get.side_effect = [response(b'index'), response(b'body', 4, 8)]

        def table(block, token):
            entry = TableEntry('Data/TableCfg/A.bytes', block.parent / 'ABC.chk', 4, 4,
                               False, 0, hashlib.md5(b'body').digest())
            return 3, [entry]

        with patch('ake_stream.session.HotfixClient', return_value=client), \
                patch.object(StreamDownloader, '_worker_session', side_effect=lambda: nullcontext(self.session)), \
                patch('ake_stream.tables.read_table_index', side_effect=table) as read, \
                patch('ake_tool.unpacker._encode_table', return_value=b'{}') as decode:
            first = run('table', self.work, strict_ranges=True)
            self.assertEqual(first['counts']['range_bytes'], 4)
            client.get_latest.return_value.hotfix.res_version = '13'
            second = run('table', self.work, strict_ranges=True)
            self.assertEqual(second['counts']['vfs_bytes'], 0)
            self.assertEqual((Path(second['output']) / 'A.json').read_bytes(), b'{}')
            decode.assert_called_once()
            read.side_effect = ValidationError('bad index')
            with self.assertRaises(ValidationError):
                run('table', self.work, strict_ranges=True)
        self.assertEqual(json.loads((self.work / 'table.json').read_bytes()), second)
        self.assertFalse(list(self.work.rglob('*.chk')))
        self.assertFalse((self.work / 'vfs-versions.json').exists())
