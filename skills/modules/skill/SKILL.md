---
name: skill
description: 维护 AKEDatabase 的 Skill 模块（v3_skill）。由索引中的 SkillData 构建技能目录，结合角色成长、技能补丁及敌人表确认归属。
---

# Skill

原战斗模块更名为 Skill，保持 v3_skill 和 modules.combat 文案键。按干员的完整技能组查机制使用[战斗](../combact/SKILL.md)。两个模块共用 combat-effects.js 和 combat-overview.js 的效果说明与归并，新模块按需启用独立状态检查，时间轴保留各帧。

combat-effects.js 对明确的 DefiniteValueCalculation 失衡值按 applyScale 和 valueScale 计算，区分生命与失衡记录。combat-range.js 共享尺寸、位置、优先级与牵引目的地的说明。整套连段合计在战斗模块生成。单动作页通过 combact-model.js 的 inspectorGuide 复用当前分析、施加实例、治疗与叠层试算。按实际引用读取后续状态，点击流程可定位到节点图。

由索引中的 SkillData 构建技能目录，结合角色成长、技能补丁及敌人表确认归属。skill-data.js 处理技能参数、时间轴与指标，ake-action-graph.js 建图，图的显示由独立视图负责。

## 从哪里开始

- 注册入口 `/?plugin=v3_skill`，普通入口。页面在[SkillPage.vue](../../../apps/web/src/pages/SkillPage.vue)。
- 相关脚本包括 [table-data.js](../../../apps/web/src/runtime/table-data.js)、[ake-action-graph.js](../../../apps/web/src/runtime/ake-action-graph.js)、[skill-data.js](../../../apps/web/src/runtime/skill-data.js)、[module-overview.js](../../../apps/web/src/runtime/module-overview.js)、[ake-action-graph-view.js](../../../apps/web/src/runtime/ake-action-graph-view.js)、[skill.js](../../../apps/web/src/runtime/skill.js)。

## 源码定位

| 修改点 | 文件与搜索词 |
| --- | --- |
| 资源列表 | [skill.js](../../../apps/web/src/runtime/skill.js) · `fetchManifest` |
| 静态语义解析 | [skill-data.js](../../../apps/web/src/runtime/skill-data.js) · `analyzeSkill` |
| 技能组与等级说明 | [combat-groups.js](../../../apps/web/src/runtime/combat-groups.js) · `getCombatGroup` |
| 效果与触发条件 | [combat-effects.js](../../../apps/web/src/runtime/combat-effects.js) · `collectCombatEffects`，由 [combat-overview.js](../../../apps/web/src/runtime/combat-overview.js) 展示 |
| 跳转与施加来源 | [combat-sources.js](../../../apps/web/src/runtime/combat-sources.js) · `sourcePath`、`buffUrl` |
| 倍率与潜能 | [combat-values.js](../../../apps/web/src/runtime/combat-values.js) · `potentialChanges`、`combatValues` |
| 目标与范围 | [combat-targets.js](../../../apps/web/src/runtime/combat-targets.js) · `combatTarget`， [combat-range.js](../../../apps/web/src/runtime/combat-range.js) · `combatRangeOverview` |
| 节点与时间轴 | [skill.js](../../../apps/web/src/runtime/skill.js) · `renderWorkspace` |
| 时间轴折叠 | [skill.js](../../../apps/web/src/runtime/skill.js) · `updateTimelineLayout`，网格行使用公共过渡时长，拖动分隔条时暂停网格过渡 |

## 修改与排查

数值问题从 analyzeSkill 和 buildBlackboard 查技能等级与补丁；节点遗漏从动作图追原始路径；布局问题再看 ake-action-graph-view.js 与 renderWorkspace。

详情的等级选择使用通用下拉控件。renderDetail 重绘后调用 refreshSelect，选择完成后保留当前分区，并在焦点仍落在页面主体时回到新等级入口。节点检查器使用公共关闭图标。

首次进入和复用页面都通过 `parseDeepLink` 解析技能键及目标链接的 `level`，兼容旧键末尾的 `@等级`、`~L等级`。关闭 URL 同步仍从路由传入的参数选择等级。返回起始页时复用已载入的目录，用 `firstSkill` 选择初始技能。

