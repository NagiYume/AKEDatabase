---
name: dungeon
description: 维护 AKEDatabase 的副本模块（v3_dungeon）。dungeonManifest 从 DungeonSeriesTable 枚举系列，按 includeDungeonIds 取 DungeonTable；dungeonDetail 组织奖励、场景以及该系列的关卡详情。
---

# 副本

[版本变更](../version-changes/SKILL.md)　按系列取关卡展示内容和时段，详情复用当前卡片渲染。

dungeonManifest 从 DungeonSeriesTable 枚举系列，按 includeDungeonIds 取 DungeonTable；dungeonDetail 组织奖励、场景以及该系列的关卡详情。

## 从哪里开始

- 注册入口 `/?plugin=v3_dungeon`，普通入口。页面在[DungeonPage.vue](../../../apps/web/src/pages/DungeonPage.vue)。页面通过 AKEV3.manifest 和 AKEV3.detail 按模块及条目 ID 读取数据。
- [DungeonDirectoryPage.vue](../../../apps/web/src/DungeonDirectoryPage.vue) 与影拓丰碑共用。运行时初始化时接收模块根节点和关闭抽屉的回调，搜索和列表使用同一份 DOM。
- 相关脚本包括 [table-data.js](../../../apps/web/src/runtime/table-data.js)、[module-overview.js](../../../apps/web/src/runtime/module-overview.js)、[ake-stats.js](../../../apps/web/src/runtime/ake-stats.js)、[ake-combat-data.js](../../../apps/web/src/runtime/ake-combat-data.js)、[ake-enemy-renderer.js](../../../apps/web/src/runtime/ake-enemy-renderer.js)、[dungeon.js](../../../apps/web/src/runtime/dungeon.js)。

## 源码定位

| 修改点 | 文件与搜索词 |
| --- | --- |
| 系列范围 | [table-data.js](../../../apps/web/src/runtime/table-data.js) · `dungeonManifest` |
| 系列内关卡与资源 | [table-data.js](../../../apps/web/src/runtime/table-data.js) · `dungeonDetail` |
| 战斗脚本与刷怪器 | [dungeon-combat-data.js](../../../apps/web/src/runtime/dungeon-combat-data.js) · `loadDungeonCombat` |
| 额外刷怪器 | [dungeon-extra-spawners.js](../../../apps/web/src/runtime/dungeon-extra-spawners.js) · `extraSpawnerIds` |
| 关卡详情 | [dungeon.js](../../../apps/web/src/runtime/dungeon.js) · `renderDungeonCard` |

## 修改与排查

关卡缺失先查系列到关卡的外键。怪物、等级或出生 Buff 缺失时同时查场景的 SpawnerConfig 与 LevelScriptData，脚本中可直接定义敌人或附加条件。

训练任务的唯一刷怪器指针失效时，核对同场景战斗脚本的刷怪器指针、`teamConfigId` 对应引导组和实际生成的敌人、等级。仅展示唯一吻合的候选，并保留原指针失效提示。目前 `dung_train10`、`dung_train11` 属于此类。

按 `GameplayConfig/SubGameInstanceDataTable.dataTable[dungeonId].bindScriptId` 找战斗脚本。用 `LevelBasicInfoTable` 的场景编号定位候选场景，按 `LevelConfig.levelDataPaths` 读取场景数据，在 `levelScriptBriefDataDict` 和其 `dataPath` 指向的脚本中核对 ID。普通副本、影拓丰碑、战争回响和危机合约均走这条关联。不要从资产索引枚举文件、按标题猜脚本或按推荐等级筛怪。

按 `belongLevelScriptId`、`SpawnerPtr` 和脚本模块的 `spawnerId` 找刷怪器放置记录，再按 `configId` 读取配置。主脚本开启附加脚本时，需核对实际监听、额外刷怪指针及关卡敌人。剧情独占场景只有场景级刷怪记录时保留来源提示。读取不完整的关卡单独标记。不同刷怪器的波次分别编号，序号相同也不能据此推断同时触发。

静态敌人包含绑定脚本的 `enemies`，以及 `refWorldEntityIdList` 或击杀目标 `CheckMonsterKilled._enemyIds` 指向的 `LevelData.enemies[].levelLogicId` 实体。属性卡使用实际变种、等级、出生 Buff 和条件性脚本 Buff，独立于波次展示，避免把同种敌人的不同强化叠加。无可用战斗记录时保留入口表敌人和对应等级。

`renderDungeonCard` 与影拓丰碑共用。[关卡渲染器](../../../apps/web/src/runtime/dungeon-stage.js) 还为淤积点提供波次、出怪、奖励和敌人详情。危机合约通过 `AKEV3.dungeonSeries(seriesId, gameId)` 在读取战斗配置前筛出当前关卡。未指定 `gameId` 时保留全系列。逐关构造详情对象，不向共享的 `DungeonTable` 记录写入派生字段。

副本与影拓丰碑的关卡规则和目标在正文区用留白和分隔线区分。同一模式内的奖励共用一个外框，各类奖励在框内分组。

副本、影拓丰碑和淤积点的关卡奖励共用 `dungeon-stage.js` 的紧凑物品底板，组件根据物品稀有度使用当前主题取色。

普通副本的目录搜索仅更新抽屉列表，明确选择系列后才切换详情。窄屏的多关卡系列使用 `AKEUI.detailChapters` 跳转，章节锚点只加在当前详情，版本对比不重复生成。800 px 及以下的双列总览、关卡短数值与开放信息、站位图及敌人卡片布局在 `light.css` 的 `v3_dungeon` 作用域内维护。

关卡开放信息由 `dungeonSchedules` 汇总。活动副本用 `ActivityDungeonTable.gameMap` 的解锁、关闭阶段关联活动阶段时段；设置活动结束时关闭的关卡受活动截止限制。仅在 `ActivityDungeonState` 中关联阶段的关卡显示解锁时间。丰碑 Boss 用 `HighDifficultyBossGroupTable.openTimeId` 与 `HighDifficultyBossGameTable.gameList` 关联。解密用 `ActivityGameEntranceGameTable.gameList[].timeOffset` 显示相对系列开放的小时数。

普通副本详情顶部可复用 `monumentPeriodData` 显示丰碑系列的奖励活动时段，与关卡开放条件分别展示。

站位图读取刷怪配置中各波次的 `action.position.x/z`。[renderSpawnMap](../../../apps/web/src/runtime/dungeon-spawn-map.js) 由副本和淤积点共用。它调用 [AKECombatData.spawnMapProjection](../../../apps/web/src/runtime/ake-combat-data.js)，按全部波次的最大坐标绝对值确定两轴共同范围。网格间距、敌人标记共用同一比例，原点在中心，正 Z 朝上。

[模块索引](../index.md) · [项目记忆](../../memory.md)
