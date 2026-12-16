"""Offline checks for TableCfg range validation and the publication boundary."""
import io
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

from ake_server.common import identity, read_json
from ake_server.stream import TableRanges, windows
from ake_server.vendor.errors import CancelledError, ValidationError
from ake_server.vendor.models import CancellationToken, HotfixInfo, LatestInfo, ResourcePart, SeedInfo
from ake_server.vendor.tablecfg_parser import TableEntry
from ake_server.vendor.unpacker import PythonTableUnpacker
from ake_server.worker import Worker


class RangesTest(unittest.TestCase):
    def test_merge_preserves_gaps(self):
        entries = [(Mock(offset=start, length=size), None, None)
                   for start, size in [(8, 2), (3, 3), (0, 3), (2, 2)]]
        self.assertEqual(windows(entries), [(0, 6), (8, 10)])

    @patch("ake_server.stream.requests.Session")
    def test_exact_response(self, session):
        reader = TableRanges({}, 5, 1)
        response = session.return_value.__enter__.return_value.get.return_value.__enter__.return_value
        for code, location, encoding, body in [
            (200, "bytes 2-4/8", "identity", b"abc"),
            (206, "bytes 2-4/9", "identity", b"abc"),
            (206, "bytes 2-4/8", "gzip", b"abc"),
            (206, "bytes 2-4/8", "identity", b"ab"),
            (206, "bytes 2-4/8", "identity", b"abcd"),
            (206, "bytes 2-4/8", "identity", b"abc"),
        ]:
            with self.subTest(code=code, location=location, encoding=encoding, body=body):
                response.status_code = code
                response.headers = {"Content-Range": location, "Content-Encoding": encoding}
                response.iter_content.return_value = [body]
                output = io.BytesIO()
                args = ({"size": 8, "url": "fixture"}, [(2, 5)], output, CancellationToken())
                if (code, location, encoding, body) == (206, "bytes 2-4/8", "identity", b"abc"):
                    reader._download(*args)
                    self.assertEqual(output.getvalue()[2:], b"abc")
                else:
                    with self.assertRaises(ValidationError):
                        reader._download(*args)

    def test_bad_plaintext_cannot_populate_cache(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            entry = TableEntry("A", root / "A.chk", 1, 2, False, 0, b"x" * 16)
            reader = TableRanges({"A.chk": {"size": 4}}, 5, 1)
            reader._download = lambda chunk, ranges, output, token: output.write(b"x{}")
            cache = Mock()
            cache.get.return_value = None
            with self.assertRaisesRegex(ValidationError, "MD5"):
                PythonTableUnpacker._export([(entry, Path("A.json"))], root, 3, CancellationToken(),
                                            Mock(), b"scope", cache, reader)
            cache.put.assert_not_called()
            self.assertEqual(list(root.iterdir()), [])


class PublicationTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.storage = Mock()
        self.storage.manifest.return_value = ({"versions": []}, "tag")
        self.storage.compare.return_value = ["A.json"]
        self.storage.publish.return_value = {}
        self.storage.commit.return_value = {"latest": "1.2.3@2"}
        self.latest = LatestInfo(SeedInfo("1.2", "1.2.3", "fixture", ""),
                                 HotfixInfo("", "2", {n: ResourcePart(n, "", "2")
                                                       for n in ("main", "initial")}))
        self.job = self.root / "jobs" / identity(self.latest)
        self.job.mkdir(parents=True)
        self.completed = self.root / "completed.json"

    def worker(self, **settings):
        with patch("ake_server.worker.Storage", return_value=self.storage):
            worker = Worker(dict(work_dir=str(self.root), interval=10, request_timeout=5,
                                 bucket="akedatabase", upload_enabled=True, minimum_free_bytes=0, **settings))
        worker.client.get_latest = Mock(return_value=self.latest)
        worker._indexes = Mock(return_value={})
        worker._stream = Mock(return_value=(self.job, self.job, {"files": [{}], "download_mode": "stream"}))
        worker._prepare_vfs = Mock(return_value={"patch_bytes": 1, "full_bytes": 0})
        return worker

    def test_vfs_by_default(self):
        for automatic, settings in [(True, {}), (False, {}), (True, {"stream_download_enabled": False})]:
            with self.subTest(automatic=automatic, settings=settings):
                worker = self.worker(**settings)
                worker._extract = Mock(return_value=(self.job, self.job, {"files": [{}], "download_mode": "vfs"}))
                worker._cycle(automatic=automatic, publish=True)
                worker._stream.assert_not_called()
                worker._prepare_vfs.assert_called_once_with(self.latest, {}, self.job / "source")
                worker._extract.assert_called_once_with(self.latest, self.job, self.job / "source", "vfs")
                self.assertFalse(read_json(self.completed)["vfs_pending"])
                self.completed.unlink()

    def test_cancel_does_not_fallback(self):
        worker = self.worker(stream_download_enabled=True)
        worker._stream.side_effect = CancelledError()
        with self.assertRaises(CancelledError):
            worker._cycle(automatic=True, publish=True)
        worker._prepare_vfs.assert_not_called()
        self.storage.publish.assert_not_called()

    def test_commit_failure_preserves_baseline(self):
        worker = self.worker(stream_download_enabled=True)
        self.storage.commit.side_effect = OSError()
        with self.assertRaises(OSError):
            worker._cycle(automatic=True, publish=True)
        worker._prepare_vfs.assert_not_called()
        self.assertFalse(self.completed.exists())
        self.assertTrue((self.job / "pending.json").exists())

    def test_restart_only_retries_backup(self):
        worker = self.worker(stream_download_enabled=True)
        worker._prepare_vfs.side_effect = OSError()
        worker._cycle(automatic=True, publish=True)
        self.assertTrue(read_json(self.completed)["vfs_pending"])
        worker._cycle(automatic=True, publish=True)
        worker._prepare_vfs.assert_called_once()
        restarted = self.worker()
        restarted._cycle(automatic=True, publish=True)
        restarted._cycle(automatic=True, publish=True)
        restarted._stream.assert_not_called()
        restarted._prepare_vfs.assert_called_once()
        self.storage.publish.assert_called_once()
        self.storage.commit.assert_called_once()
        self.assertFalse(read_json(self.completed)["vfs_pending"])
