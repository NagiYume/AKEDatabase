---
name: season-tower
description: 维护 AKEDatabase 的战争回响模块（season_tower）。SeasonTowerTable.weeks.includeGameIdList → SeasonTowerGameGroupTable.stars.gameId → DungeonTable.sceneId。
---

# 战争回响

SeasonTowerTable.weeks.includeGameIdList → SeasonTowerGameGroupTable.stars.gameId → DungeonTable.sceneId。按赛季/周/难度展示轮换、特性、奖励和怪物。

## 从哪里开始

- 注册入口 `/?plugin=season_tower`，普通入口。页面在[SeasonTowerPage.vue](../../../apps/web/src/pages/SeasonTowerPage.vue)。
- 相关脚本包括 [table-data.js](../../../apps/web/src/runtime/table-data.js)、[ake-stats.js](../../../apps/web/src/runtime/ake-stats.js)、[ake-combat-data.js](../../../apps/web/src/runtime/ake-combat-data.js)、[ake-enemy-renderer.js](../../../apps/web/src/runtime/ake-enemy-renderer.js)、[season-tower.js](../../../apps/web/src/runtime/season-tower.js)。

## 源码定位

| 修改点 | 文件与搜索词 |
| --- | --- |
| 加载选中赛季 | [season-tower.js](../../../apps/web/src/runtime/season-tower.js) · `loadSeasonData` |
| 战斗资源 | [season-tower.js](../../../apps/web/src/runtime/season-tower.js) · `loadCombat` |
| 按周展示 | [season-tower.js](../../../apps/web/src/runtime/season-tower.js) · `renderWeek` |

## 修改与排查

列表正确而某周缺怪物，从 loadSeasonData 到 loadCombat、loadSpawners 与 loadBuffs 检查具体场景。查看 renderWeek、renderDifficulty，分清数据遗漏和默认收起。

站位图的 `renderSpawnMap` 复用 [AKECombatData.spawnMapProjection](../../../apps/web/src/runtime/ake-combat-data.js)，让该图的所有波次共用同一坐标范围，X/Z 每单位占用相同的绘制距离。

选择赛季后才加载其数据。多个难度共用的特性可在上层合并显示，但仍保留各难度自己的敌人和修正。时间 ID 缺失的处理见数据契约。

周轮换沿用赛季号和周号生成时间键。时段、状态及显示统一使用 `game-time.js` 的国服时钟；赛季首末时间分别取第一周开始与最后一周结束。

800 px 及以下，玩法说明默认收起，赛季称号双列排列，轮换时段按完整时间换行。当前周仍默认展开，战斗详情在主动展开时渲染；宽屏保留当前周最高难度默认展开。关卡奖励使用共用的紧凑物品底板，窄屏站位图居中，敌人卡片单列排列。

专项依据见[轮换时间契约](../../akedatabase-development/references/data-contracts.md)。

[模块索引](../index.md) · [项目记忆](../../memory.md)
