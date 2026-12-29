---
name: version-changes
description: 维护首页新增、各模块的展示数据比较及详情内的新旧值标记。
---

# 版本变更

table-data.js 的 compareManifest 先派发当前目录，再同轮派发需要的基线，复用公共队列和请求合并。当前目录缺表时不展示差分，历史表成功不能清除当前表缺失提示。基线不可用时保留当前结果，详情比较失败优先复用本轮已加载的当前详情。未启用新增和修改标记时，商店、档案和手动预加载也跳过基线。

[数据源](../../../apps/web/src/runtime/ake-data-source.js) 的 comparisonOptions 将早于目标的版本按游戏版本、热更新号降序排列。默认 Latest，优先选前两段版本号小于目标的第一条，无跨大版本记录再选最近的历史版本。切换目标时重新计算，只保存与默认值不同的手动基准。reportComparison 用于首页和详情吸顶栏的版本选择器，comparison 控制模块标记和详情。单独设置新增标签的范围不改变首页基准。

[首页状态](../../../apps/web/src/HomeDataStatus.vue) 在 Latest 模式进入首页时立即读取 [AKE Server Tool](../../../tools/ake-server-tool/OPERATIONS.md) 的 `GET /api/summary`，随后每 60 秒同步。上次同步记录浏览器成功读取接口的时间，请求失败保留该时间。倒计时表示距首页下次请求的秒数。离开首页时取消请求和定时器，固定版本及本地调试不轮询。

默认数据源的已发布版本号或发布时间不一致、状态接口不可用、清单读取失败或使用自定义数据源时，调用 runtime/ake-data-source.js 的 refreshLatest 回查实际清单。没有可用快照时仅尝试恢复清单。展示版本始终对应本页已加载的数据。回查发现目标版本、对比基准或 sharedRevision 变化时整页重载，设置、公告和移动菜单打开时暂缓。仅变更清单中其他元数据不会触发状态接口通知。

[首页新增](../../../apps/web/src/runtime/home-data.js) 只加载干员、武器、装备、活动的两版条目键。正式记录优先，前瞻转正式单列为正式上线。当前版 ItemTable 和 EquipSuitTable 补充名称、图片及套装路由。点击「查看详情」或条目本身直达对应模块，装备在套装内定位单件。缺少基准、主表为空或读取失败时不得把整表记为新增。

版本变更由各模块的目录、概览与详情展示。全局设置控制「显示版本间数据改动」，详情吸顶栏可切换版本、查看改动数量并定位下一处。

## 从展示内容追到表

- [table-data.js](../../../apps/web/src/runtime/table-data.js) 的 compareManifest 以条目 ID 匹配两版清单。装备和奖章另按子项 ID 配对，新子项和原有子项改动可以并存。前瞻转正式视作新增。
- [version-views.js](../../../apps/web/src/runtime/version-views.js) 只选取页面呈现的名称、描述、数值、材料、时段等。关联表跟随模块取数，文本映射按版本路径与语言区分。[display-effects.js](../../../apps/web/src/runtime/display-effects.js) 复用页面的技能及使用效果计算。扩充范围时，从页面的实际展示条件、精度和回退值反推所需数据。普通模式由 inlineField 限定可原位定位的内容。仅变更 isStoryWeapon、sortId2、文本 ID 或提示框参数不应产生修改。
- [version-changes.js](../../../apps/web/src/runtime/version-changes.js) 对选取的数据分类。详情通过 __versionDiff.baseline 在原位置调用 fieldHtml 或 changedHtml，格式化函数须返回安全 HTML。红色删除线显示旧值，绿色显示新值。同结构 HTML 按文本段匹配字素，数字、百分比、实体和数值提示保持完整。module-overview.js 吸顶显示版本选择和摘要，动态刷新表格后重新查找标记。普通模式没有原位目标时不显示改动栏。
- `version-changes.js` 的 changeTypes 保留独立的新增、修改标记，compareChanges 和 compareRowChanges 依次排列含新增、仅修改和普通条目。同级保留原顺序。目录与概览共用标记，混合条目只统计一次。详情按 changes 与子项 ID 取旧值，不能只检查首个标签。section-changes.js 的 snapshot.child 用稳定 ID 登记子项，wholeAdded 单独控制整页高亮。补填字段仍按原条目修改处理。
- 同时打开「显示隐藏模块」和「显示配置文件改动」后，compareManifest 才调用 __config 按条目关联实际表记录。configurationChanges 在清单阶段只查首处差异，详情阶段生成完整路径与新旧值。底部配置按文本输出，单独的配置改动默认展开，有原位标记时可从吸顶栏跳转。
- [数据源](../../../apps/web/src/runtime/ake-data-source.js) 的 comparisonOptions 对 Latest 和固定版本执行相同的严格先后判断。比较双方由 comparisonControls 显示，通过 changeComparison 保存并重载。选择基准时只可选择早于数据版本的热更新。
- 基础适配器覆盖干员、武器、敌人、装备、物品、副本、影拓丰碑、奖章、活动和危机合约。商店与档案各有独立比较逻辑。扩展可见差异时同步更新数据提取、inlineField 与详情标记，避免目录提前报出无法定位的变化。
- 另有九个原路由由 sectionModules 登记。[section-changes.js](../../../apps/web/src/runtime/section-changes.js) 的 loadPageTables 并行准备当前用表和按需比较的基线，支持传入可选表与取消信号。pageChanges 按条目和字段键配对展示值。工业设施图鉴、工业科技树、帝江号与淤积点通过 catalogSpec 的 build 和 snapshot 枚举。[play-views.js](../../../apps/web/src/runtime/play-views.js) 负责战争回响、Baker 通讯、地区建设、每周任务和协议通行证任务。比较失败时保留当前详情。
- 对应位置通过 paint 标记，新增条目、周次、关卡和任务整块展示。原位置已经移除或属于其他分支、档位时，showChanges 在正文后补充已比较的展示值。配置差异共用 configurationEnabled，任一开关关闭即排除配置标记、计数和详情面板。共享的场景、刷怪器、图片和脚本不能作为历史证据。
- 版本栏参照物品页目录留白。全宽详情由公共主题补齐顶部及水平间距，保留原页面主图尺寸。章节导航和 Baker 联系人头使用实际栏高避让。
- 搜索清单在 search-index.js。增减比较依赖需同步对应模块的 baselineTables。primary-preload.js 通过 sectionModules 判断哪些页面仅在开启数据改动时预载基线表。
