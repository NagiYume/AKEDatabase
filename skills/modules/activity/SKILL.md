---
name: activity
description: 维护 AKEDatabase 的活动模块（v3_activity）。activityManifest 组织目录与时间轴；activityDetail 选中活动后再取说明、奖励、阶段和关卡等依赖。
---

# 活动

首页按 ActivityTable 的活动键识别新增，使用当前版本的名称和 tabImg 直达活动详情。[首页活动](../../../apps/web/src/HomeActivities.vue) 通过 table-data.js 的 activitySchedule 只读取当前版 ActivityTable 和 TimeRangeTable，与活动模块共用 [activity-schedule.js](../../../apps/web/src/runtime/activity-schedule.js) 的状态和倒计时。两组标题的数字取完整分组数量，点击标题或数字由 Home.vue 调用 navigation.open 进入活动模块。进行中和预告均按开启时间升序展示全部条目，同刻保留表顺序，未知起点排在已知起点之后。两组活动与寻访各自最多露出 3 项，超出后通过滚轮、触屏或键盘独立滚动。HomeActivities.vue 的 vScheduleList 按等高网格前三项的实际高度限制外层视口，ResizeObserver 随卡片换行和宽度变化更新，light.css 隐藏原生滚动条。已开放的永久活动单独归类，不计入限时倒计时。尚未开放的永久活动也参与预告排序。页面可见时按完整分组的起止点重新计算数量和列表，恢复可见时立即同步。预告显示距开始的时长，进行中活动显示距结束的时长。卡片默认显示倒计时，鼠标悬停或键盘聚焦时在同一位置切换为 formatCnRangeParts 提供的起止日期和时间（北京时间），移开后恢复倒计时。点击卡片通过 v3_activity 打开详情。左侧[当前寻访](../gacha/SKILL.md)独立加载和重试。

[版本变更](../version-changes/SKILL.md)　取活动文案、开放时段、标签、说明与奖励，排除内部排序。

activityManifest 组织目录与时间轴；activityDetail 选中活动后再取说明、奖励、阶段和关卡等依赖。TimeRangeTable 提供实际起止时刻。

## 从哪里开始

- 注册入口 `/?plugin=v3_activity`，普通入口。页面在[ActivityPage.vue](../../../apps/web/src/pages/ActivityPage.vue)。页面通过 AKEV3.manifest 和 AKEV3.detail 按模块及条目 ID 读取数据。
- 相关脚本包括 [table-data.js](../../../apps/web/src/runtime/table-data.js)、[module-overview.js](../../../apps/web/src/runtime/module-overview.js)、[activity.js](../../../apps/web/src/runtime/activity.js)。

## 源码定位

| 修改点 | 文件与搜索词 |
| --- | --- |
| 活动关联 | [table-data.js](../../../apps/web/src/runtime/table-data.js) · `activityDetail` |
| 活动总览时间轴 | [activity-timeline.js](../../../apps/web/src/runtime/activity-timeline.js) · `renderActivityTimeline` |
| 分组奖励 | [activity.js](../../../apps/web/src/runtime/activity.js) · `renderRewardGroups` |

## 修改与排查

新增通用阶段或奖励从 ACTIVITY_DETAIL_TABLES 与 activityDetail 的 activity ID 关联入手。生日等专用阶段缺通用外键，需按各自结构分派。

时间统一走 `game-time.js`：主活动按 `timeId`，推荐按 `recommendTime`，阶段和里程碑按各自 `timeId`，任务按 `unlockTimeId`，活动内可用窗口受主活动边界约束。阶段 `showTimeId` 单列日历期，按开放时刻组织同批解锁的阶段。同一阶段同时出现在副本表时保留其独立时段。推送按 `ActivityPushPopupTable.activityId` 归属，分别呈现发布窗口和预告目标；阵列建设加速通过对应面板的 `WonderBuildConst.accelerateTimeId` 取数。

寻访日历、武库时段和未复刻统计见独立的[寻访模块](../gacha/SKILL.md)。

### 活动总览与详情

总览用当前筛选后的 activityManifest，按 ActivityTable.timeId → TimeRangeTable.timeRangeList[0] 从北京时间 2026-01-22 开服日连续绘制到今天、最后已知起止日期中的最晚一天。早于开服的起点只裁切色条，提示保留原始时段。仅有结束时刻时从左边界绘制，缺结束时刻的永久活动延伸至右端并单独折叠，仅有永久活动时展开。无可定位时段的条目保留在目录和总览卡片中。

[时间轴滚动](../../../apps/web/src/runtime/timeline-pan.js) 与寻访共用滚轮平移、指针拖动、防误点和触屏原生滚动。活动轴按北京时间分两行显示年月和日期，日期、网格、活动条及当天标记共用画布日宽，最小 28 px。首次定位今天或最近的筛选结果，手动平移后调整宽度保留视野中心，可回到今天。滚动越过活动起止边界时才更新行，首次进入视野再建立链接。light.css 用 is-panning 和 inert 控制行高与透明度，退出时立即禁止点击和聚焦，快速折返沿当前高度继续过渡。初始定位、重新对齐及减少动态效果时直接切换。activity.js 在重绘、进入详情和卸载时释放尺寸观察及滚动交互。

活动条的标题和 tabImg 在 light.css 中共用一个覆盖整条的网格单元，分别以 sticky 贴靠时间轴视口左右两端。图片随可见右缘移动，到活动结束位置即停止。活动条和行用 overflow: clip 裁切，避免创建额外滚动容器。

800 px 及以下总览卡片左图右文，分别显示起止时间。时间轴默认收起，展开后可横向和纵向滚动，日期轴随纵向滚动固定在顶部。详情用 `AKEUI.detailChapters` 跳转到实际存在的说明、奖励和关卡等区块，窄屏奖励及关卡卡片通栏。

活动总奖励、关卡奖励和子任务奖励的粒度不同。若卡片有活动而详情缺奖励，先对照条件与归属，再检查 renderRewardGroups；避免把详情表前移到起始页加载。

总奖励、关卡及分组奖励共用 `renderRewards` 的紧凑物品底板。`activityRewardItem` 提供物品稀有度，组件使用当前主题取色。

## 条目标签筛选

侧栏筛选、总览卡片和详情复用 ActivityTagTable 的名称与背景色。总览的标题、摘要和标签由共享 ModuleOverview 渲染游戏富文本，原生提示与无障碍文案使用纯文本。分类按 ActivityTagTable 的标签 ID 筛选。点击详情的分类或状态徽章时，复用对应侧栏筛选按钮并返回筛选后的总览。

[模块索引](../index.md) · [项目记忆](../../memory.md)
