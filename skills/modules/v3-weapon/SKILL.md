---
name: v3-weapon
description: 维护 AKEDatabase 的武器模块（v3_weapon）。weaponManifest / weaponDetail 合并常规武器和 ForesightWeaponTable 的前瞻数据，按武器条目展示攻击成长、词条、基质推荐与阶段材料。
---

# 武器

weaponManifest / weaponDetail 合并常规武器和 ForesightWeaponTable 的前瞻数据，按武器条目展示攻击成长、词条、基质推荐与阶段材料。

## 从哪里开始

- 注册入口 `/?plugin=v3_weapon`，普通入口。页面在[V3WeaponPage.vue](../../../apps/web/src/pages/V3WeaponPage.vue)。页面通过 AKEV3.manifest 和 AKEV3.detail 按模块及条目 ID 读取数据。
- 相关脚本包括 [v3-table-data.js](../../../apps/web/src/runtime/v3-table-data.js)、[module-overview.js](../../../apps/web/src/runtime/module-overview.js)、[ake-advanced-links.js](../../../apps/web/src/runtime/ake-advanced-links.js)、[v2-weapon.js](../../../apps/web/src/runtime/v2-weapon.js)。

## 源码定位

| 修改点 | 文件与搜索词 |
| --- | --- |
| 建立武器清单 | [v3-table-data.js](../../../apps/web/src/runtime/v3-table-data.js) · `weaponManifest` |
| 组装详情 | [v3-table-data.js](../../../apps/web/src/runtime/v3-table-data.js) · `weaponDetail` |
| 培养阶段 | [v2-weapon.js](../../../apps/web/src/runtime/v2-weapon.js) · `renderBreakthrough` |
| 前瞻 | [v2-weapon.js](../../../apps/web/src/runtime/v2-weapon.js) · `renderForesightWeaponDetail` |

## 修改与排查

清单有条目、详情缺材料时，在适配器核对武器键及阶段关系，再看 renderBreakthrough。前瞻详情走 renderForesightWeaponDetail，不能假定有满级面板或大立绘。

词条或技能链接改动需兼顾关联到该武器的干员详情；显示公式在控制器处理，原始数值保留供点击追溯。

详情的限时兑换由商品奖励反查武器，再复用商店的 weeklyShopTimeId 与国服时间。1.0 武库周商品通过旧式商品编号与 sortId 取对应期次。武库推荐来自 GachaWeaponPoolTable.upWeaponIds 与 clientTopTimeId；卡池实际开放时间须单独关联。

[模块索引](../index.md) · [项目记忆](../../memory.md)
