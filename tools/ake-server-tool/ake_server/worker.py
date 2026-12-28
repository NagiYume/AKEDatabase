from __future__ import annotations

import json
import os
import sys
import shutil
import subprocess
import tempfile
import threading
import time
from pathlib import Path

from .common import atomic_json, identity, now, read_json, version
from .storage import Storage
from .tablecfg_extract import parser_digest
from .vendor.downloader import DownloadManager, entries_for_blocks
from .vendor.errors import CancelledError
from .vendor.hotfix_api import HotfixClient
from .vendor.models import CancellationToken
from .vendor.tablecfg_parser import TABLE_BLOCK
from .vendor.vfs_update import VfsUpdater
from .vendor.file_copy import copy_file_contents


def latest_publication_time(manifest):
    return next((entry.get("publishedAt") for entry in manifest["versions"]
                 if entry.get("id") == manifest.get("latest")), None)


class Worker:
    def __init__(self, config):
        self.config = config
        self.root = Path(config["work_dir"])
        self.root.mkdir(parents=True, exist_ok=True)
        self.stop = threading.Event()
        self.token = CancellationToken()
        self.mutex = threading.Lock()
        self.control = threading.Condition()
        self.settings_file = self.root / "watch-settings.json"
        settings = read_json(self.settings_file, {"enabled": True, "interval": config["interval"]})
        if (not isinstance(settings, dict) or type(settings.get("enabled")) is not bool
                or type(settings.get("interval")) is not int or not 1 <= settings["interval"] <= 86400):
            raise ValueError("Invalid saved watch settings")
        self.enabled = settings["enabled"]
        self.config["interval"] = settings["interval"]
        for name in ("upload_concurrency", "download_concurrency"):
            concurrency = settings.get(name, config.get(name, 32))
            if type(concurrency) is not int or not 1 <= concurrency <= 64:
                raise ValueError(f"Invalid saved {name}")
            self.config[name] = concurrency
        self.active = False
        self.force_reconcile = True
        self.backup_retry_at = 0.0
        self.progress_file = Path(config["progress_file"]) if config.get("progress_file") else None
        self.progress_written = 0.0
        self.status = {"started_at": now(), "stage": "starting", "interval_seconds": config["interval"],
                       "upload_enabled": config["upload_enabled"], "events": [], "healthy": True,
                       "official_version": None, "remote_latest": None, "last_check_at": None,
                       "last_success_at": None, "table_count": None, "remote_missing_files": None, "error": None}
        self.client = HotfixClient(timeout=config["request_timeout"])
        self.storage = Storage(config, self.emit)
        self.parser_digest = parser_digest()
        self.stream_enabled = config.get("stream_download_enabled") is True

    def emit(self, stage, message, **extra):
        with self.mutex:
            changed_stage = stage != self.status.get("stage")
            if changed_stage:
                for key in ("current", "total", "progress_unit", "file_name", "file_index", "file_total",
                            "file_bytes", "file_size", "bytes_current", "bytes_total", "active_files"):
                    self.status.pop(key, None)
            previous = self.status.get("message")
            self.status.update(stage=stage, message=message, updated_at=now(), **extra)
            if message != previous:
                self.status["events"].append({"at": now(), "stage": stage, "message": message})
                self.status["events"] = self.status["events"][-80:]
                print(json.dumps({"at": now(), "stage": stage, "message": message}, ensure_ascii=False), flush=True)
            if self.progress_file and (changed_stage or message != previous or time.monotonic() - self.progress_written >= 0.5):
                payload = {**self.status, "task_mode": "replay", "task_id": self.root.name,
                           "task_status": self.status.get("task_status", "running"), "process_id": os.getpid(),
                           "process_start": Path('/proc/self/stat').read_text().rsplit(')', 1)[1].split()[19]}
                atomic_json(self.progress_file, payload)
                self.progress_written = time.monotonic()

    def replay_status(self):
        if self.progress_file:
            return None
        try:
            value = read_json(self.root / "replay-status.json")
        except (OSError, ValueError):
            return {"task_mode": "replay", "task_status": "error", "message": "无法读取模拟状态 / Replay status unavailable"}
        if not isinstance(value, dict):
            return None
        if value.get("task_status") == "running":
            try:
                stat = Path(f"/proc/{int(value['process_id'])}/stat").read_text().rsplit(')', 1)[1].split()
                alive = stat[0] != "Z" and stat[19] == value.get("process_start")
            except (OSError, ValueError, KeyError):
                alive = False
            if not alive:
                value.update(task_status="interrupted", stage="interrupted", message="模拟进程已结束，未报告完成 / Replay interrupted")
        return value

    def home_status(self):
        # Only the automatic worker is relevant here. Do not read replay or host metrics.
        with self.control:
            enabled = self.enabled and self.config["upload_enabled"]
        with self.mutex:
            state = self.status
            if not enabled:
                status = "stopped"
            elif not state["healthy"]:
                status = "error"
            elif (state["stage"] in {"download", "unpack", "reconcile", "upload", "verify_upload", "commit"}
                  and state.get("vfs_backup") != "running"):
                status = "updating"
            else:
                status = "healthy"
            return {"status": status, "version": state["remote_latest"],
                    "published_at": state.get("remote_published_at")}

    def snapshot(self):
        with self.mutex:
            result = json.loads(json.dumps(self.status))
        with self.control:
            result["watch_enabled"] = self.enabled
            result["watch_state"] = "running" if self.enabled else ("stopping" if self.active else "stopped")
            result["interval_seconds"] = self.config["interval"]
            result["configured_upload_concurrency"] = self.config["upload_concurrency"]
            result["configured_download_concurrency"] = self.config["download_concurrency"]
            if not self.enabled:
                result["stage"] = result["watch_state"]
                result["message"] = "Stopping automatic watch" if self.active else "Automatic watch stopped"
        result["server_time"] = now()
        result["task_mode"] = "replay" if self.progress_file else "automatic"
        external = self.replay_status()
        if external and (not result["watch_enabled"] or external.get("task_status") == "running"):
            for key in ("current", "total", "progress_unit", "file_name", "file_index", "file_total",
                        "file_bytes", "file_size", "bytes_current", "bytes_total", "active_files"):
                result.pop(key, None)
            for key in ("stage", "message", "events", "current", "total", "progress_unit", "file_name",
                        "file_index", "file_total", "file_bytes", "file_size", "bytes_current", "bytes_total",
                        "upload_concurrency", "download_concurrency", "active_files",
                        "task_mode", "task_id", "task_status", "updated_at", "error", "official_version",
                        "healthy", "table_count", "last_success_at", "download_bytes", "download_seconds", "extraction_seconds",
                        "parser_seconds", "table_cache_hits", "upload_bytes", "uploaded_files", "upload_seconds",
                        "copied_files", "copied_bytes", "copy_fallbacks"):
                if key in external:
                    result[key] = external[key]
        result["disk_free_bytes"] = shutil.disk_usage(self.root).free
        for name in ("memory.current", "memory.peak", "memory.max"):
            try:
                group = Path("/proc/self/cgroup").read_text().split("0::", 1)[1].strip()
                value = (Path("/sys/fs/cgroup") / group.lstrip("/") / name).read_text().strip()
                result[name.replace(".", "_")] = int(value) if value.isdigit() else value
            except (OSError, IndexError):
                pass
        return result

    def cancel(self):
        self.stop.set()
        self.token.cancel()
        with self.control:
            self.control.notify_all()

    def update_watch(self, action, interval=None, concurrency=None, download_concurrency=None):
        with self.control:
            if self.stop.is_set():
                raise ValueError("Service is shutting down")
            enabled = self.enabled
            next_interval = self.config["interval"]
            next_concurrency = self.config["upload_concurrency"]
            next_download = self.config["download_concurrency"]
            if action == "start":
                replay = self.replay_status()
                if replay and replay.get("task_status") == "running":
                    raise ValueError("A replay is running; wait for it to finish")
                if not self.enabled and self.active:
                    raise ValueError("Current operation is stopping; retry when stopped")
                enabled = True
            elif action == "stop":
                enabled = False
            elif action == "interval":
                if type(interval) is not int or not 1 <= interval <= 86400:
                    raise ValueError("Interval must be an integer from 1 to 86400 seconds")
                next_interval = interval
            elif action == "concurrency":
                if type(concurrency) is not int or not 1 <= concurrency <= 64:
                    raise ValueError("Concurrency must be an integer from 1 to 64")
                next_concurrency = concurrency
            elif action == "download_concurrency":
                if type(download_concurrency) is not int or not 1 <= download_concurrency <= 64:
                    raise ValueError("Download concurrency must be an integer from 1 to 64")
                next_download = download_concurrency
            else:
                raise ValueError("Unknown watch action")
            atomic_json(self.settings_file, {"enabled": enabled, "interval": next_interval,
                                             "upload_concurrency": next_concurrency,
                                             "download_concurrency": next_download})
            if enabled and not self.enabled:
                self.force_reconcile = True
            self.enabled = enabled
            self.config["interval"] = next_interval
            self.config["upload_concurrency"] = next_concurrency
            self.config["download_concurrency"] = next_download
            self.storage.upload_concurrency = next_concurrency
            if not enabled:
                self.token.cancel()
            self.control.notify_all()
        return self.snapshot()

    def progress(self, event):
        self.emit(event.stage, event.message, current=event.current, total=event.total)

    def prepare(self, latest, *, prefer_stream=False):
        self.token.raise_if_cancelled()
        job = self.root / "jobs" / identity(latest)
        job.mkdir(parents=True, exist_ok=True)
        source = job / "source"
        plan_file = job / "plan.json"
        existing = read_json(plan_file)
        version_id, prefix = version(latest)
        if existing and (existing.get("identity") != identity(latest)
                         or existing.get("version") != version_id
                         or existing.get("prefix") != prefix
                         or existing.get("bucket") != self.config["bucket"]):
            raise ValueError("Saved publication plan identity mismatch")
        if existing and existing.get("parser_sha256") == self.parser_digest:
            table = job / "output" / "data" / "TableCfg"
            if table.is_dir() and not table.is_symlink() and existing.get("files"):
                self.emit("unpack", "Reusing saved TableCfg publication plan",
                          download_mode=existing.get("download_mode", "vfs"),
                          table_count=len(existing["files"]), table_cache_hits=None,
                          parser_seconds=0, extraction_seconds=0)
                return job, table, existing
        if shutil.disk_usage(self.root).free < self.config["minimum_free_bytes"]:
            raise ValueError("Insufficient disk reserve; retaining unfinished jobs")
        self.emit("download", "Preparing TableCfg", download_mode="stream" if prefer_stream else "vfs",
                  range_requests=0, range_bytes=0, download_bytes=0, download_seconds=0,
                  vfs_backup=None, vfs_backup_bytes=None)
        by_name = None
        if prefer_stream:
            try:
                by_name = self._indexes(latest, job)
                return self._stream(latest, job, by_name)
            except CancelledError:
                raise
            except Exception as exc:
                self.token.raise_if_cancelled()
                self.emit("download", f"流式更新失败（{type(exc).__name__}），回退完整 VFS 流程",
                          download_mode="fallback")
        if by_name is None:
            by_name = self._indexes(latest, job)
        self._prepare_vfs(latest, by_name, source)
        return self._extract(latest, job, source, "fallback" if prefer_stream else "vfs")

    def _indexes(self, latest, job):
        self.emit("download", "Downloading main/initial indexes (TableCfg only)")
        by_name = {}
        for part_name in ("main", "initial"):
            self.token.raise_if_cancelled()
            part = latest.hotfix.parts[part_name]
            _, index = self.client.download_index(part, job / "indexes")
            atomic_json(job / "source" / f"index_{part_name}.json",
                        {**index, "version": part.version, "isInitial": part_name == "initial"})
            for entry in entries_for_blocks(index, ["TableCfg"]):
                if not entry.md5 or entry.size <= 0:
                    raise ValueError("Missing TableCfg integrity metadata")
                by_name[entry.name] = (part, entry)
        if not by_name:
            raise ValueError("No TableCfg blocks in official indexes")
        return by_name

    def _manager(self):
        return DownloadManager(timeout=self.config["request_timeout"], retries=3,
                               verify_md5=True, session=self.client.session,
                               concurrency=self.config["download_concurrency"])

    def _stream(self, latest, job, by_name):
        source = job / "stream"
        directory = f"VFS/{TABLE_BLOCK}/"
        part, block = by_name[directory + TABLE_BLOCK + ".blc"]
        manager = self._manager()
        self.emit("download", "正在下载流式 TableCfg 索引")
        started = time.monotonic()
        manager.download_entries(part.path, [block], source, self.token)
        self.emit("download", "TableCfg BLC 已校验", download_bytes=block.size,
                  download_seconds=round(time.monotonic() - started, 3))
        chunks = {}
        for name, (part, entry) in by_name.items():
            if name.startswith(directory) and name.endswith(".chk"):
                remote = (entry.url_path or name).lstrip("/")
                chunks[name.removeprefix(directory)] = {"size": entry.size, "url": f"{part.path}/{remote}"}
        return self._extract(latest, job, source, "stream", {
            "chunks": chunks, "timeout": manager.timeout, "concurrency": manager.concurrency})

    def _prepare_vfs(self, latest, by_name, source=None):
        backup = source is None
        size = sum(entry.size for _, entry in by_name.values())
        if shutil.disk_usage(self.root).free < size * 6 + self.config["minimum_free_bytes"]:
            raise ValueError("Insufficient space for TableCfg staging")
        started = time.monotonic()
        manager = self._manager()
        def download_progress(event):
            detail = event.details
            if not detail:
                self.progress(event)
                return
            self.emit(event.stage, event.message, current=event.current, total=event.total,
                      progress_unit="bytes", bytes_current=event.current, bytes_total=event.total,
                      file_name=detail.get("file_name"), file_index=detail.get("completed_files", 0),
                      file_total=detail.get("file_total", 0), file_bytes=detail.get("file_bytes", 0),
                      file_size=detail.get("file_size", 0), active_files=detail.get("active_files", []),
                      download_concurrency=manager.concurrency)
        updater = VfsUpdater(self.root, self.client, manager, self.token, download_progress)
        entries = [entry for _, entry in by_name.values()]
        entry_parts = {name: part for name, (part, _) in by_name.items()}
        stream_root = self.root / "jobs" / identity(latest) / "stream"
        counts = updater.prepare(latest, entries, entry_parts, ("TableCfg",),
                                 stream_root=stream_root if stream_root.is_dir() else None)
        if not backup:
            for entry in entries:
                copy_file_contents(self.root / entry.name, source / entry.name, self.token)
        self.emit("download", "Persistent VFS prepared", vfs_update_counts=counts)
        if backup:
            return counts
        self.emit("download", "TableCfg download verified", download_bytes=counts["full_bytes"] + counts["patch_bytes"],
                  download_seconds=round(time.monotonic() - started, 3))

    def _extract(self, latest, job, source, mode, stream_config=None):
        output = job / "output"
        if output.exists():
            if output.is_symlink() or job.resolve() not in output.resolve().parents:
                raise ValueError("Unsafe output path")
            shutil.rmtree(output)
        output.mkdir()
        command = [sys.executable, "-u", "-m", "ake_server.tablecfg_extract", str(source), str(output),
                   "--cache-root", str(self.root)]
        if stream_config is not None:
            command.append("--stream")
        self.emit("unpack", "Running Python TableCfg parser under service memory limit",
                  table_cache_hits=None, parser_seconds=None, extraction_seconds=None)
        started = time.monotonic()
        last_progress = started
        completed_tables = 0
        exported_total = None
        files = []
        idle_timeout = self.config.get("extraction_idle_timeout", 180)
        log_path = job / ("stream.log" if stream_config is not None else "parser.log")
        with log_path.open("w", encoding="utf-8") as log, log_path.open(encoding="utf-8", errors="replace") as tail:
            with tempfile.TemporaryFile(dir=job) as config:
                if stream_config is not None:
                    config.write(json.dumps(stream_config).encode())
                    config.seek(0)
                process = subprocess.Popen(command, stdin=config, stdout=log, stderr=log)
            def consume_parser_output():
                nonlocal last_progress, completed_tables, exported_total
                while True:
                    position = tail.tell()
                    line = tail.readline()
                    if not line:
                        break
                    if not line.endswith("\n") and process.poll() is None:
                        tail.seek(position)
                        break
                    clean = line.strip()
                    if not clean:
                        continue
                    try:
                        event = json.loads(clean)
                    except ValueError:
                        if stream_config is None:
                            self.emit("unpack", clean[:500])
                        continue
                    current, total = event.get("current", 0), event.get("total", 0)
                    if "range_requests" in event:
                        last_progress = time.monotonic()
                        stats = {"range_requests": event["range_requests"], "range_bytes": event["range_bytes"]}
                        if "range_seconds" in event:
                            stats.update(download_bytes=self.status["download_bytes"] + event["range_bytes"],
                                         download_seconds=round(self.status["download_seconds"] + event["range_seconds"], 3))
                        self.emit("download", event["message"], **stats)
                        if "cache_hits" not in event:
                            continue
                    if "cache_hits" in event:
                        exported_total = total
                    if event.get("file_name"):
                        files.append({"name": event["file_name"], "size": event["size"],
                                      "md5": event["md5"], "sha256": event["sha256"]})
                    if current > completed_tables:
                        completed_tables = current
                        last_progress = time.monotonic()
                    self.emit("unpack", event["message"][:500], current=current, total=total,
                              progress_unit="files", file_index=current, file_total=total,
                              file_name=event.get("file_name"), table_cache_hits=event.get("cache_hits"))
            try:
                while process.poll() is None:
                    consume_parser_output()
                    self.token.raise_if_cancelled()
                    if time.monotonic() - started > 1800:
                        raise TimeoutError("TableCfg extraction timed out")
                    if time.monotonic() - last_progress > idle_timeout:
                        raise TimeoutError(f"TableCfg extraction made no progress for {idle_timeout} seconds")
                    self.stop.wait(0.25)
                consume_parser_output()
                self.token.raise_if_cancelled()
                if process.returncode:
                    raise RuntimeError(f"Python TableCfg parser exited {process.returncode}; see job {log_path.name}")
            finally:
                if process.poll() is None:
                    process.terminate()
                    try:
                        process.wait(timeout=5)
                    except subprocess.TimeoutExpired:
                        process.kill()
                        process.wait()
        parser_seconds = round(time.monotonic() - started, 3)
        # A truncated progress stream must never become a partial publication plan.
        if not files or len(files) != exported_total:
            raise RuntimeError(f"Incomplete TableCfg export metadata; see job {log_path.name}")
        files.sort(key=lambda item: item["name"])
        table = output / "data" / "TableCfg"
        version_id, prefix = version(latest)
        plan = {"schema_version": 2, "identity": identity(latest), "version": version_id,
                "prefix": prefix, "bucket": self.config["bucket"], "parser_sha256": self.parser_digest,
                "files": files, "delete_paths": [], "created_at": now(), "download_mode": mode}
        atomic_json(job / "plan.json", plan)
        self.emit("unpack", "TableCfg export complete; publication plan saved",
                  parser_seconds=parser_seconds,
                  table_count=len(files), table_bytes=sum(v["size"] for v in files),
                  extraction_seconds=round(time.monotonic() - started, 3))
        return job, table, plan

    def cycle(self, force=False, publish=False, automatic=False):
        import fcntl
        with (self.root / "operation.lock").open("a") as lock:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            return self._cycle(force, publish, automatic)

    def _cycle(self, force=False, publish=False, automatic=False):
        self.token.raise_if_cancelled()
        started = time.monotonic()
        latest = self.client.get_latest()
        self.token.raise_if_cancelled()
        version_id, prefix = version(latest)
        self.emit("check", "Official version checked", official_version=version_id,
                  last_check_at=now(), check_seconds=round(time.monotonic() - started, 3))
        state_file = self.root / "completed.json"
        completed = read_json(state_file, {})  # Fail visibly on corrupt completion state.
        if not isinstance(completed, dict):
            raise ValueError("Invalid completion state")
        job = self.root / "jobs" / identity(latest)
        # A legacy completed record proves publication, not Python compatibility.
        # Preserve it for unchanged automatic versions; explicit validate and
        # replay still build a new plan bound to the Python parser fingerprint.
        legacy_completed = ("parser_sha256" not in completed
                            and isinstance(completed.get("sdk_sha256"), str)
                            and len(completed["sdk_sha256"]) == 64
                            and all(c in "0123456789abcdefABCDEF" for c in completed["sdk_sha256"]))
        if ((automatic or (publish and completed.get("vfs_pending"))) and completed.get("identity") == identity(latest)
                and completed.get("version") == version_id
                and (completed.get("parser_sha256") == self.parser_digest or legacy_completed)
                and not (job / "pending.json").exists()):
            # Starting/resuming reads metadata only; unchanged tables are not rescanned.
            if force:
                try:
                    manifest, _ = self.storage.manifest()
                    entry = next((v for v in manifest["versions"] if v.get("id") == version_id), None)
                    if not entry or entry.get("tableCfgPath") != prefix.rstrip("/"):
                        raise ValueError("Completed version missing or conflicting in remote manifest")
                except Exception:
                    self.force_reconcile = True
                    raise
                table_count = completed.get("table_count")
                if table_count is None:
                    saved_plan = read_json(job / "plan.json", {})
                    if isinstance(saved_plan, dict) and saved_plan.get("identity") == identity(latest):
                        table_count = len(saved_plan.get("files", []))
                self.emit("check", "Version unchanged; reusing completed TableCfg publication",
                          download_mode=completed.get("download_mode", "vfs"),
                          vfs_backup=("pending" if completed.get("vfs_pending") else
                                      "ready" if completed.get("download_mode") == "stream" else None),
                          remote_latest=manifest.get("latest"),
                          remote_published_at=latest_publication_time(manifest),
                          last_success_at=completed.get("completed_at"),
                          table_count=table_count, remote_missing_files=0)
            if publish and completed.get("vfs_pending") and time.monotonic() >= self.backup_retry_at:
                self._backup_vfs(latest, job, completed)
            return
        # A successfully reconciled identity no longer expires on a timer.
        cached = getattr(self, "remote_checked", None)
        if not force and not publish and cached == identity(latest):
            return
        manifest, _ = self.storage.manifest()
        self.token.raise_if_cancelled()
        entry = next((v for v in manifest["versions"] if v.get("id") == version_id), None)
        if entry and entry.get("tableCfgPath") != prefix.rstrip("/"):
            raise ValueError("Remote manifest TableCfg path mismatch")
        changed = completed.get("identity") != identity(latest)
        job, table, plan = self.prepare(latest, prefer_stream=self.stream_enabled and changed and (automatic or publish))
        missing = self.storage.compare(plan)
        self.token.raise_if_cancelled()
        self.emit("reconcile", "Remote TableCfg reconciled", remote_latest=manifest.get("latest"),
                  remote_published_at=latest_publication_time(manifest),
                  remote_missing_files=len(missing), table_count=len(plan["files"]))
        if not publish:
            atomic_json(self.root / "validation-report.json", {"at": now(), "version": version_id,
                "missing_remote_files": len(missing), "manifest_has_version": bool(entry),
                "metrics": self.snapshot(), "plan": str(job / "plan.json")})
            if entry and not missing:
                self.remote_checked = identity(latest)
            return
        if missing or not entry:
            # Recheck official identity immediately before remote mutation/commit.
            if identity(self.client.get_latest()) != identity(latest):
                raise ValueError("Official version changed; restarting reconciliation")
            self.token.raise_if_cancelled()
            atomic_json(job / "pending.json", plan)
            metrics = self.storage.publish(plan, table, self.token, missing=missing, manifest=manifest)
            if identity(self.client.get_latest()) != identity(latest):
                raise ValueError("Official version changed; manifest commit deferred")
        manifest = self.storage.commit(plan, self.token, table_root=table)
        if missing or not entry:
            self.emit("published", "TableCfg published and manifest verified",
                      remote_latest=manifest.get("latest"), remote_published_at=latest_publication_time(manifest),
                      remote_missing_files=0, **metrics)
        self.token.raise_if_cancelled()
        completed = {"identity": identity(latest), "version": version_id,
            "parser_sha256": self.parser_digest, "completed_at": now(), "plan": str(job / "plan.json"),
            "table_count": len(plan["files"]), "download_mode": plan.get("download_mode", "vfs"),
            "vfs_pending": plan.get("download_mode") == "stream"}
        atomic_json(state_file, completed)
        (job / "pending.json").unlink(missing_ok=True)
        self.remote_checked = identity(latest)
        self.emit("idle", "TableCfg is current", last_success_at=now(), healthy=True, error=None)
        if completed["vfs_pending"]:
            self._backup_vfs(latest, job, completed)
        self.cleanup(job)

    def _backup_vfs(self, latest, job, completed):
        # Publication is durable. A retry must never re-enter upload or commit.
        self.token.raise_if_cancelled()
        self.emit("download", "TableCfg 已发布，正在更新备用 VFS", vfs_backup="running",
                  download_mode="stream")
        try:
            counts = self._prepare_vfs(latest, self._indexes(latest, job))
            atomic_json(self.root / "completed.json", {**completed, "vfs_pending": False})
        except CancelledError:
            raise
        except Exception as exc:
            self.token.raise_if_cancelled()
            self.backup_retry_at = time.monotonic() + 60
            self.emit("backup", f"TableCfg 已发布，备用 VFS 更新失败（{type(exc).__name__}），稍后重试",
                      vfs_backup="pending")
            return
        self.backup_retry_at = 0.0
        self.emit("backup", "备用 VFS 已更新", vfs_backup="ready",
                  vfs_backup_bytes=counts["full_bytes"] + counts["patch_bytes"])

    def cleanup(self, current):
        jobs = sorted((self.root / "jobs").iterdir(), key=lambda p: p.stat().st_mtime, reverse=True)
        for old in jobs[max(2, self.config.get("retain_jobs", 2)):]:
            if old == current or (old / "pending.json").exists():
                continue
            if old.is_dir() and not old.is_symlink() and old.resolve().parent == (self.root / "jobs").resolve():
                shutil.rmtree(old)

    def run(self):
        self.emit("starting", "TableCfg 热更新下载方式：" + ("流式优先" if self.stream_enabled else "VFS"))
        failures = 0
        while not self.stop.is_set():
            with self.control:
                while not self.enabled and not self.stop.is_set():
                    self.control.wait()
                if self.stop.is_set():
                    break
                self.token = CancellationToken()
                self.active = True
                force = self.force_reconcile
                self.force_reconcile = False
            try:
                self.cycle(force=force, publish=self.config["upload_enabled"], automatic=True)
                failures = 0
                self.emit("idle", "Waiting for next check", healthy=True, error=None)
            except Exception as exc:
                if self.stop.is_set():
                    break
                if self.token.is_cancelled:
                    failures = 0
                    self.emit("stopped", "Automatic watch stopped")
                else:
                    failures += 1
                    # Do not expose SDK/S3 exception details or credential-bearing URLs to browsers.
                    label = f"{type(exc).__name__}: operation failed"
                    if isinstance(exc, (ValueError, RuntimeError, TimeoutError)):
                        label = str(exc)[:240]
                    self.emit("error", label, healthy=False, error=label)
            finally:
                with self.control:
                    self.active = False
                    self.control.notify_all()
            atomic_json(self.root / "status.json", self.snapshot())
            with self.control:
                if self.enabled and not self.stop.is_set():
                    delay = self.config["interval"] if not failures else min(300, 5 * 2 ** min(failures, 6))
                    self.control.wait(delay)
