---
name: settings
description: 维护 AKEDatabase 的全局设置模块（settings）。侧栏底部的设置按钮与弹窗主要在 index-app.js。
---

# 全局设置

侧栏底部的设置按钮与弹窗主要在 index-app.js。独立 SettingsPage.vue 页面绑定主题与隐藏开关。模块固定、布局恢复和更新提醒在 App.vue 的全局设置弹窗配置，由 module-menu-preferences.js 持久化。

## 从哪里开始

- 注册入口 `/?plugin=settings`，底部设置。页面在[SettingsPage.vue](../../../apps/web/src/pages/SettingsPage.vue)。
- 相关脚本包括 [index-app.js](../../../apps/web/src/runtime/index-app.js)、[SettingsPage.vue](../../../apps/web/src/pages/SettingsPage.vue)。

## 源码定位

| 修改点 | 文件与搜索词 |
| --- | --- |
| 首页设置弹窗 | [index-app.js](../../../apps/web/src/runtime/index-app.js) · `settingsModal` |
| 显示隐藏模块 | [index-app.js](../../../apps/web/src/runtime/index-app.js) · `modalShowHiddenCheck`、`toggleShowHidden` |
| 怪物属性项目 | [index-app.js](../../../apps/web/src/runtime/index-app.js) · `modalEnemyAttrEnabled` |
| 模块内基础控件 | [SettingsPage.vue](../../../apps/web/src/pages/SettingsPage.vue) · `onActivated` |

## 修改与排查

改主题、数据版本、怪物属性项目、打开新标签页等用户日常操作，先定位首页弹窗控件及其配置读写，再找使用该配置的具体模块。

「显示隐藏模块」切换后立即生效，配置保存到 `akedata-showHidden`，并通过 `globalConfigChanged` 通知模块。

例如属性勾选异常，应核对 modalEnemyAttrEnabled 和下游怪物渲染；只改 settings.html 不会更新首页弹窗。

[模块索引](../index.md) · [项目记忆](../../memory.md)
