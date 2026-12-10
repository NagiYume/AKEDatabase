---
name: tech-tree
description: 维护 AKEDatabase 的工业科技树模块（tech_tree）。FacSTTGroupTable、FacSTTLayerTable、FacSTTNodeTable 提供组、层和节点；条件、前置层/节点、消耗和机器关联在 tech-tree.js 组织。
---

# 工业科技树

FacSTTGroupTable、FacSTTLayerTable、FacSTTNodeTable 提供组、层和节点；条件、前置层/节点、消耗和机器关联在 tech-tree.js 组织。

## 从哪里开始

- 注册入口 `/?plugin=tech_tree`，普通入口。页面在[TechTreePage.vue](../../../apps/web/src/pages/TechTreePage.vue)。
- 相关脚本包括 [v3-table-data.js](../../../apps/web/src/runtime/v3-table-data.js)、[ake-catalog.js](../../../apps/web/src/runtime/ake-catalog.js)、[tech-tree-view.js](../../../apps/web/src/runtime/tech-tree-view.js)、[tech-tree.js](../../../apps/web/src/runtime/tech-tree.js)。

## 源码定位

| 修改点 | 文件与搜索词 |
| --- | --- |
| 工具栏与抽屉结构 | [TechTreePage.vue](../../../apps/web/src/pages/TechTreePage.vue) |
| 科技数据整合 | [tech-tree.js](../../../apps/web/src/runtime/tech-tree.js) · `build` |
| 抽屉分节与材料 | [tech-tree.js](../../../apps/web/src/runtime/tech-tree.js) · `render` |
| 初始视野与定位 | [tech-tree-view.js](../../../apps/web/src/runtime/tech-tree-view.js) · `showCamera`、`locate` |
| 节点前置关系 | [tech-tree-view.js](../../../apps/web/src/runtime/tech-tree-view.js) · `preNode` |

## 修改与排查

节点或设施归属异常时先检查 groupId、preNode、preLayer 与科技到机器的映射；节点存在但连线遮挡或位置异常才查 tech-tree-view.js。

首次浏览一个计划时，如果全图适配低于 90%，默认以 90% 显示首批节点。适应画布与 Home 键查看全图，计划内部保留各自的浏览位置。搜索定位保留输入焦点，Enter 连续切换匹配项，选中节点后强调其相邻连线。

节点图标和名称按实际显示的标题行数一起垂直居中。图标按 `FacSTTNodeTable.icon` 与 `factory/techicon` 目录直接寻址。图标资源和缺图占位共用图标框，节点外框仍用于连线定位。

计划、阶段和节点详情由 AKECatalog 统一挂载，属性使用 AKEUI.metaGrid，材料使用通用物品组件的横排布局。宽屏抽屉置于图谱右侧，窄屏置于图谱下方。

详情与图中节点共享条目身份。新增操作但设施名称缺证据时，保留配置值及诊断。涉及设施卡的修改要对照工业设施入口。

[模块索引](../index.md) · [项目记忆](../../memory.md)
