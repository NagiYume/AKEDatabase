"""Reuse an ordered Bundle's object index, never its decision to export PNGs."""
from __future__ import annotations

from collections import deque
from functools import lru_cache

import msgpack

from .extract_cache import fingerprint
from .file_facts import file_digest
from .image_parallel import parse_bundle
from .native_asset_map import AssetEntry


def resource_identity(root):
    return [(name, file_digest(root / name, 'sha256') if root and (root / name).is_file() else None)
            for name in ('unity default resources', 'unity_builtin_extra')]


def bundle_results(pool, jobs, workers, vfs, old, cache, scope):
    # A changed dependency invalidates every root whose closure includes it.
    # Store logical owners, not offsets: repacking a CHK may move an unchanged
    # bundle. Resolve physical Map locations against this snapshot on each hit.
    @lru_cache(maxsize=None)
    def relative(chunk):
        return chunk.resolve().relative_to(vfs.path).as_posix()

    @lru_cache(maxsize=None)
    def source(name):
        entry = vfs._bundle_entry(name)
        return ((name, entry.name, entry.size, entry.md5.hex()), (relative(entry.chunk), entry.offset))

    pending = deque()
    hits = 0

    def enqueue(job):
        _, index, paths = job
        name = vfs.catalog.bundles[index].name
        key = locations = None
        if cache.db is not None:
            closure = [source(b.name) for b in vfs.catalog.dependency_closure(index)]
            identities, locations = zip(*closure)
            if len(set(locations)) == len(locations):
                key = fingerprint(scope, paths, identities)
            raw = cache.get(name, key) if old and key is not None else None
            if raw is not None:
                rows, observed, builtin = msgpack.unpackb(raw, raw=False)
                # A different historical Map can require fresh PNGs even when
                # the object index hasn't changed. Let the worker produce them.
                if all(row[4] != 28 or row[5] in old for row in rows):
                    records = [(AssetEntry(title, path, locations[owner][0], pid, kind, digest,
                                           locations[owner][1]), None)
                               for title, path, owner, pid, kind, digest in rows]
                    pending.append((job, None, None, (records, observed, None, None, builtin, {}, {})))
                    return
        pending.append((job, key, locations, pool.submit(parse_bundle, job)))

    for _ in range(workers * 2):
        job = next(jobs, None)
        if job is None:
            break
        enqueue(job)
    while pending:
        job, key, locations, task = pending.popleft()
        following = next(jobs, None)
        if following is not None:
            enqueue(following)
        if isinstance(task, tuple):
            hits += 1
            yield job, task
            continue
        result = task.result()
        records, observed, _, _, builtin, missing, failures = result
        if key is not None and not missing and not failures:
            owners = {location: i for i, location in enumerate(locations)}
            if all((e.source, e.offset) in owners for e, _ in records):
                rows = [(e.name, e.container, owners[e.source, e.offset], e.path_id, e.type, e.hash)
                        for e, _ in records]
                name = vfs.catalog.bundles[job[1]].name
                cache.put(name, key, msgpack.packb((rows, observed, builtin), use_bin_type=True))
        yield job, result
    print(f'[image-stage] 复用 Bundle 对象索引 {hits} 个，更新 {cache.writes} 个', flush=True)
