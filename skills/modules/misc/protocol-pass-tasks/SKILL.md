---
name: protocol-pass-tasks
description: 维护 AKEDatabase 的协议通行证任务模块（protocol_pass_tasks）。按赛季展示通行证任务、周标签与等级奖励。
---

# 协议通行证任务

按赛季展示通行证任务、周标签与等级奖励。seasonGroups 和 parentLabelMap 将任务标签归到赛季，等级按 levelGroupId 与超等级组定位。

## 从哪里开始

- 注册入口 `/?plugin=protocol_pass_tasks`，默认位于「玩法与任务」。页面在[ProtocolPassTasksPage.vue](../../../../apps/web/src/pages/ProtocolPassTasksPage.vue)。
- 相关脚本包括 [misc-protocol-pass-tasks.js](../../../../apps/web/src/runtime/misc-protocol-pass-tasks.js)。
- 页面以独立模块注册，由[全站模块控制器](../../../../apps/web/src/runtime/module-controller.js)挂载。条目直链的 ID 通过 `context.routeId` 传入。

## 源码定位

| 修改点 | 文件与搜索词 |
| --- | --- |
| 奖励轨道 | [misc-protocol-pass-tasks.js](../../../../apps/web/src/runtime/misc-protocol-pass-tasks.js) · `TRACK_REWARD_FIELDS` |
| 任务归属 | [misc-protocol-pass-tasks.js](../../../../apps/web/src/runtime/misc-protocol-pass-tasks.js) · `seasonGroups` |
| 等级奖励 | [misc-protocol-pass-tasks.js](../../../../apps/web/src/runtime/misc-protocol-pass-tasks.js) · `renderLevels` |

## 修改与排查

某一奖励轨道缺失先查 TRACK_REWARD_FIELDS 的 freeRewardId、originiumRewardId、payRewardId，再查奖励包。任务周次从标签及其开放时间推导。

赛季使用 AKEUI 下拉，任务分类使用通用页签，周次使用 `AKEUI.filterButton`。分类和周次切换会保留当前按钮的焦点，切换赛季时清除原先的周次筛选。任务卡片使用通用卡片结构与 `AKEUI.badge`，分类、周次和搜索只更新任务区。

等级奖励使用 `ake-ui-details` 和 `AKEUI.progressionList`，桌面并排显示三轨，窄屏纵向保留各轨名称。里程碑用通用标签标明，循环等级注明「循环」。奖励物品由 `AKEUI.materialItem` 与百科链接组合。

窄屏的赛季、搜索分行排列，任务分类与周次轨道可各自横滑。等级奖励默认收起，展开时生成所选赛季的列表，切换赛季时清除过期的奖励内容。

赛季有效期、任务有效期与循环等级奖励各自独立。维护展示要兼顾基础、源石、协议定制三轨和重复奖励等级。

`labelTime` 以国服赛季时段约束标签开放区间。单标签分类也展示日期，找不到独立标签时段时显示“赛季时段”。只有开放时间的周标签持续至该赛季结束。

## 条目标签筛选

任务卡片的周次标签触发时间轴上的周次筛选按钮。

[版本比较](../../version-changes/SKILL.md)　play-views.js 用赛季与任务 ID 匹配，passName 代入任务条件，passLevels 先合并覆盖等级再取三档奖励。赛季或筛选变化后更新标记。通行证状态随时钟变化，不进入差异。赛季、分类和任务按改动排序，选项保留原赛季索引。页面与比较共用 operationType 和占位符 {type}。

[模块索引](../../index.md) · [项目记忆](../../../memory.md)
