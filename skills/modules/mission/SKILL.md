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
| 运行时对话引用 | [mission.js](../../../apps/web/src/runtime/mission.js) · `collectRuntimeDialogueRefs` |

## 修改与排查

先区分任务、Quest、Objective 与事件。mainPathQuests 给出主线路径；可选任务和前置关系不能只按字典枚举顺序排。还原对话时查 collectRuntimeDialogueRefs 与场景脚本。

若全目录为空先检查索引中的任务基础字段，再查单文件。调整叙事收录同时对照档案库和搜索，记录任务独有与共用的内容来源。

按场景和任务 ID 确定的专属子场景，以及已知 `configId` 的刷怪配置，直接按路径请求。其余场景脚本及子场景候选由资产索引枚举。

推荐与重要度覆盖分别解析 MissionRuntimeAsset.recommendedCondition、importanceOverrideCondition。步骤目标从 objectiveList[].condition 下递归读取 subConditions，动态绑定的 _timeId 不使用常量猜测。ActivityTable 的引导和结束任务引用的是 questDic 的 Quest ID，条件阶段与摄影挑战则按 missionId 反查。活动和阶段的时间保留在关联活动区块中，单独标明关系。

专项依据见[叙事收录与差分](../../tablecfg-analysis/references/narrative-analysis.md)。

## 条目标签筛选

任务详情类型与章节徽章触发目录下拉的 change 事件。章节选项由清单中的实际章节生成。

[模块索引](../index.md) · [项目记忆](../../memory.md)
