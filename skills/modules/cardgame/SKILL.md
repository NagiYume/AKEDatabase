---
name: cardgame
description: 维护牌局总览、遗物图鉴、教学、结算、商店、牌型与多人房间目录。
---

# 牌局

入口 `/?plugin=cardgame`，在「玩法与任务」中默认可见。[清单](../../../apps/web/public/plugin/manifest.json) 中归类为 `play`，不设 `hidden`。[CardgamePage.vue](../../../apps/web/src/pages/CardgamePage.vue) 沿用 DirectoryDrawer 和 AKECatalog，数据组织和详情渲染在 [cardgame.js](../../../apps/web/src/runtime/cardgame.js)。目录搜索、分组、条目选择、隐藏开关重建、来源数据与深链由 [ake-catalog.js](../../../apps/web/src/runtime/ake-catalog.js) 管理。保留 search-index.js 用表和 search-data.js 原有精确归属。总览与图鉴只增加浏览入口，搜索仍可直达原条目。

## 分组目录

桌面侧栏与移动抽屉共用 [CardgameDirectory.vue](../../../apps/web/src/CardgameDirectory.vue)。总览置顶，遗物图鉴和改牌选项归巫数乱斗。单件遗物与附术设置 directoryParent，分别指向图鉴与改牌选项。目录列表和计数省略单件，名称与说明并入所属页面的目录搜索，单件深链选中所属页面。全站搜索和单件详情保留。玩法标题图标来自游戏中心，分组按 groupKey，未列出的新组追加至末尾。

## 条目与数据关联

- `overview` 为 shared 首项。复用 `schedule` 的活动名和总期，逐行展示 MultiplayerGameCenterTable 的 gameName、gameDesc 和 availableTimeId 对应时段。roomMaxPlayerNum 为数字时显示人数徽标。按完整表键与 GameplayGuideTable 关联到 `guide:<玩法键>`，不拼版本号。缺教学保留玩法卡并报告。
- 总览顶部并列活动名、国服总期和开放时间链接。玩法卡片在宽屏并排，窄屏上下排列。教学按完整玩法键关联，其他入口按 modes 归类。巫数乱斗放遗物、结算、效果、改牌、商店，环带斗牌放牌型、用时和牌面。未知玩法保留封面、介绍与可用教学并报告 unknown-mode。底部通用区放房间与成就、NPC、表情及牌面。
- 快速入口用 AKEUI.entryLinkHtml 指向原条目。遗物、牌型、牌局效果、改牌选项、房间 NPC、战术表情分别显示对应表的行数。改牌只计 CardGameCardChangTable，表情按 MultiplayerEmojiInfoTable 计数。
- `schedule` 按 ActivityTable.timeId 或同活动 ActivityPushPopupTable.previewCountdownTimeId 读取总期。收录 ActivityConditionalMultiStageTable.stageList 的 timeId，补充 `time_<活动>_stage_<玩法>`。blackjack 对应巫数乱斗，landlord/doudizhu 对应环带斗牌。保留各自的结束时间。活动提醒用弹窗自身 timeId。所有时段通过 game-time.js 读 TimeRangeTable 国服档。
- `guide:<玩法键>` 按 GameplayGuideTable.guideGroups、TextTable 同玩法同编号前缀及自然顺序保留所有教学文本。每页最多五个编号步骤，同一步的输入提示一起显示，缺文组保留缺失状态。教学、图鉴、结算、牌型及表情由 [CardgamePanels.vue](../../../apps/web/src/CardgamePanels.vue) 接收页面数据，mountDetail 在切页时卸载。
- `rounds` 显示 CardGameBlackjackConst.initialHp，按 CardGameBlackjackRoundSettleTable 所有名次取列，包含名次 0。仅当连续轮次各名次、金块和扣点均一致时合并行，缺少名次用横线表示。可选中一列高亮。`effects` 保留 CardGameBlackjackEffectTable 图标和说明，%s 用省略号代替。
- `changes` 先列全部 CardGameCardEnhanceTable 附术卡，再列 CardGameCardChangTable 改牌卡。卡底按 shopGoodsId 显示商品名徽标，按 enhanceType 链接到 `enhance:<附术键>`，关联缺失时报告 missing-reference。
- `shop` 只将名称、说明或图片至少有一项可展示的 CardGameShopGoodsTable 商品按 slotType 分节。标题取 `modules.cardgame.slot.<slotType>`（4 牌包、5 卡牌变化），缺译时保留类型编号并报告 unknown-slot。其余商品合并到末尾，公开视图用 unnamedOffers 显示总数，开启隐藏信息时用默认收起的 c.section 列出 goodsId 和 slotType。第三个参数为 open，省略即收起。
- `relics` 按 CardGameRelicInfoTable 全量平铺，名称、效果和实际 occupySlotCount 筛选后直接遍历所有匹配项。每张卡显示静态小图、名称、槽位和效果，卡片不提供详情入口，以原条目 target 为键。不占槽位单独标明，多种 rarity 并存时显示稀有度。单件遗物与附术详情保留返回图鉴或改牌选项的入口。
- `hands` 按 cardDisplayType 分组并保留未知类型，按 cardCombine1、cardCombine2 数组顺序拆分主牌和带牌，组间用 + 分隔。`timings` 用紧凑名称与数值行列出 LandLoardConst。`cards` 展示四花色各 13 张及独立一行的小王、大王（复用王炸的 14、15 牌面）、CardGameConst 的两种颜色及 CardMaterialTable.cardType 样式。
- `room` 按 MultiplayerGameConst.achievementIds 取 AchievementTable，奖章读 displayTimeId，保留会话时长和游戏中心折叠区。`npcs` 按 MultiplayerNpcPoolInfoTable.templateId、avatarId 关联 CharacterTable 与 UserAvatarTable，头像取 icon 相对路径。用 narrow 网格展示干员链接、昵称，仅 signature 有内容时输出正文。`emoji` 按 MultiplayerEmojiTabTable.sortId、emojiIds 排列 MultiplayerEmojiInfoTable 的表情与 interjectionIds 数量，保留未编组项。

