---
name: recipe-flow-viewer
description: 维护 AKEDatabase 的配方流程查看器模块（recipe_flow_viewer）。normalizeRecipes 将制造机、手工、枢纽、装备、飞船等来源转换为输入和产出；同一物品分别索引生产它的配方与消耗它的配方。
---

# 配方流程查看器

normalizeRecipes 将制造机、手工、枢纽、装备、飞船等来源转换为输入和产出；同一物品分别索引生产它的配方与消耗它的配方。

## 从哪里开始

- 杂项子入口 `/?plugin=misc&id=recipe_flow_viewer`，杂项内。页面在[RecipeFlowViewerPage.vue](../../../../apps/web/src/pages/RecipeFlowViewerPage.vue)。
- 相关脚本包括 [misc-recipe-flow-viewer.js](../../../../apps/web/src/runtime/misc-recipe-flow-viewer.js)。
- 物品详情原位挂载 RecipeFlowViewerPage，与杂项共用控制器。内嵌模式由条目指定主物品，省略搜索框。切换链路或查看百科调用物品页的 select，复用画布并保持查看器在屏幕上的位置。杂项入口保留搜索和按物品 ID 定位。
- 子页面由[杂项控制器](../../../modules/misc/SKILL.md)挂载。条目子路由由父模块传给 `context.routeId`。

## 源码定位

| 修改点 | 文件与搜索词 |
| --- | --- |
| 来源统一 | [recipe-data.js](../../../../apps/web/src/runtime/recipe-data.js) · `normalizeRecipes` |
| 流程图 | [misc-recipe-flow-viewer.js](../../../../apps/web/src/runtime/misc-recipe-flow-viewer.js) · `renderProductionGraph` |
| 图像导出 | [misc-recipe-flow-viewer.js](../../../../apps/web/src/runtime/misc-recipe-flow-viewer.js) · `exportGraphPng` |

## 修改与排查

缺少路径先对照 normalizeRecipes 的来源和稳定物品 ID，再查看 renderProductionGraph 与 layoutDownstreamItem。替代配方、多输入多输出、循环与重复节点需保留可追溯关系。

PNG 导出由 exportGraphPng 按需加载 html-to-image，读取实际绘制的完整图，按原尺寸取消视口缩放。SVG 连线使用自身的绘制属性，外部图片装饰使用可内嵌的 DOM 图层。滚轮每次增减 10 个百分点，物品点击区和连线端点按 120×120 背景层排布。修改节点布局、缩放或导出先读开发 skill 的 references/recipe-flow.md。

界面对应游戏 WikiCraftingTree。loadPanelLayout 按资产索引中的版本和 MD5 读取主面板 Prefab，从嵌入组件的 RectTransform 和配置读取节点尺寸、行距、展开按钮间距与缩放范围。图块、主物品标记与开关图取自原版 Wiki Sprite。三维背景采用静态近似。鼠标和触屏共用平移、焦点缩放与底部详情。缩放下限同时检查已展开图的完整宽高与当前画布的可用宽高，扣除打开的底部详情；选中底板与切换按钮按游戏组件 237×218、208×48 的尺寸随图缩放。

按全解锁、关卡外、无置顶处理。producerList 按物品读取本浏览器的手动默认配方，失效时回到 WikiDefaultCraftTable 及游戏的非手工优先规则。展开其他配方后可直接设置默认。物品切换依据 WikiEntryDataReverseTable，设施通过 FactoryBuildingItemReverseTable 反查物品。WikiCraftJumpTable 的黑盒关联通过 DungeonSeriesTable 匹配站内副本，相关教学仅在 showHidden 开启且有对应教学时显示。底栏显示物品图、名称、RarityColorTable 色条、描述及查看百科；切换制造链路放在选中节点下方，其他配方展开后在设施节点上方设置默认。

维护资源时使用 ake-data-tool 的 `prefabs --prepared-vfs --scope wiki-crafting-tree`，覆盖主面板、两个组件、Wiki 场景与相机灯光。该命令完成本地解析与发布；远端 Prefab 同步使用相同正则的 plan_asset_sync 与 sync_assets。

专项依据见[配方画布约定](../../../akedatabase-development/references/recipe-flow.md)。

[模块索引](../../index.md) · [项目记忆](../../../memory.md)
