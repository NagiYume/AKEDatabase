---
name: baker
description: 维护 AKEDatabase 的Baker 通讯模块（baker）。SNSChatTable、SNSDialogTopicTable、SNSDialogTable 与 SNSDialogOptionTable 共同描述联系人、话题、消息和选项；ItemTable 用于物品附件。
---

# Baker 通讯

SNSChatTable、SNSDialogTopicTable、SNSDialogTable 与 SNSDialogOptionTable 共同描述联系人、话题、消息和选项；ItemTable 用于物品附件。

## 从哪里开始

- 注册入口 `/?plugin=baker`，普通入口。页面在[BakerPage.vue](../../../apps/web/src/pages/BakerPage.vue)。
- 相关脚本包括 [table-data.js](../../../apps/web/src/runtime/table-data.js)、[module-overview.js](../../../apps/web/src/runtime/module-overview.js)、[baker.js](../../../apps/web/src/runtime/baker.js)。

## 源码定位

| 修改点 | 文件与搜索词 |
| --- | --- |
| 联系人和话题 | [baker.js](../../../apps/web/src/runtime/baker.js) · `buildRows` |
| 消息与分支 | [baker.js](../../../apps/web/src/runtime/baker.js) · `renderConversation` |
| 表情素材 | [baker.js](../../../apps/web/src/runtime/baker.js) · `emojiUrl`、`loadSticker` |

## 修改与排查

列表错分查 buildRows / conversationGroups；分支错序查 preContentId、nextContentId 和 dialogOptionIds，再看 renderConversation。一个联系人可有多个独立对话。

窄屏沿用联系人抽屉，并为分支选项保留至少 44 px 的点击高度。切换会话后从对话开头开始。切换分支时保留选项及之前的消息，只重绘后续内容。

消息反应的 `emojiResPath` 和选项的 `optionResPath` 共用素材解析。`sns_emoji_NNN` 取 `sns/emoji` 下的同名 PNG，显式 `sns_sticker_*` 仍按贴纸路径读取。文件缺失时显示文字并保留诊断。

[版本比较](../version-changes/SKILL.md)　play-views.js 以对话 ID 或空联系人 ID 对应目录项，按可到达的消息与选项比对文本。baker.js 渲染当前分支并在分支切换后更新定位目标。图片和表情文件不做历史比较。

[模块索引](../index.md) · [项目记忆](../../memory.md)