## 组件与限制

- 玩法卡片与通用资料使用 AKEUI.card 和独立入口链接。所有图片静态展示，不接入 data-catalog-media、放大按钮或整卡图片链接。附术标题可进入详情。图鉴卡片直接展示效果，目录条目保留选中与导航。
- 图片经 catalogImagePath 读取。multiplayer 下的玩法封面使用 gameSelectCardImgName，失败改用 gameIntroIconName 并移除重复标题图标。表情取 multiplayer/emoji。牌包用 cardgame/cardbagsmall，遗物小图用 iconrelicsmall，详情与效果用 iconrelic，附术与改牌用 iconchange。深色底板用于白色图标，缺图保留文字与链接。
- `cardFaces` 为图鉴和牌型示例生成同一套 5:7 白底牌，参照 guide_pic_intro_doudizhu_3、_6 和 guide_pic_intro_blackjack_2。图鉴每组按可用宽度分 13、7、5 列，`cg-hand` 内同组叠牌并为每行末张留足宽度。`cg-card` 以 aria-label 标识牌面，触发公共缺图占位时显示文字并取消该组叠放。未知 token 报 unknown-card。
- 左上点数和花色复用 cardgame/iconrank/icon_rank_1 至 13 与 cardgame/iconsuit/icon_suit_*。黑桃、梅花用 blackSuitColor，红桃、方块用 redSuitColor。--cg-face 为印刷墨色，仅接受六位十六进制，异常报 invalid-color 并使用深灰。A 至 10 右下放大花色，J、Q、K 用 courtFigure 和 courtMarks 近似绘制教学图中的兔子。小王 14 与大王 15 分别通过 gameplay/ui/prefabs/cardgame/deco_card_game_hud_162.png 和 _163.png 读取完整牌图，按原图倾角反向旋转裁切，忽略王炸 token 的方块花色。
- 样式在 [light.css](../../../apps/web/public/theme/light.css) 的 `[data-ake-module="cardgame"]` 作用域。暗色在 dark.css 覆盖图标底板变量，护眼沿用主题文字色与表面色。三套主题保持白色牌纸，边缘阴影使用 --desc-color。界面词条维护 CH、EN 的 modules.cardgame。仅 c.hidden() 为真时显示游戏 ID，缺名走 c.name，未知类型保留可识别字段并用 c.issue 报告。
