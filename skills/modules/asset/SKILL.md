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
| 列表分页和缩略图 | [asset.js](../../../apps/web/src/runtime/asset.js) · `renderPages`、`observeThumbnails` |
| 高级检索和目录下载范围 | [asset.js](../../../apps/web/src/runtime/asset.js) · `performSearch`、`renderSearchContent`、`directoryFiles` |
| 批量确认、打包和取消 | [asset-bulk-download.js](../../../apps/web/src/runtime/asset-bulk-download.js) · `createAssetBulkDownload` |
| 文件按需预览 | [asset.js](../../../apps/web/src/runtime/asset.js) · `openPreview`、`readTextPreview` |
| 目录展开与收起 | [asset.js](../../../apps/web/src/runtime/asset.js) · `bindDirectoryToggle`，使用 `AKEUI.animateTreeToggle` 保留重绘后的焦点 |

## 修改与排查

文件找不到时先核实索引记录的 root、相对路径与大小写，再查 assetFileGroups、makeTree 和目录或搜索筛选。新增标记检查 parseAssetVersion 及所选游戏大版本或 Hotfix 基线。

直属列表与搜索先显示含新增的目录和新增文件，保留选中文件在同优先级内置顶的行为。目录计数从叶节点向上汇总，文件版本按唯一版本值缓存判定。资产索引按解析得到的源地址与刷新时间戳复用请求，索引校验、目录树构建和搜索分批让出主线程。新查询和目录切换作废旧搜索结果。索引 revision 与单个文件 version 意义不同，后者不能直接拼成历史文件下载路径。

高级检索用文件名包含、完整路径包含及扩展名筛选，多个文件名条件取交集。扩展名选项来自当前索引。普通搜索仍可命中文件夹。右侧分页承载全部搜索结果，每页最多 48 项。点击文件路径可在父目录中定位。小图靠近视口才加载缩略图，超过 512 KiB 的图片只在查看文件时加载原图。JSON 预览读取最多 128 KiB 并保留原文，支持 Range 的服务可直接返回该范围。关闭预览后中止文本请求并清理预览内容。完整路径、MD5、下载和打开原文件位于预览面板。

批量下载按索引中的文件数和原始字节数预估，居中展示确认框。目录下载递归包含各层级子目录，ZIP 以当前目录为根，直属文件位于包根，子目录保留相对层级。搜索下载覆盖所有分页中的匹配文件，使用 `assets/` 下的完整索引路径来区分不同目录里的同名文件。默认 ZIP 名为 `akedata-{当前目录名或搜索结果标题}-{YYYYMMDD}.zip`，日期取确认时的北京时间。两个入口都遵循「仅看新增」。单次超过 1000 个文件或 500 × 1024² 字节时拦截，提示通过 QQ 群 1091817282 或 contact@akedata.wiki 向管理员提交数据合作请求，单文件下载复用体积限制。下载端最多并行读取八个响应体，按实际字节数复核，文件齐全后依次写入 ZIP。支持保存对话框时将 ZIP 写入磁盘，其他浏览器生成 ZIP 后下载。取消、离开资产模块或请求失败时会中止并行任务。

999 px 及以下，路径横滑并默认显示末级目录，分页导航使用通用方向 SVG。选择搜索结果后关闭目录抽屉，焦点转到内容区，列表滚动至目标文件。720 px 及以下，缩略图旁保留文件名和元信息，操作区使用卡片整行。预览在窄屏占满窗口，路径与预览内容在中部独立滚动，关闭与文件操作保持可见。

[模块索引](../index.md) · [项目记忆](../../memory.md)
