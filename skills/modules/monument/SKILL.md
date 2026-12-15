---
name: monument
description: 维护 AKEDatabase 的影拓丰碑模块（monument）。monumentPeriodData 从高难活动、阶段、完成条件、HighDifficultyGameIdToSeriesIdTable 和 TimeRangeTable 找期次及系列。
---

# 影拓丰碑

[版本变更](../version-changes/SKILL.md)　在关联系列之上比较首领名、时段和任务数量。

monumentPeriodData 从高难活动、阶段、完成条件、HighDifficultyGameIdToSeriesIdTable 和 TimeRangeTable 找期次及系列。monumentManifest 构造专项目录，详情复用 dungeonDetail。

## 从哪里开始

- 注册入口 `/?plugin=monument`，普通入口。页面在[MonumentPage.vue](../../../apps/web/src/pages/MonumentPage.vue)。页面通过 AKEV3.manifest 和 AKEV3.detail 按模块及条目 ID 读取数据。
- 目录外壳与副本共用 [DungeonDirectoryPage.vue](../../../apps/web/src/DungeonDirectoryPage.vue)。移动抽屉使用同一份搜索和条目，仍以影拓丰碑自己的标题和状态组织目录。
- 相关脚本包括 [table-data.js](../../../apps/web/src/runtime/table-data.js)、[module-overview.js](../../../apps/web/src/runtime/module-overview.js)、[ake-stats.js](../../../apps/web/src/runtime/ake-stats.js)、[ake-combat-data.js](../../../apps/web/src/runtime/ake-combat-data.js)、[ake-enemy-renderer.js](../../../apps/web/src/runtime/ake-enemy-renderer.js)、[dungeon.js](../../../apps/web/src/runtime/dungeon.js)。

## 源码定位

| 修改点 | 文件与搜索词 |
| --- | --- |
| 期次 | [table-data.js](../../../apps/web/src/runtime/table-data.js) · `monumentPeriodData` |
| 专题系列 | [table-data.js](../../../apps/web/src/runtime/table-data.js) · `monumentManifest` |
| 共用详情 | [table-data.js](../../../apps/web/src/runtime/table-data.js) · `dungeonDetail` |
| 关卡战斗数据 | [dungeon-combat-data.js](../../../apps/web/src/runtime/dungeon-combat-data.js) · `loadDungeonCombat` |

## 修改与排查

期次或排序不对时查活动阶段的 `timeId` 及活动结束时间。条件参数中的关卡用 HighDifficultyGameIdToSeriesIdTable 或 DungeonTable.dungeonSeriesId 映射。专题按 HighDifficultySeriesTable.hdId 合并系列，取字典序首个系列为目录 ID，其余系列 ID 仍能深链；普通副本保持原始系列。可选的 HighDifficultyBossGroupTable.openTimeId 和 HighDifficultyBossGameTable.gameList 决定详情内各 Boss 的开放时间和关卡顺序。关卡、奖励、怪物卡或横幅则查 dungeon.js 中的丰碑分支。

丰碑复用[副本的关卡关联](../dungeon/SKILL.md#修改与排查)。用 `SubGameInstanceDataTable.dataTable[dungeonId].bindScriptId` 区分同场景的各难度。例如 `indie_group_h08` 的“受缚之影”中，`indie_hard030` 与 `indie_hard030_s` 分别绑定 `55100010001` 和 `55100010002`。核对每关的场景脚本、刷怪器指针和出生 Buff，避免按推荐等级或场景标题猜测所属难度。

聂菲斯等关卡可直接引用静态敌人。按绑定脚本的 `refWorldEntityIdList` 关联 `LevelData.enemies[].levelLogicId`，与脚本自身的实体一起提供属性卡。不同等级或出生 Buff 单独展示，静态实体不计入刷怪波次。无可用战斗记录时回退入口表。

站位图也复用副本控制器的 `renderSpawnMap`。要排查网格或标记的位置，查看[副本模块的站位换算](../dungeon/SKILL.md#修改与排查)。

独立专题与普通副本同时展示对应关卡，这是创建模块时的需求。维护专题过滤、深链与布局时保留普通副本入口。

专题从 Boss 组实际的国服开放时刻生成上半期、下半期或多阶段，目录及详情顶端均显示各组解锁时间。活动条件可指向关卡 ID 或系列 ID，据此关联同一阶段的任务。限时奖励的截止取父活动时间；Boss 组的关闭仅取自己的时段，空关闭不以奖励截止补齐。

早期丰碑没有 Boss 分组时，通过任务条件找到有关系列，按任务开放时间汇总整期奖励批次，目录和详情显示各批任务数。

窄屏总览把海报放在系列信息左侧，目录搜索只筛列表。详情复用副本的关卡布局和贴边吸顶章节导航；多个 Boss 组时按组跳转，其余按关卡跳转。活动奖励时段、Boss 开放时间和任务批次分别显示，国服时间与关卡数据关联保持独立。

[模块索引](../index.md) · [项目记忆](../../memory.md)
