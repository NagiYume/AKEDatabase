---
name: takestwo-completion-tasks
description: 维护 AKEDatabase 的竞技大会完成度任务模块（takestwo_completion_tasks）。从活动阶段配置找 dungeonIds、开放时间和挑战分组，再用任务的 completeConditionId、目标及奖励构造完成度任务。
---

# 竞技大会完成度任务

从活动阶段配置找 dungeonIds、开放时间和挑战分组，再用任务的 completeConditionId、目标及奖励构造完成度任务。

## 从哪里开始

- 杂项子入口 `/?plugin=misc&id=takestwo_completion_tasks`，杂项内。页面在[TakestwoCompletionTasksPage.vue](../../../../apps/web/src/pages/TakestwoCompletionTasksPage.vue)。
- 相关脚本包括 [misc-takestwo-completion-tasks.js](../../../../apps/web/src/runtime/misc-takestwo-completion-tasks.js)。
- 子页面由[杂项控制器](../../../modules/misc/SKILL.md)挂载。条目子路由由父模块传给 `context.routeId`。

## 源码定位

| 修改点 | 文件与搜索词 |
| --- | --- |
| 活动期数 | `ActivityTable.type = 41`，由 `showTaskPeriods` 选择活动并写入杂项子路由 |
| 关卡与模式 | `ActivityDungeonTable[activityId].gameMap` 定义本期项目，`DungeonNormal2RaidTable` 配对普通与全功率模式 |
| 开放阶段 | `gameUnlockStage` 与 `gameCloseStage` 关联本期 `stageList` 的 `timeId`；`gameCloseOnActivityEnd` 指向活动结束时间 |
| 完成度目标 | `TaskConfigMap` 的 `completeConditionId` 对应任务条件，`unlockTimeId` 对应任务可用时段 |

## 修改与排查

每期分别读取活动、各阶段和每项任务的国服时段。阶段名称优先使用 `phaseName`，关卡卡片显示各自可用时间，全功率模式时间不同时单独展示。缺少关卡入口配置时，可从完成度任务或阶段条件的副本引用补全当期项目。

[模块索引](../../index.md) · [项目记忆](../../../memory.md)
