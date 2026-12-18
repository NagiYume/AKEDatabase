---
name: equip
description: 维护 AKEDatabase 的装备模块（v3_equip）。equipManifest / equipDetail 联结 EquipSuitTable、EquipTable 和 ItemTable。
---

# 装备

首页用 EquipTable 的单件键判断新增，当前 EquipSuitTable.equipList 映射至套装，独立装备进入 suit_none。equip.js 的 data-equip-detail-id 和 data-equip-piece 用于首页进入套装后定位单件。

[版本变更](../version-changes/SKILL.md)　分开匹配套装和装备子项，属性强化值与套装技能在详情原位标记。套装同时包含新旧改动时显示双标签。单件卡片与筛选结果用 entityChanges 按装备 ID 匹配两个集合。

equipManifest / equipDetail 联结 EquipSuitTable、EquipTable 和 ItemTable。目录按套组组织，收录和版本新增判断仍需落实到单件装备，包含未归组装备。

## 从哪里开始

- 注册入口 `/?plugin=v3_equip`，普通入口。页面在[EquipPage.vue](../../../apps/web/src/pages/EquipPage.vue)。页面通过 AKEV3.manifest 和 AKEV3.detail 按模块及条目 ID 读取数据。
- 相关脚本包括 [table-data.js](../../../apps/web/src/runtime/table-data.js)、[module-overview.js](../../../apps/web/src/runtime/module-overview.js)、[ake-advanced-links.js](../../../apps/web/src/runtime/ake-advanced-links.js)、[equip.js](../../../apps/web/src/runtime/equip.js)。

## 源码定位

| 修改点 | 文件与搜索词 |
| --- | --- |
| 套装与独立部件 | [table-data.js](../../../apps/web/src/runtime/table-data.js) · `equipManifest` |
| 关联材料与属性 | [table-data.js](../../../apps/web/src/runtime/table-data.js) · `equipDetail` |
| 获取方式 | [equip.js](../../../apps/web/src/runtime/equip.js) · `renderAcquisition` |

## 修改与排查

筛选异常要用命中的具体部件核对词条，详情再汇总套装技能、精锻和获取来源。改制造材料沿 EquipFormulaTable.level → EquipFormulaChainTable.chainList 查所有材料组合。

窄屏复用三列总览、公共目录抽屉和吸顶章节导航。词条结果按套组分组，从目录选组可定位到该组结果。单件装备卡片窄屏通栏，基础至精锻 +3 在同一行显示。制造消耗、精锻保底及精锻推荐在窄屏用共用预览对话框显示浮层内容，桌面继续使用浮层。

装备的制造消耗弹层和物品详情共用 equipmentRecipeVariants 与 recipe-row.js。每个输入方案单独一行，包含货币、材料和成品链接。模板箱点位涉及按需读取 LevelData，避免为目录提前加载。

单件装备的试用关联按奖励键匹配 ActivityCharTrial：rewardId 描述试用活动实际奖励，equipRewardId 描述装备奖励预览，二者均按所属活动读取国服时段。保留同装备对应的多期试用。

专项依据见[装备配方契约](../../akedatabase-development/references/data-contracts.md)。

## 条目标签筛选

装备详情属性名称可按副属性槽位触发目录筛选，继续使用 equipmentAttrKey 与对应槽位按钮。

[模块索引](../index.md) · [项目记忆](../../memory.md)
