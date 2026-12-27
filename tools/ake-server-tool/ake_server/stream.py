"""Strict TableCfg ranges. Temporary CHK windows never become a VFS baseline."""
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor, as_completed, wait
from contextlib import ExitStack
from tempfile import TemporaryFile
from time import monotonic

import requests

from .vendor.errors import ValidationError
from .vendor.models import ProgressEvent


def windows(entries):
    """Coalesce only adjacent or overlapping [start, end) intervals."""
    merged = []
    for entry, _, _ in sorted(entries, key=lambda item: item[0].offset):
        start, end = entry.offset, entry.offset + entry.length
        if merged and start <= merged[-1][1]:
            merged[-1] = (merged[-1][0], max(end, merged[-1][1]))
        else:
            merged.append((start, end))
    return merged


class TableRanges:
    def __init__(self, chunks, timeout, concurrency):
        self.chunks = chunks
        self.timeout = timeout
        self.concurrency = min(8, concurrency)
        self.requests = self.size = 0
        self.seconds = 0.0

    def validate(self, entry):
        chunk = self.chunks.get(entry.chunk.name)
        if (not chunk or entry.length <= 0 or entry.offset + entry.length > chunk["size"]
                or len(entry.content_md5) != 16 or not any(entry.content_md5)):
            raise ValidationError(f"无法验证 TableCfg 流式条目：{entry.name}")

    def _download(self, chunk, intervals, output, token):
        with requests.Session() as session:
            session.headers.update({"Accept-Encoding": "identity", "User-Agent": "AKEDataTool/0.1"})
            for start, end in intervals:
                token.raise_if_cancelled()
                expected = f"bytes {start}-{end - 1}/{chunk['size']}"
                with session.get(chunk["url"], headers={"Range": f"bytes={start}-{end - 1}"},
                                 stream=True, timeout=(15, self.timeout)) as response:
                    if (response.status_code != 206 or response.headers.get("Content-Range") != expected
                            or response.headers.get("Content-Encoding", "identity").lower() != "identity"):
                        raise ValidationError("CDN 未返回指定 CHK 区间")
                    output.seek(start)
                    for piece in response.iter_content(256 * 1024):
                        token.raise_if_cancelled()
                        if output.tell() + len(piece) > end:
                            raise ValidationError("CHK 区间响应超长")
                        output.write(piece)
                    if output.tell() != end:
                        raise ValidationError("CHK 区间响应截断")

    def read_missing(self, missing, directory, token, progress):
        groups = defaultdict(list)
        for item in missing:
            groups[item[0].chunk.name].append(item)
        names = list(groups)
        if not names:
            return
        # Keep complete CHKs in the isolated job for the post-commit VFS update.
        # Partial windows are anonymous files and can never be promoted.
        with ThreadPoolExecutor(max_workers=self.concurrency) as pool:
            for i in range(0, len(names), self.concurrency):
                batch = names[i:i + self.concurrency]
                with ExitStack() as stack:
                    streams = {}
                    ranges = {name: windows(groups[name]) for name in batch}
                    for name in batch:
                        if ranges[name] == [(0, self.chunks[name]["size"])]:
                            path = groups[name][0][0].chunk
                            path.unlink(missing_ok=True)
                            file = path.open("x+b")
                        else:
                            file = TemporaryFile(dir=directory)
                        streams[name] = stack.enter_context(file)
                    started = monotonic()
                    futures = {}
                    for name in batch:
                        intervals = ranges[name]
                        task = pool.submit(self._download, self.chunks[name], intervals, streams[name], token)
                        futures[task] = intervals
                    try:
                        for task in as_completed(futures):
                            task.result()
                            intervals = futures[task]
                            self.requests += len(intervals)
                            self.size += sum(end - start for start, end in intervals)
                            progress(ProgressEvent("download", f"已下载 {self.requests} 个 TableCfg 区间",
                                                   details={"range_bytes": self.size,
                                                            "range_requests": self.requests}))
                    finally:
                        # Finish writers before closing their files, including on fallback.
                        wait(futures)
                    self.seconds += monotonic() - started
                    for name in batch:
                        for entry, relative, identity in groups[name]:
                            yield entry, relative, identity, None, streams[name]
