---
name: enemy
description: 维护 AKEDatabase 的敌人模块（v3_enemy）。目录以 EnemyTemplateDisplayInfoTable 的模板为单位。
---

# 敌人

[版本变更](../version-changes/SKILL.md)　enemyView 以 EnemyTable 的记录 ID 对齐有有效等级的变种，等级按等级值匹配。新增变种只计一次，renderVariants 用 data-version-block 标记整张卡片供吸顶栏定位。已有变种仍对照属性单元格及修正说明。变种按新增、修改、普通展示，保留原编号和基础变种的数值参照。

目录以 EnemyTemplateDisplayInfoTable 的模板为单位。EnemyTable.templateId 将多个变种挂到模板，变种的 attrTemplateId 再连属性模板。

loadEnemyBuffData 合并当前与基线的 bornBuffs 和 poiseKnotBuffList，按 ID 去重并行读取共用的 BuffData。历史表与当前表仍分别解析。

## 从哪里开始

- 注册入口 `/?plugin=v3_enemy`，普通入口。页面在[EnemyPage.vue](../../../apps/web/src/pages/EnemyPage.vue)。页面通过 AKEV3.manifest 和 AKEV3.detail 按模块及条目 ID 读取数据。
- 相关脚本包括 [table-data.js](../../../apps/web/src/runtime/table-data.js)、[module-overview.js](../../../apps/web/src/runtime/module-overview.js)、[ake-stats.js](../../../apps/web/src/runtime/ake-stats.js)、[ake-advanced-links.js](../../../apps/web/src/runtime/ake-advanced-links.js)、[enemy.js](../../../apps/web/src/runtime/enemy.js)。

## 源码定位

| 修改点 | 文件与搜索词 |
| --- | --- |
| 模板和变种关联 | [table-data.js](../../../apps/web/src/runtime/table-data.js) · `enemyDetail` |
| 阵营关联及收录诊断 | [table-data.js](../../../apps/web/src/runtime/table-data.js) · `enemyFactionIndex`、`auditCoverage` |
| 筛选面板和阵营标签 | [EnemyPage.vue](../../../apps/web/src/pages/EnemyPage.vue) · [enemy.js](../../../apps/web/src/runtime/enemy.js) · `renderEnemyFilters` |
| 构建变种行 | [enemy.js](../../../apps/web/src/runtime/enemy.js) · `buildVariantRows` |
| 分阶段应用修正 | [ake-stats.js](../../../apps/web/src/runtime/ake-stats.js) · `analyzeAttrWithModifiers` |

## 修改与排查

数量或变种缺失从 enemyManifest / enemyDetail 查；单个变种的显示差异看 buildVariantRows / renderVariants。等级、模板、变种及 Buff 的计算共用 ake-stats.js。

- 稀有度按 `EnemyTemplateDisplayInfoTable.displayType` 筛选，通过 `DisplayEnemyTypeTable` 取本地化名称，沿用现有稀有度排序和色带。
- 阵营按 `WikiGroupTable.wiki_type_monster.list[].groupId` 读取 `WikiEntryTable[groupId].list`，再由 `WikiEntryDataTable[entryId].refMonsterTemplateId` 关联敌人模板。保留同一模板的全部图鉴分组。缺少分组的模板使用「未分组」，图鉴表不可用时隐藏阵营筛选并显示「阵营数据不可用」。手动收录诊断记录未分组模板、未收录模板和断开的图鉴引用。
- 筛选借用装备目录的折叠面板和多选按钮。组内任一条件命中，两组与搜索条件同时满足。侧栏、总览卡片、详情页头显示阵营标签。全站搜索按图鉴分组名称生成敌人条目跳转。直接跳转到被筛选排除的条目时先重置筛选。

窄屏复用目录抽屉和三列图标总览。详情使用共用立绘预览与吸顶章节导航，战斗参数按组使用两列。变种表在窄屏默认显示实际存在的关键等级，已有全局等级设置优先。展开只更新当前变种的显示状态，表格横滑时固定等级列。只有开启隐藏模块时才显示属性模板 ID，普通模式可以从战斗参数标签打开同一数值浮层。

掉落物通过 `WikiEnemyDropTable.dropItemIds` 读取，按 `EnemyTable.templateId` 汇总到敌人详情并链接 `ItemTable` 条目。物品页使用同一关联反查敌人。[掉落关联](../../../apps/web/src/runtime/enemy-drop-data.js)

顶部来源标签通过 `DistributionInfoTable.jumpId → SystemJumpTable.phaseArgs.instId` 查地图标记对应的淤积点组。从 `WorldEnergyPointTable.enemyIds` 补充未配置来源标签的淤积点，按组 ID 生成详情页链接。

跨玩法属性不同先核对具体敌人、等级和关卡出生修正。用同一模板名对比可能选中了不同变种。合约有可追溯的生命值算例，见项目记忆。

## 条目标签筛选

详情类型和阵营标签复用对应的目录筛选按钮。阵营使用阵营 ID，未标注阵营沿用目录的专用筛选值。

[模块索引](../index.md) · [项目记忆](../../memory.md)
