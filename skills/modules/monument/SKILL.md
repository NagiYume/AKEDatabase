---
name: monument
description: 维护 AKEDatabase 的影拓丰碑模块（monument）。monumentPeriodData 从高难活动、阶段、完成条件、HighDifficultyGameIdToSeriesIdTable 和 TimeRangeTable 找期次及系列。
---

# 影拓丰碑

monumentPeriodData 从高难活动、阶段、完成条件、HighDifficultyGameIdToSeriesIdTable 和 TimeRangeTable 找期次及系列。monumentManifest 构造专项目录，详情复用 dungeonDetail。

## 从哪里开始

- 注册入口 `/?plugin=monument`，普通入口。页面在[MonumentPage.vue](../../../apps/web/src/pages/MonumentPage.vue)。页面通过 AKEV3.manifest 和 AKEV3.detail 按模块及条目 ID 读取数据。
- 相关脚本包括 [v3-table-data.js](../../../apps/web/src/runtime/v3-table-data.js)、[module-overview.js](../../../apps/web/src/runtime/module-overview.js)、[ake-stats.js](../../../apps/web/src/runtime/ake-stats.js)、[ake-combat-data.js](../../../apps/web/src/runtime/ake-combat-data.js)、[ake-enemy-renderer.js](../../../apps/web/src/runtime/ake-enemy-renderer.js)、[v2-dungeon.js](../../../apps/web/src/runtime/v2-dungeon.js)。

## 源码定位

| 修改点 | 文件与搜索词 |
| --- | --- |
| 期次 | [v3-table-data.js](../../../apps/web/src/runtime/v3-table-data.js) · `monumentPeriodData` |
| 专题系列 | [v3-table-data.js](../../../apps/web/src/runtime/v3-table-data.js) · `monumentManifest` |
| 共用详情 | [v3-table-data.js](../../../apps/web/src/runtime/v3-table-data.js) · `dungeonDetail` |

## 修改与排查

期次或排序不对时查活动阶段的 `timeId` 及活动结束时间。条件参数中的关卡用 HighDifficultyGameIdToSeriesIdTable 或 DungeonTable.dungeonSeriesId 映射。专题按 HighDifficultySeriesTable.hdId 合并系列，取字典序首个系列为目录 ID，其余系列 ID 仍能深链；普通副本保持原始系列。可选的 HighDifficultyBossGroupTable.openTimeId 和 HighDifficultyBossGameTable.gameList 决定详情内各 Boss 的开放时间和关卡顺序。关卡、奖励、怪物卡或横幅则查 v2-dungeon.js 中的丰碑分支。

站位图也复用副本控制器的 `renderSpawnMap`。要排查网格或标记的位置，查看[副本模块的站位换算](../v3-dungeon/SKILL.md#修改与排查)。

独立专题与普通副本同时展示对应关卡，这是创建模块时的需求。维护专题过滤、深链与布局时保留普通副本入口。

[模块索引](../index.md) · [项目记忆](../../memory.md)
