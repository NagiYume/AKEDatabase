"""Isolated Python extraction process; stdout carries structured progress."""
from __future__ import annotations

import argparse
import hashlib
import json
import sys
from importlib.metadata import version
from pathlib import Path

from .stream import TableRanges
from .vendor.models import CancellationToken
from .vendor.tablecfg_parser import require_crypto
from .vendor.unpacker import PythonTableUnpacker


def parser_digest():
    require_crypto()
    root = Path(__file__).parent
    digest = hashlib.sha256()
    digest.update(sys.version.encode())
    for name in ("tablecfg_extract.py", "stream.py", "vendor/tablecfg_parser.py", "vendor/unpacker.py",
                 "vendor/extract_cache.py", "vendor/file_facts.py", "vendor/file_copy.py",
                 "vendor/models.py", "vendor/errors.py"):
        digest.update(name.encode())
        digest.update((root / name).read_bytes())
    digest.update(version("cryptography").encode())
    return digest.hexdigest()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--cache-root", type=Path, help="Persistent work directory for this worker")
    parser.add_argument("--stream", action="store_true", help="Read CHK sources from stdin")
    args = parser.parse_args()
    remote = TableRanges(**json.load(sys.stdin)) if args.stream else None

    def progress(event):
        if remote and "cache_hits" in event.details:
            event.details.update(range_bytes=remote.size, range_requests=remote.requests,
                                 range_seconds=round(remote.seconds, 3))
        print(json.dumps({"message": event.message, "current": event.current,
                          "total": event.total, **event.details}, ensure_ascii=False), flush=True)

    PythonTableUnpacker().unpack(args.source, args.output, CancellationToken(), progress,
                                cache_root=args.cache_root, remote=remote)


if __name__ == "__main__":
    main()
