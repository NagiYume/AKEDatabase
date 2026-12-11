---
name: cc
description: 维护 AKEDatabase 的危机合约模块（v3_cc）。ccManifest / ccDetail 按 gameId 合并合约、活动、词条、冲突、等级、任务和商店。
---

# 危机合约

ccManifest / ccDetail 按 gameId 合并合约、活动、词条、冲突、等级、任务和商店。词条数值按 `gameId` 直接读取数据域的 `public/<gameId>.json`。战斗详情通过副本适配器枚举场景资源。

`ccSchedule` 从活动主表、条件阶段和任务组解析国服日程。活动入口按 `ActivityTable.timeId`，挑战截止取 `gameplayEndStageId` 所指阶段的开始时间。指标的 `unlockActivityStage` 对应阶段解锁，任务按 `unlockTimeId` 释出；无独立任务时段的条目仅显示随活动开放。日历展示窗 `showTimeId` 与实际阶段分别读取。

## 从哪里开始

- 注册入口 `/?plugin=v3_cc`，普通入口。页面在[CcPage.vue](../../../apps/web/src/pages/CcPage.vue)。页面通过 AKEV3.manifest 和 AKEV3.detail 按模块及条目 ID 读取数据。
- 相关脚本包括 [table-data.js](../../../apps/web/src/runtime/table-data.js)、[module-overview.js](../../../apps/web/src/runtime/module-overview.js)、[ake-stats.js](../../../apps/web/src/runtime/ake-stats.js)、[ake-combat-data.js](../../../apps/web/src/runtime/ake-combat-data.js)、[ake-enemy-renderer.js](../../../apps/web/src/runtime/ake-enemy-renderer.js)、[cc.js](../../../apps/web/src/runtime/cc.js)。

## 源码定位

| 修改点 | 文件与搜索词 |
| --- | --- |
| 分期数据 | [table-data.js](../../../apps/web/src/runtime/table-data.js) · `ccDetail` |
| 指标数值 | [cc.js](../../../apps/web/src/runtime/cc.js) · `buildAllTagValueMaps` |
| 当前期关卡 | [cc.js](../../../apps/web/src/runtime/cc.js) · `renderDungeonSection` |
| 属性计算 | [ake-stats.js](../../../apps/web/src/runtime/ake-stats.js) · `analyzeAttrWithModifiers` |

## 修改与排查

选指标后数值异常，依次核对当前期、当前关卡、当前敌人、服务器黑板位置及匹配 Buff。变种先于携带 Buff，同区加成相加；跨期共用副本系列时先筛 gameId。

第一期历史 tagTerms 与第二期服务端文本、黑板并存。未映射、明确空黑板、合法数值零要区分；项目记忆保留 112402 与开天将算例。

站位图由 `renderSpawnMap` 绘制，复用 [AKECombatData.spawnMapProjection](../../../apps/web/src/runtime/ake-combat-data.js)。切换波次时沿用该刷怪器所有波次共同确定的范围，网格间距与敌人标记使用相同的 X/Z 比例。

移动端详情复用 `AKEUI.detailChapters`，词条计分栏吸附在章节导航下方。日程用 `formatCnRangeParts` 按完整的日期时间断行，敌人列表在窄屏使用单列。

专项依据见[合约数据契约](../../akedatabase-development/references/data-contracts.md#危机合约数据)。

[模块索引](../index.md) · [项目记忆](../../memory.md)
