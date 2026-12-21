---
name: archive
description: 维护 AKEDatabase 的档案库模块（v3_archive）。buildIndexes 汇合 Prts 系列表、RichContentTable、RadioTable、地图与关卡脚本引用，生成可按类别和地区定位的条目。
---

# 档案库

[版本变更](../version-changes/SKILL.md)　独立比较阅读关联、对白及调查展示内容，原有新增与修改开关分别生效。分组和调查记录用 hasAddition、hasModification 独立显示两个标签，新增优先。

buildIndexes 汇合 Prts 系列表、RichContentTable、RadioTable、地图与关卡脚本引用，生成可按类别和地区定位的条目。阅读弹窗类型有时需经 ReadingPopUpTable 转成正文 contentId。

## 从哪里开始

- 注册入口 `/?plugin=v3_archive`，普通入口。页面在[ArchivePage.vue](../../../apps/web/src/pages/ArchivePage.vue)。
- 相关脚本包括 [table-data.js](../../../apps/web/src/runtime/table-data.js)、[module-overview.js](../../../apps/web/src/runtime/module-overview.js)、[ake-voice-player.js](../../../apps/web/src/runtime/ake-voice-player.js)、[archive.js](../../../apps/web/src/runtime/archive.js)。

## 源码定位

| 修改点 | 文件与搜索词 |
| --- | --- |
| 来源聚合 | [archive.js](../../../apps/web/src/runtime/archive.js) · `buildIndexes` |
| 关卡阅读引用 | [archive.js](../../../apps/web/src/runtime/archive.js) · `indexedReadingReferences` |
| 情报采集 | [archive.js](../../../apps/web/src/runtime/archive.js) · `renderInvestigation` |

## 修改与排查

档案目录的地区筛选复用 AKEUI 下拉，档案类型保留按钮。移动端把总览分类排成网格，详情将语音语言和 OEM 入口移到标题下方。总览卡片使用 firstLvId，情报采集列表使用 investigations，单条使用 investigation:<ID>。同组条目通过 AKEUI.tabs 的 attributes.href 生成条目直链，左键切换时保留正文滚动位置，并让选中的标签进入可视区域。

缺正文时分别检查内容引用、资产索引元数据及实际源文件。地图调查、任务文本、音像逐句字幕与情报采集使用不同的条目身份，按标题合并会丢失来源。

标题本地化补全曾引起修改误标。调整差分时对照 readingEntrySignatures；保留对话顺序、分支及多处引用。深入步骤见 TableCfg 的 narrative-analysis.md。

专项依据见[叙事收录与差分](../../tablecfg-analysis/references/narrative-analysis.md)。

## 条目标签筛选

档案详情的档案类型与地区徽章触发对应单选筛选，沿用筛选后返回总览的行为。

[模块索引](../index.md) · [项目记忆](../../memory.md)
