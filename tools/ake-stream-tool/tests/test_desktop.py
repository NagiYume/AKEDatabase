"""Exercise the desktop queue and real Qt controls without network or production output."""
from dataclasses import replace
from io import StringIO
import json
import os
from pathlib import Path
import tempfile
from threading import Event
import time
import unittest
from unittest.mock import Mock, patch

os.environ['QT_QPA_PLATFORM'] = 'offscreen'
from PyQt6.QtWidgets import QApplication, QMessageBox, QPushButton

from ake_stream import history, publication
from ake_stream.tables import table_signature
from ake_tool.release import ReleaseManager
from ake_tool.config import load_config, save_config
from ake_tool.image_config_cloud import ImageConfigResolution
from ake_tool.image_paths import ImageParsingConfig
from ake_tool.tool_cloud import document
from ake_stream.__main__ import main
from ake_stream.desktop_tasks import Options, PROFILES, Worker, completed, query_version
from ake_stream.gui import MainWindow
from ake_tool.errors import ValidationError
from ake_tool.models import CancellationToken, LatestInfo, HotfixInfo, ResourcePart, SeedInfo, ProgressEvent
from ake_tool.vfs_update import identity, _atomic_json


def version(number='1'):
    parts = {name: ResourcePart(name, '', 'part-' + number) for name in ('main', 'initial')}
    return LatestInfo(SeedInfo('1.0', '1.0.1', 'abc', ''), HotfixInfo('https://example.invalid/?version=1.0.1', number, parts))


class DesktopTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.app = QApplication.instance() or QApplication([])

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve()
        self.work = self.root / 'ake-stream'
        self.config = self.root / 'config.local.json'
        self.config.write_text(json.dumps({'image_work_dir': str(self.root), 'enable_r2': True, 'image_read_cloud_config': False, 'public_dir': str(self.root / 'public'),
                                           'rclone_path': str(self.root / 'rclone.exe')}))
        self.index = 0
        self.latest = version()
        guard = patch('requests.sessions.Session.request', side_effect=AssertionError('unexpected network'))
        self.http = guard.start()
        self.addCleanup(guard.stop)

    def record(self, profile, partial=False, export=True, pattern=None, latest=None, pin=False):
        self.index += 1
        kind = 'image' if profile == 'image_full' else profile
        generation = 'a' * 24
        name = f'{kind}-{generation}-{self.index:012x}'
        root = self.work / ('exports' if export else 'inputs') / name
        dest = root / 'VFS' if not export else root / 'TableCfg' if kind == 'table' else root
        dest.mkdir(parents=True)
        (dest / 'sample').write_bytes(b'data')
        receipt = self.work / 'history' / (name + '.json')
        data = dict(profile=profile, mode='export' if export else 'prepare', kind=kind, seconds=0.25,
                    version=identity(latest or self.latest), partial=partial, counts={'written': 1},
                    filter_id=history.filter_id(pattern), generation=generation, output=str(dest))
        if profile == 'table':
            (dest / 'sample').unlink()
            for name in ('ItemTable', 'CharacterTable', 'EnemyTable'):
                (dest / (name + '.json')).write_bytes(b'{}')
            data['counts'] = {'written': 3, 'tables': 3}
            data['table_signature'] = table_signature(publication.inventory(dest, CancellationToken()))
        _atomic_json(receipt, data)
        os.utime(receipt, (self.index + 1700000000,) * 2)
        if pin:
            _atomic_json(self.work / (kind + '.json'), data)
        return data

    def fake_run(self, kind, work, **kw):
        self.assertEqual(work, self.work)
        kw['progress'](ProgressEvent('stream', 'test progress', 1, 2))
        return self.record(kw['profile'], export=kw['export'], pattern=kw['pattern'], latest=kw['latest'])

    def wait_for(self, predicate):
        end = time.monotonic() + 4
        while not predicate() and time.monotonic() < end:
            self.app.processEvents()
            time.sleep(0.005)
        self.assertTrue(predicate())

    def window(self):
        win = MainWindow(self.config)
        win.show()
        self.app.processEvents()

        def shutdown():
            win.close()
            self.wait_for(lambda: win.worker is None and win.cloud_thread is None)
            self.app.processEvents()
        self.addCleanup(shutdown)
        return win

    def test_entry_tabs_and_filter_persistence(self):
        with patch('sys.argv', ['ake_stream', 'gui']), patch('ake_stream.gui.run_gui', return_value=0) as launch:
            self.assertEqual(main(), 0)
            launch.assert_called_once()
        win = self.window()
        self.assertEqual(win.tabs.count(), 6)
        for i in range(win.tabs.count()):
            win.tabs.setCurrentIndex(i)
            self.app.processEvents()
            self.assertEqual(win.tabs.widget(i).horizontalScrollBar().maximum(), 0)
        self.assertFalse(self.work.exists())
        self.http.assert_not_called()
        panel = win.filters['image_full']
        panel.clear()
        panel.content.setText('[')
        panel.add()
        self.assertFalse(panel.expression())
        panel.table.item(0, 1).setText('assets/demo')
        self.assertIn('assets/demo', panel.expression())
        win.watched['image_full'].setChecked(True)
        win.strict.setChecked(True)
        win.interval.setValue(45)
        self.assertTrue(win.save())
        second = self.window()
        self.assertEqual(second.filters['image_full'].expression(), panel.expression())
        self.assertNotEqual(second.filters['image'].expression(), panel.expression())
        self.assertTrue(second.watched['image_full'].isChecked())
        self.assertTrue(second.strict.isChecked())
        self.assertEqual(second.interval.value(), 45)

    def test_shared_options_and_concurrent_desktop_save(self):
        desktop = load_config(self.config)
        win = self.window()
        win.strict.setChecked(True)
        win.keep.setValue(5)
        win.interval.setValue(9)
        self.assertTrue(win.save())
        desktop.image_parse_workers = 3
        save_config(desktop, self.config)
        cfg = load_config(self.config)
        self.assertEqual(cfg.stream_options['keep'], 5)
        self.assertTrue(cfg.stream_options['strict'])
        self.assertEqual(cfg.watch_interval, 9)
        self.assertEqual(cfg.image_parse_workers, 3)
        conflict = load_config(self.config)
        cfg.watch_interval = 7
        save_config(cfg, self.config)
        conflict.watch_interval = 8
        with self.assertRaises(ValueError):
            save_config(conflict, self.config)
        self.assertEqual(load_config(self.config).watch_interval, 7)
        win._load()
        self.assertEqual(win.interval.value(), 7)

    def test_cli_config_messages_leave_json_output_clean(self):
        cfg = load_config(self.config)
        cfg.image_read_cloud_config = True
        cfg._cloud_status = '已读取云端共享配置'
        resolved = ImageConfigResolution(cfg.image_config('standard'), 'cloud', '云端配置读取成功')
        with patch('sys.argv', ['ake_stream', 'image']), patch('sys.stderr', new_callable=StringIO) as console, \
                patch('sys.stdout', new_callable=StringIO) as output, \
                patch('ake_stream.__main__.load_runtime_config', return_value=cfg), \
                patch('ake_tool.image_config_cloud.CloudImageConfigLoader.load', return_value={'standard': resolved}), \
                patch('ake_stream.session.run', return_value={'partial': False}):
            self.assertEqual(main(), 0)
            self.assertEqual(json.loads(output.getvalue()), {'partial': False})
            self.assertIn('正在读取云端共享配置', console.getvalue())
            self.assertIn('已读取云端共享配置', console.getvalue())
            self.assertIn('正在读取云端图片配置', console.getvalue())
            self.assertIn('标准图片配置读取完成', console.getvalue())

    def test_startup_logs_shared_settings_before_response_and_after_fallback(self):
        ready = Event()
        cfg = load_config(self.config)
        doc = document(cfg)
        doc['settings']['watch_interval'] = 42

        def delayed_read(*args, **kwargs):
            ready.wait(3)
            return json.dumps(doc).encode()

        with patch('ake_stream.gui.CONFIG_FILE', self.config), patch('sys.stderr', new_callable=StringIO) as console, \
                patch('ake_tool.tool_cloud.read_public_bytes', side_effect=delayed_read) as read:
            win = self.window()
            try:
                self.assertIn('正在读取云端共享配置', console.getvalue())
                self.assertIn('正在读取云端共享配置', win.monitors['manual'].log.toPlainText())
                self.assertFalse(win.all_button.isEnabled())
            finally:
                ready.set()
            self.wait_for(lambda: win.cloud_thread is None)
            self.assertEqual(win.interval.value(), 42)
            self.assertIn('已读取云端共享配置', console.getvalue())
            self.assertIn('已读取云端共享配置', win.monitors['manual'].log.toPlainText())
            self.assertTrue(win.all_button.isEnabled())
            read.side_effect = OSError('offline')
            win._load()
            self.wait_for(lambda: win.cloud_thread is None)
            self.assertIn('使用本地缓存', console.getvalue())
            self.assertIn('使用本地缓存', win.monitors['manual'].log.toPlainText())
            self.assertEqual(win.interval.value(), cfg.watch_interval)

    def test_cloud_profiles_preserve_fallback_and_sync_separately(self):
        cfg = load_config(self.config)
        cfg.image_read_cloud_config = True
        save_config(cfg, self.config)
        custom = ImageParsingConfig('test-cloud', (('include', 'test-cloud'),))
        data = {'standard': ImageConfigResolution(custom, 'cloud', '云端'),
                'full': ImageConfigResolution(cfg.image_config('full'), 'local_profile_missing', '本地')}
        with patch('ake_tool.image_config_cloud.CloudImageConfigLoader.load', return_value=data) as loader, \
                patch('ake_stream.gui.CONFIG_FILE', self.config), patch('sys.stderr', new_callable=StringIO) as console, \
                patch('ake_tool.tool_cloud.read_public_bytes', return_value=json.dumps(document(cfg)).encode()):
            win = self.window()
            self.wait_for(lambda: win.cloud_thread is None)
            loader.assert_called_once()
            for text in (console.getvalue(), win.monitors['manual'].log.toPlainText()):
                self.assertLess(text.index('已读取云端共享配置'), text.index('正在读取云端图片配置'))
                self.assertIn('1/2 份来自云端，其余使用本地配置', text)
            self.assertEqual(win._profile('image').digest(), custom.digest())
            self.assertEqual(win._profile('image_full').digest(), cfg.image_config('full').digest())
            self.assertNotEqual(load_config(self.config).image_config('standard').digest(), custom.digest())
            with patch.object(QMessageBox, 'question', return_value=QMessageBox.StandardButton.Yes), \
                    patch.object(ReleaseManager, 'sync_image_parsing_config') as sync:
                win._cloud('image')
                self.wait_for(lambda: win.cloud_thread is None)
                sync.assert_called_once_with('standard', custom)
            self.assertEqual(load_config(self.config).image_config('standard').digest(), custom.digest())

    def test_manual_table_only_and_sparse_input_buttons(self):
        win = self.window()
        self.assertEqual(list(win.steps), ['check', 'export', 'publish', 'upload'])
        with patch('ake_stream.desktop_tasks.query_version', return_value=self.latest) as check, \
                patch('ake_stream.session.run', side_effect=self.fake_run) as run, \
                patch.object(QMessageBox, 'question') as confirm, \
                patch.object(ReleaseManager, 'upload_table_cfg', return_value={'r2_published_latest': True}) as upload:
            win.all_button.click()
            self.assertFalse(win.watch_start.isEnabled())
            self.wait_for(lambda: win.worker is None)
            self.assertEqual(run.call_count, 1)
            self.assertEqual(run.call_args.args[0], 'table')
            self.assertIs(run.call_args.kwargs['latest'], self.latest)
            check.assert_called_once()
            self.assertEqual(win.table.rowCount(), 1)
            self.assertIn('test progress', win.monitors['manual'].log.toPlainText())
            self.assertIn('完成 1/1', win.monitors['manual'].status.text())
            confirm.assert_not_called()
            self.assertIn('TableCfg 全量 3 张', win.monitors['manual'].log.toPlainText())
            self.assertIn('全量上传', win.monitors['manual'].log.toPlainText())
            upload.assert_called_once()
            self.assertTrue(upload.call_args.kwargs['publish_latest'])
            self.assertEqual(len(upload.call_args.kwargs['expected_files']), 3)
            self.assertEqual(len(list((self.root / 'public/TableCfg').glob('*.json'))), 3)
            self.assertTrue(all(c.text() == '已完成' for c in win.cards.values()))
            page = win.tabs.widget(win.pages['image_full'])
            next(b for b in page.findChildren(QPushButton) if b.text() == '仅准备输入').click()
            self.wait_for(lambda: win.worker is None)
            self.assertFalse(run.call_args.kwargs['export'])
            self.assertEqual(run.call_args.kwargs['pattern'], win.filters['image_full'].expression())
            self.assertEqual(win.table.rowCount(), 2)

    def test_single_steps_refuse_wrong_version_and_changed_files(self):
        win = self.window()
        with patch('ake_stream.desktop_tasks.query_version', side_effect=lambda manual, *args: self.latest), \
                patch.object(ReleaseManager, 'upload_table_cfg') as upload:
            job = self.record('table')
            self.latest = version('2')
            win.run_table(['publish'])
            self.wait_for(lambda: win.worker is None)
            self.assertFalse((self.root / 'public').exists())
            self.latest = version()
            win.run_table(['publish'])
            self.wait_for(lambda: win.worker is None)
            public = self.root / 'public/TableCfg/ItemTable.json'
            self.assertTrue(public.exists())
            public.write_bytes(b'[]')
            win.run_table(['upload'])
            self.wait_for(lambda: win.worker is None)
            upload.assert_not_called()
            (Path(job['output']) / 'ItemTable.json').write_bytes(b'[]')
            win.run_table(['publish'])
            self.wait_for(lambda: win.worker is None)
            self.assertIn('不完整', win.monitors['manual'].log.toPlainText())

    def test_historical_latest_opt_in_without_confirmation(self):
        win = self.window()
        self.record('table')
        win.manual.setChecked(True)
        win.seed.setText('1.0.1')
        win.rand.setText('abc')
        with patch('ake_stream.desktop_tasks.query_version', return_value=self.latest) as check, \
                patch.object(QMessageBox, 'question') as answer, \
                patch.object(ReleaseManager, 'upload_table_cfg', return_value={'r2_published_latest': True}) as upload:
            win.run_table(['publish', 'upload'])
            self.wait_for(lambda: win.worker is None)
            self.assertEqual(check.call_args.args[0], ('1.0.1', 'abc'))
            self.assertTrue((self.root / 'public/TableCfg').is_dir())
            upload.assert_called_once()
            self.assertFalse(upload.call_args.kwargs['publish_latest'])
            win.promote.setChecked(True)
            win.run_table(['upload'])
            self.wait_for(lambda: win.worker is None)
            self.assertTrue(upload.call_args.kwargs['publish_latest'])
            answer.assert_not_called()

    def test_watcher_retries_upload_without_extract_or_republish(self):
        win = self.window()
        win.catch_up.setChecked(True)
        opts = win._options(['table'], 'watch', tuple(publication.STEPS))
        worker = Worker(opts, 'watch', ['table'])
        with patch('ake_stream.desktop_tasks.query_version', return_value=self.latest), \
                patch('ake_stream.session.run', side_effect=self.fake_run) as extract, \
                patch.object(ReleaseManager, 'upload_table_cfg',
                             side_effect=[OSError('offline'), {'r2_published_latest': True}]) as upload:
            self.assertIn('未完成', worker.cycle())
            self.assertTrue(publication.finished(opts.release, identity(self.latest), False))
            self.assertFalse(publication.finished(opts.release, identity(self.latest), True))
            with patch('ake_tool.pipeline.Pipeline.publish_table_cfg', side_effect=AssertionError('duplicate')):
                self.assertIn('完成 1/1', worker.cycle())
                self.assertIn('已是当前版本', worker.cycle())
            self.assertEqual(upload.call_count, 2)
            extract.assert_called_once()
            self.assertTrue(publication.finished(opts.release, identity(self.latest), True))

    def test_r2_repair_and_conflict_before_manifest(self):
        win = self.window()
        self.record('table')
        cfg = win._options(['table'], 'watch', tuple(publication.STEPS)).release
        cfg.rclone.touch()
        version_id = '1.0.1@part-1'
        prefix = 'public/1.0.1/part-1/TableCfg'
        manifest = {'latest': version_id, 'versions': [{'id': version_id, 'tableCfgPath': prefix}]}
        local = {'a.json': {'md5': 'a' * 32, 'size': 5, 'version': version_id},
                 'b.json': {'md5': 'b' * 32, 'size': 6, 'version': version_id}}
        partial = {'files': {'a.json': local['a.json']}, 'root': prefix}
        manager = ReleaseManager(cfg, CancellationToken(), lambda event: None)
        self.addCleanup(manager.client.session.close)
        manager._metadata = Mock()
        manager._metadata.read.return_value = manifest, 'etag'
        manager._metadata.table_record.side_effect = [partial, {'files': local, 'root': prefix}]
        source = history.scan(self.work)[0].output
        manager.config = replace(cfg, public_dir=str(source.parent))
        with patch.object(manager, '_capture_rclone', return_value='a.json'), \
                patch.object(manager, '_stream_rclone') as copy, \
                patch.object(manager, '_commit_table_cfg_index') as commit, \
                patch.object(manager, '_upload_remote_manifest') as write, \
                patch.object(manager, '_read_remote_manifest', return_value=manifest):
            report = manager.upload_table_cfg(self.latest, expected_files=local)
            self.assertTrue(report['r2_published_latest'])
            self.assertEqual(copy.call_args.args[0][:3], ['copy', str(source), cfg.r2_remote + ':' + cfg.r2_bucket + '/' + prefix])
            self.assertIn('--immutable', copy.call_args.args[0])
            commit.assert_called_once_with(version_id, {'files': local, 'root': prefix})
            write.assert_called_once()
            manager._metadata.table_record.side_effect = [{'files': {'a.json': local['b.json']}}]
            with self.assertRaisesRegex(ValidationError, '冲突'):
                manager.upload_table_cfg(self.latest, expected_files=local)
            copy.assert_called_once()
            commit.assert_called_once()
            write.assert_called_once()

    def test_manual_seed_is_windows_file_source(self):
        with patch('ake_tool.hotfix_api.HotfixClient.get_hotfix_info', return_value=self.latest.hotfix):
            target = query_version(('1.0.1', 'abc'))
        self.assertTrue(target.seed.package_path.endswith('/1.0/update/1/1/Windows/1.0.1_abc/files'))

    def test_watch_baseline_retry_only_failed_or_partial(self):
        worker = Worker(Options(self.work, manual=('1.0.1', 'abc')), 'watch', ['table', 'image', 'image_full'])
        calls = []

        def job(kind, work, **kw):
            kind = kw['profile']
            calls.append(kind)
            if kind == 'image' and calls.count(kind) == 1:
                kw['token'].cancel()
                raise ValueError('failure')
            return self.record(kind, partial=kind == 'image_full' and calls.count(kind) == 1, latest=kw['latest'])

        with patch('ake_stream.desktop_tasks.query_version', side_effect=lambda manual, *args: self.latest) as check, \
                patch('ake_stream.session.run', side_effect=job):
            worker.cycle()
            worker.cycle()
            self.assertFalse(calls)
            self.latest = version('2')
            self.assertIn('未完成', worker.cycle())
            self.assertEqual(calls, ['table', 'image', 'image_full'])
            worker.cycle()
            worker.cycle()
            self.assertEqual(calls, ['table', 'image', 'image_full', 'image', 'image_full'])
            self.assertTrue(all(c.args == (None,) for c in check.call_args_list))

    def test_profile_pattern_and_missing_output_do_not_satisfy_watch(self):
        first = self.record('image_full', pattern='a')
        self.record('image', export=False, pattern='a')
        opts = Options(self.work, patterns={'image_full': 'a', 'image': 'a'}, catch_up=True)
        self.assertEqual(completed(opts, identity(self.latest)), {'image_full'})
        self.assertFalse(completed(replace(opts, patterns={'image_full': 'b'}), identity(self.latest)))
        Path(first['output']).rename(self.root / 'moved')
        self.assertFalse(completed(opts, identity(self.latest)))

    def test_stop_watch_and_close_during_work(self):
        win = self.window()
        win.catch_up.setChecked(False)
        with patch('ake_stream.desktop_tasks.query_version', return_value=self.latest):
            win.watch_start.click()
            self.wait_for(lambda: '已记录当前版本' in win.monitors['watch'].status.text())
            win.watch_stop.click()
            self.wait_for(lambda: win.worker is None)
            self.assertTrue(win.selected_button.isEnabled())

            def blocking(kind, work, **kw):
                for _ in range(200):
                    time.sleep(0.005)
                    kw['token'].raise_if_cancelled()
                raise AssertionError('cancel signal did not arrive')

            with patch('ake_stream.session.run', side_effect=blocking):
                win.selected_button.click()
                self.wait_for(lambda: win.active == 'table')
                win.close()
                self.wait_for(lambda: win.worker is None and not win.isVisible())
                self.assertIn('已取消', win.monitors['manual'].status.text())

    def test_retention_is_scoped_pinned_and_rechecked(self):
        protected = self.record('table', pin=True)
        old = self.record('table')
        newest = self.record('table')
        full = self.record('image_full')
        self.record('image')
        self.record('image_full', partial=True)
        self.record('image_full', export=False)
        cache = self.work / 'objects'
        cache.mkdir()
        unknown = self.work / 'exports' / 'manual-files'
        unknown.mkdir()
        allowed = history.expired(history.scan(self.work), 1)
        self.assertEqual(allowed, {Path(old['output']).parent})
        self.record('table')
        self.assertEqual(history.prune(self.work, 1, CancellationToken(), lambda msg: None, allowed), 1)
        self.assertFalse(Path(old['output']).exists())
        for item in (protected, newest, full):
            self.assertTrue(Path(item['output']).exists())
        self.assertTrue(cache.exists() and unknown.exists())
        (self.work / 'table.json').write_bytes(b'broken')
        with self.assertRaises(ValidationError):
            history.prune(self.work, 1, CancellationToken(), lambda msg: None)

    def test_manual_clean_uses_preview_and_keeps_input(self):
        old = self.record('image')
        recent = self.record('image')
        prepared = self.record('image', export=False)
        win = self.window()
        win.keep.setValue(1)
        with patch.object(QMessageBox, 'exec', return_value=QMessageBox.StandardButton.Yes):
            win.clean_button.click()
            self.wait_for(lambda: win.worker is None)
        self.assertFalse(Path(old['output']).exists())
        self.assertTrue(Path(recent['output']).exists())
        self.assertTrue(Path(prepared['output']).exists())
        self.assertEqual(win.table.rowCount(), 2)
        self.assertFalse(win.clean_button.isEnabled())

    def test_cannot_clean_linked_or_foreign_workspace(self):
        self.record('table')
        self.record('table')
        with self.assertRaises(ValidationError):
            history.scan(self.root)
        with patch('ake_stream.history.is_directory_link', side_effect=lambda p: p.name == 'exports'):
            with self.assertRaises(ValidationError):
                history.prune(self.work, 1, CancellationToken(), self.fail)
        self.assertEqual(len(history.scan(self.work)), 2)

    def test_preview_decline_and_auto_clean(self):
        old = self.record('table')
        self.record('table')
        win = self.window()
        win.keep.setValue(1)
        with patch.object(QMessageBox, 'exec', return_value=QMessageBox.StandardButton.No):
            win.clean_button.click()
        self.assertTrue(Path(old['output']).exists())
        win.auto_clean.setChecked(True)
        win.steps['upload'].setChecked(False)
        win.steps['publish'].setChecked(False)
        with patch('ake_stream.desktop_tasks.query_version', return_value=self.latest), \
                patch('ake_stream.session.run', side_effect=self.fake_run):
            win.selected_button.click()
            self.wait_for(lambda: win.worker is None)
        self.assertFalse(Path(old['output']).exists())
        self.assertEqual(len(history.scan(self.work)), 1)
