from __future__ import annotations

import argparse
import fcntl
import hashlib
import json
import signal
from pathlib import Path

from .common import load_config
from .status import start_status
from .worker import Worker


def main():
    parser = argparse.ArgumentParser(description="Standalone TableCfg server")
    parser.add_argument("command", choices=["serve", "validate", "once", "probe-r2", "index-tablecfg"])
    parser.add_argument("--config", required=True)
    parser.add_argument("--apply-index-plan", metavar="SHA256")
    args = parser.parse_args()
    config = load_config(args.config)
    if args.apply_index_plan and (args.command != "index-tablecfg" or not config["upload_enabled"]):
        parser.error("--apply-index-plan requires index-tablecfg with upload enabled")
    root = Path(config["work_dir"])
    root.mkdir(parents=True, exist_ok=True)
    with (root / "worker.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        worker = Worker(config)
        for sig in (signal.SIGTERM, signal.SIGINT):
            signal.signal(sig, lambda *_: worker.cancel())
        if args.command == "probe-r2":
            from .probe import probe
            print(json.dumps(probe(worker), indent=2))
        elif args.command == "index-tablecfg":
            with (root / "operation.lock").open("a") as operation:
                fcntl.flock(operation, fcntl.LOCK_EX | fcntl.LOCK_NB)
                manifest, etag = worker.storage.manifest()
                records = worker.storage.published_table_records(manifest, worker.token)
                payload = json.dumps([etag, records], ensure_ascii=False, sort_keys=True).encode()
                digest = hashlib.sha256(payload).hexdigest()
                result = {"plan_sha256": digest,
                          "versions": {version: len(record["files"]) for version, record in records.items()}}
                if args.apply_index_plan:
                    if args.apply_index_plan != digest:
                        raise ValueError("Published TableCfg inventory changed; regenerate the index plan")
                    result["revision"] = worker.storage.commit_table_index(records, worker.token, manifest_etag=etag)
                print(json.dumps(result, indent=2))
        elif args.command == "serve":
            server = start_status(worker)
            try:
                worker.run()
            finally:
                server.shutdown()
                server.server_close()
        else:
            worker.cycle(force=True, publish=args.command == "once" and config["upload_enabled"])
            print(json.dumps(worker.snapshot(), ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
