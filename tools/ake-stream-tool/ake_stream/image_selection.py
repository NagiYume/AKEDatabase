"""Match image containers before selecting Windows bundle ranges."""
from collections import defaultdict
import hashlib
import json

from ake_tool.errors import ValidationError
from ake_tool.native_asset_map import texture_path

DIRECT = 'texture2d-png-v1'
GROUP = 'bundle-textures-v1'


def group_path(path):
    return path.casefold().endswith(('.asset', '.prefab'))


def dependency_signature(catalog, asset, lookup):
    # Indirect textures have no individual size in hgmmap. Their actual
    # source can be a dependency of the Prefab, not its owning AB.
    parts = []
    for bundle in catalog.dependency_closure(asset.bundle_index):
        entry = lookup(bundle.name)
        if not any(entry.md5):
            raise ValidationError('图片依赖缺少有效正文摘要')
        parts.append((entry.size, entry.md5.hex()))
    return hashlib.sha256(json.dumps(sorted(parts)).encode()).hexdigest()


def group_row(version, source, size, signature, textures, warnings=False):
    return dict(kind='image', version=version, sourcePath=source, sourceSize=size,
                parser=GROUP, inputDigest=signature, textures=textures,
                status='unresolved' if warnings else 'mapped')


def map_textures(entries, inventory, selected):
    references = defaultdict(list)
    for e in entries:
        if e.type != 28:
            continue
        container = e.container.replace('\\', '/').casefold()
        if container not in selected:
            continue
        path = texture_path(e)
        record = inventory.get(path)
        item = dict(name=e.name, pathId=e.path_id, objectHash=e.hash, outputPath='images/' + path)
        if record:
            item.update(outputSize=record['size'], outputMd5=record['md5'], outputVersion=record.get('version'))
        references[container].append(item)
    return references
