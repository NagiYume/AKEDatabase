"""Only regex-selected, changed containers may select a bundle."""
from pathlib import Path
import re
from types import SimpleNamespace as NS
import sys
import unittest
from unittest.mock import patch, Mock

from ake_stream.image_delta import ImageDelta
from ake_stream.image_worker import exact_filter
from ake_stream.image_selection import DIRECT, GROUP, dependency_signature
from ake_stream.views import _bundle_inputs
from ake_tool.errors import ValidationError
from ake_tool.models import CancellationToken
from ake_tool.config import TOOL_ROOT


class DeltaTests(unittest.TestCase):
    def setUp(self):
        self.index = Mock()
        self.index.image_signatures.return_value = {('assets/ui/a.png', DIRECT): (50, None)}
        self.latest = NS(seed=NS(seed_version='1.0.1'), hotfix=NS(parts={'main': NS(version='1')}))
        self.token = CancellationToken()
        self.asset = NS(path='assets/ui/a.png', asset_size=50, bundle_index=0)

    def plan(self):
        return ImageDelta(Path('.'), self.index, self.latest, self.token)

    def test_same_asset_in_new_bundle_skips(self):
        self.asset.bundle_index = 44
        self.assertFalse(self.plan().select(self.asset, NS(name='new'), None, None, None))
        self.asset.asset_size += 1
        self.assertTrue(self.plan().select(self.asset, NS(name='new'), None, None, None))

    def test_empty_baseline_never_fetches_everything(self):
        self.index.image_signatures.return_value = {}
        with self.assertRaises(ValidationError):
            self.plan()

    def test_prefab_dependency_change(self):
        catalog = NS(dependency_closure=lambda _: [NS(name='main'), NS(name='dep')])
        entries = {key: NS(size=9, md5=key.encode()) for key in ('main', 'dep')}
        self.asset.path = 'assets/ui/object.prefab'
        signature = dependency_signature(catalog, self.asset, entries.get)
        self.index.image_signatures.return_value[(self.asset.path, GROUP)] = (50, signature)
        self.assertFalse(self.plan().select(self.asset, entries['main'], None, catalog, entries.get))
        entries['dep'].md5 = b'changed'
        self.assertTrue(self.plan().select(self.asset, entries['main'], None, catalog, entries.get))

    def test_exact_child_selection(self):
        names = ['assets/ui/a+.png', 'assets/ui/a.jpg', 'assets/b.png']
        match = re.compile(exact_filter(names), re.I).search
        self.assertTrue(all(match(n) for n in names))
        self.assertFalse(match('assets/ui/aa.png'))
        self.assertFalse(match('assets/b.png.bak'))

    def test_changed_in_scope_only_and_dependency(self):
        vendor = str(TOOL_ROOT / 'vendor/UnityPy')
        if vendor not in sys.path:
            sys.path.insert(0, vendor)
        names = ['assets/ui/a.png', 'assets/ui/b.png', 'assets/game/c.png']
        bundles = [NS(name=f'{i}.ab', dependencies=[3] if i == 1 else [], direct_dependencies=[]) for i in range(4)]
        catalog = NS(assets_by_path={p: NS(path=p, asset_size=50, bundle_index=i) for i,p in enumerate(names)},
                     bundles=bundles)
        vfs = NS(catalog=catalog, entries={b.name:b for b in bundles})
        with patch('UnityPy.endfield.EndfieldVFS', return_value=vfs):
            plan = self.plan()
            result = list(_bundle_inputs(Path('.'), b'', 'image', '^assets/ui/', plan))
        self.assertEqual({e.name for e in result}, {'1.ab', '3.ab'})
        self.assertEqual(list(plan.changed), [names[1]])
        self.assertEqual(plan.unchanged, 1)
