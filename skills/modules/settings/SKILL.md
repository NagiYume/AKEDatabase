---
name: settings
description: 维护 AKEDatabase 的全局设置模块（settings）。侧栏底部的设置按钮与弹窗主要在 index-app.js。
---

# 全局设置

首次加载由 apps/web/index.html 同步读取 `akedata-theme` 并在 html 上设置 `data-ake-theme`。默认、重置和已有 `light` 偏好使用新版亮色，`classic` 使用旧版亮色。两种亮色只请求 light.css，首页和模块共用所选配色。仅 `yellow` 和 `dark` 追加同名样式表。首屏按构建注入的 appversion 请求样式。main.js 等样式就绪、失败或超时后放行。

apps/web/src/themes.js 提供 App.vue 全局弹窗、Home.vue 教程和 SettingsPage.vue 独立设置页的选项与当前值。runtime/index-app.js 的 setTheme 同步根节点、主题样式、控件和本地偏好。增减主题时同步核对 index.html 的首屏识别、底色、样式请求和 `settings.themes` 翻译。修改主题底色时核对三份 CSS 的 `--ake-shell-content`。

「显示版本间数据改动」关闭时保留新增标签范围，开启时改为「用于比较的基准版本」。App.vue 的两个字段由 index-app.js 的 updateComparisonFields 切换。基准上方的「显示配置文件改动」由 updateConfigurationChangesVisibility 控制，仅在「显示版本间数据改动」与「显示隐藏模块」同时开启时可见。隐藏该项时保留 `akedata-showConfigurationChanges` 偏好，默认及重置后关闭。ake-data-source.js 按游戏版本和热更新号取严格更早的候选，失效选择回退至最近的早期版本，无候选时不比较。详情吸顶栏用 changeComparison 写入同一数据版本与 `akedata-comparison-baseline`，重载使各模块一致。见[版本变更](../version-changes/SKILL.md)。

「新条目的打开方式」在全局设置与独立设置页均紧跟页面样式。navigation.js 的 entryOpenModes 按 never、cross-module、always 排列。旧开关会自动保存默认值，无法判断用户是否主动选择，因此升级、缺键、非法值和重置均使用第二项。沿用 MobileDrawer 的 1000 px 分界，桌面与窄屏分别保存到 `akedata-entryOpenMode`、`akedata-entryOpenMode-mobile`。弹窗关闭时按布局保存各自的草稿，独立设置页立即保存。其他标签页的更新保留未保存的草稿。

index-app.js 按当前挂载模块判断跨模块，与地址栏同步开关无关。只改变打开方式时不向业务页面广播 globalConfigChanged。目录和任务段仍在页内选择，右键、中键和组合键保留[原生条目链接](../misc/SKILL.md)行为。

侧栏和移动底栏的设置入口由 index-app.js 打开。App.vue 的全局设置和网站公告共用 MobileDrawer，窄屏贴底滑入，宽屏居中。设置关闭前沿用 index-app.js 的校验和保存流程。独立 SettingsPage.vue 页面绑定主题、条目打开方式、首页小人和隐藏模块开关。模块固定、布局恢复和更新提醒由 module-menu-preferences.js 持久化。

「显示首页小人」在全局弹窗和独立设置页共用 navigation.showHomeMascot。index-app.js 在加载首页前读取 `akedata-showHomeMascot`，切换时立即保存，默认和重置后开启。Home.vue 通过 HomeWordmark.vue 的 showMascot 同时控制桌面互动和静态图，保留字标交互。

设置文案在 apps/web/public/public 下的 14 份 i18n.json 同步维护。除 `settings.*` 和 `modules.settings.*`，核对侧栏 `dashboard.settings`、抽屉 `modules.catalog.close`、`tutorial.replay`、`versionDiff.noEarlier`、`errors.startup` 和版本信息。下拉框通过 aria-labelledby 关联翻译后的标签。版本选项只翻译显示名称，保存值仍为 `latest`。窄屏同时检查弹窗和独立设置页的长按钮、版本号及开关。

「固定到常用」和侧栏共用 `navigation.configurable` 的模块名。维护 [manifest.json](../../../apps/web/public/plugin/manifest.json) 的 `title` 及各语言包对应的 `modules.*.title`，不在设置页另存译名。固定状态按模块 ID 保存，隐藏和令牌权限仍按清单过滤。

怪物属性通过 `akeLoadMaps()` 读取当前语言的 `maps.json`。各语言的 `ATTR_MAP` 按属性编号维护显示名，`ATTR_MAP_EN` 是计算与反查用的技术枚举，跨语言保持一致。对照 `AttributeShowConfigTable[编号].list` 中 `attributeModifier = 9` 的 `name.id` 和同版本的 `I18nTextTable_*` 核对用词。多个编号可能共用游戏文本，保留承伤系数、抗性系数、抗性和减免的语义区别。未找到名称时保留编号和已有枚举。开发环境刷新页面时重新读取映射，发布环境沿用网站版本缓存。

## 从哪里开始

