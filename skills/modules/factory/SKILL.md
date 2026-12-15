---
name: factory
description: 维护 AKEDatabase 的工业设施图鉴模块（factory）。factory.js 的 specifications 声明不同设施专表，build(c) 以 buildingId 等稳定键将输送、电力、仓储、生产与流体参数归并至建筑。
---

# 工业设施图鉴

factory.js 的 specifications 声明不同设施专表，build(c) 以 buildingId 等稳定键将输送、电力、仓储、生产与流体参数归并至建筑。

## 从哪里开始

- 注册入口 `/?plugin=factory`，主菜单入口紧随工业科技树，图标为 `btn_Factory_description1.png`。页面在[FactoryPage.vue](../../../apps/web/src/pages/FactoryPage.vue)。
- 相关脚本包括 [table-data.js](../../../apps/web/src/runtime/table-data.js)、[ake-catalog.js](../../../apps/web/src/runtime/ake-catalog.js)、[factory.js](../../../apps/web/src/runtime/factory.js)。

## 源码定位

| 修改点 | 文件与搜索词 |
| --- | --- |
| 设施类型数据 | [factory.js](../../../apps/web/src/runtime/factory.js) · `specifications` |
| 各规格参数容器 | [factory.js](../../../apps/web/src/runtime/factory.js) · `unitData` |
| 关联与收录 | [factory.js](../../../apps/web/src/runtime/factory.js) · `build` |

## 修改与排查

目录通过 `DirectoryDrawer` 和 `AKECatalog` 共用桌面与移动的搜索、分类及列表。详情仿照物品页，使用 `detailHeaderOptions` 给唯一有图标的关联物品提供标题图块及跳转，多个关联物品在独立分节列出。说明和标题图块复用物品页样式。普通分节用 `AKEUI.section`，属性用 `AKEUI.metaGrid`，接口和工作模式使用独立滚动表格。主记录与专表原始配置合并在末尾，由隐藏模块设置控制。调整布局可参照[页面风格规范](../../akedatabase-ui-style/SKILL.md)。

移动目录的搜索和分类触控区域为 44 px。800 px 及以下，设施详情使用一层内边距。工作模式和配方由 `renderDetailTable` 复用 `AKEUI.dataTable`，窄屏按记录排开，字段标签取自对应表头，宽屏保留表格。接口和采集仍可逐列比较，溢出留在表格容器内。物品名可换行，数量保持完整。

目录中有设施但缺性能参数，先查该类型是否在 specifications 中，再看 unitData 对 beltData、pipeData、liquidUnitData、gridUnitData 的解包。

目录图标和左侧稀有度色带取自唯一关联的 `ItemTable` 条目，沿用物品目录的图标框与主题色。关联为空或有多个物品时使用默认目录样式。缺图标或有效稀有度时分别保留其余可展示信息。详情主图继续使用同一关联。

同一建筑可有多个来源。扩展规格时保留来源与单位，并对照科技树里的建筑/物品链接。物品详情和全站搜索按设施、燃料和电池的关联跳转图鉴。原始配置由隐藏模块开关控制。

## 条目标签筛选

详情分类徽章触发目录分类下拉。通过 AKECatalog 的公共分类入口更新列表。

[版本比较](../version-changes/SKILL.md)　设施比较随建筑、燃料与电池的目录身份配对。factory.js 的 properties 限定展示参数，专表按表名与原记录键匹配，生产模式和配方以模式名、配方键定位。修改显示单位时同步 snapshot 和 renderProperties。ake-catalog.js 在生成筛选选项后按比较结果排序。生产模式、矿物及配方通过 snapshot.child 标识独立子项。

[模块索引](../index.md) · [项目记忆](../../memory.md)
