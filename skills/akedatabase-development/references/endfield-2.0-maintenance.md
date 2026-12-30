# AKEDatabase · 终末地 2.0 首轮维护与新模块计划

编制于 2026-12-29。适用阶段为 2.0 首包、后续热更及限时玩法开放。**先保证旧页能打开、条目不漏、来源和数值正确，再建设新入口。** 本文记录更新前的代码和数据证据。尚未取得正式 2.0 全量表，所有新结构均待实表确认。

## 交给 Agent 的任务

> 遵循本次用户指定的分支、工作模式和验证范围，先读根 [AGENTS.md](../../../AGENTS.md) 和 [开发索引](../SKILL.md)。拿到目标数据后，执行本文第 1 节并逐项处理 P0、P1。每项给出源表、记录键、字段路径、实际影响和处置结论。获准修复时优先改共用适配器，复查详情、反查、搜索和历史版本。没有变化的项目记录证据即可。新模块建议单列排期。交付时按第 5 节报告未覆盖内容和阻塞原因。

| 顺序 | 先查什么 | 完成条件 |
| ---|---|---|
| P0-0 | 快照、解包完整性、文本及公共加载 | 能区分缺包、表迁移、可选缺表和真实空集 |
| P0-1 | 正式与前瞻合并、装扮对旧页的影响 | 角色、武器各自唯一，默认素材和技能没有被外观替换，装扮来源可追溯 |
| P0-2 | 第三地区、装备制造与精锻、模板来源 | 新旧装备都能查，多个制造方案和获取渠道没有互相覆盖 |
| P0-3 | 白垩洲生产、科技与地区自主运行 | 旧区产线仍正确，新区无输入生产、人口条件和凭证兑换分得开 |
| P0-4 | 每周事务、通行证、活动和商店 | 新期次、奖励、时段完整，旧期次仍能定位 |
| P1 | 任务、战斗、罗德岛关联、探索与收藏 | 有数据的旧入口继续可用，未解析关系有清单 |
| 独立排期 | 装扮、白垩洲经营、罗德岛、破碎协议 | 每个玩法先确认数据覆盖，再确定子页和计算深度 |

