---
name: season-tower
description: 维护 AKEDatabase 的战争回响模块（season_tower）。从赛季轮换定位 gameId，沿 SubGameInstanceDataTable.bindScriptId 读取各难度的战斗配置。
---

# 战争回响

SeasonTowerTable.weeks.includeGameIdList → SeasonTowerGameGroupTable.stars.gameId → DungeonTable 与 SubGameInstanceDataTable 中的同名记录。按赛季/周/难度展示轮换、特性、奖励和怪物。

## 从哪里开始

- season-tower.js 用 loadPageTables 并行准备赛季用表和可选基线，同时读取映射。首屏通过 SeasonTowerDungeonTable 与 DungeonTable 取关卡，无需额外读取 DungeonSeriesTable。
- 注册入口 `/?plugin=season_tower`，普通入口。页面在[SeasonTowerPage.vue](../../../apps/web/src/pages/SeasonTowerPage.vue)。
- 相关脚本包括 [table-data.js](../../../apps/web/src/runtime/table-data.js)、[ake-stats.js](../../../apps/web/src/runtime/ake-stats.js)、[ake-combat-data.js](../../../apps/web/src/runtime/ake-combat-data.js)、[ake-enemy-renderer.js](../../../apps/web/src/runtime/ake-enemy-renderer.js)、[season-tower.js](../../../apps/web/src/runtime/season-tower.js)。

## 源码定位

| 修改点 | 文件与搜索词 |
| --- | --- |
| 加载选中赛季 | [season-tower.js](../../../apps/web/src/runtime/season-tower.js) · `loadSeasonData` |
| 主脚本和刷怪器 | [dungeon-combat-data.js](../../../apps/web/src/runtime/dungeon-combat-data.js) · `loadDungeonCombat` |
| 多档共用的附加脚本 | [dungeon-extra-spawners.js](../../../apps/web/src/runtime/dungeon-extra-spawners.js) · `extraSpawnerIds` |
| 战斗展示 | [season-tower.js](../../../apps/web/src/runtime/season-tower.js) · `loadCombat`、`renderCombatBody` |
| 按周展示 | [season-tower.js](../../../apps/web/src/runtime/season-tower.js) · `renderWeek` |

## 修改与排查

列表正确而某周缺怪物，先检查 `loadSeasonData` 传入的当季难度记录。共享读取器从 `SubGameInstanceDataTable.bindScriptId` 定位主脚本，通过 `LevelConfig.levelDataPaths` 读取各分区，再按脚本归属、指针和放置记录的 `configId` 取刷怪配置。保留同一脚本的多个刷怪器（如 003），无需枚举资产索引。禁止按推荐等级或副本表敌人名单过滤主波次，017 的结算敌人 ID 比实际出怪 ID 多了 `_settlement`。

`needExtraScript` 启用时才追踪 `extraScript`。010 的附加脚本共用三档刷怪器，`GetSpawnerOfEntity` 取到的是死亡事件自身的刷怪器。用主怪出生监听、附加刷怪器的死亡监听和 `ResumeSpawner` 引用核对指针，再核对 `GameMechanicTable.gameGroupId` 下的难度后缀与 `extraSpawner` 属性名。主、副实际出怪的敌人 ID 和等级必须唯一匹配当前副本名单。归属不明时保留主波次，标记数据不完整并允许重试。

查看 `renderWeek`、`renderDifficulty` 和 `loadCombat` 区分数据遗漏和默认收起。`loadBuffs` 与战斗详情按本难度的刷怪器及脚本读取修正。没有可展示波次时，先使用脚本引用的场景敌人，再使用 `DungeonTable.enemyIds` 和对应的 `enemyLevels`。

站位图的 `renderSpawnMap` 复用 [AKECombatData.spawnMapProjection](../../../apps/web/src/runtime/ake-combat-data.js)，让该图的所有波次共用同一坐标范围，X/Z 每单位占用相同的绘制距离。

选择赛季后才加载其数据。多个难度共用的特性可在上层合并显示，但仍保留各难度自己的敌人和修正。时间 ID 缺失的处理见数据契约。

周轮换沿用赛季号和周号生成时间键。时段、状态及显示统一使用 `game-time.js` 的国服时钟；赛季首末时间分别取第一周开始与最后一周结束。

800 px 及以下，玩法说明默认收起，赛季称号双列排列，轮换时段按完整时间换行。当前周仍默认展开，战斗详情在主动展开时渲染；宽屏保留当前周最高难度默认展开。关卡奖励使用共用的紧凑物品底板，窄屏站位图居中，敌人卡片单列排列。

专项依据见[轮换时间契约](../../akedatabase-development/references/data-contracts.md)。

[版本比较](../version-changes/SKILL.md)　play-views.js 按赛季、周、关卡组、星级对照表内时段、称号、目标、参数替换后的特性及奖励。season-tower.js 遇到改动将合并特性展开到对应难度。新周和新关卡整块标记。当前周状态、共享场景与脚本 Buff 不参与比较。赛季、周和关卡组按变化优先级展示，原周次编号、开放区间和默认赛季保持不变。

[模块索引](../index.md) · [项目记忆](../../memory.md)
