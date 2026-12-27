---
name: recipe-flow-viewer
description: 维护 AKEDatabase 的配方流程查看器模块（recipe_flow_viewer）。normalizeRecipes 将制造机、手工、枢纽、装备、飞船等来源转换为输入和产出；同一物品分别索引生产它的配方与消耗它的配方。
---

# 配方流程查看器

normalizeRecipes 将制造机、手工、枢纽、装备、飞船等来源转换为输入和产出；同一物品分别索引生产它的配方与消耗它的配方。

## 从哪里开始

- 注册入口 `/?plugin=recipe_flow_viewer`，默认位于「工业与建设」。页面在[RecipeFlowViewerPage.vue](../../../../apps/web/src/pages/RecipeFlowViewerPage.vue)。
- 相关脚本包括 [misc-recipe-flow-viewer.js](../../../../apps/web/src/runtime/misc-recipe-flow-viewer.js)。
- 内嵌与独立页面共用 RecipeFlowViewerPage 和控制器。内嵌模式由物品详情指定主物品，切换链路或查看百科调用物品页的 select 并复用画布。独立入口提供搜索与物品 ID 定位。
- 搜索结果、画布物品节点和检查器材料沿用本页选择逻辑，原生链接在内嵌时指向 v3_item，独立时指向 recipe_flow_viewer。画布拖动命中判断同时识别按钮和链接。
- 页面以独立模块注册，由[全站模块控制器](../../../../apps/web/src/runtime/module-controller.js)挂载。条目直链的 ID 通过 `context.routeId` 传入。

## 源码定位

| 修改点 | 文件与搜索词 |
| --- | --- |
| 来源统一 | [recipe-data.js](../../../../apps/web/src/runtime/recipe-data.js) · `normalizeRecipes` |
| 流程图 | [misc-recipe-flow-viewer.js](../../../../apps/web/src/runtime/misc-recipe-flow-viewer.js) · `renderProductionGraph` |
| 图像导出 | [misc-recipe-flow-viewer.js](../../../../apps/web/src/runtime/misc-recipe-flow-viewer.js) · `exportGraphPng` |

## 修改与排查

缺少路径先对照 normalizeRecipes 的来源和稳定物品 ID，再查看 renderProductionGraph 与 layoutDownstreamItem。替代配方、多输入多输出、循环与重复节点需保留可追溯关系。

PNG 导出由 exportGraphPng 按需加载 html-to-image，读取实际绘制的完整图，按原尺寸取消视口缩放。SVG 连线使用自身的绘制属性，外部图片装饰使用可内嵌的 DOM 图层。滚轮每次增减 10 个百分点，物品点击区和连线端点按 120×120 背景层排布。修改节点布局、缩放或导出先读开发 skill 的 references/recipe-flow.md。

界面对应游戏 WikiCraftingTree。loadPanelLayout 直接读取固定路径的主面板 Prefab，从嵌入组件的 RectTransform 和配置读取节点尺寸、行距、展开按钮间距与缩放范围。图块、主物品标记与开关图取自原版 Wiki Sprite。三维背景采用静态近似。鼠标和触屏共用平移、焦点缩放与底部详情。缩放下限同时检查已展开图的完整宽高与当前画布的可用宽高，扣除打开的底部详情；选中底板与切换按钮按游戏组件 237×218、208×48 的尺寸随图缩放。

初次打开查看器或在杂项入口切换主物品时，横向取景以可见画布宽度的 60% 为目标，为紧邻的下游设备和产物预留空间。空间变窄时取景靠近中线，实际位置受画布滚动范围限制。物品详情内嵌查看器切换主物品时保留画布滚动位置，并受新图边界限制。取景沿用当前缩放和图块尺寸。

标题栏和画布共用一个主题外框，标题栏底部用主题边线分隔。主物品使用通用 Tag，全屏和导出使用通用图标按钮。独立入口搜索用通用输入框、目录行和空状态，支持方向键选择、回车确认和 Escape 收起。物品页内嵌时外框和上方详情内容共用横向内边距值。全屏时隐藏外框和圆角，保留标题栏分隔线。

拖动、滚轮缩放和触控捏合用 `requestAnimationFrame` 合并输入。连续同向滚轮保留累计步数并按最新光标位置缩放，反向滚轮、手势切换和释放触点前先处理待执行输入，重绘图和卸载时清理待执行更新。

内嵌与独立查看器在 800 px 及以下使用较短的画布和较小的初始缩放。默认保留页面竖向滑动与画布内的节点点选，启用「拖动缩放」后由画布接管手势。再次点击、按 Escape 或切换全屏均退出此模式。窄屏的选中详情显示在画布下方，节点选中状态与拖动缩放开关独立。全屏时可直接操作画布。

重复分支开关在节点左侧使用 80×80 点击区，内部以 46×46 绘制底板与原有开合贴图。两类分支开合共用逻辑，重绘后以关联物品节点为滚动定位基准并恢复开关焦点。入场与展开沿用同一 CSS 淡入动画，分别读取 Prefab 的 ALPHA_ANIM_TIME 和 EXPAND_ANIM_TIME。展开通过稳定的节点与连线 ID 只淡入新增元素，收起直接更新画布，导出时结束分支淡入。系统启用减少动态效果时跳过动画。

物品节点、机器和分支开关沿用画布内的主题悬停色，使用 .16s ease 过渡，遵从减少动态效果偏好。物品节点用固定的半透明稀有度渐变叠在可过渡的底色上，设为默认配方按钮用透明度切换贴图层。物品和贴图开关的焦点外圈绘制在可见图块上。详情底栏的百科、教学和材料控件继承通用按钮的悬停、焦点和主题样式。

物品节点用 `AKEUI.materialItem` 的方形变体产生按钮与图标底板，配方树覆盖底板尺寸和渐变。主物品标记、选中、重复分支及点击事件由查看器维护。

内嵌和独立查看器共用底部详情。只有具备图标或操作时才占用对应空间，正文使用剩余宽度。配方投入和产出根据详情正文的可用宽度决定横排或上下排列，沿用通用紧凑物品图块和点击行为。

按全解锁、关卡外、无置顶处理。producerList 按物品读取本浏览器的手动默认配方，失效时回到 WikiDefaultCraftTable 及游戏的非手工优先规则。展开其他配方后可直接设置默认。物品切换依据 WikiEntryDataReverseTable，设施通过 FactoryBuildingItemReverseTable 反查物品。WikiCraftJumpTable 的黑盒关联通过 DungeonSeriesTable 匹配站内副本，相关教学仅在 showHidden 开启且有对应教学时显示。底栏显示物品图、名称、主题稀有度色带、描述及查看百科，配方的投入和产出用紧凑底板；切换制造链路放在选中节点下方，其他配方展开后在设施节点上方设置默认。

维护资源时使用 ake-data-tool 的 `prefabs --prepared-vfs --scope wiki-crafting-tree`，覆盖主面板、两个组件、Wiki 场景与相机灯光。该命令完成本地解析与发布；远端 Prefab 同步使用相同正则的 plan_asset_sync 与 sync_assets。

专项依据见[配方画布约定](../../../akedatabase-development/references/recipe-flow.md)。

[模块索引](../../index.md) · [项目记忆](../../../memory.md)
