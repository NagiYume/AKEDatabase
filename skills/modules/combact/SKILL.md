---
name: combact
description: 维护战斗模块的角色目录、技能组流程、关联状态和跨技能机制。
---

# 战斗

主菜单 `/?plugin=combact`，条目 `id` 为角色键。原来逐个查看 SkillData 的入口是 [Skill](../skill/SKILL.md)，独立状态查询使用 [Buff](../buff/SKILL.md)。保持三者的路由和深链粒度。

## 目录和技能组

[CombactPage.vue](../../../apps/web/src/pages/CombactPage.vue) 挂载 DirectoryDrawer、技能及 Buff 解析器和 [combact.js](../../../apps/web/src/runtime/combact.js)。AKECatalog 负责表加载、搜索、可见性变化、条目选择及详情清理。按 CharGrowthTable.skillGroupMap 枚举角色，沿用 visibleCombatSkill，再读 CharacterTable 名称与排序。隐藏编号只在 showHidden 时显示。空组、缺角色和未知组类型记入目录诊断。按实际组键保留未知类型。

[CombactViewer.vue](../../../apps/web/src/CombactViewer.vue) 负责技能组、等级及四个分区。按 SkillPatchTable.SkillPatchDataBundle.level 选择等级，复用 combat-groups.js 的组说明、描述数值和条件版本。等级对照仅比较无条件面板行。全局搜索在 search-index.js 登记当前依赖，在 search-data.js 的 combactTargets 沿角色、组成员、天赋和潜能精确回到角色，Json 文件内容不在文本检索范围内。

## 技能解读

- [CombactGuide.vue](../../../apps/web/src/CombactGuide.vue) 是默认分区。示例攻击力初始为 1000，切换技能和等级时保留。按每击系数估算单目标基础伤害，保留面板原值，潜能变化单列。点击完整触发流程可定位到对应动作。
- [combact-guide.js](../../../apps/web/src/runtime/combact-guide.js) 在展示归并前使用原始命中行。仅对不同起始帧、无条件且倍率明确的直接动作或单层投射物命中做单次全中示例。普攻还须核对 Attack 输入链。处决按专用计算的 multiplier 拆分，不能将整段重复求和。主控失衡与技力按各自条件单列。帧从动作开始按 30 帧每秒换算。投射物只显示发射时点。
- 自身抗打断读取 SetSuperArmorAction。跟随动作结束的自身状态还读取 DuringBuffEnable 的直接动作，标注施加窗口，各来源不相加。天赋和潜能沿效果表中的技能键关联，按描述占位符、技能等级与无条件参数修改显示变化。
- [combact-range.js](../../../apps/web/src/runtime/combact-range.js) 复用 Skill 空间分析和 combat-range.js，区分起手、选点、伤害、持续区域和牵引。生成物范围沿调用继承，持续时间优先取施放端覆盖值。普攻射程只显示 CharacterTable 中所有阶段一致的属性。
- [combact-scaling.js](../../../apps/web/src/runtime/combact-scaling.js) 连接施加参数、目标破防层数、动态数值运算和子状态 VulnerableAction.rate。标签 1075718177 和 0 至 4 层示例依据当前破防配置。只解释可完整还原的计算，未知分支保留状态详情。复核样例为洁尔佩塔 12 级四段 9 发合计 351%，战技 55% × 4 + 130%，终结技潜能 2 零破防 36%、三层和四层均为 54%。

## 流程和状态

- [combact-data.js](../../../apps/web/src/runtime/combact-data.js) 按 skillIdList 读取每个根动作，复用 analyzeSkill 和 collectCombatEffects。仅战斗页开启 includeChecks，单独保留子动作的状态判断。输入缓存与允许衔接各自保留帧区间，不能据此自动执行下一段。技能回调沿用 Skill 的深度、调用数及结果上限。
- [combact-model.js](../../../apps/web/src/runtime/combact-model.js) 的 actionLabels 用普通攻击类型和 Attack 输入映射核对组内顺序，分支共享段号，无法确定时保留动作序号。actionFlow 区分发起帧与局部帧，保留每次调用路径，不按记录数汇总伤害。单动作和节点可进入 Skill 查阅。
- [combact-buffs.js](../../../apps/web/src/runtime/combact-buffs.js) 与原 Buff 页共用 overviewRows、coreMetrics 和格式化。按施加参数及目标分析，不向检查和移除引用注入其他施加点的值。无明确显示单位的直接加算只显示加算参数。[CombactStatus.vue](../../../apps/web/src/CombactStatus.vue) 逐层展开，循环引用保留编号。
- statusResolver 在当前组内按 Buff ID 编号，按 ID、目标和传参区分实例。每批最多读取四个实例，追踪三层后续状态，队列达到 160 后不继续添加子引用。未解析、缺失和截断保留提示。角色联动按需对照同角色其他组，按状态 ID 比对各组的操作，按 talentEffectId、potentialEffectId 关联 PotentialTalentEffectTable，分别展示各等级的直接参数关系和附加状态。共用状态不能证明同时生效。
- 索引来自当前可见性的 SkillData 和 BuffData 清单，随角色详情释放。切换组、等级、角色或销毁时取消旧选择，失败可重试。版本切换后重新取表，历史版本仍使用共享最新 Json，保留提示。原始配置只在本次分析内共享，不跨选择复用推导数值。

## 核对重点

提弗洛斯第一、二段共用命中动作，不同等级参数由各自父技能传入。第三段的两批投射物各有状态检查和施加，浮空事件会移除和重新施加普通攻击范围状态。萤石的第三段有两个后续第四段。检查隐藏开关、角色深链、等级快速切换、网络重试、窄屏和主题。遵守根 AGENTS.md 的验证限制。

[模块索引](../index.md) · [项目记忆](../../memory.md)
