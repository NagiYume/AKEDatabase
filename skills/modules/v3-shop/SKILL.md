---
name: v3-shop
description: 维护 AKEDatabase 的商店模块（v3_shop）。按商店组打开详情，组内可切换分店；商品经商店配置、ShopGoodsTable、RewardTable 与 ItemTable 展开。
---

# 商店

按商店组打开详情，组内可切换分店；商品经商店配置、ShopGoodsTable、RewardTable 与 ItemTable 展开。现金商店及调度渠道有自己的关联。

## 从哪里开始

- 注册入口 `/?plugin=v3_shop`，普通入口。页面在[V3ShopPage.vue](../../../apps/web/src/pages/V3ShopPage.vue)。
- 相关脚本包括 [v3-table-data.js](../../../apps/web/src/runtime/v3-table-data.js)、[module-overview.js](../../../apps/web/src/runtime/module-overview.js)、[v3-shop.js](../../../apps/web/src/runtime/v3-shop.js)。

## 源码定位

| 修改点 | 文件与搜索词 |
| --- | --- |
| 分店归属 | [v3-shop.js](../../../apps/web/src/runtime/v3-shop.js) · `shopsForGroup` |
| 商品来源 | [v3-shop.js](../../../apps/web/src/runtime/v3-shop.js) · `rawGroupProducts` |
| 轮换排期 | [v3-shop.js](../../../apps/web/src/runtime/v3-shop.js) · `prepareWeeklyRotations`、`rotationState`；[商品时间键](../../../apps/web/src/runtime/shop-rotation.js) |
| 轮换折叠栏 | [v3-shop.js](../../../apps/web/src/runtime/v3-shop.js) · `renderRotationSection`、`rotation.fullTable`，复用 `ake-ui-details` |
| 现金礼包限购 | [shop-sale-periods.js](../../../apps/web/src/runtime/shop-sale-periods.js) · `cashShopSalePeriod`、`cashShopExpired`，供组合包、推荐和搜索共用 |

## 修改与排查

商品不见时先核对 shopsForGroup 和 rawGroupProducts，再看 renderProduct 的价格、限购与解锁条件。物资调度等级与升级消耗在 renderChannelTimeline / renderChannelUnlocks。

商品主图用 `AKEUI.materialItem` 方形底板。货币、商品内容、升级消耗和轮换武器图标用紧凑底板，由 `materialAppearance` 按所显示的物品取色。

武库周轮换按商品 ID 绑定国服时间窗口。周商品优先读取显式 timeId，带版本、周次的编号可以解析到 `time_weapon_shop_week_*`。1.0 使用武器编号的早期商品按 sortId 的相邻两位对应一周，1、2 对应首期，13、14 对应第七期。期次独立枚举，无对应窗口的商品仍在周轮换分店，控制器诊断列出未排期商品与缺少商品的窗口。完整轮换表每行固定为周四至周三，周次从 1 连续编号，「起」「止」按国服日历显示。周次、起、止、六星周轮换、五星周轮换与七列日轮换组成双层表头。周武器按期次依序列出，日武器从 2026-01-22 国服 04:00 起每 21 日循环并跨周续排。悬停图标展示武器名称与该次允许售卖的区间。倒计时到达当前窗口末端或新窗口开始时重新读取当前期与下期。

完整轮换表使用嵌入式表格外壳，由折叠栏提供外框，表格自身承担横向滚动。

现金组合包使用所选版本 TimeRangeTable 中商品对应的国服窗口。只有窗口配置了截止时刻才按时间下架。默认列表、推荐及全站搜索共用此判断，开启「显示隐藏内容」可回看。未来礼包可预览。渠道可见性和限购次数按商品字段另行处理。商品编号与时间键的对应方式见[数据契约](../../akedatabase-development/references/data-contracts.md)。

活动商店的开放时间取关联活动；调度等级和该等级的新增商品取渠道等级 timeId。武库商品的 `weaponGachaPoolId → clientTopTimeId` 为置顶推荐期。时间使用共享国服工具并展示至分钟。

专项依据见[排期例外](../../akedatabase-development/references/data-contracts.md)。

[模块索引](../index.md) · [项目记忆](../../memory.md)
