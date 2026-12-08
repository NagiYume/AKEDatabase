---
name: v3-character
description: 维护 AKEDatabase 的干员模块（v3_character）。目录由 CharacterTable 枚举，按角色键补 CharGrowthTable、武器推荐和后勤数据。
---

# 干员

目录由 CharacterTable 枚举，按角色键补 CharGrowthTable、武器推荐和后勤数据。详情还包含技能、潜能、培养、赠礼与语音。

## 从哪里开始

- 注册入口 `/?plugin=v3_character`，普通入口。页面在[V3CharacterPage.vue](../../../apps/web/src/pages/V3CharacterPage.vue)。页面通过 AKEV3.manifest 和 AKEV3.detail 按模块及条目 ID 读取数据。
- 相关脚本包括 [v3-table-data.js](../../../apps/web/src/runtime/v3-table-data.js)、[module-overview.js](../../../apps/web/src/runtime/module-overview.js)、[ake-voice-player.js](../../../apps/web/src/runtime/ake-voice-player.js)、[ake-model-viewer.js](../../../apps/web/src/runtime/ake-model-viewer.js)、[ake-character-model-viewer.js](../../../apps/web/src/runtime/ake-character-model-viewer.js)、[ake-advanced-links.js](../../../apps/web/src/runtime/ake-advanced-links.js)、[v2-character.js](../../../apps/web/src/runtime/v2-character.js)。

## 源码定位

| 修改点 | 文件与搜索词 |
| --- | --- |
| 目录与前瞻合并 | [v3-table-data.js](../../../apps/web/src/runtime/v3-table-data.js) · `characterManifest` |
| 单角色用表与材料 | [v3-table-data.js](../../../apps/web/src/runtime/v3-table-data.js) · `characterDetail` |
| 正式详情 | [v2-character.js](../../../apps/web/src/runtime/v2-character.js) · `renderDetail` |
| 前瞻详情 | [v2-character.js](../../../apps/web/src/runtime/v2-character.js) · `renderForesightCharacterDetail` |

## 修改与排查

查漏收或前瞻条目先读 characterManifest、characterDetail；页面分支在 renderForesightCharacterDetail 与 renderDetail。回礼由 characterGiftRewardIds 定位 RewardTable，然后展开物品，通用赠礼物品表不能替代回礼来源。

新手教程通过 `chr_0013_aglina` 定位洁尔佩塔，通过详情 ID、属性成长行列标记和现有 raw-value-tip 判断加载及数值浮层状态。目录可通过 `ake:reveal-character` 临时收录被筛选排除的教程条目，增长表通过 `ake:set-growth-expanded` 使用现有展开逻辑，结束时恢复临时展示；生命值讲解从当前渲染的原始值和显示值取数。

技能或语音重复时区分角色技能组、后勤 skillIndex 与特殊情境语音。模型按钮使用 ake-character-model-viewer.js 按需加载，修改详情时保留这个加载时机。

干员试用时间通过 ActivityCharTrial.dungeonId → DungeonTable.relatedCharId 找到干员，再按试用活动的 ActivityTable.timeId 读取国服开放时间。另从 GachaCharPoolTable.upCharIds 关联正式干员与概率提升寻访，其 trialActivityJumpId → SystemJumpTable.phaseArgs.activityId 补足副本角色 ID 与正式 ID 不同的试用。每个干员按活动去重；试用时段只标作试用。干员赠送由 ActivityCharacterGiftConfigTable.characterId、activityId 指向正式干员与赠送活动。

[模块索引](../index.md) · [项目记忆](../../memory.md)
