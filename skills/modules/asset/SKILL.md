---
name: asset
description: 维护 AKEDatabase 的资产模块（asset）。资产页从统一索引的 root 和 files 构建目录树，提供目录统计、搜索、预览、下载与版本标记。
---

# 资产

资产页从统一索引的 root 和 files 构建目录树，提供目录统计、搜索、预览、下载与版本标记。目录按每组声明的 root 与 files 中的相对路径逐段合并，保留路径大小写。共享父目录只生成一次；同一完整路径只统计一次。根目录下的直属文件、空文件组以及新增的同结构文件组均可收录。索引元数据与文件记录分开处理。搜索、统计、下载和版本筛选使用同一棵树；快速跳转只在对应目录存在时显示。

## 从哪里开始

- 注册入口 `/?plugin=asset`，普通入口。页面在[AssetPage.vue](../../../apps/web/src/pages/AssetPage.vue)。
- 相关脚本包括 [ake-asset-index.js](../../../apps/web/src/runtime/ake-asset-index.js)、[asset.js](../../../apps/web/src/runtime/asset.js)。

## 源码定位

| 修改点 | 文件与搜索词 |
| --- | --- |
| 版本维度 | [asset.js](../../../apps/web/src/runtime/asset.js) · `parseAssetVersion` |
| 文件记录与标记 | [asset.js](../../../apps/web/src/runtime/asset.js) · `makeTree` |
| 停止旧列表 | [asset.js](../../../apps/web/src/runtime/asset.js) · `stopProgressiveRender` |
| 目录展开与收起 | [asset.js](../../../apps/web/src/runtime/asset.js) · `bindDirectoryToggle`，使用 `AKEUI.animateTreeToggle` 保留重绘后的焦点 |

## 修改与排查

文件找不到时先核实索引记录的 root、相对路径与大小写，再查 assetFileGroups、makeTree 和目录或搜索筛选。新增标记检查 parseAssetVersion 及所选游戏大版本或 Hotfix 基线。

选择文件夹后采用渐进渲染，切换目录要停止旧任务。索引 revision 与单个文件 version 意义不同，后者不能直接拼成历史文件下载路径。

[模块索引](../index.md) · [项目记忆](../../memory.md)
