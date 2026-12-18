---
name: tech-tree
description: 维护 AKEDatabase 的工业科技树模块（tech_tree）。FacSTTGroupTable、FacSTTLayerTable、FacSTTNodeTable 提供组、层和节点；条件、前置层/节点、消耗和机器关联在 tech-tree.js 组织。
---

# 工业科技树

FacSTTGroupTable、FacSTTLayerTable、FacSTTNodeTable 提供组、层和节点；条件、前置层/节点、消耗和机器关联在 tech-tree.js 组织。

## 从哪里开始

- 注册入口 `/?plugin=tech_tree`，普通入口。页面在[TechTreePage.vue](../../../apps/web/src/pages/TechTreePage.vue)。
- 相关脚本包括 [table-data.js](../../../apps/web/src/runtime/table-data.js)、[ake-catalog.js](../../../apps/web/src/runtime/ake-catalog.js)、[tech-tree-view.js](../../../apps/web/src/runtime/tech-tree-view.js)、[tech-tree.js](../../../apps/web/src/runtime/tech-tree.js)。

## 源码定位

| 修改点 | 文件与搜索词 |
| --- | --- |
| 工具栏与抽屉结构 | [TechTreePage.vue](../../../apps/web/src/pages/TechTreePage.vue) |
| 科技数据整合 | [tech-tree.js](../../../apps/web/src/runtime/tech-tree.js) · `build` |
| 抽屉分节与材料 | [tech-tree.js](../../../apps/web/src/runtime/tech-tree.js) · `render` |
| 初始视野与定位 | [tech-tree-view.js](../../../apps/web/src/runtime/tech-tree-view.js) · `showCamera`、`locate` |
| 节点前置关系 | [tech-tree-view.js](../../../apps/web/src/runtime/tech-tree-view.js) · `preNode` |

## 修改与排查

tech-tree-view.js 为可定位的层级和节点生成带 href 的 SVG a 元素，缺记录的占位保留 g。方案详情随 switchPlan 设置或移除直链。三类入口都保留原页内选择，图内禁用原生拖动以保留平移。

节点或设施归属异常时先检查 groupId、preNode、preLayer 与科技到机器的映射；节点存在但连线遮挡或位置异常才查 tech-tree-view.js。

首次浏览一个计划时，如果全图适配低于 90%，默认以 90% 显示首批节点。适应画布与 Home 键查看全图，计划内部保留各自的浏览位置。搜索定位保留输入焦点，Enter 连续切换匹配项，选中节点后强调其相邻连线。

节点图标和名称按实际显示的标题行数一起垂直居中。图标按 `FacSTTNodeTable.icon` 与 `factory/techicon` 目录直接寻址。图标资源和缺图占位共用图标框，节点外框仍用于连线定位。

计划、阶段和节点详情由 AKECatalog 统一挂载，属性使用 AKEUI.metaGrid，材料使用通用物品组件的横排布局。宽屏抽屉置于图谱右侧，窄屏置于图谱下方。

560 px 及以下，计划选择与「计划详情」共用工具栏首行。详情按钮按文案定宽，原生选择框和通用下拉都占用剩余宽度。

详情抽屉使用通用 SVG 关闭按钮。窄屏时，含材料的属性把标签放在物品列表上方。AKECatalog 的图标物品把原始数量直接传给 `AKEUI.materialItem`，富文本数值提示用于支持 HTML 的展示入口。

详情与图中节点共享条目身份。新增操作但设施名称缺证据时，保留配置值及诊断。涉及设施卡的修改要对照工业设施入口。

[版本比较](../version-changes/SKILL.md)　tech-tree.js 的 catalogSpec 按计划、层和节点匹配条件、消耗和解锁项。tech-tree-view.js 在图谱标记变动并保留节点跳转，坐标和排序不进入普通差异。新增比较字段也要在抽屉详情标记。

[模块索引](../index.md) · [项目记忆](../../memory.md)
