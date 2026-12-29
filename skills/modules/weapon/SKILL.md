---
name: weapon
description: 维护 AKEDatabase 的武器模块（v3_weapon）。weaponManifest / weaponDetail 合并常规武器和 ForesightWeaponTable 的前瞻数据，按武器条目展示攻击成长、词条、基质推荐与阶段材料。
---

# 武器

首页按 WeaponBasicTable 与 ForesightWeaponTable 的武器键收录，当前 ItemTable 补名称和图片。weapon.js 在渲染完成后设置 data-weapon-detail-id，首页从最近更新按武器键直达详情。

[版本变更](../version-changes/SKILL.md)　比较攻击成长、技能实际文案、故事、材料和标签。isStoryWeapon 不参与判断。

weaponManifest / weaponDetail 合并常规武器和 ForesightWeaponTable 的前瞻数据，按武器条目展示攻击成长、词条、基质推荐与阶段材料。

## 从哪里开始

- 注册入口 `/?plugin=v3_weapon`，普通入口。页面在[WeaponPage.vue](../../../apps/web/src/pages/WeaponPage.vue)。页面通过 AKEV3.manifest 和 AKEV3.detail 按模块及条目 ID 读取数据。
- 相关脚本包括 [table-data.js](../../../apps/web/src/runtime/table-data.js)、[module-overview.js](../../../apps/web/src/runtime/module-overview.js)、[ake-advanced-links.js](../../../apps/web/src/runtime/ake-advanced-links.js)、[weapon.js](../../../apps/web/src/runtime/weapon.js)。

## 源码定位

| 修改点 | 文件与搜索词 |
| --- | --- |
| 建立武器清单 | [table-data.js](../../../apps/web/src/runtime/table-data.js) · `weaponManifest` |
| 组装详情 | [table-data.js](../../../apps/web/src/runtime/table-data.js) · `weaponDetail` |
| 培养阶段 | [weapon.js](../../../apps/web/src/runtime/weapon.js) · `renderBreakthrough` |
| 前瞻 | [weapon.js](../../../apps/web/src/runtime/weapon.js) · `renderForesightWeaponDetail` |

## 修改与排查

清单有条目、详情缺材料时，在适配器核对武器键及阶段关系，再看 renderBreakthrough。前瞻详情走 renderForesightWeaponDetail，首屏用共用详情标题显示图标与名称。武器词条与完整技能名称各显示一次，分别取基质标签和 skNames。稀有度仍用于总览色带和筛选。

窄屏总览每行三列。正式详情复用共用目录抽屉，章节入口在标题后并可吸顶。共用的 `AKEUI.artworkPreview` 在窄屏默认折叠，展开后右下角可全屏。攻击成长默认展示表内存在的 1、20、40、60、80 级与满级，已有自定义等级设置优先，展开时更新原表格。技能和突破表在各自容器横滑并固定首列，技能列按同排的名称与进阶入口预留宽度。突破材料在表格外按阶段展开，桌面沿用表内材料浮层。

词条或技能链接改动需兼顾关联到该武器的干员详情；显示公式在控制器处理，原始数值保留供点击追溯。

详情的限时兑换由商品奖励反查武器，再复用商店的 weeklyShopTimeId 与国服时间。1.0 武库周商品通过旧式商品编号与 sortId 取对应期次。武库推荐来自 GachaWeaponPoolTable.upWeaponIds 与 clientTopTimeId；卡池实际开放时间须单独关联。

## 条目标签筛选

详情稀有度、武器类型和基质词条通过对应目录按钮筛选。基质标签按武器清单已有的三个词条维度关联。

前瞻武器由 `weaponManifest` 按顺序合并 `ForesightWeaponGemwishlistTable` 与 `ForesightWeaponTable` 的 `gemTagIds`，按 ID 去重。详情与筛选共用清单的 `weaponTags` 和 `weaponTagMeta`。已登记的标签读取 `GemTable` 的 `tagName/termType/sortOrder`。未登记时按原数组下标暂定维度（当前已知槽位与 termType 一致），显示「新词条」，仅开启隐藏模块时附加 ID。维护者的收录检查在 `pendingGemTags` 列出缺失关联。完整技能名仍取 `skNames`，不从词条 ID 推测名称或效果。

用户指定的临时例外仅用于简繁中文。烛光的 `consume` 缺少基质定义时，词条与筛选显示「不息」。`weaponManifest` 按 `skIds` 核对 `sk_wpn_sword_0028`，两张前瞻表的同技能名称都缺失或为「未知」时才在 `previewSkillNames` 使用「不息」。不关联同名照片的文本。正式数据补齐后可移除 `consumeName` 相关回退。

[模块索引](../index.md) · [项目记忆](../../memory.md)
