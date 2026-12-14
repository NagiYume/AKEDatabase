---
name: misc
description: 维护 AKEDatabase 的常用区、分类导航、模块快速匹配及模块更新提醒。
---

# 模块导航

在 [统一模块清单](../../../apps/web/public/plugin/manifest.json) 注册业务模块。声明稳定的模块 ID、`page` 或 `externalUrl`、`category`、`priority`（分类内升序）。只有默认常用模块填写数字 `favoriteOrder`。分类键为 `combat`、`industry`、`play`、`archive`、`tools`、`more`，缺失或未知时归入「更多」。分类名称维护在中英文 `nav.categories`，顺序与代表图标来自 index-app.js 的 `categoryIcons`。旧的 `?plugin=misc` 路由进入站内 404。

桌面侧栏与移动抽屉共用常用和分类列表。固定的模块只在常用出现，取消固定后回到原分类。一次展开一组，`akedata-expandedCategory` 记录选择，进入分类模块时自动展开对应组。空分类隐藏。手机端常用区为三列网格。快捷方式保留在常用区，模块仍可在所属分类中出现。

站内入口使用 `?plugin=<模块ID>`，条目使用 `?plugin=<模块ID>&id=<条目ID>`。例如名片主题直接带主题 ID。独立页面根节点使用 `data-ake-module="<模块ID>"`；控制器从 `context.root` 访问自己的页面。搜索按可见的模块和数据关联归属，菜单位置由用户设置。

全局设置弹窗提供固定、恢复默认布局和更新提醒。未读标记显示在模块上，折叠分类汇总数量，不改变常用区布局。需要提醒站内模块更新时，在该模块记录填写或更改字符串 `updateMarker`，可用当次发布的 `appversion`。同一个模块的每次提醒使用不同的值。更新提醒默认关闭，启用时按当前清单建立基线。已读按模块 ID 和标记保存。

新手教程在 index-app.js 确定首页路由后启动，流程由 [onboarding.js](../../../apps/web/src/runtime/onboarding.js) 维护，包括公告协调、真实 DOM 高亮和跳过。拖放体验读取导航提交前后的干员所属列表和索引，检查列表内排序、切换固定状态、移到常用首位；快捷方式按模块和条目 ID 检测。移动端模块菜单提供返回首页入口，触屏拖动步骤提供分步操作演示。

桌面端可用图钉切换固定状态，拖到正文区松手也可切换。可拖到常用区插入指定位置，或在所属分类内换位。Esc 取消。常用排序沿用 `order.primary`，分类内排序使用 `order.secondary`，旧版已明确固定或取消的偏好优先。恢复默认布局保留条目快捷方式。预加载由常用模块与快捷方式所属模块决定。

[ModuleSearch.vue](../../../apps/web/src/ModuleSearch.vue) 从通过可见性检查的 `navigation.configurable` 匹配模块名及分类，方向键选择建议，输入框回车执行全站搜索。Ctrl / Cmd + K 聚焦可见的搜索框。

| 修改点 | 文件与入口 |
| --- | --- |
| 可见性、分组、页面和条目路由 | [index-app.js](../../../apps/web/src/runtime/index-app.js) · `canOpenModule`、`renderModuleMenus`、`openModule` |
| 常用与分类、拖动和全局设置 | [ModuleMenu.vue](../../../apps/web/src/ModuleMenu.vue)、[ModuleRow.vue](../../../apps/web/src/ModuleRow.vue)、[module-menu-drag.js](../../../apps/web/src/module-menu-drag.js)、[App.vue](../../../apps/web/src/App.vue) |
| 持久化 | [module-menu-preferences.js](../../../apps/web/src/runtime/module-menu-preferences.js) |
| 常用区条目快捷链接 | [module-entry-shortcuts.js](../../../apps/web/src/runtime/module-entry-shortcuts.js) |
| 受控页面的挂载和取消 | [module-controller.js](../../../apps/web/src/runtime/module-controller.js) |

页面继续以 Vite 按需加载。导出 `createController(context)` 的页面使用 `context.routeId`、`context.navigate`、`context.signal` 和清理接口。支持复用页面的控制器可以声明 `cacheController` 并提供 `onRoute(id)` 或 `select(id)`。其他控制器在离开模块后销毁。控制器应等待初始化完成，失败时抛出错误或通过 `mount` 返回 `false`。普通 Vue 页面沿用 KeepAlive 和公共的加载／失败状态，可用 `registerEntrySelector` 登记已加载页面的条目切换入口。布局更改调用导航重绘，页面状态和路由由加载器维护。

桌面可把已有直链的条目拖到常用区，按目标条目的上半区或下半区插到前面或后面。快捷链接和常驻模块共用常用区排序，已保存的快捷链接可再次拖动，也可拖到正文区删除。共享目录通过 `shortcutId` 或 `data-ake-shortcut-id` 提供控制器实际使用的条目 ID，结果和正文可复用已有站内链接。浏览器保存 URL 字符串，片段记录拖动时的显示名称。快捷链接的前缀和图标来自对应的模块入口。普通点击走站内路由，复用已加载模块并按 ID 切换条目。快捷链接的原生地址可在新标签页直接打开。业务条目和索引仍由模块的数据源维护，首页加载快捷链接无需建立全站条目索引。

[模块索引](../index.md) · [项目记忆](../../memory.md)
