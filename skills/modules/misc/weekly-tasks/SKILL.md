---
name: weekly-tasks
description: 维护 AKEDatabase 的每周任务模块（weekly_tasks）。ActivityWeeklyTaskTable 按 ACTIVITY_ID 筛任务，ActivityWeeklyTaskMileStoneTable 提供里程碑，奖励经 RewardTable 展开物品。
---

# 每周任务

ActivityWeeklyTaskTable 按 ACTIVITY_ID 筛任务，ActivityWeeklyTaskMileStoneTable 提供里程碑，奖励经 RewardTable 展开物品。

## 从哪里开始

- 注册入口 `/?plugin=weekly_tasks`，默认位于「玩法与任务」。页面在[WeeklyTasksPage.vue](../../../../apps/web/src/pages/WeeklyTasksPage.vue)。
- 相关脚本包括 [misc-weekly-tasks.js](../../../../apps/web/src/runtime/misc-weekly-tasks.js)。
- 页面以独立模块注册，由[全站模块控制器](../../../../apps/web/src/runtime/module-controller.js)挂载。条目直链的 ID 通过 `context.routeId` 传入。

## 源码定位

| 修改点 | 文件与搜索词 |
| --- | --- |
| 显示单位 | [misc-weekly-tasks.js](../../../../apps/web/src/runtime/misc-weekly-tasks.js) · `displayTarget` |
| 里程碑 | [misc-weekly-tasks.js](../../../../apps/web/src/runtime/misc-weekly-tasks.js) · `renderMilestones` |
| 周切换 | [misc-weekly-tasks.js](../../../../apps/web/src/runtime/misc-weekly-tasks.js) · `setSelectedWeek` |

## 修改与排查

查目标显示先看 displayTarget 的 progressToCompare 与 displayFactor；查周次看活动时间和 setSelectedWeek，支持 weekN 条目定位。

周次使用 AKEUI 下拉与前后切换按钮。所有入口共用 `setSelectedWeek`，程序设置原生选项后刷新通用下拉，同步选中周次与按钮禁用状态。

里程碑按分数排序，用 `AKEUI.card` 的紧凑布局展示，组内共用外框和分隔线。奖励由 `AKEUI.materialItem` 和 `AKEUI.entryLink` 组合，保留兑换物品的名称、数量和百科跳转。单条任务使用独立卡片，5 分及以上使用 `AKEUI.badge` 的 `accent` 色调。跨周切换和定时刷新使用父模块 context，以免离开页面后继续更新旧视图。

窄屏里程碑采用双列，任务列表在分数右侧排描述和目标。选中周的日期范围单独排在任务统计下方，按日期端点换行。

`ActivityTable.timeId` 关联国服活动时段，`weekRange` 从活动开始逐周计算所选任务周的起止时间。有活动结束时间时，以该时间为最后边界。当前周状态每分钟重新计算。

[版本比较](../../version-changes/SKILL.md)　play-views.js 以 weekN 和 taskId 匹配每周任务，weeklyTarget 复用展示倍率。里程碑及活动时段单独比较，在每周页共用。动态倒计时和当前周不参与比较。周选择器与任务按改动排序，切周和默认选择仍用实际周数。

[模块索引](../../index.md) · [项目记忆](../../../memory.md)
