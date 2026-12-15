---
name: version-changes
description: 维护版本变更汇总、各模块的展示数据比较及详情内的新旧值标记。
---

# 版本变更

资源与工具入口 `/?plugin=version_changes` 加载 [VersionChangesPage.vue](../../../apps/web/src/pages/VersionChangesPage.vue)。复用全局设置的数据版本与基准热更新，用户点击开始比较后才逐模块调用 AKEV3.changes。支持按名称、模块和类别筛选，已移除条目没有当前详情。加载失败可单独重试。离开页面后暂停后续模块。

## 从展示内容追到表

- [table-data.js](../../../apps/web/src/runtime/table-data.js) 的 compareManifest 以条目 ID 匹配两版清单。装备和奖章另按子项 ID 配对，新子项和原有子项改动可以并存。前瞻转正式视作新增。汇总查询独立于普通目录的显示开关与详情缓存。
- [version-views.js](../../../apps/web/src/runtime/version-views.js) 只选取页面呈现的名称、描述、数值、材料、时段等。关联表跟随模块取数，文本映射按版本路径与语言区分。[display-effects.js](../../../apps/web/src/runtime/display-effects.js) 复用页面的技能及使用效果计算。扩充范围时，从页面的实际展示条件、精度和回退值反推所需数据。普通模式由 inlineField 限定可原位定位的内容。仅变更 isStoryWeapon、sortId2、文本 ID 或提示框参数不应产生修改。
- [version-changes.js](../../../apps/web/src/runtime/version-changes.js) 对选取的数据分类。详情通过 __versionDiff.baseline 在原位置调用 fieldHtml 或 changedHtml，格式化函数须返回安全 HTML。红色删除线显示旧值，绿色显示新值。同结构 HTML 按文本段匹配字素，数字、百分比、实体和数值提示保持完整。module-overview.js 吸顶显示版本选择和摘要，动态刷新表格后重新查找标记。普通模式没有原位目标时不显示改动栏。
- `version-changes.js` 的 changeTypes 保留独立的新增、修改标记，compareChanges 和 compareRowChanges 依次排列含新增、仅修改和普通条目。同级保留原顺序。目录、概览、汇总筛选共用标记，混合条目只统计一次。详情按 changes 与子项 ID 取旧值，不能只检查首个标签。section-changes.js 的 snapshot.child 用稳定 ID 登记子项，wholeAdded 单独控制整页高亮。补填字段仍按原条目修改处理。
- 同时打开「显示隐藏模块」和「显示配置文件改动」后，compareManifest 才调用 __config 按条目关联实际表记录。configurationChanges 在清单阶段只查首处差异，详情阶段生成完整路径与新旧值。底部配置按文本输出，单独的配置改动默认展开，有原位标记时可从吸顶栏跳转。切换隐藏状态须清空旧汇总。
- [数据源](../../../apps/web/src/runtime/ake-data-source.js) 的 comparisonOptions 对 Latest 和固定版本执行相同的严格先后判断。比较双方由 comparisonControls 显示，通过 changeComparison 保存并重载。选择基准时只可选择早于数据版本的热更新。
- 基础适配器覆盖干员、武器、敌人、装备、物品、副本、影拓丰碑、奖章、活动和危机合约。商店与档案各有独立比较逻辑。扩展可见差异时同步更新数据提取、inlineField 与详情标记，避免目录提前报出无法定位的变化。
- 另有九个原路由由 sectionModules 登记。[section-changes.js](../../../apps/web/src/runtime/section-changes.js) 提供页面 pageChanges 与汇总 sectionReport，按条目和字段键配对展示值。工业设施图鉴、工业科技树、帝江号与淤积点通过 catalogSpec 的 build 和 snapshot 枚举。[play-views.js](../../../apps/web/src/runtime/play-views.js) 负责战争回响、Baker 通讯、地区建设、每周任务和协议通行证任务。页面已读取的数据可直接传入，汇总独立读取两个版本。失败时保留当前详情，汇总允许重试。
- 对应位置通过 paint 标记，新增条目、周次、关卡和任务整块展示。原位置已经移除或属于其他分支、档位时，showChanges 在正文后补充已比较的展示值。配置差异共用 configurationEnabled，任一开关关闭即排除配置标记、汇总筛选、计数和详情面板。共享的场景、刷怪器、图片和脚本不能作为历史证据。
- 版本栏参照物品页目录留白。全宽详情由公共主题补齐顶部及水平间距，保留原页面主图尺寸。章节导航和 Baker 联系人头使用实际栏高避让。
- 搜索清单在 search-index.js。汇总页本身无需预载游戏表，增减比较依赖需同步原模块的 baselineTables。search-data.js 将精确跳转留给原模块。
