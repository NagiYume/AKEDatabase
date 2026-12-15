---
name: spaceship
description: 维护 AKEDatabase 的帝江号模块（spaceship）。舱室按配置关联等级、升级材料、配方、产物与信用兑换。
---

# 帝江号

舱室按配置关联等级、升级材料、配方、产物与信用兑换。后勤筛选从 SpaceshipCharSkillTable.skillList 到 SpaceshipSkillTable，按角色合并、按栏位和等级筛选。

## 从哪里开始

- 注册入口 `/?plugin=spaceship`，普通入口。页面在[SpaceshipPage.vue](../../../apps/web/src/pages/SpaceshipPage.vue)。
- 相关脚本包括 [table-data.js](../../../apps/web/src/runtime/table-data.js)、[ake-catalog.js](../../../apps/web/src/runtime/ake-catalog.js)、[spaceship-skills.js](../../../apps/web/src/runtime/spaceship-skills.js)、[spaceship.js](../../../apps/web/src/runtime/spaceship.js)。

## 源码定位

| 修改点 | 文件与搜索词 |
| --- | --- |
| 舱室目录 | [spaceship.js](../../../apps/web/src/runtime/spaceship.js) · `build` |
| 交互挂载 | [spaceship.js](../../../apps/web/src/runtime/spaceship.js) · `mountDetail` |
| 后勤数据 | [spaceship-skills.js](../../../apps/web/src/runtime/spaceship-skills.js) · `SpaceshipCharSkillTable` |

## 修改与排查

舱室详情查 spaceship.js 的 AKECatalog.mount。效果筛选和强度排序查 spaceship-skills.js；按参数容器、作用对象与单位比较，线索概率提升档位不能直接当最终概率。

等级内的升级材料、配方和奖励使用通用次级标题。配方按 `unlockRecipe` 查培育、采种和制造记录，投入与产出由 `recipe-data.js` 的 `spaceshipRecipeItems` 统一转换。培育记录通过 `seedFormulaId` 在同一卡片里显示关联采种。展示复用 `recipe-row.js` 的 SVG 连线和方形物品图块，制造产物单独显示，物品链接使用站内路由。图块颜色按物品稀有度取当前主题色，缺失时使用组件默认色。

舱室等级的消耗用 AKECatalog.items 的换行横排，属性采用 AKEUI.metaGrid，并保留零值和原始数值提示。属性区复用分节线和格子分隔线，宽屏最多占 74 rem。两组在详情宽度足够时并排。舱室技能表采用 AKEUI.dataTable，干员链接和每条解锁条件在单元格内分别对齐。

多等级舱室在页首生成等级跳转按钮，点击或用键盘确认后将焦点移至对应等级标题。等级解锁区使用通用徽标展示 `unlockAreaText`、`unlockRoomType` 舱室链接和 `unlockPlantingField` 新增种植位数量，徽标最小高度为 26 px，与标题紧凑横排并在空间不足时换行。配方区独立。信用表用 AKEUI.dataTable，物品靠起始端对齐，门槛、奖励数量和兑换倍率靠结束端对齐，保留原始数值提示与物品链接。

舱室目录有明确业务范围，后勤技能仍需保留未分配或未知舱室的数据。扩展某类后勤时参照 TableCfg skill 的 spaceship-skills.md。

后勤页将搜索、重置、舱室多选和显示选项放在同一处。具体效果筛选可展开，按舱室分组并同时显示作用对象与效果。结果仍按干员合并，技能等级和解锁条件跟随对应技能。可比较的效果按每位干员匹配技能的最高值排序，并在对应行突出该数值。线索使用提升档位。结果数量按实际显示的技能行统计，未关联技能不计入干员人数。

后勤搜索使用 `ake-ui-control`，重置使用次要按钮，显示选项使用通用开关。效果栏使用原生 `details` 和公共主题提供的双向 160 ms ease 过渡，遵循减少动态效果设置。

窄屏舱室属性用两列，无投入的配方图块横排。后勤筛选结果沿用同一份表格和干员分组，窄屏逐条显示舱室、技能与解锁条件、效果。舱室内的对照表保留独立横向滚动。

专项依据见[后勤技能案例](../../tablecfg-analysis/references/spaceship-skills.md)。

## 条目标签筛选

后勤技能表中的舱室及可比较效果徽章复用对应筛选按钮，沿用原有选中态和分组规则。

[版本比较](../version-changes/SKILL.md)　spaceship.js 按舱室等级、配方、后勤技能和信用兑换记录比较。配方复用 spaceshipRecipeItems，后勤页由 spaceship-skills.js 在筛选重绘时重新标记。只比较页面可见的值。技能、等级与配方使用 snapshot.child 登记身份，区分新子项与旧值修改。

[模块索引](../index.md) · [项目记忆](../../memory.md)
