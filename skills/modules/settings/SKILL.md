---
name: settings
description: 维护 AKEDatabase 的全局设置模块（settings）。侧栏底部的设置按钮与弹窗主要在 index-app.js。
---

# 全局设置

首次加载主题由 apps/web/index.html 同步读取 akedata-theme，按 vite.config.js 注入的 appversion 和 debugmode 请求基础与所选主题样式，强制刷新沿用同一时间戳。main.js 等两份样式就绪、失败或超时后放行。index-app.js 的 setTheme 同步设置控件并负责后续切换。修改主题底色时同步核对首页启动背景与三份 CSS 的 --ake-shell-content。

「显示版本间数据改动」关闭时保留新增标签范围，开启时改为「用于比较的基准版本」。App.vue 的两个字段由 index-app.js 的 updateComparisonFields 切换。基准上方的「显示配置文件改动」仅在开启隐藏功能时可见，存储键为 `akedata-showConfigurationChanges`，默认及重置后关闭。隐藏功能关闭时保留偏好但停用比较配置。ake-data-source.js 按游戏版本和热更新号取严格更早的候选，失效选择回退至最近的早期版本，无候选时不比较。详情吸顶栏用 changeComparison 写入同一数据版本与 `akedata-comparison-baseline`，重载使各模块一致。见[版本变更](../version-changes/SKILL.md)。

「在新标签页打开条目」沿用 MobileDrawer 的 1000 px 分界。桌面端使用 `akedata-openEntriesInNewTab`，移动端独立使用 `akedata-openEntriesInNewTab-mobile`。新用户和当前布局重置后都默认关闭。index-app.js 在 initTheme 写入主题前检查桌面键，已有值原样保留。缺键且已有 `akedata-theme` 表示旧版访问过但未保存开关，补写原桌面默认值 true。首次访问即使在窄屏也写入桌面键 false，避免下次误判。跨分界时切换当前偏好和控件，弹窗内未保存的修改按布局分别保留。

开关只影响 entryRouteFromTarget 识别的站内条目的普通左键。目录左键保持页内选择。右键菜单、中键和组合键使用[原生条目链接](../misc/SKILL.md)，不受开关影响。

侧栏和移动底栏的设置入口由 index-app.js 打开。App.vue 的全局设置和网站公告共用 MobileDrawer，窄屏贴底滑入，宽屏居中。设置关闭前沿用 index-app.js 的校验和保存流程。独立 SettingsPage.vue 页面绑定主题与隐藏开关。模块固定、布局恢复和更新提醒由 module-menu-preferences.js 持久化。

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
| 预加载常用数据 | [PrimaryPreload.vue](../../../apps/web/src/PrimaryPreload.vue) 与 [primary-preload.js](../../../apps/web/src/primary-preload.js) · `preloadPrimary` |

## 修改与排查

「预加载常用数据」由全局弹窗与独立设置页共享。目标取当前 `navigation.primary`，快捷方式还原为所属模块，再与已通过可见性和令牌检查的 `navigation.configurable` 交集去重，排除外链。关闭弹窗继续执行；停止、常用模块集合变化或强制刷新时停止派发，已发出的公共请求可继续供其他页面使用。

页面只执行 `importPageModule`，不调用 prepare、挂载、控制器或详情接口。按 [用表清单](../../../apps/web/src/runtime/search-index.js) 的 tables 读取当前版本，存在 comparison.baseline 时另取 baselineTables。页面导入与表任务交错派发，最多八个任务并发。公共文本映射和表请求同时启动，经公共加载器合并，同用八个请求槽位，排队时优先处理前台请求。表通过 AKEV3.table 进入正常缓存。预取失败不记入当前页面缺失提示；错误和未登记依赖不能显示为全部成功。不要预取 Json、Prefab 或图片，也不以预加载成功代表页面已渲染。

改主题、数据版本、怪物属性项目、打开新标签页等用户日常操作，先定位首页弹窗控件及其配置读写，再找使用该配置的具体模块。

「显示隐藏模块」切换后立即生效，配置保存到 `akedata-showHidden`，并通过 `globalConfigChanged` 通知模块。

全局设置弹窗底部的「重读新手教程」由 App.vue 提供，index-app.js 走既有设置保存流程后返回首页并启动 onboarding.js。根 `version.json` 的 `tutorial` 布尔值控制教程，false 时隐藏重读入口并阻止教程启动。首次完成或跳过状态记录在 `akedata-tutorial-v1`。教程中设置项仍使用现有控件、保存及数据版本切换流程，临时展示隐藏的长图导出入口使用独立的界面标记。

属性勾选异常时核对 modalEnemyAttrEnabled 和下游怪物渲染。页面共用的抽屉外壳在 MobileDrawer.vue，设置表单在 App.vue。

[模块索引](../index.md) · [项目记忆](../../memory.md)