**依据分层。** “现状”指下述本地快照或代码。“前瞻”指[官方节目回放](https://www.bilibili.com/video/BV1Xa2MzjEvH/)的画面与字幕，名称参考[官方导览](https://endfield.hypergryph.com/version_briefing/latest?source_from=bilibili)。它们用于确定排查问题。网站内容仅取根 `public/` 及其派生索引，遵循项目对剧情阅读顺序的唯一例外。示例 ID、数量、日期、试玩数值均不得写成收录条件或缺失值。下文脚本名默认相对 [apps/web/src/runtime/](../../../apps/web/src/runtime/)。

## 1. 先保住比较依据

### 1.1 更新前可复核的快照

代码为 `main` 的 `f902254c`，网站 `appversion=1.5.5`。本地 `public/TableCfg/` 在 2026-12-29 22:33 北京时间有 799 份顶层 JSON，根均为对象。已含部分 2.0 前瞻。目录没有独立版本标记，历史记忆提及的热更号仍需清单核对，切勿用网站版本号代替数据版本。

随附本机 [tablecfg-before.json](../../../analysis/endfield-2.0/tablecfg-before.json)，位于 Git 忽略的 `analysis/endfield-2.0/`。记录文件名、原始字节 SHA-256、根类型、顶层数量、值类型和直接字段类型频次，无原表正文。换机器时需另带该文件。只有本文时可按下表排查，或使用已确认的更新前快照。**摘要无法还原旧记录、嵌套结构或文本差异。**

| 本地对象 | 更新前观测值 | 更新后最值得问的问题 |
|---|---|---|
| 干员与武器 | `CharacterTable`、`CharGrowthTable` 各 38，键集相同。前瞻干员 4 条中 2 条已正式。正式武器 88，前瞻 8 条中 4 条已正式 | 正式化、复刻、装扮是否制造重复或空详情 |
| 物品与交易 | `ItemTable` 3,335，`ItemTypeTable` 107，`ItemShowingTypeTable` 11。普通商品 1,133，现金商品 89，奖励 8,731 | 新外观、礼包、条件奖励能否追到最终对象 |
| 装备 | 单件 291，套组 24，未列入套组 53。配方和反查各 291，逐条反查一致。配方链 11 个等级共 20 种材料组合 | 旧装备是否追加新路线，原套组是否追加部件 |
| 地区与工业 | 地区 2，`levelGroup` 长度分别为 6、11。据点 6，设施 136，机器配方 388，科技组 2、节点 91 | 旧表扩行、独立新表、并行结构中哪几种同时存在 |
| 帝江号 | 舱室类型 5，`SpaceshipCharSkillTable` 35 行的 `maxSkillCount` 均为 2，技能 140 | 新舰是否有独立舱室、驻派或技能归属 |
| 活动 | `ActivityTable` 135，`TimeRangeTable` 497。每周任务 510 行、51 个周前缀、1 个活动、5 档里程碑。通行证 8 季、3 轨 | 新周期是否沿用活动 ID、任务键、奖励字段和覆盖规则 |

### 1.2 首包检查顺序

1. 记录分支、工作区差异、当前与历史 TableCfg 的来源、版本及 Hotfix、选用语言、资产索引 revision 和共享 Json 可用范围。确认站点所选版本与本地文件对应。跨大版本比较和逐热更比较分开。缺旧包时只报告当前覆盖与摘要差异。
2. 按附录列出新增、缺失、内容变化和直接字段类型变化。整批表缺失、文本大面积失联或同一层包装普遍改变时，先查导出清单、路径大小写、分片和 `ake-data-source.js`、`ake-data-loader.js`、`ake-data-worker.js`，避免逐页绕开公共问题。文件改名需用实体键和引用证实。
3. 对每项同时看旧实体、新实体、空值和多值反例。检查根键与行内 ID、嵌套对象/数组、标量变列表、枚举新增、列表对齐及反向引用。按本地化文本 ID 反查业务表，再用源行正向核实。保留 Int64、0、false、空数组和缺字段的区别。中文精确词未命中时继续查引用、其他文本形态和同源 Json。
4. 对关键关系列出“源记录数、已解析、部分解析、断链、确认排除、未知类型”及代表键。对象数与关系边数分列。逐页比对原表、标准化结果、展示和搜索，尤其留意页面有内容但少了一部分的情况。
5. 复用 `AKEV3.table/tables`、文本加载与 `akeAssetIndex`。可选表仅在该版本确实允许缺表且 HTTP 404 时降级。解析错误、非 404、网络失败需可见且可重试。基线不可用时取消受影响的差分，仍显示当前数据。新表缺失不能使 1.x 历史详情整页失败。

## 2. P0 旧模块排查与修复

### P0-1　干员、武器、装扮和前瞻转正式

**前瞻。** [装扮组成 33:04](https://www.bilibili.com/video/BV1Xa2MzjEvH/?t=1984)展示服装、武器外观、干员饰品独立搭配。[武器外观 35:09](https://www.bilibili.com/video/BV1Xa2MzjEvH/?t=2109)涉及同武器类型跨干员适用、同时使用限制、累计获取武器或潜能、历史追溯和满潜形态切换。[饰品 36:04](https://www.bilibili.com/video/BV1Xa2MzjEvH/?t=2164)可搭原装。另有商店、赠送和活动来源。

**现状及应对。**

- [干员](../../modules/character/SKILL.md)首页主要从 `CharGrowthTable` 取键，`table-data.js → characterManifest` 枚举 `CharacterTable`，当前两张正式表任一存在即过滤对应前瞻行。若只到成长表，可能首页有条目、目录没有。若只到角色表，详情可能缺技能。对两表及 `ForesightCharGrowthTable` 做键集交并差，检查 `characterDetail`、`character.js → normalizeV2ToLegacy`、前瞻与正式渲染分支。按实体身份合并，分开记录正式状态和字段完整度，不能把前瞻数值冒充正式配置。
- [武器](../../modules/weapon/SKILL.md)检查 `WeaponBasicTable → ItemTable`、`ForesightWeaponTable`、`ForesightWeaponGemwishlistTable`。正式表目前优先，核对 `wpnType` 与 `weaponType`、`skIds` 与 `weaponSkillList` 的语义。正式词条经 `GemTagKeyToWeaponTable.list → GemTable.tagId/termType`。旧表 31 条基质定义，未含 `consume`。检查烛光 `wpn_sword_0028` 和 `sk_wpn_sword_0028` 的简繁中文临时「不息」回退。正式名称齐备时让正式数据优先，保留旧版适配所需边界，检查标签筛选和详情一致性。
- 本地 `CharacterTable` 有 `charIllustInitPos/profileRecord/profileVoice`，`WeaponBasicTable` 有 `modelPath/potentialUpItemList`。这些字段不能证明外观归属。旧 `CharPotentialDecoTable` 仅一条任务和模型配置，不能凭 Deco 判为新饰品。先比较旧表新增字段与新表，再从装扮名、物品、奖励、商品与模型引用双向找关系。若独立表新增，保留基础角色与武器目录，按外观实体键建关联。若旧表增加变体行，先确认本体引用再聚合。
- 分别建模 **套装与组成、单品与适用对象、获得渠道、使用限制、资源形态**。套装商品与单卖饰品分别核实。武器类型适用范围与实际占用分开，累计获得条件与当前潜能等级分开。数据库展示配置能证明的条件，不判断玩家已拥有、已补发或当前穿戴。若限制只在服务端，记录“未取得规则”。
- 检查 `character.js` 的 `CHARACTER_PORTRAIT_BASE`、`AKEUI.artworkPreview`、`ake-character-model-viewer.js`、武器图、名片与图标生成器。默认资源与变体资源分别取键，缺变体图时标明缺图，保持默认预览可用。不要让同一干员的外观污染技能、语音或战斗属性。

**回查样本。** 华法琳 `chr_0041_warfarin`、南契 `chr_0042_namtch`，庄方宜 `chr_0030_zhuangfy` 已有正式及复刻前瞻记录。赤红道标、烛光、惊雷、辉光依次对应 `wpn_sword_0027`、`wpn_sword_0028`、`wpn_pistol_0014`、`wpn_pistol_0015`。核对正式化只出现一次，旧链接可达。另查庄方宜「梅落满庭芳」、武器外观「凝花珀」、饰品「梅影横斜」、佩丽卡「光的回归点」和管理员活动饰品。分别验证同类型跨角色、原装搭饰品、套装与单品、赠送与购买并存。

### P0-2　装备、第三地区、制造与精锻

[53:17 制造](https://www.bilibili.com/video/BV1Xa2MzjEvH/?t=3197)与[1:35:17 旧模板](https://www.bilibili.com/video/BV1Xa2MzjEvH/?t=5717)共同表明旧地区装备可能新增白垩洲制造方案、精锻材料和购买路径。[1:21:09 装备更新](https://www.bilibili.com/video/BV1Xa2MzjEvH/?t=4869)同时涉及新套组和清波装备组追加部件。**装备原属地区、可用配方、模板如何解锁、精锻消耗和成品直接来源须分开。**

| 现有落点 | 失效信号与处理 |
|---|---|
| `equip.js → loadMaps/getDomainName` | 14 份 `apps/web/public/public/*/maps.json` 的 `DOMAIN_MAP` 均只含两个旧地区。新 ID 在普通模式可能显示为空。优先沿 `DomainDataTable[domainId].domainName` 取本地化名称，可参考 `ake-catalog.js` 的 `domain`。核对装备加载依赖和地区链接，不猜第三地区 ID。 |
| `table-data.js → equipManifest/equipDetail` | 以 `EquipTable` 单件对照 `EquipSuitTable.equipList`，保留 `suit_none`。按单件核对旧套新增、属性条数、部位及套装效果，不能只数套装。 |
| `EquipFormulaReverseTable[equipId]` | 旧值为单个配方 ID。按 `EquipFormulaTable.outcomeEquipId` 分组核对正反向。若仅 `chainList` 扩容，保持现有多方案逻辑。若一件多配方或新表并存，统一生成装备到全部配方的索引，更新详情取表、材料集合、`equip.js` 的反查和 `renderFormulaBtn`，避免数组被当成字符串键。 |
| `equipmentRecipeVariants` | 旧路径为 `formula.level → EquipFormulaChainTable[level].chainList[]`，按下标配对 `costItemId/costItemNum`，另有 `costGoldId/costGoldNum`。核对新地区字段、默认方案、货币和链 ID。缺数量要诊断，不能被过滤成免费。若 ID 只在局部唯一，补足真实父键。 |
| `equipDetail → acquisitionRows` | 现状每件只有一个 `templateSource`，`unlockType` 0–4 分支为默认、权限、地图、渠道、商品。检查旧模板新增的并行来源，沿 `RewardTable → ShopGoodsTable.rewardId → ShopTable / ShopChannelDevelopmentTable` 反查全部商品、货币与等级。任务发放、模板箱重复转成品、权限等阶补给要找条件分支，不能合计互斥结果。地图定位仍须核对实际点位。 |
| `EquipEnhanceCostTable` | 旧表仅 `domain_2` 一行。检查新域、`allowPrimeItemIdList`、消耗、返还、保底和适用范围。区分材料可替代、材料共同消耗和不同地区方案。联系 `AdventureLevelTable.rewardId` 核对地区调度券。 |
| `recipe-data.js → normalizeRecipes` | 物品与配方查看器共用配方，装备详情同用 `equipmentRecipeVariants`。保持每个方案的输入、输出与反查一致，保留查看器的装备制造汇总约定。遵循[配方约定](recipe-flow.md)。 |

**对照。** 旧 `item_equip_t4_suit_phy01_edc_04` 为地图模板、T4.2 有两条链，`item_equip_t4_suit_poise01_edc_04` 为渠道模板、T4.1 有三条链。分别核对新旧可用路径。再抽新套件、旧套新增件、独立件和同模板两币种商品。前瞻的[解锁赠送 1:33:00](https://www.bilibili.com/video/BV1Xa2MzjEvH/?t=5580)与持续生产是两种来源，不能把一次赠送量计入生产速率。

### P0-3　白垩洲经营、工业科技、物品与地区自主运行

[50:34 居民与定居点](https://www.bilibili.com/video/BV1Xa2MzjEvH/?t=3034)、[51:26 超算协议核心](https://www.bilibili.com/video/BV1Xa2MzjEvH/?t=3086)、[54:23 匠造研究仓](https://www.bilibili.com/video/BV1Xa2MzjEvH/?t=3263)、[54:55 科技](https://www.bilibili.com/video/BV1Xa2MzjEvH/?t=3295)描述了不同维度的条件。先找清楚哪个数值属于哪个范围。

| 业务问题 | 旧路径及可能差异 | 修复与验收 |
|---|---|---|
| 地区页有没有新内容 | [地区建设](../../modules/region/SKILL.md)的 `region.js` 已枚举全部 `DomainDataTable`，但 `buildDomain`、据点、矿点、基建区域各有独立来源 | 若白垩洲只有标题，依次查 `levelGroup`、`SettlementBasicDataTable.domainId`、`domainDevelopmentLevel` 与新定居点关联。旧据点和新定居点是否共用 ID 需实证。不要把 `bandwidth` 当居民数。 |
| 场景矿物和基建为何为空 | `region.js` 依赖 `LevelData` 的 `meta.factoryMines` 及 `_lv_data`、`_sub_factory*`、`_sub_fac` 文件筛选 | 核对资源清单、元数据生成与实际文件命名。区分无矿、索引未生成、耕作或富矿区改用新来源。只在有关联的场景扩大匹配。 |
| 居民何时晋升、科技如何解锁 | [工业科技树](../../modules/tech-tree/SKILL.md)的 `tech-tree.js` 在清单、详情和差分中读取 `FacSTTGroupTable.costPointType`、`FacSTTNodeTable.costPointCount/costItems/preNode/conditions` | 从条件实际参数追到居民身份、数量与作用范围。徒从晋升游人的设施需求、某身份的人口门槛、研究消耗分别展示。核对旧区点数仍显示、新区不会出现虚假的“消耗 0 点”。 |
| 仓室如何生产 | 旧 `FactoryBuildingTable` 使用端口、电力、区域限制等字段，`FactoryMachineCraftTable` 通过 `machineId` 关联设施 | 查仓室是否为新设施族，追踪自动仓储、作物、矿产、用工、产物及副产物。[设施图鉴](../../modules/factory/SKILL.md)中无端口也可有产出。白垩洲部分设备免电有科技和地区条件，不能全局改写 `needPower`。 |
| 无材料产出会不会消失 | `recipe-data.js → addRecipe` 已允许仅有输出。新来源未进入 `RECIPE_TABLES` 或下游过滤仍可能漏项 | 匠造研究仓持续出织金装备原件，检查主线解锁、全区定居点居民总数、速率档位及上限。确认无原料与输入解析失败要分开。未知时间单位或公式只展示已知条件，不估算每分钟产量。 |
| 跨区运输与兑换如何区别 | 旧 `FactoryDomainItemTransmissionTable` 有容量、路线数、解锁等级。前瞻另有定居点间车队、弹性需求交易和自主运行 | 分开查车队购置与升级、运输起终点、货物和仓储，沿金枝余尘反查消费场景。弹性需求只能列已知商品、档位或规则，不能据静态表报实时行情。 |

[1:36:03 自主运行](https://www.bilibili.com/video/BV1Xa2MzjEvH/?t=5763)涉及最多两个地区实时运行，其他地区按矿点开采情况生成集成转化凭证，可以手动或自动兑换入库。查地区、矿点条件、凭证、周期、兑换比例和目标仓库。**自主兑换与实时生产是不同模式**，优先放入地区建设和物品来源。没有实证时不能把两种产出相加，亦不能延用停产假设。用一个旧区检查普通配方和凭证兑换是否可独立查询。

[56:47 远程规划与蓝图](https://www.bilibili.com/video/BV1Xa2MzjEvH/?t=3407)先核对设施与区域限制，站内无需复刻布局操作。未来版本的经营扩展只列观察项，不预设居民身份、地区、科技层数上限。

### P0-4　每周事务、通行证、活动、商店与寻访

1. **每周事务。** [1:23:41 常规奖励和周行游记](https://www.bilibili.com/video/BV1Xa2MzjEvH/?t=5021)提到首个周一奖励调整、明信片、下周揭晓图章及每周激励。第一步按 `ActivityWeeklyTaskTable.activityId` 分组，和 `ActivityWeeklyTaskMileStoneTable`、`ActivityTable.timeId` 双向核对。列出不符合 `^week(\d+)_` 的任务。现有 `play-views.js → WEEKLY_ACTIVITY` 固定为 `activity_weekly_task_1`，`misc-weekly-tasks.js` 和版本比较共同依赖它，路由只有 `weekN`。
   - 若原活动仅更新奖励，保留其周次逻辑，查奖励是否带时间或阶段覆盖。若多活动共用任务结构，按活动键与周次定位，给旧链接保留原期次语义，同时调整差分与里程碑。若限时活动仅监听周常进度，保留独立活动入口并反链周常。
   - 分开检查更新日至首个周一、首周结算、下周揭晓、激励持续至次日及活动结束。不要将领取窗口等同于生效期。未公布图章、玩家持有量、随机礼物不做推定。
2. **协议通行证。** [1:19:53 奖励变化](https://www.bilibili.com/video/BV1Xa2MzjEvH/?t=4793)涵盖自选武器、助剂支援箱和名片资源。旧 `play-views.js → passLevels` 按基础 `levelInfos` 的键叠加 `BattlePassOverrideLevelTable`，`passRewards` 取三字段。检查覆盖表独有等级、空值是否表示清除、新轨道、循环等级、任务组前缀及 `BattlePassSeasonTable.weaponBoxId`。同步 `misc-protocol-pass-tasks.js` 和 `play-views.js`。基础与覆盖不能各算一次，自选箱候选不能全部计入实得。
3. **活动与时间。** `table-data.js → ACTIVITY_DETAIL_TABLES / activityDetail` 按活动键接通用阶段、任务、里程碑和奖励。新 `panelId` 不能挡住通用关联。查 `TimeRangeTable.timeRangeList` 多窗口，主活动、展示期、阶段、领奖时间分开。首页、时间轴、详情共用时间判定。周年庆、宏运连连乐、重归邀约、每周赠礼、拍照与联动先落已有活动页。有具体游戏内数据再展开玩法。站外预约、兑换码和年度个人统计不从公告回填。
4. **商店与奖励。** `shop.js → shopsForGroup/rawGroupProducts` 分别查普通、现金和调度分支，`shop-price.js` 查币种与折扣，`shop-sale-periods.js` 查限期。由商品到 `RewardTable.itemBundles/probItemBundles` 再到 `ItemTable`、礼包或外观解锁对象。检查直购与衍质源石两种报价、限时与常驻、整套与单品、重复获得转换、同物多渠道。价格按各自商品和时段独立展示，避免相加。奖励递归防环，遇到新类型保留原键与可识别字段。
5. **寻访。** [1:18:33 寻访和复刻](https://www.bilibili.com/video/BV1Xa2MzjEvH/?t=4713)核对 `GachaCharPoolTable.upCharIds`、`GachaWeaponPoolTable.upWeaponIds` 和两张内容表。复查 `trialActivityJumpId → SystemJumpTable.phaseArgs.activityId → ActivityTable.timeId`，武库 `clientTopTimeId` 仅表示置顶。多池、同人复刻、同武器多来源保留独立期次，检查首页、[寻访](../../modules/gacha/SKILL.md)、干员试用、商店四处日期。新期号命名不匹配时明确未知。

## 3. P1 旧模块专项回归

| 场景 | 应查的链和风险 | 通过标准 |
|---|---|---|
| [主线先行 1:34:31](https://www.bilibili.com/video/BV1Xa2MzjEvH/?t=5671)与[行动档案 1:38:26](https://www.bilibili.com/video/BV1Xa2MzjEvH/?t=5906) | [任务](../../modules/mission/SKILL.md)从 `MissionRuntimeAsset` 索引建目录。检查 `ChapterMissionChapterTable`、`MissionChapterSelectTable`、`MissionSelectChapterTable`、新节点表或 Json。区分任务 ID、Quest ID、活动条件和剧情展示节点 | 同一任务可由常规与先行路径抵达，保留分支、并行章节和回归旧章节。剧情阅读顺序、解锁关系、行动档案展示顺序分别处理。没有存档接口仅展示静态关系。 |
| [华法琳 21:27](https://www.bilibili.com/video/BV1Xa2MzjEvH/?t=1287)、[南契 29:02](https://www.bilibili.com/video/BV1Xa2MzjEvH/?t=1742) | `CharGrowthTable.skillGroupMap → skillIdList → SkillPatchTable.SkillPatchDataBundle`，结合 SkillData、Buff、天赋和潜能。查 `combat-entries.js → combactEntryIssue` 及可见性 | 追踪凝结之血消耗、强化形态、重击、附着、导电或燃烧、技力恢复。区分触发者、作用对象、层数和条件分支。干员、战斗、Skill、Buff 直达同一实体及等级，不叠加互斥倍率。 |
| [敌人 47:20](https://www.bilibili.com/video/BV1Xa2MzjEvH/?t=2840)与[常驻挑战 1:17:35](https://www.bilibili.com/video/BV1Xa2MzjEvH/?t=4655) | 敌人模板与变种、召唤关系、存活期间减伤、自施燃烧分开查。战争回响从 `SeasonTowerTable.weeks.includeGameIdList` 经组、星级到副本。影拓丰碑查 `monumentPeriodData` 与限时活动 | 轮换旧关的不同敌人与新增关均可定位。沿 `DungeonTable → SubGameInstanceDataTable.bindScriptId` 核对主脚本和附加脚本。临时效果不写进基础面板。 |
| 罗德岛与帝江号 | [帝江号](../../modules/spaceship/SKILL.md)查 `SpaceshipRoomTypeTable`、等级表、`SpaceshipCharSkillTable.skillList → SpaceshipSkillTable`。当前 `characterManifest` 与 `character.js` 均有 `.slice(0, 2)` | 先判别是否共表及所属基地。若真有更多栏，完整数据保留，摘要可折叠。若为独立驻派或阵营加成，按舰船和玩法关联，不能混入帝江号后勤筛选。 |
| [探索 44:01](https://www.bilibili.com/video/BV1Xa2MzjEvH/?t=2641)和[塔晶集换 1:21:24](https://www.bilibili.com/video/BV1Xa2MzjEvH/?t=4884) | 钩索、源石弧、源石转移塔、谐振晶壁查教学、设施、科技、场景。远洲加速单元先查 `ItemPortableDeviceTable.type/lv/nextLvItemId` 和 `ItemPortableDeviceTypeTable`。高品质唱片查 `SpaceshipAlbumMusicTable.musicList` 与 `SpaceshipMusicTable` | 地区限定、等级、获得途径能互查。收藏品展示配置、品质和来源。真实物品外键成立后再关联名片、头像、头像框和贴纸，不把收藏装饰当作可穿戴饰品。 |

[编队上限 1:38:53](https://www.bilibili.com/video/BV1Xa2MzjEvH/?t=5933)指预设队伍数。它与单队人数、关卡预置队、破碎协议部署位无直接等价关系。画质、动效、现实联名和未来联机计划不设独立数据库入口。

## 4. 建议新增四个独立入口

名称是导航建议，子页数量随实表调整。新页只维护玩法专有关系，基础物品、干员、技能、敌人、商店和任务链接原页。首包先完成持久系统依赖，破碎协议在活动开放前再按最新热更复核。

### ① 装扮图鉴 · 角色与养成

玩家从一件装扮查谁能用、如何取得、搭配是否受限。服装、武器外观、干员饰品分栏，同页可按适用干员、武器类型、来源和套装筛选。详情列默认与变体素材、组成、适配对象、获得条件及分时段报价。干员详情显示可用装扮，武器详情显示对应形态与外观，商店和活动反链单品。先交付图文与关系，模型预览取决于资产是否齐备。

### ② 白垩洲经营 · 工业与建设

玩家从一个定居点查缺哪些物资、需要哪种居民、升级后解锁什么。按定居点组织 **居民与需求、仓室与产业、区域特产、车队与调度、匠造研究仓**。提供物资反查所需设施、消费居民与跨区来源。区分单座设施、单个定居点、全白垩洲总量。科技节点、设备规格、配方流程、商品价格复用旧模块。只有人口阈值与产出周期明确后再做效率计算。

### ③ 罗德岛 · 工业与建设，战斗与挑战提供关联入口

- [维护 42:35](https://www.bilibili.com/video/BV1Xa2MzjEvH/?t=2555)按区域、舱室、等级展开消耗和效果。货运接驳港关联车队，能源动力层关联燃料储备，甲板设施关联战斗。定居点车队与舰上升级共用同一条已证实的关联。
- [联结航行·唤生航道 57:33](https://www.bilibili.com/video/BV1Xa2MzjEvH/?t=3453)展示航区、节点与路线、燃料、突发事件、骰子检定、据点提交、物资调度解锁及航道完成条件。区分节点静态奖励、随机结果和前置条件。没有权重与规则时不报概率。
- [甲板防卫 58:26](https://www.bilibili.com/video/BV1Xa2MzjEvH/?t=3506)按主线首战和航行挑战展示战局、波次、空地敌人、自动防御模块、作战炮、功能塔、派驻干员及关联增益。能从航点追到防卫关，再从炮台追到升级来源。若玩法单独出怪，先查专有配置，不能套普通副本推算。只有关卡规模和独立检索需求足够时再拆成单页。

### ④ 破碎协议 · 战斗与挑战

延续[前次试玩研究](codex://threads/01a2ac38-462e-71f3-a0e4-f6ac2e9aecdc)的分类图鉴、机制对照、编队视图和回合档案。原研究来自开发版，以下已列出必要信息，无法打开旧会话也可独立执行。

| 子页 | 展示与本次回放补充 | 必须防止的误判 |
|---|---|---|
| [开局与终端 1:01:10](https://www.bilibili.com/video/BV1Xa2MzjEvH/?t=3670) | 策略、难度、招募、终端升级、刷新、费用、局内货币 | 招募价格、终端消耗、珍藏商店分账。未给权重不能生成刷新概率 |
| [干员与编队 1:02:06](https://www.bilibili.com/video/BV1Xa2MzjEvH/?t=3726) | 前线与后援对位、支援触发、预设养成与已拥有干员的规则 | 同干员可有多个携带不同特质的实例。不要把玩法能力写回基础干员 |
| [特质与机制对照 1:09:18](https://www.bilibili.com/video/BV1Xa2MzjEvH/?t=4158) | 干员升星、特质合成、等级、位置、触发动作、作用对象及「理想」「幻想」专属效果 | 同名不同持有者不能按名称去重。干员升星、特质升级、槽数各自独立 |
| [珍藏、消耗品与事件 1:11:19](https://www.bilibili.com/video/BV1Xa2MzjEvH/?t=4279) | 常驻或任务珍藏、事件代价、换人保留星级和特质、[特质转移 1:14:36](https://www.bilibili.com/video/BV1Xa2MzjEvH/?t=4476) | 预览、选项、结果和再次尝试的代价分列，不能当作一组必得奖励 |
| [路线与作战 1:02:22](https://www.bilibili.com/video/BV1Xa2MzjEvH/?t=3742) | 按难度、回合、路线、遭遇查敌人、强度、时限、稳定值和额外奖励 | 旧试玩同为 1-3 的两条记录强度和奖励不同。回合只是分组，保留多个遭遇及其条件 |
| [重组进程 1:16:54](https://www.bilibili.com/video/BV1Xa2MzjEvH/?t=4614) | 「破碎协议·范本构筑」的活动期次、推进与难度、记忆胶囊、里程碑、装扮和头像奖励 | 局内资源与局外进度分开。活动时间不用于硬编码整个玩法的生命周期 |

先做可查的目录、等级对照和关联，再考虑模拟编队。不要固定试玩数量、难度、队伍栏位或关卡长度。前瞻提到[版本后半程开放](https://www.bilibili.com/video/BV1Xa2MzjEvH/?t=5602)，若首包仅有码表或活动壳，列出缺失关系，待对应热更重查。

## 5. 交付核对与报告

- [ ] 旧入口可用。分别抽 1.x 历史和目标 2.0，检查相同 ID、前瞻转正式、同名不同 ID、缺素材、未知枚举和多来源。只有一份快照时逐项标明未验证。
- [ ] 跨页一致。至少追查一套装扮到商品与适用者、一件老装备到多配方和模板来源、一种新区产物到设施与科技、一周任务到奖励、一条行动档案到实际任务。填写起点、每一跳的键和断点。
- [ ] 更新受影响的 `search-index.js` 的 `tables/baselineTables`、`search-data.js → targetsFor`、目录、详情、首页、比较签名和收录诊断。核对 [搜索约定](search.md) 的 latest 文本引用边界。区分有文本命中与可精确跳转，保留一对多。
- [ ] 对照 `version-changes.js`、`play-views.js`、各模块快照。新增外观不应产生新本体，旧套新增部件应可定位。标记修改须能说明具体字段。按版本、语言、资源 revision 和可见性隔离派生索引，切换时清理旧请求结果。
- [ ] 日后实际新建页面遵循[模块创建规范](../../akedatabase-module-creation/SKILL.md)。检查导航、深链、资源、语言、搜索、诊断、模块 skill、索引和记忆。按[版本约定](versions.md)处理当轮修改。保持 `public/TableCfg`、`public/Json`、`public/Dump` 只读。
- [ ] 执行范围按当轮授权。默认只读数据、代码和 Git 差异，不自动运行测试、构建、lint、格式或语法检查、Node、服务器、浏览器、截图、远端收录检查或子代理。不自动提交、推送、打标签或发布。获准交互验证时再查桌面与窄屏、直链、筛选、版本切换、加载失败重试和返回目录。

交付报告建议使用下表。每项可选“已修复、无需改动、待数据、未适配、未验证”。把已读源码、实表计数和实际运行结果分列。

| 优先级 / 模块 | 快照及源键 | 旧字段 → 新字段或语义 | 影响数与断链示例 | 修改文件及受影响入口 | 已核对证据 / 未验证项 | 结论与复查时点 |
|---|---|---|---|---|---|---|
| P0-… | 版本、表、行、路径 | 变体与基数 | 分母、异常数、代表键 | 读取、详情、搜索、差分 | 静态 / 实测 / 缺数据 | 状态、需等待的包或期次 |

## 附录　与本机摘要进行只读比较

如有随附摘要，可在仓库根目录用 Python 只读处理数据。以下示例不覆盖基线。对新增表和未能读取的文件另查实际结构。字节指纹改变可能仅源于格式或文本变化，键数量是顶层计数，常量表的键数不代表实体数。摘要不展开行内嵌套对象，字段类型相同也要检查第 2 节的外键与枚举。

```python
from pathlib import Path
from collections import Counter, defaultdict
import hashlib, json

def profile(path):
    raw = path.read_bytes()
    root = json.loads(raw.decode("utf-8-sig"))
    rows = root.values() if isinstance(root, dict) else root if isinstance(root, list) else [root]
    fields = defaultdict(Counter)
    kinds = Counter()
    for row in rows:
        kinds[type(row).__name__] += 1
        if isinstance(row, dict):
            for key, value in row.items():
                fields[key][type(value).__name__] += 1
    return dict(sha256=hashlib.sha256(raw).hexdigest(), root=type(root).__name__,
                count=len(rows), types=kinds, fields=dict(fields))

old = json.loads(Path("analysis/endfield-2.0/tablecfg-before.json").read_text("utf-8"))["tables"]
files = {p.stem: p for p in Path("public/TableCfg").glob("*.json")}
if not files:
    raise SystemExit("Check the selected data directory")
print("new files", sorted(files.keys() - old.keys()))
print("missing files", sorted(old.keys() - files.keys()))
changed = []
for name in sorted(old.keys() & files.keys()):
    before = old[name]
    try:
        after = profile(files[name])
    except (OSError, ValueError) as exc:
        print("unreadable", name, exc)
        continue
    if before["sha256"] == after["sha256"]:
        continue
    changed.append(name)
    a, b = before["fields"], after["fields"]
    if before["root"] != after["root"] or set(before["types"]) != set(after["types"]):
        print("shape", name, before["root"], before["types"], after["root"], after["types"])
    if before["count"] != after["count"]:
        print("count", name, before["count"], after["count"])
    for key in sorted(a.keys() | b.keys()):
        x, y = a.get(key, {}), b.get(key, {})
        was_full = sum(x.values()) == before["types"].get("dict", 0)
        now_full = sum(y.values()) == after["types"].get("dict", 0)
        if set(x) != set(y) or was_full != now_full:
            print("field", name, key, x, y)
print("changed bytes", changed)
```

该示例只筛查直接字段的类型集合与全覆盖状态变化。进一步比较稀疏字段比例、嵌套列表、语义和关联时，优先对照同一稳定 ID 的真实新旧记录。缺少旧记录时请明确限制，不从指纹猜测改动。
