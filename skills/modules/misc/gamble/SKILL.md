---
name: gamble
description: 维护 AKEDatabase 的百趣演武模块（gamble）。life-catalog.js 的 definitions.gamble 按 hand、card、pool、effect、milestone、period 建立六类条目，gamble.js 将同类条目集中展示。
---

# 百趣演武

life-catalog.js 的 definitions.gamble 按 hand、card、pool、effect、milestone、period 建立六类条目，gamble.js 将同类条目集中展示。

## 从哪里开始

- 注册入口 `/?plugin=gamble`，默认位于二级菜单。页面在[GamblePage.vue](../../../../apps/web/src/pages/GamblePage.vue)。
- 相关脚本包括 [v3-table-data.js](../../../../apps/web/src/runtime/v3-table-data.js)、[ake-catalog.js](../../../../apps/web/src/runtime/ake-catalog.js)、[life-catalog.js](../../../../apps/web/src/runtime/life-catalog.js)、[gamble.js](../../../../apps/web/src/runtime/gamble.js)。
- 页面以独立模块注册，由[全站模块控制器](../../../../apps/web/src/runtime/module-controller.js)挂载。条目直链的 ID 通过 `context.routeId` 传入。

## 源码定位

| 修改点 | 文件与搜索词 |
| --- | --- |
| 类别业务内容 | [life-catalog.js](../../../../apps/web/src/runtime/life-catalog.js) · `renderGamble` |
| 牌型视觉 | [gamble.js](../../../../apps/web/src/runtime/gamble.js) · `handVisual` |
| 单条内容 | [gamble.js](../../../../apps/web/src/runtime/gamble.js) · `content` |

## 修改与排查

二级分类使用 `AKEUI.directoryItem` 的实体列表布局。分类内详情用通用卡片网格，牌池与里程碑保留整行宽度供表格使用。牌型图示与卡片敌人通过 `AKEUI.materialItem` 展示，敌人图标与数量、等级放在同一张表中。活动排期、牌型效果等可展开内容通过 `AKECatalog` 的 `section` 使用 `ake-ui-details`。

默认目录“活动总览”使用 GambleBattleConst.gambleBattleActivityId 读取活动和条件阶段的国服排期、开放内容。里程碑按 milestoneId 匹配 ActivityConditionalMultiStageMilestoneTable 的时段，旧版本可沿同一节点的 unlockStageId 读取阶段时段。

牌型图示 showIcon 与 showNumber 按位置对应；卡片关联敌人、牌型 Buff 或池子时沿各自关联字段展开。改收录先看 definitions，再改分类内的卡片。

从独立入口迁入杂项后，旧条目与搜索命中仍需定位到相应分类中的条目。保留 kind:source-key，不按类别标题作身份。

[模块索引](../../index.md) · [项目记忆](../../../memory.md)