- 注册入口 `/?plugin=settings`，底部设置。页面在[SettingsPage.vue](../../../apps/web/src/pages/SettingsPage.vue)。
- 相关脚本包括 [index-app.js](../../../apps/web/src/runtime/index-app.js)、[SettingsPage.vue](../../../apps/web/src/pages/SettingsPage.vue)。

## 源码定位

| 修改点 | 文件与搜索词 |
| --- | --- |
| 打开和保存全局设置 | [index-app.js](../../../apps/web/src/runtime/index-app.js) · `openSettings`、`closeSettingsModal` |
| 显示隐藏模块 | [index-app.js](../../../apps/web/src/runtime/index-app.js) · `modalShowHiddenCheck`、`toggleShowHidden` |
| 怪物属性项目 | [index-app.js](../../../apps/web/src/runtime/index-app.js) · `modalEnemyAttrEnabled` |
| 模块内基础控件 | [SettingsPage.vue](../../../apps/web/src/pages/SettingsPage.vue) · `onActivated` |
| 常用与全部预加载 | [PrimaryPreload.vue](../../../apps/web/src/PrimaryPreload.vue) 与 [primary-preload.js](../../../apps/web/src/primary-preload.js) · `preloadPrimary`、`preloadAll` |

## 修改与排查

「强制刷新网页缓存」先停止预加载，再由 runtime/ake-cache.js 的 forceRefresh 清理本站内存和 IndexedDB 的响应缓存，保留设置及浏览记录。当前历史条目的 `akeRefreshMetadata` 标记在重载后由 main.js 读取并移除。只有 version.json、数据源根清单和按需加载的 asset-sync-index.json 使用刷新时间戳。其他资源继续按网站版本、游戏版本路径或共享资源 revision 正常缓存。Service Worker 只接收数据源与共享 revision。首页的 refreshLatest 仍可独立回查根清单。

全局弹窗与独立设置页共用两个手动预加载按钮和同一任务队列。常用模式把 `navigation.primary` 的快捷方式还原为所属模块，与 `navigation.configurable` 交集去重。全部模式使用 `navigation.configurable`、`navigation.top` 和 `navigation.bottom`，沿用权限与隐藏设置，排除外链。关闭弹窗继续执行。停止、当前范围内模块集合变化或强制刷新时停止派发，已发出的公共请求可继续供其他页面使用。

页面只执行 `importPageModule`，不调用 prepare、挂载、控制器或详情接口。按 [用表清单](../../../apps/web/src/runtime/search-index.js) 的 tables 读取当前版本，存在 comparison.baseline 时另取 baselineTables。页面导入与表任务交错派发，最多八个任务并发。全部模式另取当前语言的 `maps.json`、资产索引和[全站搜索](../search/SKILL.md)的引用索引。公共文本映射和表请求同时启动，经公共加载器合并，同用八个请求槽位，排队时优先处理前台请求。表通过 AKEV3.table 进入正常缓存。预取失败不记入当前页面缺失提示；错误和未登记依赖不能显示为全部成功。不要预取 Json、Prefab 或图片，也不以预加载成功代表页面已渲染。

改主题、数据版本、怪物属性项目、打开新标签页等用户日常操作，先定位首页弹窗控件及其配置读写，再找使用该配置的具体模块。

「显示隐藏模块」切换后立即生效，配置保存到 `akedata-showHidden`，并通过 `globalConfigChanged` 通知模块。

「允许匿名访问统计」在 App.vue 与 SettingsPage.vue 共用 navigation.visitorAnalytics。runtime/visitor-analytics.js 监听 `akedata-visitorAnalytics`，关闭时清空待发队列、停止心跳、删除 `akedata-visitor-id` 并同步其他标签。普通设置重置保留退出选择。浏览器 GPC 或 DNT 强制关闭。仅正式站和测试站 HTTPS 启用，首页状态检查不受此开关影响。runtime/index-app.js 在首页与模块成功进入、条目标题可识别、外链模块跳转时通知统计，排除口令模块及搜索词。采集地址、站点来源和字段变更须同步相邻 AKE-Metrics 的 metrics/visitors.py、deploy/analytics.nginx.conf 及 deploy/VISITORS.md。

全局设置弹窗底部的「重读新手教程」由 App.vue 提供，index-app.js 走既有设置保存流程后返回首页并启动 onboarding.js。根 `version.json` 的 `tutorial` 布尔值控制教程，false 时隐藏重读入口并阻止教程启动。首次完成或跳过状态记录在 `akedata-tutorial-v1`。教程中设置项仍使用现有控件、保存及数据版本切换流程，临时展示隐藏的长图导出入口使用独立的界面标记。

属性列表首次展开时由 `loadEnemyAttrOptions` 创建，临时收起时保留勾选，加载失败时可再次展开重试。关闭设置时只从加载完成的列表读取勾选编号，避免空列表覆盖已保存的选择。单项和全局重置共用 `resetLevelSettings` 与 `resetEnemyAttrSettings`。属性重置先更新配置，再回填控件，确保稍后完成的加载也使用默认值。属性勾选异常时核对 modalEnemyAttrEnabled 和下游怪物渲染。页面共用的抽屉外壳在 MobileDrawer.vue，设置表单在 App.vue。

[模块索引](../index.md) · [项目记忆](../../memory.md)
