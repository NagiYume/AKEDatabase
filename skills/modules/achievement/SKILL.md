---
name: achievement
description: 维护 AKEDatabase 的奖章模块（v3_achievement）。achievementManifest 读 AchievementTypeTable.achievementGroupData 与 AchievementTable。
---

# 奖章

[版本变更](../version-changes/SKILL.md)　按奖章和等级匹配展示条件与进度，忽略 order。分类与组内奖章按新增、修改、普通排序。修改 ID 由 recordChanges 回传，名称、条件和进度原位显示差异。不同优先级分别排多栏，避免普通卡片跨栏排到改动前面。

achievementManifest 读 AchievementTypeTable.achievementGroupData 与 AchievementTable。目录可按分类显示，新增标记的业务单位是具体奖章。

## 从哪里开始

- 注册入口 `/?plugin=v3_achievement`，普通入口。页面在[AchievementPage.vue](../../../apps/web/src/pages/AchievementPage.vue)。页面通过 AKEV3.manifest 和 AKEV3.detail 按模块及条目 ID 读取数据。
- 相关脚本包括 [table-data.js](../../../apps/web/src/runtime/table-data.js)、[module-overview.js](../../../apps/web/src/runtime/module-overview.js)、[achievement.js](../../../apps/web/src/runtime/achievement.js)。

## 源码定位

| 修改点 | 文件与搜索词 |
| --- | --- |
| 目录与分组 | [table-data.js](../../../apps/web/src/runtime/table-data.js) · `achievementManifest` |
| 组内引用 | [table-data.js](../../../apps/web/src/runtime/table-data.js) · `achievementDetail` |
| 等级与条件 | [achievement.js](../../../apps/web/src/runtime/achievement.js) · `renderAchievementLevels` |

## 修改与排查

从 achievementDetail 追分类内的分组和奖章等级，再在 renderGroupAchievements / renderAchievementLevels 查名称、达成条件及进度显示。

奖章未获得时的展示时段取 AchievementTable.displayTimeId。活动来源反查 ActivityAchievementDataTable.achievementId，通过该行的活动键读取 ActivityTable.timeId，展示国服活动起止与详情链接。两种时段独立，镀层条件继续从奖章的原始条件读取。

丰碑奖章通过 HighDifficultySeriesTable.achieveId 找到系列，展示对应 Boss 组的国服开放时间与丰碑入口。

镀层条件和图标曾单独修复。改动时分别核对普通奖章、同组多级与限时镀层，分类有新增也需保留具体新奖章身份。

目录搜索只筛分类列表；确认条目后关闭移动抽屉并切换详情。800 px 及以下采用双列分类总览、单列奖章详情。等级与镀层共用较小的图标列，来源和时段在条件下方独立显示。时间段复用 `game-time.js`，日期和时分作为整体换行。

[模块索引](../index.md) · [项目记忆](../../memory.md)
