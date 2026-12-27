---
name: gacha
description: 维护独立寻访模块（v3_gacha）的卡池时段、武库配对、可歪、日历、未复刻统计和搜索定位。
---

# 寻访

## 入口与定位

- [模块清单](../../../apps/web/public/plugin/manifest.json) 注册 `/?plugin=v3_gacha`，归入「玩法与任务」，默认可见。页面 [GachaPage.vue](../../../apps/web/src/pages/GachaPage.vue) 使用公共页面布局，通过 `AKEV3.tables` 加载当前版本的卡池。导航、加载、空态及日历文案位于中英文 `modules.gacha`。
- [gacha-periods.js](../../../apps/web/src/runtime/gacha-periods.js) 的 `loadGachaRecords` 生成记录，[gacha-calendar.js](../../../apps/web/src/runtime/gacha-calendar.js) 的 `prepareCalendar` 为当前组件实例建立条目与分组索引。[GachaCalendar.vue](../../../apps/web/src/GachaCalendar.vue) 负责日历和完整记录。索引随页面数据重建，不跨数据版本或语言持久化。
- `gachaEntryId` 拼接 `character:<角色池键>` 或 `weapon:<武库池键>`，保留各表原始键。[search-index.js](../../../apps/web/src/runtime/search-index.js) 登记用表，[search-data.js](../../../apps/web/src/runtime/search-data.js) 按池名、UP、全池成员和 `gachaGifts` 实际赠礼建反向索引，同一查询按来源表复用，保留跨池归属。加急招募的示意图不产生物品命中。
- `selectEntry` 将已开角色池移入视野，高亮对应干员或专武所在行。站内直链和模块内搜索只移动视野，「当前开放」始终按当前时间计算。未开放、缺时段、无关联武库或无阵容的条目在全部记录中定位，未知键走站内未找到流程。窄屏将类型放到池名下方，时段独立一列。活动总览和活动详情由[活动](../activity/SKILL.md)单独维护。
- `arsenalShopIndex` 沿 `ShopGroupTable.shopIds → ShopTable.shopGoodsIds → ShopGoodsTable.weaponGachaPoolId` 建立商品与武库池的双向索引。时间轴、当前开放和完整记录直接用武库申领名称链接至 `goods:<商品键>`，定位[商店](../shop/SKILL.md)分店和对应商品。申领名称只在鼠标悬停时显示下划线。武器名称仍打开武器详情，不另加「商店」链接。常驻武库也按同一关系处理。未匹配商品时保留原记录，收录诊断的 `missingShopGoods` 列出对应武库键。

## 寻访时段与武库配对

[首页](../../../apps/web/src/HomeActivities.vue) 的「当前开启的寻访」调用 loadGachaRecords 的 bannersOnly 分支，仅取 GachaCharPoolTable、CharacterTable、TimeRangeTable、ActivityTable、SystemJumpTable 和 ActivityBannerTable。与日历共用 sortedPeriods、contains 和干员池时段推定逻辑，列出全部在开干员池及 UP 干员。与[首页活动](../activity/SKILL.md)共用三项可视区域，超过 3 项时可独立滚动，隐藏原生滚动条。卡片默认显示结束倒计时，悬停或键盘聚焦时原位切换为卡池起止日期和时间（北京时间）。缺少结束时间时省略倒计时。首页省略推定说明，点击按 character:<角色池键> 定位。开关时间到达和页面恢复可见时重新判断。

完整记录在打开寻访模块或手动检查收录时加载。客户端实际开放时间来自玩家卡池信息，静态推定均需标明。按两个卡池表的记录键完整枚举，保留缺时段及未配对记录。

