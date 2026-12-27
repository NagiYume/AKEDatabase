---
name: simulation-training-tasks
description: 维护 AKEDatabase 的演武集算任务模块（simulation_training_tasks）。按当前活动常量取任务配置，用 completeConditionId 找条件行，再展开 rewardId、活动起止时间及各类目标。
---

# 演武集算任务

按当前活动常量取任务配置，用 completeConditionId 找条件行，再展开 rewardId、活动起止时间及各类目标。

## 从哪里开始

- 注册入口 `/?plugin=simulation_training_tasks`，默认位于「玩法与任务」。页面在[SimulationTrainingTasksPage.vue](../../../../apps/web/src/pages/SimulationTrainingTasksPage.vue)。
- 相关脚本包括 [misc-simulation-training-tasks.js](../../../../apps/web/src/runtime/misc-simulation-training-tasks.js)。
- 页面以独立模块注册，由[全站模块控制器](../../../../apps/web/src/runtime/module-controller.js)挂载。条目直链的 ID 通过 `context.routeId` 传入。

## 源码定位

| 修改点 | 文件与搜索词 |
| --- | --- |
| 活动范围 | [misc-simulation-training-tasks.js](../../../../apps/web/src/runtime/misc-simulation-training-tasks.js) · `simulationTrainingLimitedActivityId` |
| 达成条件 | [misc-simulation-training-tasks.js](../../../../apps/web/src/runtime/misc-simulation-training-tasks.js) · `conditionView` |
| 任务分类 | [misc-simulation-training-tasks.js](../../../../apps/web/src/runtime/misc-simulation-training-tasks.js) · `category` |

## 修改与排查

页首活动信息使用 `AKEUI.metaGrid`，分类和任务使用 `AKEUI.section`、`AKEUI.card`。奖励由 [misc-task-rewards.js](../../../../apps/web/src/runtime/misc-task-rewards.js) 统一生成物品链接和数量。任务 ID、排序和原始条件仍由隐藏内容设置控制。

页首把活动属性和开放时段分成两组。桌面端的时段字段使用整列宽度显示日期，窄屏短属性保留双列，日期范围占整行并按日期端点换行。

遇到‘描述正确、分类错误’先读 category(task)：当前分类含本地化描述的文字判断。条件类型和 progressToCompare 则来自结构字段；在其他语言或新类型上需分别核实。

排查积分显示保留条件记录与单位，缺条件时可以显示已取得的任务描述。限时任务活动读取 `SimulationTrainingConst.simulationTrainingLimitedActivityId → ActivityTable.timeId`。玩法和无限模式分别读取常量中的 `startTimeId` 和 `unlimitedModeOpenTimeId`，单条任务可配置 `unlockTimeId`。各时段展示国服时间。

[模块索引](../../index.md) · [项目记忆](../../../memory.md)
