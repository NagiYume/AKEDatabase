---
name: activity
description: 维护 AKEDatabase 的活动模块（v3_activity）。activityManifest 组织目录与时间轴；activityDetail 选中活动后再取说明、奖励、阶段和关卡等依赖。
---

# 活动

[版本变更](../version-changes/SKILL.md)　取活动文案、开放时段、标签、说明与奖励，排除内部排序。

activityManifest 组织目录与时间轴；activityDetail 选中活动后再取说明、奖励、阶段和关卡等依赖。TimeRangeTable 提供实际起止时刻。

## 从哪里开始

- 注册入口 `/?plugin=v3_activity`，普通入口。页面在[ActivityPage.vue](../../../apps/web/src/pages/ActivityPage.vue)。页面通过 AKEV3.manifest 和 AKEV3.detail 按模块及条目 ID 读取数据。
- 相关脚本包括 [table-data.js](../../../apps/web/src/runtime/table-data.js)、[module-overview.js](../../../apps/web/src/runtime/module-overview.js)、[activity.js](../../../apps/web/src/runtime/activity.js)。

## 源码定位

| 修改点 | 文件与搜索词 |
| --- | --- |
| 活动关联 | [table-data.js](../../../apps/web/src/runtime/table-data.js) · `activityDetail` |
| 活动总览时间轴 | [activity.js](../../../apps/web/src/runtime/activity.js) · `renderActivityTimeline` |
| 分组奖励 | [activity.js](../../../apps/web/src/runtime/activity.js) · `renderRewardGroups` |
| 寻访卡池时间轴 | [activity.js](../../../apps/web/src/runtime/activity.js) · `renderGachaRecords` |

## 修改与排查

新增通用阶段或奖励从 ACTIVITY_DETAIL_TABLES 与 activityDetail 的 activity ID 关联入手。生日等专用阶段缺通用外键，需按各自结构分派。

时间统一走 `game-time.js`：主活动按 `timeId`，推荐按 `recommendTime`，阶段和里程碑按各自 `timeId`，任务按 `unlockTimeId`，活动内可用窗口受主活动边界约束。阶段 `showTimeId` 单列日历期，按开放时刻组织同批解锁的阶段。同一阶段同时出现在副本表时保留其独立时段。推送按 `ActivityPushPopupTable.activityId` 归属，分别呈现发布窗口和预告目标；阵列建设加速通过对应面板的 `WonderBuildConst.accelerateTimeId` 取数。

寻访记录按 `GachaCharPoolTable.trialActivityJumpId → SystemJumpTable.phaseArgs.activityId → ActivityTable.timeId` 展示试用期，武库 `clientTopTimeId` 展示置顶期；缺少时段时保留卡池条目。客户端的真实开池边界来自玩家卡池信息。

活动总览时间轴优先用当前窗口内相交的限时活动计算显示区间。窗口内只有新开永久活动时使用当前窗口，两者皆无时回看最多 12 条有明确结束时间的活动。永久活动仅在开启时刻落入实际显示区间时入轴，条形绘至区间右边界。筛选位于时间轴渲染层，活动目录和搜索仍使用完整清单。

800 px 及以下的活动总览卡片左图右文，起止时间分别显示。活动与寻访时间轴复用折叠区，窄屏默认收起，展开区可横向和纵向滚动，日期轴随纵向滚动固定在顶部。活动轴首次展开时定位到可见的当天标记。详情用 `AKEUI.detailChapters` 跳转到实际存在的说明、奖励和关卡等区块，窄屏奖励及关卡卡片通栏。寻访表在窄屏把类型放到卡池名称下方，时段独立一列；寻访记录与活动详情共用请求序号来拦截过期结果，并可从寻访记录直接返回活动总览。

活动总奖励、关卡奖励和子任务奖励的粒度不同。若卡片有活动而详情缺奖励，先对照条件与归属，再检查 renderRewardGroups；避免把详情表前移到起始页加载。

总奖励、关卡及分组奖励共用 `renderRewards` 的紧凑物品底板。`activityRewardItem` 提供物品稀有度，组件使用当前主题取色。

## 条目标签筛选

侧栏筛选、总览卡片和详情复用 ActivityTagTable 的名称与背景色。总览的标题、摘要和标签由共享 ModuleOverview 渲染游戏富文本，原生提示与无障碍文案使用纯文本。分类按 ActivityTagTable 的标签 ID 筛选。点击详情的分类或状态徽章时，复用对应侧栏筛选按钮并返回筛选后的总览。

[模块索引](../index.md) · [项目记忆](../../memory.md)