- 干员页与寻访记录共用 `gachaTrialActivity`，从 `GachaCharPoolTable.trialActivityJumpId → SystemJumpTable.phaseArgs.activityId → ActivityTable.timeId` 取试用期。武库的 `clientTopTimeId` 指向置顶期。
- 静态补充时以 `ActivityBannerTable.corrSysId` 定位池，沿 `jumpId` 核对角色跳转的 `poolId` 或武库商品的 `ShopGoodsTable.weaponGachaPoolId`。角色还要核对 `uiPrefab` 的期号及池键类别。横幅期号与 `time_joint_*`、`time_rerun_*`、`time_weaponbox_*` 等同号时段的关系属于推断，图片可能复用，不按图片关联。
- `upCharIds → GachaPoolCharPresetTable.perfectWeaponId → upWeaponIds` 反查各 UP 干员的武库。按横幅期号和轮次区分特许、重构及特殊池。首发 `lt_*` 需核对试用活动时间键与干员池键。特殊池按同版本横幅和 `gachaPoolVersion` 匹配多个武库。重构池按同一期号配对。两者分别沿用干员的 `time_joint_*` 和 `time_rerun_*`。辉光庆典的两条武库均从 5 月 14 日开始，5 月 22 日置顶。
- 跨期武库按关联干员的开始和 `finalIndex → index` 对应末期干员的结束在 `time_weaponbox_*` 内找唯一匹配。首发编号和开放顺序不同。缺末期或配置结束为空时核对横幅期号与起点。置顶期独立展示，不参与配对、排序和时间轴。相同区间优先展示推定寻访期。
- 以 `run` 为寻访期。按用户约定，存在开始且结束为空时标记 `longTerm`，页面只展示已知起点，条形延伸到画布右端。完全缺时段时保留缺失状态。配对有歧义时不猜测，手动 `AKEV3.auditCoverage(['gacha'])` 返回的 `modules.gacha` 可查时段缺口、缺结束时间、歧义和关联。

## 卡池内容

- `GachaCharPoolContentTable[poolId].list[].charId` 与 `GachaWeaponPoolContentTable[poolId].list[].itemId` 分别指向 `CharacterTable` 和 `ItemTable`。用内容记录的 `starLevel` 保留档位与完整名单；`isHardGuaranteeItem` 是独立的保底标记，不代替主表 `upCharIds` / `upWeaponIds` 判定 UP。名单中每项链接角色或武器详情，搜索索引也按内容表归属到卡池。
- 卡池明细可展开查看完整内容及星级，UP 状态来自卡池主表数组。内容表缺少对应键时保留原池，不合成名单；干员池缺内容仍按原规则显示可歪核对提示。
- 保障与赠礼由卡池主表奖励 ID、对应 `GachaCharPoolTypeTable` / `GachaWeaponPoolTypeTable` 阈值以及 `RewardTable.itemBundles → ItemTable` 解析。支持每抽奖励、周期自动奖励、一次性奖励、累计奖励和 `freeTenPullRewardPullCount` 节点；后者显示为免费十连抽数节点，不从奖励表虚构物品。角色池和武库池各用自己的类型表，奖励项名及数量从物品表取得。缺少奖励记录时不展示伪造的内容。
- 当前开放区按 `focused` 卡池切换完整池详情。未选中时显示全部当前开放角色池，选中武库池时反查其关联角色池并显示该武库。干员头像统一用 `AKEV3.icon('character', id)` 的 charroundicon，封面仍优先用海报。完整名单 `poolItems` 与日历阵容 `lineup` 分开。
- [GachaRewards.vue](../../../apps/web/src/GachaRewards.vue) 共用于详情和全部记录，按累计次数排列图标，窄屏按节点换行。用 `AKEUI.materialItem` 显示星级底色。加急招募借用 `CharGachaConst.gachaTicketSpecialSingleItemId` 的图标，硬保底用 `hardGuarantee` 和内容表 `isHardGuaranteeItem`，缺项见手动诊断 `incompleteRewards`。
- 对照本地类型表、TextTable 及用户提供的冬猎、辉光庆典、绚丽异彩公告。角色类型 0 的 30 次为加急招募，60 次由 `testimonialPullCount → testimonialRewardItemId` 给情报书。类型 3 的 60、120 次各沿一次性奖励字段读取。类型 4 的加急招募为 30、60、90 次，无情报书。全部按配置正值读取，不跨类型补节点。信物及信物补给的首档和后续间隔均来自 `intervalAutoRewardPerPullCount`，当前为 240。未知类型保留结构化奖励，不套用已知类型说明。
- 武库类型 0、1 的计数单位按 `TextTable.ui_gacha_weapon_pool_tenweapons` 及点绘申领公告换算，每次申领 10 件。40、80 分别对应 4、8 次申领保底。多项周期奖励依 `intervalAutoRewardIds` 列出交替顺序和间隔。仅凭 `intervalAutoRewardStartPullCount = 20` 无法确认首次赠礼申领次数。重构类型的历史记录提示见 `LUA_GACHA_RERUN_VERSION_INHERIT_*` 和 `LUA_GACHA_WEAPON_RERUN_VERSION_INHERIT_*`，不推算个人进度和各计数的跨期状态。

