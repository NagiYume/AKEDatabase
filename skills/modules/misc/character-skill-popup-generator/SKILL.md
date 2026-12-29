---
name: character-skill-popup-generator
description: 维护 AKEDatabase 的角色技能弹窗生成器模块（character_skill_popup_generator）。从角色成长、技能补丁、天赋等记录生成指定等级的技能弹窗；可手工编辑文字与背景，再用 Canvas 导出。
---

# 角色技能弹窗生成器

从角色成长、技能补丁、天赋等记录生成指定等级的技能弹窗；可手工编辑文字与背景，再用 Canvas 导出。

## 从哪里开始

- renderPreview 同时读取背景、富文本插图和界面素材。applyCanvasWatermark 完成后先核对 renderGeneration 和控制器信号，再绘制结果和启用下载。
- 注册入口 `/?plugin=character_skill_popup_generator`，默认位于「资源与工具」。页面在[CharacterSkillPopupGeneratorPage.vue](../../../../apps/web/src/pages/CharacterSkillPopupGeneratorPage.vue)。
- 相关脚本包括 [ake-watermark.js](../../../../apps/web/src/runtime/ake-watermark.js)、[misc-character-skill-popup-generator.js](../../../../apps/web/src/runtime/misc-character-skill-popup-generator.js)。
- 角色和技能选项与图标生成器共用 [misc-character-generator-ui.js](../../../../apps/web/src/runtime/misc-character-generator-ui.js) 的 AKEUI 卡片。技能等级、显示选项和自主编辑区使用通用下拉、开关与表单行。
- 页首、分节和预览沿用 AKEUI 详情结构。启用自主编辑后，表单显示在默认展开的 [AkeDetails](../../../../apps/web/src/AkeDetails.vue) 中。
- 窄屏的预览紧跟角色、技能和等级选择，画布按当前构图的宽高比显示。编辑放在预览后方，描述输入框独占整行。
- 页面以独立模块注册，由[全站模块控制器](../../../../apps/web/src/runtime/module-controller.js)挂载。条目直链的 ID 通过 `context.routeId` 传入。

## 源码定位

| 修改点 | 文件与搜索词 |
| --- | --- |
| 描述参数 | [misc-character-skill-popup-generator.js](../../../../apps/web/src/runtime/misc-character-skill-popup-generator.js) · `descriptionValuePatch` |
| 内嵌图标 | [misc-character-skill-popup-generator.js](../../../../apps/web/src/runtime/misc-character-skill-popup-generator.js) · `loadRichTextImages` |
| 编辑态元数据 | [misc-character-skill-popup-generator.js](../../../../apps/web/src/runtime/misc-character-skill-popup-generator.js) · `buildWatermarkMetadata` |

## 修改与排查

描述数值从等级和 selectedPatch / descriptionValuePatch 检查；内嵌图标与超链接从 RichTextStyleTable、HyperlinkTextTable 和 loadRichTextImages 查。

游戏式深色弹窗固定取第二组富文本样式。编辑态的预览与导出共享水印逻辑，改元数据时与图片水印解析器配套。

[模块索引](../../index.md) · [项目记忆](../../../memory.md)
