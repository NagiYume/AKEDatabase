---
name: watermark-decoder
description: 维护 AKEDatabase 的图片水印解析器模块（watermark_decoder）。读取用户选择或粘贴的图片，调用 ake-watermark.js 解析，取得的元数据在 renderMetadata 展示。
---

# 图片水印解析器

读取用户选择或粘贴的图片，调用 ake-watermark.js 解析，取得的元数据在 renderMetadata 展示。写入端位于技能弹窗生成器。

## 从哪里开始

- 注册入口 `/?plugin=watermark_decoder`，默认位于「资源与工具」并需要访问权限。页面在[WatermarkDecoderPage.vue](../../../../apps/web/src/pages/WatermarkDecoderPage.vue)。
- 相关脚本包括 [ake-watermark.js](../../../../apps/web/src/runtime/ake-watermark.js)、[misc-watermark-decoder.js](../../../../apps/web/src/runtime/misc-watermark-decoder.js)。
- 页面以独立模块注册，由[全站模块控制器](../../../../apps/web/src/runtime/module-controller.js)挂载。条目直链的 ID 通过 `context.routeId` 传入。

## 源码定位

| 修改点 | 文件与搜索词 |
| --- | --- |
| 图片输入 | [misc-watermark-decoder.js](../../../../apps/web/src/runtime/misc-watermark-decoder.js) · `selectFile` |
| 解析 | [misc-watermark-decoder.js](../../../../apps/web/src/runtime/misc-watermark-decoder.js) · `decodeSelectedFile` |
| 结果 | [misc-watermark-decoder.js](../../../../apps/web/src/runtime/misc-watermark-decoder.js) · `renderMetadata` |

## 修改与排查

文件选择和解析入口使用通用工具栏，读取及解析反馈通过 `AKEUI.setState` 显示，解析字段使用 `AKEUI.metaGrid`。选择新文件后旧结果隐藏，进行中的旧解析不会更新新文件的状态。异步解析先按生成器的网格搜索原始导出，逐像素搜索作为裁剪后位置偏移的后备路径。

无结果先区分图片输入/解码失败、未识别出水印和元数据不全；入口函数为 selectFile 与 decodeSelectedFile，算法改动应追共享脚本。

读取侧需兼顾历史输出与不同画布比例。该工具在统一模块清单中受访问条件约束；普通读图不需要查询游戏表。

[模块索引](../../index.md) · [项目记忆](../../../memory.md)
