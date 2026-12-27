---
name: contingency-contract-tasks
description: 维护 AKEDatabase 的合约任务模块（contingency_contract_tasks）。本页处理指定活动的任务组、完成条件、奖励和开放区间。
---

# 合约任务

本页处理指定活动的任务组、完成条件、奖励和开放区间。用 ActivityContingencyContractTable 的 activityId 找 gameId，再关联对应组。

## 从哪里开始

- 注册入口 `/?plugin=contingency_contract_tasks`，默认位于「玩法与任务」。页面在[ContingencyContractTasksPage.vue](../../../../apps/web/src/pages/ContingencyContractTasksPage.vue)。
- 相关脚本包括 [misc-contingency-contract-tasks.js](../../../../apps/web/src/runtime/misc-contingency-contract-tasks.js)。
- 页面以独立模块注册，由[全站模块控制器](../../../../apps/web/src/runtime/module-controller.js)挂载。条目直链的 ID 通过 `context.routeId` 传入。

## 源码定位

| 修改点 | 文件与搜索词 |
| --- | --- |
| 任务期 | [misc-contingency-contract-tasks.js](../../../../apps/web/src/runtime/misc-contingency-contract-tasks.js) · `renderPeriod` |
| 目标 | [misc-contingency-contract-tasks.js](../../../../apps/web/src/runtime/misc-contingency-contract-tasks.js) · `conditionView` |
| 解锁 | [misc-contingency-contract-tasks.js](../../../../apps/web/src/runtime/misc-contingency-contract-tasks.js) · `releaseView` |

## 修改与排查

期次选择复用 [misc-task-periods.js](../../../../apps/web/src/runtime/misc-task-periods.js) 的通用下拉栏。活动摘要与任务组分别使用 `AKEUI.metaGrid`、`AKEUI.section` 和 `AKEUI.card`。任务奖励通过 [misc-task-rewards.js](../../../../apps/web/src/runtime/misc-task-rewards.js) 生成。

窄屏让期次下拉撑满工具栏。摘要中的短属性并排，挑战期限和入口开放期各占整行。

期次枚举 ActivityContingencyContractTable 的 activityId，默认打开最近已开始的一期，也可通过活动或玩法 ID 进入指定期次。任务的 completeConditionId 和 rewardId 分别用于条件和奖励，不依赖怪物计算。

挑战截止取 gameplayEndStageId 对应阶段的开始时间，活动入口使用活动总窗。按 unlockTimeId 展示每项任务的国服窗口，空引用仅展示随活动释出。任务描述可在指标表缺失时正常显示。

指标任务标题中的 `<image="Common/…" width=30 height=30>` 由共用富文本渲染器解析，图标从数据源的 `sprites/common/` 读取。

[模块索引](../../index.md) · [项目记忆](../../../memory.md)
