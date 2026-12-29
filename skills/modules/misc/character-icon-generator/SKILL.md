---
name: character-icon-generator
description: 维护 AKEDatabase 的角色图标生成器模块（character_icon_generator）。读取 CharacterTable、CharGrowthTable、SkillPatchTable 供选角色与技能，组合角色图、背景、外环、技能等素材，在画布预览后导出 PNG。
---

# 角色图标生成器

读取 CharacterTable、CharGrowthTable、SkillPatchTable 供选角色与技能，组合角色图、背景、外环、技能等素材，在画布预览后导出 PNG。

## 从哪里开始

- 注册入口 `/?plugin=character_icon_generator`，默认位于「资源与工具」。页面在[CharacterIconGeneratorPage.vue](../../../../apps/web/src/pages/CharacterIconGeneratorPage.vue)。
- 相关脚本包括 [misc-character-icon-generator.js](../../../../apps/web/src/runtime/misc-character-icon-generator.js)。
- 角色和技能选项与技能弹窗生成器共用 [misc-character-generator-ui.js](../../../../apps/web/src/runtime/misc-character-generator-ui.js) 的 AKEUI 卡片。构图和尺寸使用通用筛选按钮，透明背景、图层与比例锁定使用通用开关。
- 页首、分节和预览沿用 AKEUI 详情结构。技能带属性模式的图层选项放在 [AkeDetails](../../../../apps/web/src/AkeDetails.vue) 折叠栏。
- 窄屏先显示角色与技能选择，接着显示预览及下载，再显示构图、尺寸和图层。桌面端在左侧放设置，右侧保留预览。
- 页面以独立模块注册，由[全站模块控制器](../../../../apps/web/src/runtime/module-controller.js)挂载。条目直链的 ID 通过 `context.routeId` 传入。

## 源码定位

| 修改点 | 文件与搜索词 |
| --- | --- |
| 导出尺寸 | [misc-character-icon-generator.js](../../../../apps/web/src/runtime/misc-character-icon-generator.js) · `getOutputDimensions` |
| 图层绘制 | [misc-character-icon-generator.js](../../../../apps/web/src/runtime/misc-character-icon-generator.js) · `renderPreview` |
| 保存 PNG | [misc-character-icon-generator.js](../../../../apps/web/src/runtime/misc-character-icon-generator.js) · `downloadPng` |

## 修改与排查

造型错位或拉伸从 getOutputDimensions、imageDimensions 到 renderPreview 查目标画布与素材原始比例；缺图先看 loadUiAsset / loadOptionalUiAsset 的实际路径。

renderPreview 并行读取头像、图标、装饰和背景。loadSkillBackground 仅在启用属性线条或颜色时读取技能数据，再按所选图层读取素材。切换角色或构图后旧请求不能覆盖新画布。

自定义宽高可以非正方形，保持构图比例并居中。技能类型与伤害属性决定不同背景图层，开关、预览与 downloadPng 要操作同一构图。

[模块索引](../../index.md) · [项目记忆](../../../memory.md)
