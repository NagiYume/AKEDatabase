---
name: version-changes
description: 维护版本变更汇总、各模块的展示数据比较及详情内的新旧值标记。
---

# 版本变更

资源与工具入口 `/?plugin=version_changes` 加载 [VersionChangesPage.vue](../../../apps/web/src/pages/VersionChangesPage.vue)。沿用 Latest 的基线和完整 Hotfix 编号，用户点击开始比较后才逐模块调用 AKEV3.changes。支持按名称、模块和类别筛选，已移除条目没有当前详情。加载失败可单独重试。离开页面后暂停后续模块。

## 从展示内容追到表

- [table-data.js](../../../apps/web/src/runtime/table-data.js) 的 compareManifest 以条目 ID 匹配两版清单。装备和奖章另按子项 ID 配对，新子项和原有子项改动可以并存。前瞻转正式视作新增。汇总查询独立于普通目录的显示开关与详情缓存。
- [version-views.js](../../../apps/web/src/runtime/version-views.js) 只选取页面呈现的名称、描述、数值、材料、时段等。关联表跟随模块取数，文本映射按版本路径与语言区分。[display-effects.js](../../../apps/web/src/runtime/display-effects.js) 复用页面的技能及使用效果计算。扩充范围时，从页面的实际展示条件、精度和回退值反推所需数据。禁止比较整行配置或显示原始字段路径。仅变更 isStoryWeapon、sortId2、文本 ID 或提示框参数不应产生修改。
- [version-changes.js](../../../apps/web/src/runtime/version-changes.js) 对选取的数据分类。详情通过 __versionDiff.baseline 在原位置调用 fieldHtml 或 changedHtml，格式化函数须返回安全 HTML。红色删除线显示旧值，绿色显示新值。module-overview.js 仅负责摘要和定位，动态刷新表格后重新查找标记。
- 覆盖干员、武器、敌人、装备、物品、副本、影拓丰碑、奖章、活动和危机合约。商店与档案各有独立比较逻辑。部分可见内容只参与分类，尚无可定位标记。
- 搜索清单在 search-index.js。汇总页本身无需预载游戏表，增减比较依赖需同步原模块的 baselineTables。search-data.js 将精确跳转留给原模块。
