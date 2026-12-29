---
name: buff
description: 维护 AKEDatabase 的Buff模块（v3_buff）。目录按资产索引的 BuffData 文件组织，角色与敌人相关表补充归属。
---

# Buff

[战斗](../combact/SKILL.md)与此页共用 [combact-buffs.js](../../../apps/web/src/runtime/combact-buffs.js) 的 overviewRows、coreMetrics 和格式化。describeBuff 按施加位置传入 skillInputs，按事件和路径保留后续状态的关系、分支和目标。单个 SkillData 的入口已改名为 [Skill](../skill/SKILL.md)，原来源链接和参数保持不变。

目录按资产索引的 BuffData 文件组织，角色与敌人相关表补充归属。选中条目后，buff-data.js 的 analyzeBuff 解析事件、参数、动作和条件，buff.js 组织详情。

首次进入从 `__deepLinkParams` 取来源，复用页面时由 `registerEntrySelector` 的第二个回调参数传入目标链接参数。同一个 Buff 也可能对应不同来源，须重新调用 `selectBuff`。关闭 URL 同步仍解析来源。返回起始页清除搜索和来源，复用当前目录选择首项。

## 从哪里开始

- 注册入口 `/?plugin=v3_buff`，普通入口。页面在[BuffPage.vue](../../../apps/web/src/pages/BuffPage.vue)。
- 相关脚本包括 [table-data.js](../../../apps/web/src/runtime/table-data.js)、[buff-data.js](../../../apps/web/src/runtime/buff-data.js)、[module-overview.js](../../../apps/web/src/runtime/module-overview.js)、[buff.js](../../../apps/web/src/runtime/buff.js)。

## 源码定位

| 修改点 | 文件与搜索词 |
| --- | --- |
| 资源列表 | [buff.js](../../../apps/web/src/runtime/buff.js) · `loadManifest` |
| 归属目录 | [buff.js](../../../apps/web/src/runtime/buff.js) · `buildDirectory` |
| 解析单个 Buff | [buff-data.js](../../../apps/web/src/runtime/buff-data.js) · `analyzeBuff` |
| 条目标题与生效方式 | [buff.js](../../../apps/web/src/runtime/buff.js) · `renderDirectoryNode`、`renderDetail`，[combact-buffs.js](../../../apps/web/src/runtime/combact-buffs.js) · `overviewRows` |
| 施加技能与等级 | [combat-sources.js](../../../apps/web/src/runtime/combat-sources.js) · `getBuffSource`、`findBuffSources` |

## 修改与排查

分清哪一步有问题：文件遗漏检查 loadManifest，归组错误检查 buildDirectory，事件或公式缺项检查 analyzeBuff 和事件页。黑板字段按实际类型解释。

静态事件树保留条件与动作顺序。基础配置、携带者注入的黑板和最终战斗触发条件可能不同；缺少来源时保留未解析值。

目录、详情标题和可跳转的关联条目始终显示完整 ID，保留角色前缀。目录不为生成标题加载 BuffData。状态名可用于搜索和条件说明，效果摘要只用于正文。生效方式与战斗概览共用 [combat-effects.js](../../../apps/web/src/runtime/combat-effects.js) 的条件解释。未启用的父级会使子动作一起失效。独立配置初值保留在技术信息，来自施加技能的参数仅覆盖当次分析。

状态生效、事件、来源技能共用 `conditionSequence` 和 `compactConditions`。同一序列的前置判断与上级条件合并去重，只有备选项才用“或”。来源反查按 skillIdList 关联，候选结果与当前来源链接直接显示完整 `skillId`。状态名按天赋与潜能效果直接附加的 Buff 查找，同一编号存在多种名称时不猜测。

目标用 [combat-targets.js](../../../apps/web/src/runtime/combat-targets.js) 追溯。区分受影响的对象和给出状态的角色，只有来源可验证时才沿用 Skill 页的对象。持续时间与叠加等参数若只有静态正值可用，在概览中明确标为默认值。属性展示按本地化 maps.json 中的属性和计算项编号匹配 AttributeShowConfigTable。缺少显示规则时可列明 Addition 的加算参数，减免、未知公式和战斗中会改变的输入不直接转成加减百分比。来源技能的倍率与潜能解析见 [Skill](../skill/SKILL.md)。

战斗链接用 `fromSkill`、`fromLevel`、`fromPath`、`fromIndex` 标识施加位置。按资产索引、等级补丁和完整调用路径复查目标 Buff，再读取参数。链接不传数值。反查以所选干员 skillIdList 为入口，沿已启用的投射物、召唤物和施加动作继续查找。childSource 记录至多三层父状态及精确的 create 或 aura 路径。检查、结束和动态目标不能证明已施加。切换等级及刷新后重新核对每层传参，清除来源时一并清除派生值。修改链接参数时同步检查 index-app.js 的入口参数保留规则。

[combact-buffs.js](../../../apps/web/src/runtime/combact-buffs.js) 的 buffTiming、applicationPreview 和 describeBuff 分别负责持续与叠加、后续效果和完整说明。区分动作窗口、独立持续、周期、单次治疗与总量。状态施加参数、触发条件、对象和潜能变化按实例传递，父级提前结束时保留时限说明。Buff 页面复用 CombactScale.vue 试算单次治疗。缺少上下文时保留默认值标记和技术信息。

窄屏用公共页面目录、双列核心配置和贴边吸顶的四分区 TAB。事件与时间轴分组复用公共折叠栏，表现动作使用公共开关。切换分区只更新当前面板，开关表现动作时保留已展开的分组；选择新 Buff 后从详情顶部开始。

[模块索引](../index.md) · [项目记忆](../../memory.md)
