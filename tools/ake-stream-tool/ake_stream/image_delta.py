"""Select only new or changed containers before resolving any image AB."""
import hashlib
import json

from ake_tool.errors import ValidationError
from ake_stream.extraction_index import image_row, version_id
from ake_stream.image_selection import DIRECT, GROUP, dependency_signature, group_path, group_row, map_textures
from ake_tool.native_asset_map import read_map, texture_path
from ake_tool.vfs_update import _atomic_json


class ImageDelta:
    def __init__(self, stage, index, latest, token):
        self.stage = stage
        self.index = index
        self.previous = index.image_signatures()
        if not self.previous:
            raise ValidationError('缺少图片比较基准，已停止，避免把所有匹配项当作新增')
        self.token = token
        self.version = version_id(latest)
        self.changed = {}
        self.dependencies = {}
        self.unchanged = 0

    def select(self, asset, owner, root, catalog, lookup):
        self.token.raise_if_cancelled()
        name = asset.path.replace('\\', '/').casefold()
        signature = None
        mode = DIRECT
        if group_path(name):
            mode = GROUP
            if asset.bundle_index not in self.dependencies:
                self.dependencies[asset.bundle_index] = dependency_signature(catalog, asset, lookup)
            signature = self.dependencies[asset.bundle_index]
        if self.previous.get((name, mode)) == (asset.asset_size, signature):
            self.unchanged += 1
            return False
        self.changed[name] = (asset, owner, signature)
        return True

    @property
    def selection_path(self):
        return self.stage / 'changed-containers.json'

    def finish_plan(self, resources):
        _atomic_json(self.selection_path, sorted(self.changed))
        resources.counts.update(matched_images=self.unchanged + len(self.changed),
                                indexed_images=self.unchanged, changed_images=len(self.changed))
        resources.updater.emit(f'图片正则命中 {self.unchanged + len(self.changed)} 个容器，'
                               f'跳过 {self.unchanged} 个，需解析 {len(self.changed)} 个')

    def save(self, output):
        game, entries = read_map(output / 'assets.full.map')
        if game != 35:
            raise ValidationError('图片 Map 游戏类型不匹配')
        warning = output / 'unresolved-cabs.json'
        unresolved = {item['asset'].replace('\\', '/').casefold()
                      for item in json.loads(warning.read_bytes())} if warning.exists() else set()
        inventory = {}
        direct = {}
        for e in entries:
            name = e.container.replace('\\', '/').casefold()
            if name not in self.changed:
                raise ValidationError('导出范围包含未选择的图片容器')
            if e.type != 28:
                continue
            rel = texture_path(e)
            if rel not in inventory:
                data = (output / 'png' / rel).read_bytes()
                inventory[rel] = dict(size=len(data), md5=hashlib.md5(data).hexdigest())
            if not group_path(name):
                direct.setdefault(name, []).append(e)
        refs = map_textures(entries, inventory, self.changed)
        for name, (asset, owner, signature) in self.changed.items():
            if name in unresolved:
                continue
            if signature is not None:
                self.index.put(group_row(self.version, asset.path, asset.asset_size, signature, refs[name]))
            elif len(direct.get(name, [])) == 1:
                e = direct[name][0]
                file = inventory[texture_path(e)]
                self.index.put(image_row(self.version, e, asset.asset_size, file['size'], file['md5'],
                                         owner.name, owner.md5.hex()))
        _atomic_json(output / 'changed-containers.json', sorted(self.changed))
