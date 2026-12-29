---
name: cc
description: 维护 AKEDatabase 的危机合约模块（v3_cc）。ccManifest / ccDetail 按 gameId 合并合约、活动、词条、冲突、等级、任务和商店。
---

# 危机合约

[版本变更](../version-changes/SKILL.md)　按合约组关联 CcTagTable，取展示文案、分数与日程。

ccManifest / ccDetail 按 gameId 合并合约、活动、词条、冲突、等级、任务和商店。词条数值按 `gameId` 直接读取数据域的 `public/<gameId>.json`。战斗详情调用 `AKEV3.dungeonSeries(dungeonSeriesId, gameId)`，在副本系列的 `includeDungeonIds` 中定位当前期。由共享副本适配器按 `SubGameInstanceDataTable` 的脚本绑定读取战斗配置，合约页直接消费返回结果，无需再次枚举场景或补读脚本。

`ccSchedule` 从活动主表、条件阶段和任务组解析国服日程。活动入口按 `ActivityTable.timeId`，挑战截止取 `gameplayEndStageId` 所指阶段的开始时间。指标的 `unlockActivityStage` 对应阶段解锁，任务按 `unlockTimeId` 释出；无独立任务时段的条目仅显示随活动开放。日历展示窗 `showTimeId` 与实际阶段分别读取。

## 从哪里开始

- 注册入口 `/?plugin=v3_cc`，普通入口。页面在[CcPage.vue](../../../apps/web/src/pages/CcPage.vue)。页面通过 AKEV3.manifest 和 AKEV3.detail 按模块及条目 ID 读取数据。
- 相关脚本包括 [table-data.js](../../../apps/web/src/runtime/table-data.js)、[module-overview.js](../../../apps/web/src/runtime/module-overview.js)、[ake-stats.js](../../../apps/web/src/runtime/ake-stats.js)、[ake-combat-data.js](../../../apps/web/src/runtime/ake-combat-data.js)、[ake-enemy-renderer.js](../../../apps/web/src/runtime/ake-enemy-renderer.js)、[cc.js](../../../apps/web/src/runtime/cc.js)。

## 源码定位

| 修改点 | 文件与搜索词 |
| --- | --- |
| 分期数据 | [table-data.js](../../../apps/web/src/runtime/table-data.js) · `ccDetail` |
| 合约商店 | [cc.js](../../../apps/web/src/runtime/cc.js) 将 `shopgoodstable` 商品传给 [shopGoodsPrice](../../../apps/web/src/runtime/shop-price.js)，与商店共用折后价和折扣标签 |
| 指标数值 | [cc.js](../../../apps/web/src/runtime/cc.js) · `buildAllTagValueMaps` |
| 副本绑定 | [table-data.js](../../../apps/web/src/runtime/table-data.js) · `dungeonDetail`、`loadDungeonCombat` |
| 词条与刷怪器 | [cc-spawner-conditions.js](../../../apps/web/src/runtime/cc-spawner-conditions.js) · `ccSpawnerConditions`， [cc.js](../../../apps/web/src/runtime/cc.js) · `refreshSpawnerConditions` |
| 当前期关卡 | [cc.js](../../../apps/web/src/runtime/cc.js) · `renderDungeonSection` |
| 属性计算 | [ake-stats.js](../../../apps/web/src/runtime/ake-stats.js) · `analyzeAttrWithModifiers` |

## 修改与排查

选指标后数值异常，依次核对当前期、当前关卡、当前敌人、服务器黑板位置及匹配 Buff。变种先于携带 Buff，同区加成相加。词条 Buff 只加载当期 `contractGroupMap` 引用的条目。切换时按请求序号一起更新关卡、指标选择和 Buff 数据。

selectGame 获取详情后同时准备合约参数、副本和属性映射。刷怪条件及 Buff 等参数合并完成后再加载。副本读取失败时保留当期合约信息。

每个刷怪器按 `configId` 读取自己的波次和 `ScriptBuffsBySpawner`。敌人卡片按敌人 ID、等级和完整出生 Buff 列表区分。第二期 `sc_indie_ccdg002_52200010002` 的 60 级 `eny_0113_jzogre_cc` 有两种出生 Buff 组合，应保留两张卡。关卡和脚本直接放置的敌人另行展示，避免将 Buff 叠加到同名刷怪器敌人。两类来源均无敌人时回退到 `DungeonTable.enemyIds` 和 `enemyLevels`。若 `combatIncomplete` 为真，保留已有数据并提示读取不完整。

合并服务端词条后，`ccSpawnerConditions` 根据当期关卡、词条表和当期可选词条生成 `spawnerConditions[configId]`。默认主线在所有替换词条均未选中时生效。替换主线和附加刷怪分别跟随各自的词条。首次渲染和词条切换时展开生效配置，保留查看其他配置的入口，不累计互斥主线的敌人数。无关联信息的配置沿用普通折叠行为。

第一期 `102201` 与 `102202` 同属冲突组 `c1022`。第二期 `112302`「改写：犼群Ⅱ」和 `112303`「改写：犼群Ⅲ」同属 `c_cc002_c19`，仅Ⅲ描述额外半血披甲裂兽，与 `52200010002`  的出怪波次 `waveMap[7]` 中的额外出生条目吻合。独立词条 `112801`「改写：滑行爱好」直接指向 `global_buff_cc_level_banana_jzmonk`，`52200010000` 包含两只场边山犼兽。二期词条到刷怪器的对应需标明推定，不能据此反推缺失的 `tagTerms` 或属性数值。

第一期历史 tagTerms 与第二期服务端文本、黑板并存。未映射、明确空黑板、合法数值零要区分；项目记忆保留 112402 与开天将算例。

站位图由 `renderSpawnMap` 绘制，复用 [AKECombatData.spawnMapProjection](../../../apps/web/src/runtime/ake-combat-data.js)。切换波次时沿用该刷怪器所有波次共同确定的范围，网格间距与敌人标记使用相同的 X/Z 比例。

移动端详情复用 `AKEUI.detailChapters`，词条计分栏吸附在章节导航下方。日程用 `formatCnRangeParts` 按完整的日期时间断行，敌人列表在窄屏使用单列。

专项依据见[合约数据契约](../../akedatabase-development/references/data-contracts.md#危机合约数据)。

[模块索引](../index.md) · [项目记忆](../../memory.md)
