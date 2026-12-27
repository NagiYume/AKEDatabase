---
name: update-copy
description: 维护 AKEDatabase 的更新文案生成模块（update_copy）。以选定的两份 TableCfg 版本计算新增条目，definitions 定义所支持的业务对象。
---

# 更新文案生成

以选定的两份 TableCfg 版本计算新增条目，definitions 定义所支持的业务对象。默认比较相邻热更新，生成可复制的中文说明。

## 从哪里开始

- 注册入口 `/?plugin=update_copy`，默认位于「资源与工具」并需要访问权限。页面在[UpdateCopyPage.vue](../../../../apps/web/src/pages/UpdateCopyPage.vue)。
- 相关脚本包括 [ake-asset-index.js](../../../../apps/web/src/runtime/ake-asset-index.js)、[misc-update-copy.js](../../../../apps/web/src/runtime/misc-update-copy.js)。
- 页面以独立模块注册，由[全站模块控制器](../../../../apps/web/src/runtime/module-controller.js)挂载。条目直链的 ID 通过 `context.routeId` 传入。

## 源码定位

| 修改点 | 文件与搜索词 |
| --- | --- |
| 比较范围 | [misc-update-copy.js](../../../../apps/web/src/runtime/misc-update-copy.js) · `definitions` |
| 提取稳定身份 | [misc-update-copy.js](../../../../apps/web/src/runtime/misc-update-copy.js) · `build` |
| 双版本比较 | [misc-update-copy.js](../../../../apps/web/src/runtime/misc-update-copy.js) · `generate` |

## 修改与排查

新增判定取各模块实际业务键，例如装备按单件、商店按商品另计新店。档案还会用共享索引辅助定位；比较表时注意两次查询分别使用所选 version。

版本选择使用 AKEUI 下拉，程序写入选项和默认值后调用 `refreshSelect`。进度和错误使用 AKEUI 状态组件，新增概览逐行显示可复制正文，包含版本区间。统计说明使用通用折叠，模块诊断使用 `AKEUI.dataTable`，读取失败的旧版和新版条目数量显示为「—」。切换版本使当前结果及复制内容失效。

用户在建页时明确排除前瞻、只统计新增、每组最多列五个名称。调整覆盖范围要同步对应模块的归属逻辑，并保持此工具自己的访问条件。

[模块索引](../../index.md) · [项目记忆](../../../memory.md)
