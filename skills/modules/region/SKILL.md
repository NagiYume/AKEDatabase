---
name: region
description: 维护 AKEDatabase 的地区建设模块（region）。buildDomain 以地区为单位聚合建设等级、据点、设施、矿点和奖励；矿点还读 LevelData 索引元数据。
---

# 地区建设

buildDomain 以地区为单位聚合建设等级、据点、设施、矿点和奖励；矿点还读 LevelData 索引元数据。靶场条目由 buildArcheryData 单独组织。

## 从哪里开始

- 注册入口 `/?plugin=region`，普通入口。页面在[RegionPage.vue](../../../apps/web/src/pages/RegionPage.vue)。
- 相关脚本包括 [table-data.js](../../../apps/web/src/runtime/table-data.js)、[ake-asset-index.js](../../../apps/web/src/runtime/ake-asset-index.js)、[region.js](../../../apps/web/src/runtime/region.js)。

## 源码定位

| 修改点 | 文件与搜索词 |
| --- | --- |
| 地区聚合 | [region.js](../../../apps/web/src/runtime/region.js) · `buildDomain` |
| 基建区域 | [region.js](../../../apps/web/src/runtime/region.js) · `loadFactoryAreas`、`renderFactoryArea` |
| 靶场关联 | [region.js](../../../apps/web/src/runtime/region.js) · `buildArcheryData` |
| 矿点明细 | [region.js](../../../apps/web/src/runtime/region.js) · `renderMineDetails` |

## 修改与排查

矿点条目与每分钟产量异常时分别核对场景、纯度、设备和地区等级增产阈值 isMineOutputUp；文件版本参与新增判断，同文件内矿点可能共用标记。

renderMineDetails、renderSettlementSection 与 renderFacilitySection 分别负责不同数据。日期或矿点版本问题先核对所选数据基线，再改显示。

loadPageTables 与资产索引并行加载。同一轮按各地区的 levelGroup 去重查询 LevelData 文件清单，再按原地区、关卡和文件顺序组织展示。

`renderItemLink` 使用紧凑物品底板展示产量、矿物、据点交易和建设奖励。数值按界面语言分组，地区总产量和单矿点产量共用每分钟格式。区域面积继续沿用既有的小数精度。

基建和设施共用「花费」文案。仓储节点及选剑演武用 `costDomainMoney` 表示当前地区货币的数量，通过 `DomainDataTable.domainGoldItemId → ItemTable` 显示。环境监测、资源回收站和净水节点的等级行当前只读取数值；已核对数据版 `1.7.2@12286495-6`，对应行未提供物品外键。缺少可识别币种时保留数值，满级判断沿用各表的约定。

建设等级按 DomainDataTable.domainDevelopmentLevel[].timeId，对应据点等级与交易条目分别使用 settlementLevelMap[].timeId 与 settlementTradeItemMap[].timeId，物资调度按 channelLevelMap[].timeId。交易条目和等级共用同一时段时在等级行展示一次。靶场通过 TyphoeaArcheryConst.shootingRangeLimitedActivityId 找限时活动，设施等级与常驻挑战独立展示。

地区等级产量和矿点明细使用嵌入式表格外壳，由折叠栏提供外框。产量、矿点、据点、地区设施和基建区域统一由 `regionTable` 输出桌面表格。800 px 及以下用同一组单元格按行重排，字段名取自表头。矿点沿用所在区域分组，默认按矿物和各阶段纯度合并，隐藏模式显示逐条 ID 和适用的 OEM 链接。

窄屏详情使用 `AKEUI.detailChapters`，点章节时先展开相应折叠栏。基建区域仍由第一次展开触发取数。搜索只筛选目录，确认条目后关闭抽屉并切换地区；选回当前地区时保留已有展开状态。

基建升级行使用 `data-region-layout="factory"`。窄屏标题和花费各占整行。地区建设与设施的等级行统一使用 `Lv.`，窄屏以无底色的短文字显示，时段与等级一起展示。有明确币种的消耗复用紧凑物品底板，数量保持完整。桌面折叠标题悬停通过外框和文字颜色反馈，复用主题过渡并遵循减少动态效果设置。

## 基建区域

- 从 `DomainDataTable.levelGroup` 枚举场景，用 `FactoryMainRegionTable[场景].list[].{id,index}` 关联 `FactoryPanelStoreTable.{regionId,regionIndex}`，按 `sortId` 展示。商品的 `currencyType` 和 `cost` 决定花费。场景名称用 `LevelDescTable.showName`，已有的据点名称按 `SettlementBasicDataTable.{domainId,domainLevelId,facRegionIndex}` 挂到对应卡片。
- 展开栏目后，从资产索引读取本场景的 `*_lv_data.json`、`*_lv_data_sub_factory*.json`、`*_lv_data_sub_fac.json`。最后一种命名见源石研究园。以 `FactoryLevelRegionTable[场景].list` 匹配 `factoryRegions[].regionId`，再以主区域索引匹配 `areas[].index`。各级面积来自 `levelData[].levelBounds[].size.x/z`，多段范围分别呈现。缺失或冲突时显示面积不可用，控制台给出来源诊断；请求失败时收起后重新展开可重试。
- `goodType=1` 为面积升级，效果 3000 的参数依次为商品关联区域、目标等级、区域索引。`goodType=2` 为仓库存取线。武陵效果 5122 按参数中的设备和增量读取 `FactoryFreeBusTable.name`，同下标的 `busFreeShowCounts` 是升级前数量，和增量相加得到该设备的新上限；该次未变化的设备沿用已有值。四号谷地效果 5114 建造配置好的线路段。条件 5003 指向 `FacSTTNodeTable`，5046 指向前置商品，分别使用两张 FacPanelStore 描述表解析条件和效果。控制台报告无法关联的前置项与未适配枚举。
- `DomainDataTable.domainDevelopmentLevel[].domainDevelopmentLevelEffect[场景].bandwidth` 是地区建设的场景容量，地区等级产量使用该字段。据点管理读取 `SettlementBasicDataTable.settlementLevelMap[].bandwidth`。
- 2026-11-27 的用户截图给出旧水坝 `288/288`，提示对应 `ErrorCodeTable[2737]`（`ErrFactoryPlaceBuildingLimit`），包含待建造设备。2736 是用另一条提示展示的设备压力限制。客户端 `CommonToastConfig.lua::processFacNodeLimit` 将参数 0、1 分别格式化为当前量、上限。关卡文件和已读取的 TableCfg 尚未找到 2737 上限的来源，因此按用户要求撤下设备数量上限的页面展示。
- 全站搜索对商品、已显示的效果与条件、免费线路设备和相关科技名称使用同一商品到地区的关联。关卡文件内容由资产索引加载。

[版本比较](../version-changes/SKILL.md)　play-views.js 按地区、发展等级、据点和各设施的等级键比对，levelEffects 共用页面的逐级效果计算。region.js 只在普通新增标签模式使用矿点 addedVersion，场景文件及依赖场景范围的工厂分区不作历史推断。等级说明内的设施更新依赖 light.css 的容器查询。按说明列可用宽度切换单列和双列，允许长文本换行。

[模块索引](../index.md) · [项目记忆](../../memory.md)
