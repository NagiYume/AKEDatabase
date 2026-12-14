---
name: research
description: 维护 AKEDatabase 的研究模块（research）。中文文章清单为 public/CH/research/manifest.json；loadResearchManifest 建目录，loadDocDetail 读取 Markdown，akeRenderMarkdown 与 buildToc 负责正文及目录。
---

# 研究

中文文章清单为 public/CH/research/manifest.json；loadResearchManifest 建目录，loadDocDetail 读取 Markdown，akeRenderMarkdown 与 buildToc 负责正文及目录。

## 从哪里开始

- 注册入口 `/?plugin=research`，普通入口。页面在[ResearchPage.vue](../../../apps/web/src/pages/ResearchPage.vue)。
- 相关脚本包括 [module-overview.js](../../../apps/web/src/runtime/module-overview.js)、[research.js](../../../apps/web/src/runtime/research.js)。

## 源码定位

| 修改点 | 文件与搜索词 |
| --- | --- |
| 文献目录 | [research.js](../../../apps/web/src/runtime/research.js) · `init`、`renderDirectory` |
| 总览 | [research.js](../../../apps/web/src/runtime/research.js) · `showOverview`；[ModuleOverview.vue](../../../apps/web/src/ModuleOverview.vue) · `showSummary` |
| 正文 | [research.js](../../../apps/web/src/runtime/research.js) · `loadDocDetail` |
| 标题导航 | [research.js](../../../apps/web/src/runtime/research.js) · `buildToc` |

## 修改与排查

桌面和移动目录复用 AKEUI 目录项，沿用清单分类顺序、拼音搜索和直接链接。清单摘要显示在总览卡片正文。搜索目录时保留已打开的文章，通过搜索栏的首页按钮清空搜索并返回总览。

正文和章节目录嵌在通用目录的内容网格里，左栏宽度由通用侧栏拖宽逻辑管理。1301 px 起右侧显示章节目录，更窄时在阅读区顶部复用通用折叠栏。选择章节后收起折叠栏并跳到标题。目录由正文的 H1–H3 生成，跟随正文滚动高亮；加载、返回总览或切换文章时清理目录。正文表格复用通用滚动外框，代码块保留独立横向滚动，图片放大复用通用预览对话框。

文章不可见先查清单里的 id、分类、顺序和正文路径；标题跳转或行内内容有误再查研究、AKEGF 与公告共用的 [Markdown 解析器](../../../apps/web/public/plugin/js/article-markdown.js)。共享主题使用 pre-line 保留引用段落内的换行。正文由 marked.js 解析，标题文本生成目录锚点，研究图片继续支持灯箱。围栏代码块可标记语言供 highlight.js 高亮，plain/text 保留原样。新增正文也要落实清单条目。

研究文章可能包含预测和未证实公式。将段落用于页面计算前回查游戏配置或用户确认，保留文中适用版本。

[模块索引](../index.md) · [项目记忆](../../memory.md)
