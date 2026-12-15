---
name: inn
description: 维护 AKEDatabase 的缘缘庄模块（inn）。经营和农牧在一个目录内。
---

# 缘缘庄

经营和农牧在一个目录内。life-catalog.js 的 definitions.inn 合并农牧定义。inn.js 将目录分成餐饮与主题、经营成长、农牧生产三组。分组标题使用 `ake-ui-tree__section-header`，分类和搜索结果沿用 `AKEUI.directoryItem` 的常规实体布局。搜索命中条目时可直接定位卡片。

## 从哪里开始

- 注册入口 `/?plugin=inn`，普通入口。页面在[InnPage.vue](../../../apps/web/src/pages/InnPage.vue)。
- 相关脚本包括 [table-data.js](../../../apps/web/src/runtime/table-data.js)、[ake-catalog.js](../../../apps/web/src/runtime/ake-catalog.js)、[life-catalog.js](../../../apps/web/src/runtime/life-catalog.js)、[inn.js](../../../apps/web/src/runtime/inn.js)。

## 源码定位

| 修改点 | 文件与搜索词 |
| --- | --- |
| 经营和农牧目录 | [life-catalog.js](../../../apps/web/src/runtime/life-catalog.js) · `definitions.inn` |
| 刷新商品消耗 | [life-catalog.js](../../../apps/web/src/runtime/life-catalog.js) · `InnGoodsRandomTable.goodsId` 关联 `ShopGoodsTable`，取 [shopGoodsPrice](../../../apps/web/src/runtime/shop-price.js) 返回的 `current` |
| 制作原料与解锁 | [inn.js](../../../apps/web/src/runtime/inn.js) · `recipe` |
| 分类卡片挂载 | [inn.js](../../../apps/web/src/runtime/inn.js) · `mountDetail` |

## 修改与排查

菜品价格取 price，制作时间取 timeCost；材料 ingredient 与 ingredientNum 按位置配对，长度失配会留下诊断。主题解锁沿 unlockTopicId 查 InnTopicTable。

菜谱、饮品和农牧数据使用 AKEUI 卡片、属性格和材料标签。经营主题保留原图、菜单要求及评分奖励，详细属性用公共折叠栏。类别与菜品特性可双向跳转，饮品共用 `recipeCategory` 读取条目或 InnManagementConst 的类别配置。

干员加成分爱好与属性两组展示，旧 chef 条目定位其首个可用加成。较大类别分批渲染，修改卡片时保留切换类别后取消旧批次的行为。

“经营时段”入口为 `group:schedule`。ActivityInn 面板和与 InnManagementConst.teachingQuestId 共享引导任务的活动分别显示开放时段，保留限时与后续常驻同名记录。ActivityConditionalMultiStageTable 的 timeId 与 showTimeId 分别对应阶段和日历。食有老饕读取 privateChefOpenTime 与 privateChefUnlockLevel，时间只使用国服配置。时间范围复用 `formatCnRangeParts`，窄屏按完整日期时间换行。

窄屏将经营主题的横幅放在标题上方，经营与农牧属性使用双列。搜索命中的卡片在当前批次插入后即获得焦点，后续批次继续渲染。

[模块索引](../index.md) · [项目记忆](../../memory.md)
