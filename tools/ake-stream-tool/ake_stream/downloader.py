"""Fetch official VFS objects and compact byte windows into caller-owned streams."""
from collections import Counter
import hashlib
import threading
from time import monotonic

import requests

from ake_tool.downloader import DownloadManager
from ake_tool.errors import CancelledError, ValidationError


class StreamDownloader(DownloadManager):
    def __init__(self, *args, strict_ranges=False, **kwargs):
        super().__init__(*args, **kwargs)
        self.strict_ranges = strict_ranges
        self.stats = Counter()
        self.lock = threading.Lock()
        self.request_cost = 64 * 1024

    def _count(self, key, amount=1):
        with self.lock:
            self.stats[key] += amount

    def _read(self, session, base_url, entry, start, end, output, token, mode):
        if not 0 <= start < end <= entry.size:
            raise ValidationError('无效的下载范围')
        remote = (entry.url_path or entry.name).lstrip('/')
        headers = {'Accept-Encoding': 'identity'}
        partial = mode == 'range'
        if partial:
            headers['Range'] = f'bytes={start}-{end - 1}'
        token.raise_if_cancelled()
        started = monotonic()
        self._count(mode + '_requests')
        with session.get(f"{base_url.rstrip('/')}/{remote}", headers=headers,
                         stream=True, timeout=(15, self.timeout)) as response:
            received_headers = monotonic()
            expected = f'bytes {start}-{end - 1}/{entry.size}'
            if (response.status_code != (206 if partial else 200)
                    or (partial and response.headers.get('Content-Range') != expected)
                    or response.headers.get('Content-Encoding', 'identity').lower() != 'identity'):
                raise ValidationError(f'CDN 返回的文件或区间不符 {entry.name}')
            remaining = end - start
            for piece in response.iter_content(1024 * 1024):
                token.raise_if_cancelled()
                self._count(mode + '_bytes', len(piece))
                if len(piece) > remaining:
                    raise ValidationError(f'CDN 响应超长 {entry.name}')
                output.write(piece)
                remaining -= len(piece)
            if remaining:
                raise ValidationError(f'CDN 响应截断 {entry.name}')
        # Estimate bytes transferable in one request setup time, ignoring tiny samples.
        duration = monotonic() - received_headers
        if end - start >= 256 * 1024 and duration > 0.001:
            estimate = (received_headers - started) * (end - start) / duration
            with self.lock:
                self.request_cost = int(0.75 * self.request_cost + 0.25 * min(256 * 1024, estimate))

    def read_range(self, session, base_url, entry, start, end, output, token):
        """Write [start, end) at the current position, without a hole before start."""
        self._read(session, base_url, entry, start, end, output, token, 'range')

    def read_object(self, session, base_url, entry, output, token):
        mode = 'index' if entry.name.endswith('.blc') else 'full'
        for attempt in range(self.retries + 1):
            token.raise_if_cancelled()
            output.seek(0)
            output.truncate()
            try:
                self._read(session, base_url, entry, 0, entry.size, output, token, mode)
                output.seek(0)
                digest = hashlib.md5()
                while block := output.read(1024 * 1024):
                    token.raise_if_cancelled()
                    digest.update(block)
                if digest.hexdigest() != entry.md5.lower():
                    raise ValidationError(f'官方文件摘要不符 {entry.name}')
                return
            except CancelledError:
                raise
            except (requests.RequestException, ValidationError):
                if attempt == self.retries:
                    raise
