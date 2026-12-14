---
name: guide-image-generator
description: 维护 AKEDatabase 的兔头攻略图生成器模块（guide_image_generator）。整合干员、技能、武器和装备数据，支持横版、竖版布局、可编辑字段、图表、配置导入和 PNG 导出。
---

# 兔头攻略图生成器

整合干员、技能、武器和装备数据，支持横版、竖版布局、可编辑字段、图表、配置导入和 PNG 导出。

## 从哪里开始

- 注册入口 `/?plugin=guide_image_generator`，默认位于「资源与工具」并需要访问权限。页面在[GuideImageGeneratorPage.vue](../../../../apps/web/src/pages/GuideImageGeneratorPage.vue)。
- 相关脚本包括 [misc-guide-reference-draw.js](../../../../apps/web/src/runtime/misc-guide-reference-draw.js)、[misc-guide-reference-template.js](../../../../apps/web/src/runtime/misc-guide-reference-template.js)、[misc-guide-image-generator.js](../../../../apps/web/src/runtime/misc-guide-image-generator.js)。
- 页面以独立模块注册，由[全站模块控制器](../../../../apps/web/src/runtime/module-controller.js)挂载。条目直链的 ID 通过 `context.routeId` 传入。

## 源码定位

| 修改点 | 文件与搜索词 |
| --- | --- |
| 横版 | [misc-guide-image-generator.js](../../../../apps/web/src/runtime/misc-guide-image-generator.js) · `renderHorizontal` |
| 竖版 | [misc-guide-image-generator.js](../../../../apps/web/src/runtime/misc-guide-image-generator.js) · `renderVertical` |
| 配置恢复 | [misc-guide-image-generator.js](../../../../apps/web/src/runtime/misc-guide-image-generator.js) · `loadConfig` |

## 修改与排查

表单分组使用 [AkeDetails](../../../../apps/web/src/AkeDetails.vue)，版式和干员使用 AKEUI 下拉框，武器及装备的搜索结果复用 `AKEUI.directoryItem`。业务专用布局和画布拖拽层在共享 [light.css](../../../../apps/web/public/theme/light.css) 中按模块限定作用域。

内容联动看 buildAttributeNames、populateSelect 与 renderDynamicControls；绘制差异分 renderHorizontal、renderVertical，参考素材在 plugin/js/guide-reference，公用图元和模板在同名 JS。

拖动和缩放时实时更新布局选框，松开后才写入布局参数并重绘画布。只改布局时要检查旧配置经 loadConfig 载入后的默认值、手填字段和裁切。导出的画布应使用同一组布局参数。

[模块索引](../../index.md) · [项目记忆](../../../memory.md)
