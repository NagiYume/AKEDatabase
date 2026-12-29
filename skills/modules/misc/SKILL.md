---
name: misc
description: 维护 AKEDatabase 的常用区、分类导航、模块快速匹配及模块更新提醒。
---

# 模块导航

## 原生条目链接

有直链的条目用带 href 的 a 元素。index-app.js 的 entryAttributes 生成受[条目打开方式](../settings/SKILL.md)控制的链接。linkedEntry 也识别正文中同站点的 plugin 和 id 链接。捕获阶段按规范化模块名判断是否新开标签，冒泡结束仍未被业务处理的链接交给 openModule。技能等级和 Buff 来源参数随直链传递。外链、下载和锚点不交给模块路由。

ModuleOverview.vue 和档案起始页在 entryAttributes 上另加 data-ake-local-select，留在当前页时由模块执行原选择操作。纯页内选择用 selectionAttributes 或明确声明 data-ake-entry-target="self" 并绑定本地回调。右键、中键和组合键交给浏览器。module-controller.js 的 createModuleController 暴露 canSelectEntry 和 selectEntry，复用页面时优先调用实例的 onRoute 或 select，无需目标出现在当前筛选列表。

AKEUI.directoryItem 同时传 plugin 和 shortcutId，副本与影拓丰碑按实际模块传值。CatalogList、ItemDirectory、技能与 Buff 树及生成器目录保留 data-ake-shortcut-id。自定义日历、时间轴和画布使用各自的条目 ID，只有声明条目或快捷方式的本地选择链接才参与常用区拖动。无独立路由的筛选、折叠和分组操作仍用按钮。

## 启动与页面导航

桌面主菜单和各模块目录共用 [sidebar-resize.js](../../../apps/web/src/runtime/sidebar-resize.js) 的右侧分隔线。单击或聚焦后按 Enter、空格，在最小宽度与收起前宽度间切换。单击等待 250 ms 以保留双击重置，指针移动达到 4 px 按拖动处理。判断收起状态用 minWidth，compactThreshold 仅控制紧凑样式。`akedata-sidebar-widths` 按 `main` 和 `module:<模块 ID>` 分开保存宽度，收起时同名键加 `:restore` 记录恢复值。切换模块保留这两个值，重置时一起清除。移动抽屉隐藏分隔线。

首屏侧栏和移动底栏由 App.vue 根据 navigation.ready 或 navigation.error 显示，预留布局，图标独立加载。首个页面的空容器与目录详情的单一加载状态复用 startupStatus 和 ake-cache.js 的进度条。内容、空态或错误出现后立即交给模块，模块占位超过 8 秒也交回自身进度。站内切换保留 PageStatus。

index-app.js 并行请求模块清单和语言包。直链按清单、权限和隐藏设置提前导入页面代码，prepare 和挂载由 openModule 管理。首页独立导入，异步回调检查导航代次。首页不批量预加载其他模块，也不单独预取文本映射。首页展示的活动、寻访与新增数据仍按需读取。首次进入模块时由 loadModuleContent 启动富文本配置加载。首页渲染不等网站版本元数据，教程和自动公告等待版本确认。模块内文字匹配同步初始化，拼音词库后台加载，由 ake-module-search.js 在就绪时更新 Vue 筛选及仍有效的目录输入。

[首页](../../../apps/web/src/Home.vue) 挂载期间通过 navigation.homeActions 向 App.vue 提供首页定位、聚焦搜索和最近浏览操作。桌面侧栏的 #brandHome、#moduleListContainer 和 .sidebar-footer 并列。AKEData 标志固定在顶部，公告、设置、导出固定在底部。只有中间的首页导航和模块目录共用 #moduleListContainer 下的 .module-list 滚动容器，保留拖动时的自动滚动。顶部入口不随滚轮方向切换。sidebar-resize.js 在 .sidebar-navigation 上设置窄栏内边距。首页和最近浏览分别跳转至首页顶部和浏览记录。首页和子页统一使用 nav.favorites 显示「常用」。桌面端都显示常用编辑按钮、资料库标题和底部公告、设置、导出，导出受全局开关控制。navigation.openSettings 和 openAnnouncement 由 index-app.js 提供，手动打开公告不切页，自动弹出仍限于首页。全站搜索按钮与 Ctrl / Cmd + K 共用 App.vue 的 openSearch，在首页聚焦正文搜索框，其他页面直接打开 search，已在搜索页时保留结果并聚焦关键词。首页入口跟随 navigation.configurable，原有分类、权限和固定方式仍由 index-app.js 管理。浏览记录复用当前路由和目录 shortcutId，跳过令牌模块，按数据源、版本、语言及隐藏状态在本机去重保存最多 40 条。新增与版本选择规则见[版本变更](../version-changes/SKILL.md)。

