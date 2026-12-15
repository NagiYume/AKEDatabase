---
name: energy-point
description: 维护 AKEDatabase 的淤积点模块。包含基质词条矩阵、世界等级奖励、怪物与出怪方式。
---

# 淤积点

- 普通入口 `/?plugin=energy_point` 打开基质词条矩阵。追加 `&id=<WorldEnergyPointGroupTable 的记录键>` 直达条目。[Vue 页面](../../../apps/web/src/pages/EnergyPointPage.vue)
- [页面适配器](../../../apps/web/src/runtime/energy-point.js) 通过 AKECatalog 加载表。小型淤积点暂不纳入，条目从 `WorldEnergyPointGroupTable` 枚举。当前共 14 个重度淤积点。
- 详情和矩阵共用 `primAttrTermIds`、`secAttrTermIds`、`skillTermIds`。用 `GemTable.tagName` 和 `sortOrder` 展示与排序，按词条 ID 去重。当前并集 31 项。矩阵行名优先用 `LevelDescTable.showName`。表格按内容展开，横排标题超过可用宽度时纵排。筛选按基础属性、附加属性、技能分别取选项，每组最多选一个词条，只显示同时满足所选组别条件的淤积点链接。三组都选「不限」时恢复完整矩阵。
- 目录条目图标由 `WorldEnergyPointGroupTable.icon` 指向 `monstericonbig/<icon>.png`。逐项核对当前本地 14 张图片。
- `worldLevel2GameMechanicsIdMap` 关联 `WorldEnergyPointTable` 对应记录。默认选最高世界等级。描述、敌人和等级读取所选记录的 `desc`、`enemyIds` 与同序的 `enemyLevels`。
- 基质总览下方的「简制手册刷取一图流」每个重度淤积点一行。敌人取各世界等级的 `enemyIds`，按 `EnemyTable.templateId` 去重。掉落取 `WikiEnemyDropTable`，优先读具体敌人，无对应记录时读模板。用 `FactoryManualCraftFormulaUnlockTable.itemId` 判定手册材料，按物品 ID 去重。材料筛选只列出可掉落该材料的淤积点，并在每行显示对应的敌人。两个总览筛选状态独立，从详情返回时恢复。
- 世界等级选择与推荐等级、理智消耗共用一行。奖励按首通、通关、可能掉落的基质三个整行展示。首通用组的 `firstPassRewardId`。常规奖励用 `GameMechanicTable.rewardId → RewardTable.itemBundles`，缺少奖励引用时用 `regularItemIds / regularItemCount`。奖励引用存在时，可能掉落一行同时读取 `RewardTable.probItemBundles` 和 `WorldEnergyPointTable.probGemItemIds`。只有 `RewardDropTable[rewardId].itemIds` 明确列出的奖励池才按已知 gold/purple 命名映射为无瑕/高纯基质。数量沿用奖励包。
- 800 px 及以下，词条筛选逐项排开，基质矩阵在表内滚动并固定地点列和表头。简制手册按地点纵向重排，敌人和掉落物分别显示。世界等级独占首行，推荐等级和理智消耗并排。词条和奖励物品名称可换行，数量保持完整。站位图居中，敌人卡片单列，窄屏规则限于淤积点。

## 刷怪链路

[资源适配器](../../../apps/web/src/runtime/energy-point-data.js) 使用关卡的 `levelId` 直接请求主 LevelData 和 `_sub_energypoint`、`_sub_world_energypoint` 两类子场景。用交互物的 `WorldEnergyPointSystemComponent.system_inst_key` 精确匹配组 ID，再由 `levelLogicId → refWorldEntityIdList` 找唯一 ControlledGame 脚本并按 `dataPath` 直接读取。按脚本的 `modules[].spawnerId`、LevelData 的 `SpawnerPtr` 与 `belongLevelScriptId` 匹配放置记录，按 `configId` 取 SpawnerConfig。资源缺失或归属不唯一时保留 TableCfg 怪物并显示出怪配置不可用。

战斗详情由 [副本关卡渲染器](../../../apps/web/src/runtime/dungeon-stage.js) 统一渲染波次卡片、站位图、奖励和怪物属性，并共用波次切换与站位高亮。适配器传入按 LevelData 确认的刷怪器集合，等级取选中档位的 `enemyLevels`。资源的 `enemyLevelUseLevelGrade` 开启时，变体无独立等级且档位怪物等级统一才沿用该等级。怪物属性通过 `EnemyTable.attrTemplateId → EnemyAttributeTemplateTable` 获取，脚本 Buff 只读已绑定的战斗脚本。Asset Index 的 Json 为共用快照，切换 TableCfg 历史版本时重新按外键绑定。

全站搜索从 [用表索引](../../../apps/web/src/runtime/search-index.js) 与 [归属规则](../../../apps/web/src/runtime/search-data.js) 映射至淤积点组 ID。修改页面用表、字段展示或组收录范围时同步维护搜索。

## 条目标签筛选

详情点击词条徽章回到总览顶部，预选该词条所在筛选维度，并聚焦对应的 AKEUI 下拉按钮。

[版本比较](../version-changes/SKILL.md)　energy-point.js 按组、词条类别与词条 ID 比较矩阵和词条徽章，已完全移除的词条在矩阵保留旧列。世界等级关联说明、推荐等级、理智与 rewardGroups。共享场景、刷怪器和脚本没有历史快照。

[模块索引](../index.md) · [项目记忆](../../memory.md)
