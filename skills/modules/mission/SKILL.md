---
name: mission
description: 维护 AKEDatabase 的任务模块（v3_mission）。loadCore 从 MissionRuntimeAsset 资产索引建立清单，再由 loadMission / loadMeta 获取任务运行文件和补充信息。
---

# 任务

loadCore 从 MissionRuntimeAsset 资产索引建立清单，再由 loadMission / loadMeta 获取任务运行文件和补充信息。关卡脚本、敌人、对话及奖励按需补齐。

## 从哪里开始

- 注册入口 `/?plugin=v3_mission`，隐藏。页面在[MissionPage.vue](../../../apps/web/src/pages/MissionPage.vue)。
- 相关脚本包括 [module-overview.js](../../../apps/web/src/runtime/module-overview.js)、[mission.js](../../../apps/web/src/runtime/mission.js)、[ake-asset-index.js](../../../apps/web/src/runtime/ake-asset-index.js)。

## 源码定位

| 修改点 | 文件与搜索词 |
| --- | --- |
| 资产目录与基础索引 | [mission.js](../../../apps/web/src/runtime/mission.js) · `loadCore` |
| 任务运行文件 | [mission.js](../../../apps/web/src/runtime/mission.js) · `loadMission` |
| 步骤前置、场景和条件关联 | [mission-flow.js](../../../apps/web/src/runtime/mission-flow.js) · `questFlow`、`relatedScriptChecks`、`loadMissionLocations` |
| 接取、步骤与失败条件 | [mission-details.js](../../../apps/web/src/runtime/mission-details.js) · `missionDetails` |
| 运行时对话引用 | [mission.js](../../../apps/web/src/runtime/mission.js) · `collectRuntimeDialogueRefs` |

## 修改与排查

任务正文由 `mission-details.js` 和 `mission.js` 分别展示。目标逐条读取 `objectiveList[].description.key → TextTable`，启用 `overrideMissionDesc` 时展示 `descriptionOverride`，示例为 `a1m10_q#3`。步骤与接取对话默认展开，保留一键展开和收起。

对白先按任务文件和已加载的对话表显示，场景脚本就绪后再补事件和步骤归属。场景读取、条件解析或单张对话表失败时应保留已有正文。多步共用的对白和接取对话只显示一份全文，在对应步骤保留跳转。切换 SNS 选择只更新剧情容器，避免清空步骤和场景信息。可从 `e2m8d5_q#3` 的 `dlg_e2m8d5_1` 核对普通台词。

`questDic` 中的每个 Quest 保留独立目标、奖励及 `failedCondition`。按 `prevQuestIdList` 分层拓扑排序，同层先查 `mainPathQuests`、`flowIndex` 再按 ID 自然排序。并行分支标记字母，不能把同层顺序当作强制先后。缺少前置或出现环时保留未定位步骤。可用 `e2m8d5` 核对主路径之前的前置及可选分支。

接取方式查 `_meta.acceptMode`。`EnterArea` 按 `useMultiArea` 取单个区域或 `areas`，结合 `GameplayConfig/LevelBasicInfoTable.idNum → MissionAreaTable.m_areas` 读取位置、形状和范围。`ReachDestination` 目标同样按地图、区域定位。NPC 查 `NpcProxyTable` 和 `NpcProxyExDataTable`。接取对话、指定结束标记与 SNS 的 `linkMissionId` 单独保留。

任务客户端事件从 `clientActionMapKey` 与 `clientActionMapValue` 同下标的绑定开始。场景事件沿任务或步骤状态监听器的可达动作查找，保留多个关联和触发时机。`taskMap.conditionDict` 中有关联的检查和专属脚本中的触发范围仅作线索。组合条件按表达式保留逻辑，只有同一种与或运算且操作数完整时才合并无索引映射的同级项。动态参数不取占位常量，服务端占位明确标注未知。

若全目录为空先检查索引中的任务基础字段，再查单文件。调整叙事收录同时对照档案库和搜索，记录任务独有与共用的内容来源。

按场景和任务 ID 确定的专属子场景，以及已知 `configId` 的刷怪配置，直接按路径请求。其余场景脚本及子场景候选由资产索引枚举。

推荐与重要度覆盖分别解析 MissionRuntimeAsset.recommendedCondition、importanceOverrideCondition。步骤目标从 objectiveList[].condition 下递归读取 subConditions，动态绑定的 _timeId 不使用常量猜测。ActivityTable 的引导和结束任务引用的是 questDic 的 Quest ID，条件阶段与摄影挑战则按 missionId 反查。活动和阶段的时间保留在关联活动区块中，单独标明关系。

专项依据见[叙事收录与差分](../../tablecfg-analysis/references/narrative-analysis.md)。

## 条目标签筛选

任务详情类型与章节徽章触发目录下拉的 change 事件。章节选项由清单中的实际章节生成。

[模块索引](../index.md) · [项目记忆](../../memory.md)