首页网站信息放在最近更新右侧，窄屏排在继续浏览下方。首页按 dashboard 容器宽度调整排版，低于 800 px 时搜索框独占一行，580 px 及以下将活动合并为分组列表。[首页状态](../../../apps/web/src/HomeDataStatus.vue) 的浮层展示版本号和更新时间，Latest 另展示服务状态、上次同步时间、下次同步倒计时及状态页入口。触屏点击使用 ake-ui.js 的浮层固定和关闭逻辑。[轮询与版本切换](../version-changes/SKILL.md)由状态组件管理。公告抽屉在移动端回焦 homeMobileTipButton，桌面端回焦 homeTipButton。域名、联系信息、合作项目链接与[关于](../about/SKILL.md)保持一致，AKEBluePrint 取模块清单的 externalUrl。页脚 homeUpdateCountdown 由 renderHomeCountdown 按站点版本中的 totime 和 desc 渲染，不能在容器上绑定静态 data-i18n，否则异步翻译会覆盖已写入的内容。

在 [统一模块清单](../../../apps/web/public/plugin/manifest.json) 注册业务模块。声明稳定的模块 ID、`page` 或 `externalUrl`、`category`、`priority`（分类内升序）。只有默认常用模块填写数字 `favoriteOrder`。分类键为 `combat`、`industry`、`play`、`archive`、`tools`、`more`，缺失或未知时归入「更多」。分类名称维护在中英文 `nav.categories`，顺序与代表图标来自 index-app.js 的 `categoryIcons`。旧的 `?plugin=misc` 路由进入站内 404。

桌面侧栏与移动抽屉共用常用和分类列表。固定的模块只在常用出现，取消固定后回到原分类。「任务与档案」默认以[任务](../mission/SKILL.md)开头。「战斗与挑战」中[战斗](../combact/SKILL.md)的分类优先级最高，危机合约之后依次为 Skill、Buff。一次展开一组，`akedata-expandedCategory` 记录选择，进入分类模块时自动展开对应组。空分类隐藏。手机端常用区为三列网格。快捷方式保留在常用区，模块仍可在所属分类中出现。

站内入口使用 `?plugin=<模块ID>`，条目使用 `?plugin=<模块ID>&id=<条目ID>`。例如名片主题直接带主题 ID。独立页面根节点使用 `data-ake-module="<模块ID>"`；控制器从 `context.root` 访问自己的页面。搜索按可见的模块和数据关联归属，菜单位置由用户设置。

全局设置弹窗提供固定、恢复默认布局和更新提醒。未读标记显示在模块上，折叠分类汇总数量，不改变常用区布局。需要提醒站内模块更新时，在该模块记录填写或更改字符串 `updateMarker`，可用当次发布的 `appversion`。同一个模块的每次提醒使用不同的值。更新提醒默认关闭，启用时按当前清单建立基线。已读按模块 ID 和标记保存。

新手教程在 index-app.js 确定首页路由后启动，流程由 [onboarding.js](../../../apps/web/src/runtime/onboarding.js) 维护，包括公告协调、真实 DOM 高亮和跳过。拖放体验读取导航提交前后的干员所属列表和索引，检查列表内排序、切换固定状态、移到常用首位；快捷方式按模块和条目 ID 检测。移动端模块菜单提供返回首页入口，触屏拖动步骤提供分步操作演示。

桌面端可用图钉切换固定状态，拖到正文区松手也可切换。可拖到常用区插入指定位置，或在所属分类内换位。Esc 取消。常用排序沿用 `order.primary`，分类内排序使用 `order.secondary`，旧版已明确固定或取消的偏好优先。恢复默认布局保留条目快捷方式。常用预加载取常用模块与快捷方式所属模块，全部预加载取当前有权访问的站内页面，见[设置](../settings/SKILL.md)。

[ModuleSearch.vue](../../../apps/web/src/ModuleSearch.vue) 从通过可见性检查的 `navigation.configurable` 匹配模块名及分类，方向键选择建议，输入框回车执行全站搜索。移动菜单打开时 Ctrl / Cmd + K 优先聚焦菜单内搜索框。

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
