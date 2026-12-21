---
name: item
description: 维护 AKEDatabase 的物品模块（v3_item）。itemManifest / itemDetail 从 ItemTable 建立目录和详情，将用途、获取、制造与环境关联到同一物品。
---

# 物品

ItemPage.vue 并行准备公共配置和语言映射，首屏占位由 App.vue 识别 data-ake-overview-host。table-data.js 的 itemRecipes 在详情阶段按需导入 recipe-data.js，按 RECIPE_TABLES 原序取表并复用 normalizeRecipes。

[版本变更](../version-changes/SKILL.md)　比较名称、描述、可见堆叠上限、使用及装备效果等，排除 sortId2 等排序配置。

itemManifest / itemDetail 从 ItemTable 建立目录和详情，将用途、获取、制造与环境关联到同一物品。列表按物品身份查，源配方可能有多个产物及多个输入方案。

## 从哪里开始

- 注册入口 `/?plugin=v3_item`，普通入口。页面在[ItemPage.vue](../../../apps/web/src/pages/ItemPage.vue)。页面通过 AKEV3.manifest 和 AKEV3.detail 按模块及条目 ID 读取数据。
- 相关脚本包括 [table-data.js](../../../apps/web/src/runtime/table-data.js)、[module-overview.js](../../../apps/web/src/runtime/module-overview.js)、[item.js](../../../apps/web/src/runtime/item.js)。

## 源码定位

| 修改点 | 文件与搜索词 |
| --- | --- |
| 来源与用途 | [table-data.js](../../../apps/web/src/runtime/table-data.js) · `itemDetail` |
| 获取途径 | [item.js](../../../apps/web/src/runtime/item.js) · `renderObtainWays` |
| 配方展示 | [item.js](../../../apps/web/src/runtime/item.js) · `renderCraftRecipes` |
| 跨模块跳转 | [item-entry-links.js](../../../apps/web/src/runtime/item-entry-links.js) · [table-data.js](../../../apps/web/src/runtime/table-data.js) 的 `itemDetail` |

## 修改与排查

- [DirectoryDrawer.vue](../../../apps/web/src/DirectoryDrawer.vue) 共用桌面与移动端搜索、稀有度、分类及列表 DOM。搜索和筛选更新目录，确认条目后关闭抽屉。页面持有查询、筛选和选中状态。

描述或数值缺失看 renderProperties / renderUseEffects；材料、产物方向错误看 renderCraftRecipes 和共享适配器。装备模板配方用 equipmentRecipeVariants，工业环境用 factoryEnvironment。

`renderProperties` 使用 `AKEUI.metaGrid` 的自适应布局。数值通过原始值提示节点传入网格，零值照常展示。物品详情一级标题的色带与文字行垂直居中。

筛选、目录标签和总览分组统一使用 `ItemTable.type`，名称取自 `ItemTypeTable[type].name`。筛选按实际物品使用的基础类型 ID 生成并排序，同名的不同 ID 各自成组。物品详情在基础类型旁显示 `ItemShowingTypeTable` 标签。显示类型和基础类型名称相同时共用一个可见标签。

目录保留左侧稀有度色带，稀有度筛选在目录面板。详情主图使用方形物品底板表达稀有度，基础类型按钮放在名称下方。点击或用键盘激活可切换目录的类型筛选，再次激活可清除该项筛选。`ItemShowingTypeTable` 展示类型保留为说明标签，不参与基础类型筛选。

名片主题通过 BusinessCardTopicTable.itemId 关联物品 ID。详情头部按对应主题记录 ID 生成「查看预览」入口，进入杂项名片预览。单条属性限制网格宽度，获取方式沿用紧凑的通用条目列表。

物品详情名称下方展示有对应记录的模块入口。装备以同键 `EquipTable` 确认身份，再按 `EquipSuitTable.equipList` 跳转套装或独立装备组。武器按 `WeaponBasicTable` 的同键记录跳转。设备通过 `FactoryBuildingItemTable.itemId → buildingId` 跳转设施图鉴的 `building:` 条目，并核对 `FactoryBuildingTable` 目标。电池和燃料分别按专表的物品键关联 `battery:`、`fuel:` 条目，同时存在两条关系时保留两个入口。全站搜索共用装备和设施关系。

获取方式中的「掉落敌人」反查 `WikiEnemyDropTable.dropItemIds`，按 `EnemyTable.templateId` 去重并链接敌人详情。缺少展示模板的敌人显示占位文字。[掉落关联](../../../apps/web/src/runtime/enemy-drop-data.js)

物品属性的未获得展示时段来自 ItemTable.notObtainShowTimeId，仅在 notObtainShow 未允许一直展示时适用。礼物流行时段来自同物品键的 GiftItemTable.finishPopularTimeId，并要求 isPopular。isShowPopularFinishTime 为 false 时隐藏截止时间。两者读取国服时段并参与物品版本差分。

物品页与流程图共用 recipe-data.js 归一化的配方。获取方式取产物，参与配方取材料，两组均使用通用卡片网格。recipe-row.js 由物品卡片和装备弹层共用，绘制设备、用时、物品名称、稀有度与数量。投入和产出各自在组内换行，物品页传入当前物品 ID 以高亮对应方块。设备经 FactoryBuildingItemReverseTable.itemId 跳转。所有有配方的条目及工业物品都内嵌流程图。图内切换复用左侧目录的 select，在同一页更新当前条目，按查看器原来的屏幕坐标调整详情滚动。

杂项配方流程查看器会对同批关系建立上下游。新增一种生产来源时，对照两处的方向、单位及替代配方。

配方行通过 `AKEUI.materialItem` 的方形变体展示物品与数量。组内条目用留白分隔，SVG 连线对齐图块中心，耗时显示在线条上方。链接保留 `v2i-craft-item` 和 `data-item-id`，供物品页在当前目录内更新选中的条目。

800 px 及以下，详情和内嵌流程图共用一层横向留白。主图与类型、关联入口同排，属性按可用宽度分列。配方缩小图块和连线间距，保持投入、连线、产出横向排列，各侧材料可换行。内嵌图默认允许从画布上滚动页面，点击「拖动缩放」后才将手势交给画布。

窄屏属性中的时段、图标标记和百科长标识独占一行，标签放在值上方，普通数值仍可并列。物品总览复用通用图标卡片，560 px 及以下沿用共享三列布局，名称按实际行数占用空间，最多显示两行。

[版本比较](../version-changes/SKILL.md)　物品页的目录内容留白是版本栏参照。窄屏正文外层取消内边距时由 data-ake-overview-host 的直接子栏补回，避免其他详情重复叠加。

[模块索引](../index.md) · [项目记忆](../../memory.md)

详情分类按钮与侧栏共用分类键和选中状态。分类按钮及目录名称使用公共游戏富文本展示。
