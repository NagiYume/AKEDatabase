---
name: character
description: 维护 AKEDatabase 的干员模块（v3_character）。目录由 CharacterTable 枚举，按角色键补 CharGrowthTable、武器推荐和后勤数据。
---

# 干员

首页用 CharGrowthTable 的干员键、名称及 ForesightCharGrowthTable 前瞻记录。目录仍按 CharacterTable 枚举。首页从最近更新按干员键直达详情，character.js 保留 data-character-detail-id 与技能、成长、养成的区块锚点。

[版本变更](../version-changes/SKILL.md)　技能描述优先使用展示参数，成长和技能矩阵在折叠时也保留有差异的等级。

目录由 CharacterTable 枚举，按角色键补 CharGrowthTable、武器推荐和后勤数据。详情还包含技能、潜能、培养、赠礼与语音。

## 从哪里开始

- 注册入口 `/?plugin=v3_character`，普通入口。页面在[CharacterPage.vue](../../../apps/web/src/pages/CharacterPage.vue)。页面通过 AKEV3.manifest 和 AKEV3.detail 按模块及条目 ID 读取数据。
- 相关脚本包括 [table-data.js](../../../apps/web/src/runtime/table-data.js)、[module-overview.js](../../../apps/web/src/runtime/module-overview.js)、[ake-voice-player.js](../../../apps/web/src/runtime/ake-voice-player.js)、[ake-model-viewer.js](../../../apps/web/src/runtime/ake-model-viewer.js)、[ake-character-model-viewer.js](../../../apps/web/src/runtime/ake-character-model-viewer.js)、[ake-advanced-links.js](../../../apps/web/src/runtime/ake-advanced-links.js)、[character.js](../../../apps/web/src/runtime/character.js)。

## 源码定位

| 修改点 | 文件与搜索词 |
| --- | --- |
| 目录与前瞻合并 | [table-data.js](../../../apps/web/src/runtime/table-data.js) · `characterManifest` |
| 单角色用表与材料 | [table-data.js](../../../apps/web/src/runtime/table-data.js) · `characterDetail` |
| 正式详情 | [character.js](../../../apps/web/src/runtime/character.js) · `renderDetail` |
| 前瞻详情 | [character.js](../../../apps/web/src/runtime/character.js) · `renderForesightCharacterDetail` |

## 修改与排查

正式干员的「技能」标题栏在全等级开关左侧显示「查看战斗机制」。`normalizeV2ToLegacy` 将当前干员键和 `CharGrowthTable` 记录交给 [combactEntryIssue](../../../apps/web/src/runtime/combat-entries.js)，仅在[战斗目录](../combact/SKILL.md)可收录时用 `AKEUI.entryLinkHtml` 跳转 `/?plugin=combact&id=<charId>`。入口独立于等级折叠设置。各技能卡片仍按动作 ID 跳转 Skill。

查漏收或前瞻条目先读 characterManifest、characterDetail；页面分支在 renderForesightCharacterDetail 与 renderDetail。回礼由 characterGiftRewardIds 定位 RewardTable，然后展开物品，通用赠礼物品表不能替代回礼来源。

560 px 及以下使用紧凑关联条目网格显示回礼和武器推荐。相邻的单项回礼阶段可并排，多项阶段占满一行，并在阶段内按可用宽度排列物品。武器条目在各自适配分组内排列。

干员总览沿用 `ModuleOverview.vue` 的干员卡片变体。560 px 及以下使用三列等宽卡片，立绘按 4:5 裁切，名称可显示两行。前瞻和新增角标放在立绘右上角，左侧属性图标按可用宽度换行。

新手教程通过 `chr_0013_aglina` 定位洁尔佩塔，通过详情 ID、属性成长行列标记和现有 raw-value-tip 判断加载及数值浮层状态。目录可通过 `ake:reveal-character` 临时收录被筛选排除的教程条目，增长表通过 `ake:set-growth-expanded` 使用现有展开逻辑，结束时恢复临时展示；生命值讲解从当前渲染的原始值和显示值取数。

技能或语音重复时区分角色技能组、后勤 skillIndex 与特殊情境语音。CharacterPage.vue 注册模型按钮，点击后由 ake-character-model-viewer.js 并行导入 ake-model-viewer.js 和渲染器，确认详情仍挂载后初始化。独立模型页保留自身入口。

560 px 及以下的详情头在 `light.css` 排列头像、名称、标签和立绘，资料与简介通栏。正式立绘与武器共用 `AKEUI.artworkPreview`，窄屏默认折叠，展开后右下角可全屏。前瞻条目没有立绘时无需占位。天赋、潜能、属性节点和技能通过 `characterCardActions` 复用进阶链接和养成消耗浮层。窄屏在标题或属性右侧使用短标签，保留完整无障碍名称，材料图标和用量在浮层内显示。成长和技能数值表由 `character-matrix-scroll` 承担横向滚动和键盘焦点，窄屏固定首列的长字段可换行，数值相对各等级列居中。修改吸顶章节导航时一并核对目标的滚动间距。

干员试用时间通过 ActivityCharTrial.dungeonId → DungeonTable.relatedCharId 找到干员，再按试用活动的 ActivityTable.timeId 读取国服开放时间。另从 GachaCharPoolTable.upCharIds 关联正式干员与概率提升寻访，其 trialActivityJumpId → SystemJumpTable.phaseArgs.activityId 补足副本角色 ID 与正式 ID 不同的试用。每个干员按活动去重；试用时段只标作试用。干员赠送由 ActivityCharacterGiftConfigTable.characterId、activityId 指向正式干员与赠送活动。

## 条目标签筛选

详情属性、职业、武器、稀有度和后勤舱室复用同组目录筛选按钮。战斗标签仍展示游戏文本。

[版本比较](../version-changes/SKILL.md)　干员详情的版本栏沿用物品页的顶部和水平留白。角色章节导航吸顶位置和 character.js 的当前章节判定需包含版本栏实际高度。

[模块索引](../index.md) · [项目记忆](../../memory.md)
