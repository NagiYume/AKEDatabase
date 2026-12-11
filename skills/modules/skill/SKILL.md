---
name: skill
description: 维护 AKEDatabase 的战斗模块（v3_skill）。由索引中的 SkillData 构建技能目录，结合角色成长、技能补丁及敌人表确认归属。
---

# 战斗

由索引中的 SkillData 构建技能目录，结合角色成长、技能补丁及敌人表确认归属。skill-data.js 处理技能参数、时间轴与指标，ake-action-graph.js 建图，图的显示由独立视图负责。

## 从哪里开始

- 注册入口 `/?plugin=v3_skill`，普通入口。页面在[SkillPage.vue](../../../apps/web/src/pages/SkillPage.vue)。
- 相关脚本包括 [table-data.js](../../../apps/web/src/runtime/table-data.js)、[ake-action-graph.js](../../../apps/web/src/runtime/ake-action-graph.js)、[skill-data.js](../../../apps/web/src/runtime/skill-data.js)、[module-overview.js](../../../apps/web/src/runtime/module-overview.js)、[ake-action-graph-view.js](../../../apps/web/src/runtime/ake-action-graph-view.js)、[skill.js](../../../apps/web/src/runtime/skill.js)。

## 源码定位

| 修改点 | 文件与搜索词 |
| --- | --- |
| 资源列表 | [skill.js](../../../apps/web/src/runtime/skill.js) · `fetchManifest` |
| 静态语义解析 | [skill-data.js](../../../apps/web/src/runtime/skill-data.js) · `analyzeSkill` |
| 节点与时间轴 | [skill.js](../../../apps/web/src/runtime/skill.js) · `renderWorkspace` |
| 时间轴折叠 | [skill.js](../../../apps/web/src/runtime/skill.js) · `updateTimelineLayout`，网格行使用公共过渡时长，拖动分隔条时暂停网格过渡 |

## 修改与排查

数值问题从 analyzeSkill 和 buildBlackboard 查技能等级与补丁；节点遗漏从动作图追原始路径；布局问题再看 ake-action-graph-view.js 与 renderWorkspace。

详情的等级选择使用通用下拉控件。renderDetail 重绘后调用 refreshSelect，选择完成后保留当前分区，并在焦点仍落在页面主体时回到新等级入口。节点检查器使用公共关闭图标。

800 px 及以下，四个详情分区等宽排列，画布和时间轴上下放置。节点分类复用折叠栏，参数面板从底部显示；定位节点或时间轴时收起参数面板并滚动到目标。桌面仍可拖动图与时间轴之间的分隔条。两种布局共用节点、筛选和相机状态。

节点合并要保留原始位置，裁剪分类要保留判断条件与前置路径。子技能的局部时间需考虑生成时机，图上的分支不能证明实战中同时触发。

[模块索引](../index.md) · [项目记忆](../../memory.md)
