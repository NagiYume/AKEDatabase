---
name: typhoea-archery
description: 维护 AKEDatabase 的提弗洛斯的靶场模块（typhoea_archery）。TyphoeaArcheryLevelTable、每日训练、模拟训练组与关卡等表组织等级、奖励、芯片和训练目标，与地区建设有另一个展示入口。
---

# 提弗洛斯的靶场

TyphoeaArcheryLevelTable、每日训练、模拟训练组与关卡等表组织等级、奖励、芯片和训练目标，与地区建设有另一个展示入口。

## 从哪里开始

- 注册入口 `/?plugin=typhoea_archery`，默认位于「玩法与任务」。页面在[TyphoeaArcheryPage.vue](../../../../apps/web/src/pages/TyphoeaArcheryPage.vue)。
- 相关脚本包括 [misc-typhoea-archery.js](../../../../apps/web/src/runtime/misc-typhoea-archery.js)。
- 页面以独立模块注册，由[全站模块控制器](../../../../apps/web/src/runtime/module-controller.js)挂载。条目直链的 ID 通过 `context.routeId` 传入。

## 源码定位

| 修改点 | 文件与搜索词 |
| --- | --- |
| 芯片显示 | [misc-typhoea-archery.js](../../../../apps/web/src/runtime/misc-typhoea-archery.js) · `chipView` |
| 模拟关卡组 | [misc-typhoea-archery.js](../../../../apps/web/src/runtime/misc-typhoea-archery.js) · `simLevelGroupId` |
| 地区入口 | [region.js](../../../../apps/web/src/runtime/region.js) · `buildArcheryData` |

## 修改与排查

页首沿用 `ake-ui-detail-header`。时间及地区链接放在 `AKEUI.metaGrid`，等级、日训、芯片和词缀对照使用 `AKEUI.section` 和 `AKEUI.dataTable`，模拟训练用 `AKEUI.card`。训练内芯片使用 `AKEUI.materialItem`，奖励复用 [misc-task-rewards.js](../../../../apps/web/src/runtime/misc-task-rewards.js)。

页首通过 shootingRangeLimitedActivityId 读取限时试炼任务，同一 panelId 和 detailJumpId 的后续活动提供常驻靶场时段。时间使用 TimeRangeTable 的国服记录，链接跳转至对应活动。

页首把地区和等级数量放在一起。内容宽度充足时，时间字段使用两倍的列宽。手机端的时间字段横跨两列，并允许按日期端点换行。

等级解锁看 unlockLevel、upgradeQuestId；模拟训练按 simLevelGroupId 和 simLevelId 查组与关卡。原始字段 Lockedchips 有大小写要求。

改芯片或奖励名称要沿芯片或物品关联；普通模式沿用无 ID 的缺失文案。修改通用关卡含义时与 region.js 的 buildArcheryData 对照。

[模块索引](../../index.md) · [项目记忆](../../../memory.md)
