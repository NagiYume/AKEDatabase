---
name: shop
description: 维护 AKEDatabase 的商店模块（v3_shop）。按商店组打开详情，组内可切换分店；商品经商店配置、ShopGoodsTable、RewardTable 与 ItemTable 展开。
---

# 商店

[版本变更](../version-changes/SKILL.md)　独立比较展示价格、限购、商品内容和时段，不纳入跨模块汇总。分组按商品身份区分新增与既有商品调整，目录和分店允许双标签。轮换优先级仅在同类变化内生效。

按商店组打开详情，组内可切换分店；商品经商店配置、ShopGoodsTable、RewardTable 与 ItemTable 展开。现金商店及调度渠道有自己的关联。

load 同时准备当前配置和启用比较时的基线，基线请求失败时保留当前商店。直链返回起始页通过 selectInitialGroup 本地切换，原默认组不存在时按目录排序选择首个可见组。

## 从哪里开始

- 注册入口 `/?plugin=v3_shop`，普通入口。页面在[ShopPage.vue](../../../apps/web/src/pages/ShopPage.vue)。
- 相关脚本包括 [table-data.js](../../../apps/web/src/runtime/table-data.js)、[module-overview.js](../../../apps/web/src/runtime/module-overview.js)、[shop.js](../../../apps/web/src/runtime/shop.js)。

## 源码定位

| 修改点 | 文件与搜索词 |
| --- | --- |
| 分店归属 | [shop.js](../../../apps/web/src/runtime/shop.js) · `shopsForGroup` |
| 商品来源 | [shop.js](../../../apps/web/src/runtime/shop.js) · `rawGroupProducts` |
| 普通商品价格与版本比较 | [shop-price.js](../../../apps/web/src/runtime/shop-price.js) · `shopGoodsPrice`，供商店、危机合约和缘缘庄共用 |
| 轮换排期 | [shop.js](../../../apps/web/src/runtime/shop.js) · `prepareWeeklyRotations`、`rotationState`；[商品时间键](../../../apps/web/src/runtime/shop-rotation.js) |
| 轮换折叠栏 | [shop.js](../../../apps/web/src/runtime/shop.js) · `renderRotationSection`、`rotation.fullTable`，复用 `ake-ui-details` |
| 现金礼包限购 | [shop-sale-periods.js](../../../apps/web/src/runtime/shop-sale-periods.js) · `cashShopSalePeriod`、`cashShopExpired`，供组合包、推荐和搜索共用 |

## 修改与排查

商品不见时先核对 shopsForGroup 和 rawGroupProducts，再看 renderProduct 的价格、限购与解锁条件。物资调度等级与升级消耗在 renderChannelTimeline / renderChannelUnlocks。

`ShopGoodsTable.cnDiscount` 表示实付比例。与整数百分比的单精度值一致时，先用原价乘该百分数再除以 100，最后向下取整，避免四折多算或七折少算。其他比例直接按原值计算。若 `randomGoodsStandardPrice > 0`，该字段为原价，`price` 已是售价。现金礼包另走 `cashAmount`。

商品主图用 `AKEUI.materialItem` 方形底板。货币、商品内容、升级消耗和轮换武器图标用紧凑底板，由 `materialAppearance` 按所显示的物品取色。

移动端沿用 `DirectoryDrawer`。800 px 及以下分店按钮按宽度换行，五项分店按三项、两项平铺。商品卡单列，普通标签在标题下方，奖励物品可同排。调度等级和武器申领分档复用 `ake-ui-details`。调度表窄屏按等级重排，有开放时间的记录单独列出日期，材料占整行。分店按钮重绘后恢复原有键盘焦点及横向位置。

武库周轮换按商品 ID 绑定国服时间窗口。周商品优先读取显式 timeId，带版本、周次的编号可以解析到 `time_weapon_shop_week_*`。1.0 使用武器编号的早期商品按 sortId 的相邻两位对应一周，1、2 对应首期，13、14 对应第七期。期次独立枚举，无对应窗口的商品仍在周轮换分店，控制器诊断列出未排期商品与缺少商品的窗口。完整轮换表每行固定为周四至周三，周次从 1 连续编号，「起」「止」按国服日历显示。周次、起、止、六星周轮换、五星周轮换与七列日轮换组成双层表头。周武器按期次依序列出，日武器从 2026-01-22 国服 04:00 起每 21 日循环并跨周续排。悬停图标展示武器名称与该次允许售卖的区间。倒计时到达当前窗口末端或新窗口开始时重新读取当前期与下期。

完整轮换表使用嵌入式表格外壳，由折叠栏提供外框。窄屏在表内双向滚动并固定双层表头和周次列，武器图标继续链接详情。

现金组合包使用所选版本 TimeRangeTable 中商品对应的国服窗口。只有窗口配置了截止时刻才按时间下架。默认列表、推荐及全站搜索共用此判断，开启「显示隐藏内容」可回看。未来礼包可预览。渠道可见性和限购次数按商品字段另行处理。商品编号与时间键的对应方式见[数据契约](../../akedatabase-development/references/data-contracts.md)。

活动商店的开放时间取关联活动；调度等级和该等级的新增商品取渠道等级 timeId。武库商品的 `weaponGachaPoolId → clientTopTimeId` 为置顶推荐期。时间使用共享国服工具并展示至分钟。

武库商品与[寻访](../gacha/SKILL.md)共用 [gacha-periods.js](../../../apps/web/src/runtime/gacha-periods.js) 的 `arsenalShopIndex`。商店组入口仍使用组键。武库商品入口 `goods:<商品键>` 由 `selectEntry` 清空筛选、打开所属分店、定位并高亮商品卡。切换分店或搜索时清掉商品定位。商品卡的「查看寻访」使用 `weapon:<武库池键>`，标题仍链接武器详情。

专项依据见[排期例外](../../akedatabase-development/references/data-contracts.md)。

[模块索引](../index.md) · [项目记忆](../../memory.md)