默认打开技能概览。按 CharGrowthTable.skillGroupMap 中的 skillIdList 确认组内动作，按 SkillPatchDataBundle.level 取补丁。组说明、条件分支、术语和等级条目使用本地化表数据。没有明确技能组归属的角色动作放入“其他战斗动作”。不得根据文件名向动作补写技能机制，也不把多种条件下的倍率相加。

Skill 目录、详情标题、同组切换和可跳转的子技能直接显示完整 `item.id` 或 `skillId`，保留角色前缀，不随隐藏开关、语言或等级改名。组名只作为归属信息，`subDescDataList.name` 只用于数值说明。`combat-overview.js` 中可跳转的 Buff 显示完整 ID，施加参数和效果说明另行展示。全站搜索与战斗模块的命名逻辑单独维护。

效果按启用的动作与实际调用位置提取，区分发起帧与子动作局部帧。[combat-effects.js](../../../apps/web/src/runtime/combat-effects.js) 限制回调深度 8 层、4,096 次调用、96 组子动作传参和 8,192 条效果。调用位置与相同配置的复用分开计数。切换技能或等级后丢弃过期结果。状态预览只缓存 Buff 配置，每个施加位置分别读取传参。进入节点图分区时才布局和挂载视图。

[combat-values.js](../../../apps/web/src/runtime/combat-values.js) 处理潜能、天赋、局部写入及操作数传递。[combat-links.js](../../../apps/web/src/runtime/combat-links.js) 区分投射物各回调槽位及只有场景物体判定的空伤害。skill-data.js 只在单次分析内缓存分支结构，生成物按实际继承开关和显式赋值独立解析。不要跨施放、等级或分支沿用运算结果。

效果、范围与 Buff 共用 `conditionSequence`。[combat-prose.js](../../../apps/web/src/runtime/combat-prose.js) 将数量、生命、距离和状态层数的比较转为玩家可读的条件。只对同轨、初始为零且只有一次明确写入的标记说明首次触发。失败分支对每项取反并交换“且”和“或”。范围条件按 controllerScope 和 controllerEventIndex 找到原动作。概览合并条件时保留可读项，原始判断留在节点详情。无法确认的备选条件不能推成必需条件。

天赋通过 CharGrowthTable.talentNodeMap 的 passiveSkillNodeInfo.talentEffectId 关联 PotentialTalentEffectTable。只在同一天赋各等级均直接赋值、没有其他写入且从首级起判断结果一致翻转时标明解锁条件。该天赋控制的治疗按各等级的常量和倍率分别列出。

倍率从当前等级补丁读取。沿 CharacterPotentialTable 的解锁记录关联 PotentialTalentEffectTable 的技能参数，按解锁等级累积。只计算读取前顺序明确、运算已知的直接写入。分支、循环和不明确的同帧写入保留不确定性。概览合并效果完全相同、仅音效等表现不同的互斥记录，并按不同帧归纳连续攻击机会。原始记录均可跳转，不能把记录数当作命中数。

作用对象沿当前路径的查找动作、持续查找区间和循环对象追溯。范围示意区分使用距离、瞄准提示、搜寻、伤害和拉动，通过实际引用确定目标组。图形独立缩放，聚怪范围仅描述目标的选取。状态属性说明复用 Buff 的属性映射文件 maps.json 与 AttributeShowConfigTable。

聚怪数量跟随实际选敌规则。只在已知区域查找、筛选列表明确为空且未设数量限制时提示选敌无上限。单个目标重复触发次数和伤害次数均不能用作敌人数。潜能控制的互斥半径由 `spatialProfile` 回到原技能判断，保留传给生成物的两套数值。分支无法唯一对应潜能时只列候选半径。

时间轴按 64 条分页，直接定位目标所在页。节点图达到 96 个可视节点时使用 [ake-action-graph-layout.js](../../../apps/web/src/runtime/ake-action-graph-layout.js) 分层放置节点，按视口和缩放绘制端口细节。参数树按展开层级读取。检查节点合并或分类筛选时保留原始路径和来源切换。

800 px 及以下，五个详情分区等宽排列，画布和时间轴上下放置。节点分类复用折叠栏，参数面板从底部显示；定位节点或时间轴时收起参数面板并滚动到目标。桌面仍可拖动图与时间轴之间的分隔条。两种布局共用节点、筛选和相机状态。

节点合并要保留原始位置，裁剪分类要保留判断条件与前置路径。子技能的局部时间需考虑生成时机，图上的分支不能证明实战中同时触发。

[模块索引](../index.md) · [项目记忆](../../memory.md)
