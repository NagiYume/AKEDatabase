---
name: racing-dungeon-tasks
description: 维护 AKEDatabase 的奇境任务模块（racing_dungeon_tasks）。按活动与竞速玩法配置读取阶段、任务、里程碑及奖励。
---

# 奇境任务

按活动与竞速玩法配置读取阶段、任务、里程碑及奖励。活动开放、阶段解锁与任务达成分别有时间、条件和分数来源。

## 从哪里开始

- 注册入口 `/?plugin=racing_dungeon_tasks`，默认位于「玩法与任务」。页面在[RacingDungeonTasksPage.vue](../../../../apps/web/src/pages/RacingDungeonTasksPage.vue)。
- 相关脚本包括 [misc-racing-dungeon-tasks.js](../../../../apps/web/src/runtime/misc-racing-dungeon-tasks.js)。
- 页面以独立模块注册，由[全站模块控制器](../../../../apps/web/src/runtime/module-controller.js)挂载。条目直链的 ID 通过 `context.routeId` 传入。

## 源码定位

| 修改点 | 文件与搜索词 |
| --- | --- |
| 期次与活动时间 | [misc-racing-dungeon-tasks.js](../../../../apps/web/src/runtime/misc-racing-dungeon-tasks.js) · `racingById`、`renderPeriod`、`showTaskPeriods` |
| 阶段与里程碑时间 | [misc-racing-dungeon-tasks.js](../../../../apps/web/src/runtime/misc-racing-dungeon-tasks.js) · `stageByTime`、`milestoneView` |
| 任务条件 | [misc-racing-dungeon-tasks.js](../../../../apps/web/src/runtime/misc-racing-dungeon-tasks.js) · `conditionView` |
| 奖励项 | [misc-task-rewards.js](../../../../apps/web/src/runtime/misc-task-rewards.js) · `renderTaskRewards` |

## 修改与排查

枚举 `ActivityRacingDungeonTable` 的期次，使用 `activityId` 关联 `ActivityTable`、阶段表、任务配置和里程碑表。多期由 [showTaskPeriods](../../../../apps/web/src/runtime/misc-task-periods.js) 提供切换控件，子路由保存所选活动 ID。玩法 ID 取同一条竞速配置的 `gameId`。

- 活动时段取 `ActivityTable[activityId].timeId`。各时段经 [game-time.js](../../../../apps/web/src/runtime/game-time.js) 读取 `TimeRangeTable[timeId].timeRangeList[0]` 的国服起止时间。
- 任务按 `ActivityConditionalMultiStageTaskConfigTable[activityId].TaskConfigMap[*].unlockTimeId` 分组，用同一期 `ActivityConditionalMultiStageTable[activityId].stageList[*].timeId` 查阶段顺序。任务条件沿 `completeConditionId` 读取。
- 根脉历程每档由 `ActivityRacingDungeonMilestoneTable[activityId].milestoneMap[*].unlockStageId` 指向同一期 `stageList[unlockStageId]`，展示该阶段序号与时段。积分门槛取 `completeScore`，重要节点取 `isBig`，奖励取节点的 `rewardId`。

期次使用 AKEUI 下拉，活动摘要使用通用属性网格。普通与重要里程碑共用紧凑卡片，重要节点用通用标签标明，时间靠阶段关联，奖励与竞技大会共用物品展示。缺少时间或关卡表时，不能把其他阶段的时间或奖励安到当前条目。

阶段日期与任务数、状态共用章节标题栏。窄屏时日期在标题下占整行，里程碑卡片随可用宽度调整列数。

[模块索引](../../index.md) · [项目记忆](../../../memory.md)
