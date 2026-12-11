---
name: misc
description: 维护 AKEDatabase 的可配置两级导航、二级菜单按钮及模块更新提醒。
---

# 模块导航

在 [统一模块清单](../../../apps/web/public/plugin/manifest.json) 注册业务模块。使用稳定的模块 ID，声明 `page` 或 `externalUrl`、`defaultMenu`（`primary` 或 `secondary`）及 `priority`（升序）。桌面和手机共用分组。「二级菜单」位于一级菜单底部。桌面在同一个左栏切换一级和二级列表，底部按钮在「二级菜单」和「返回一级菜单」之间切换。提交全站搜索或返回首页时切回一级，选择二级模块后继续显示二级列表。手机在全站模块抽屉中切换列表，浏览二级模块时重新打开抽屉直接显示二级列表。两端从一级切到二级时列表向左滑，从二级切回一级时向右滑，每级保留各自的滚动位置。旧的 `?plugin=misc` 路由进入站内 404。

站内入口使用 `?plugin=<模块ID>`，条目使用 `?plugin=<模块ID>&id=<条目ID>`。例如名片主题直接带主题 ID。独立页面根节点使用 `data-ake-module="<模块ID>"`；控制器从 `context.root` 访问自己的页面。搜索按可见的模块和数据关联归属，菜单位置由用户设置。

全局设置弹窗提供固定、恢复默认布局和更新提醒。需要提醒站内模块更新时，在该模块记录填写或更改字符串 `updateMarker`，可用当次发布的 `appversion`。同一个模块的每次提醒使用不同的值。更新提醒默认关闭，启用时按当前清单建立基线。已读按模块 ID 和标记保存。

新手教程在 index-app.js 确定首页路由后启动，流程由 [onboarding.js](../../../apps/web/src/runtime/onboarding.js) 维护，包括公告协调、真实 DOM 高亮和跳过。拖放体验读取导航提交前后的干员所属列表和索引，累计同层换位、跨层移动，再检查一级首位；快捷方式按模块和条目 ID 检测。移动端模块菜单提供返回首页入口，触屏拖动步骤提供分步操作演示。

桌面拖动模块时，底部按钮显示「移动到一级菜单」或「移动到二级菜单」。拖入按钮范围会切换当前列表，移出后再次拖入可切回。松手时按列表中的插入线保存位置，也可在列表空白处放到末尾。拖到正文区松手可把模块直接移到起拖层级的另一级末尾，正文区会提示目标层级。按 Esc 或在菜单与正文区之外松手会取消并返回开始拖动的层级。位置和顺序随布局偏好保存，「恢复默认布局」按清单重置两者。临时提升的模块始终排在一级固定模块之后，同组可排序。主动把有未读更新的模块拖到二级时保留未读标记，本次更新留在二级。

| 修改点 | 文件与入口 |
| --- | --- |
| 可见性、分组、页面和条目路由 | [index-app.js](../../../apps/web/src/runtime/index-app.js) · `canOpenModule`、`renderModuleMenus`、`openModule` |
| 两级菜单、拖动和全局设置 | [ModuleMenu.vue](../../../apps/web/src/ModuleMenu.vue)、[module-menu-drag.js](../../../apps/web/src/module-menu-drag.js)、[App.vue](../../../apps/web/src/App.vue) |
| 持久化 | [module-menu-preferences.js](../../../apps/web/src/runtime/module-menu-preferences.js) |
| 一级菜单条目快捷链接 | [module-entry-shortcuts.js](../../../apps/web/src/runtime/module-entry-shortcuts.js) |
| 受控页面的挂载和取消 | [module-controller.js](../../../apps/web/src/runtime/module-controller.js) |

页面继续以 Vite 按需加载。导出 `createController(context)` 的页面使用 `context.routeId`、`context.navigate`、`context.signal` 和清理接口。支持复用页面的控制器可以声明 `cacheController` 并提供 `onRoute(id)` 或 `select(id)`。其他控制器在离开模块后销毁。控制器应等待初始化完成，失败时抛出错误或通过 `mount` 返回 `false`。普通 Vue 页面沿用 KeepAlive 和公共的加载／失败状态，可用 `registerEntrySelector` 登记已加载页面的条目切换入口。布局更改调用导航重绘，页面状态和路由由加载器维护。

桌面可把已有直链的条目拖到一级菜单，按目标条目的上半区或下半区插到前面或后面。快捷链接和常驻模块共用一级排序，已保存的快捷链接可再次拖动，也可拖到正文区删除。共享目录通过 `shortcutId` 或 `data-ake-shortcut-id` 提供控制器实际使用的条目 ID，结果和正文可复用已有站内链接。浏览器保存 URL 字符串，片段记录拖动时的显示名称。快捷链接的前缀和图标来自对应的模块入口。普通点击走站内路由，复用已加载模块并按 ID 切换条目。快捷链接的原生地址可在新标签页直接打开。业务条目和索引仍由模块的数据源维护，首页加载快捷链接无需建立全站条目索引。

[模块索引](../index.md) · [项目记忆](../../memory.md)
