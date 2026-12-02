---
name: racing-dungeon-tasks
description: 维护 AKEDatabase 的奇境任务模块（racing_dungeon_tasks）。按活动与竞速玩法配置读取阶段、任务、里程碑及奖励。
---

# 奇境任务

按活动与竞速玩法配置读取阶段、任务、里程碑及奖励。活动开放、阶段解锁与任务达成分别有时间、条件和分数来源。

## 从哪里开始

- 杂项子入口 `/?plugin=misc&id=racing_dungeon_tasks`，杂项内。页面在[RacingDungeonTasksPage.vue](../../../../apps/web/src/pages/RacingDungeonTasksPage.vue)。
- 相关脚本包括 [misc-racing-dungeon-tasks.js](../../../../apps/web/src/runtime/misc-racing-dungeon-tasks.js)。
- 子页面由[杂项控制器](../../../modules/misc/SKILL.md)挂载。条目子路由由父模块传给 `context.routeId`。

## 源码定位

| 修改点 | 文件与搜索词 |
| --- | --- |
| 期次与活动时间 | [misc-racing-dungeon-tasks.js](../../../../apps/web/src/runtime/misc-racing-dungeon-tasks.js) · `racingById`、`renderPeriod`、`showTaskPeriods` |
| 阶段与里程碑时间 | [misc-racing-dungeon-tasks.js](../../../../apps/web/src/runtime/misc-racing-dungeon-tasks.js) · `stageByTime`、`milestoneView` |
| 任务条件 | [misc-racing-dungeon-tasks.js](../../../../apps/web/src/runtime/misc-racing-dungeon-tasks.js) · `conditionView` |
| 奖励项 | [misc-racing-dungeon-tasks.js](../../../../apps/web/src/runtime/misc-racing-dungeon-tasks.js) · `rewardItems` |

## 修改与排查

枚举 `ActivityRacingDungeonTable` 的期次，使用 `activityId` 关联 `ActivityTable`、阶段表、任务配置和里程碑表。多期由 [showTaskPeriods](../../../../apps/web/src/runtime/misc-task-periods.js) 提供切换控件，子路由保存所选活动 ID。玩法 ID 取同一条竞速配置的 `gameId`。

- 活动时段取 `ActivityTable[activityId].timeId`。各时段经 [game-time.js](../../../../apps/web/src/runtime/game-time.js) 读取 `TimeRangeTable[timeId].timeRangeList[0]` 的国服起止时间。
- 任务按 `ActivityConditionalMultiStageTaskConfigTable[activityId].TaskConfigMap[*].unlockTimeId` 分组，用同一期 `ActivityConditionalMultiStageTable[activityId].stageList[*].timeId` 查阶段顺序。任务条件沿 `completeConditionId` 读取。
- 根脉历程每档由 `ActivityRacingDungeonMilestoneTable[activityId].milestoneMap[*].unlockStageId` 指向同一期 `stageList[unlockStageId]`，展示该阶段序号与时段。积分门槛取 `completeScore`，重要节点取 `isBig`，奖励取节点的 `rewardId`。

保留普通与重要里程碑标记。缺少时间或关卡表时，不能把其他阶段的时间或奖励安到当前条目。

[模块索引](../../index.md) · [项目记忆](../../../memory.md)
