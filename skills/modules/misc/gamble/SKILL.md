---
name: gamble
description: 维护 AKEDatabase 的百趣演武模块（gamble）。life-catalog.js 的 definitions.gamble 按 hand、card、pool、effect、milestone、period 建立六类条目，gamble.js 将同类条目集中展示。
---

# 百趣演武

life-catalog.js 的 definitions.gamble 按 hand、card、pool、effect、milestone、period 建立六类条目，gamble.js 将同类条目集中展示。

## 从哪里开始

- 注册入口 `/?plugin=gamble`，默认位于「玩法与任务」。页面在[GamblePage.vue](../../../../apps/web/src/pages/GamblePage.vue)。
- 相关脚本包括 [table-data.js](../../../../apps/web/src/runtime/table-data.js)、[ake-catalog.js](../../../../apps/web/src/runtime/ake-catalog.js)、[life-catalog.js](../../../../apps/web/src/runtime/life-catalog.js)、[gamble.js](../../../../apps/web/src/runtime/gamble.js)。
- 页面以独立模块注册，由[全站模块控制器](../../../../apps/web/src/runtime/module-controller.js)挂载。百趣演武的控制器在创建分类目录前依次初始化 `AKECatalog` 和 `AKELifeCatalog`，支持首次直接打开页面。条目直链的 ID 通过 `context.routeId` 传入。

## 源码定位

| 修改点 | 文件与搜索词 |
| --- | --- |
| 类别业务内容 | [life-catalog.js](../../../../apps/web/src/runtime/life-catalog.js) · `renderGamble` |
| 牌型视觉 | [gamble.js](../../../../apps/web/src/runtime/gamble.js) · `handVisual` |
| 单条内容 | [gamble.js](../../../../apps/web/src/runtime/gamble.js) · `content` |

## 修改与排查

二级分类使用 `AKEUI.directoryItem` 的实体列表布局。分类内详情用通用卡片网格，牌池与里程碑保留整行宽度供表格使用。牌型图示与卡片敌人通过 `AKEUI.materialItem` 展示，敌人图标与数量、等级放在同一张表中。牌型效果通过 `AKECatalog` 的 `section` 使用 `ake-ui-details`。

默认目录“活动总览”使用 GambleBattleConst.gambleBattleActivityId 读取活动和条件阶段的国服排期、开放内容。里程碑按 milestoneId 匹配 ActivityConditionalMultiStageMilestoneTable 的时段，旧版本可沿同一节点的 unlockStageId 读取阶段时段。

活动总览直接显示活动时段，阶段使用 `AKEUI.progressionList`，桌面按日期与开放内容分列，手机端纵向排列。牌型分值和轮换时间使用 `AKEUI.metaGrid`，牌池与里程碑表由表格容器承担横向滚动。牌型和牌池的说明各在分类顶部显示一次。

牌型图示 showIcon 与 showNumber 按位置对应；卡片关联敌人、牌型 Buff 或池子时沿各自关联字段展开。改收录先看 definitions，再改分类内的卡片。

旧条目与搜索命中定位到相应分类中的条目。条目直链使用 kind:source-key。

[模块索引](../../index.md) · [项目记忆](../../../memory.md)