## 寻访日历（C2）

- 按开放时间排列 `time_special_*` 特许寻访。首次 UP 干员仅在后两期特许寻访中核对 `GachaCharPoolContentTable[poolId].list[].charId`，确认在池内且当期未 UP 时才标记可歪和次序。特殊、重构寻访不占期数，不重启可歪计数。缺内容时显示提示，手动诊断可查 `missingPoolContents` 和 `offRate`。
- `calendarView` 从第一期连续排到今天，保留在开池的已知结束时间，仅加入已经开放的池。默认按北京时间和实际时长显示，按期数模式将特许寻访排成等宽列。两种模式均另列特殊和重构。顶部特许封面、特殊和重构池使用原生条目链接，左键由 `togglePool` 切换条目高亮，复用 `focusEntry` 和池键同步链接。`selectedPool` 由条目所属池和可视范围决定，联动表头、时段底色和对应干员行。gacha-scroll.js 保留从 .gc-pick 开始的横向拖动。重复点击取消，点选不移动视野、不选时。日期和干员行色条仍只读。今日标记与「当前开放」使用当前北京时间，含起点、不含终点。「回到今天」清空搜索和条目高亮，恢复跟随今日。未配时段或配对的池仍在「全部寻访记录」中。
- 按日期时，`calendarTicks` 收录已开放的特许、特殊、重构和关联武库各自的寻访期起止时刻及今天。缺结束时刻不补截止日，置顶和试用期不产生刻度。按北京时间同日合并，悬停可看各池的具体起止时刻。日期固定单行，`gacha-scroll.js` 用 ResizeObserver 读取文字和今日徽标的实际宽度。`positionDates` 按当前滚动位置将边缘文字移入视野，仅隐藏与今日徽标相交的普通日期。其余日期在同一行内避让，空间不足时压缩文字，刻度线始终按实际时刻定位。按期数模式保留期号。
- [gacha-scroll.js](../../../apps/web/src/runtime/gacha-scroll.js) 从可滚动宽度中扣除固定首列，通过 [timeline-pan.js](../../../apps/web/src/runtime/timeline-pan.js) 与活动共用滚轮平移和指针拖动。两处都隐藏时间轴滚动条并保留原生触屏横滚。滚轮按实际帧间隔推进，同向追加距离时保留速度，反向时取消剩余距离，减少动态效果时直接定位。卡池按钮允许起拖，横移达到 5 px 才捕获指针，拖动后拦截随之触发的鼠标点击。到达边界时纵向滚轮交还页面。手动浏览后按视野中心时刻保持切换模式或改变窗口宽度时的位置。进入缓存和卸载时释放尺寸观察、滚动动画和指针捕获。
- `visibleCalendar` 根据绘图区与所属 UP 池是否相交增减干员行。只显示可见部分对应的可歪块和武库寻访期紫线，跨期武库不会单独保留旧行。卡池、武库线与刻度的边界决定何时更新列表。GachaCalendar.vue 用稳定的卡池和干员键配合 TransitionGroup，light.css 的 `.gc-row-slot` 同步展开或收起首列和色条，系统要求减少动态效果时直接切换。
- 表头取 `CharacterPotentialTable.potentialUnlockBundle` 中首个 `unlockCharPictureItemList` 图片，缺图回退干员头像。light.css 的 `.gc-grid` 按容器宽度分配首列及绘图区。干员、武器、池名搜索复用站内拼音匹配。
- 未复刻天数按当前时刻距最近一次 UP 结束的完整天数降序排列，纳入特殊、重构 UP，排除当前 UP 或可歪干员。默认列前四名，可展开全表。页面隐藏时暂停时钟，恢复时更新。页面进入 KeepAlive 缓存或卸载时释放监听和定时器，重新激活时同步当前设置与时钟。

[模块索引](../index.md) · [项目记忆](../../memory.md)
