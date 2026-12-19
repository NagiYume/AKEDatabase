---
name: cardgame
description: 维护牌局总览、遗物图鉴、教学、结算、商店、牌型与多人房间目录。
---

# 牌局

入口 `/?plugin=cardgame`，清单保持 `hidden: true`。[CardgamePage.vue](../../../apps/web/src/pages/CardgamePage.vue) 沿用 DirectoryDrawer 和 AKECatalog，数据组织和详情渲染在 [cardgame.js](../../../apps/web/src/runtime/cardgame.js)。目录搜索、分组、条目选择、隐藏开关重建、来源数据与深链由 [ake-catalog.js](../../../apps/web/src/runtime/ake-catalog.js) 管理。保留 search-index.js 用表和 search-data.js 原有精确归属。总览与图鉴只增加浏览入口，搜索仍可直达原条目。

## 条目与数据关联

- `overview` 为 shared 首项。复用 `schedule` 的活动名和总期，逐行展示 MultiplayerGameCenterTable 的 gameName、gameDesc 和 availableTimeId 对应时段。roomMaxPlayerNum 为数字时显示人数徽标。按完整表键与 GameplayGuideTable 关联到 `guide:<玩法键>`，不拼版本号。缺教学保留玩法卡并报告。
- 快速入口用 AKEUI.entryLinkHtml 指向原条目。遗物、牌型、牌局效果、改牌选项、房间 NPC、战术表情分别显示对应表的行数。改牌只计 CardGameCardChangTable，表情按 MultiplayerEmojiInfoTable 计数。商店、结算、牌面与花色、开放时间不标数量。
- `schedule` 按 ActivityTable.timeId 或同活动 ActivityPushPopupTable.previewCountdownTimeId 读取总期。收录 ActivityConditionalMultiStageTable.stageList 的 timeId，补充 `time_<活动>_stage_<玩法>`。blackjack 对应巫数乱斗，landlord/doudizhu 对应环带斗牌。保留各自的结束时间。活动提醒用弹窗自身 timeId。所有时段通过 game-time.js 读 TimeRangeTable 国服档。
- `guide:<玩法键>` 按 GameplayGuideTable.guideGroups 顺序，匹配 TextTable 同玩法、同教学编号的前缀，正文按键自然排序。缺少文本的引导组保留缺失状态。
- `rounds` 用 AKEUI.metaGrid 展示 CardGameBlackjackConst.initialHp，结算表按 CardGameBlackjackRoundSettleTable 轮次和名次排列，保留 rank 0。`effects` 按 CardGameBlackjackEffectTable 展示图标和说明，%s 用省略号代替。使用 narrow 网格，560 px 及以下排两列。
- `changes` 先列全部 CardGameCardEnhanceTable 附术卡，再列 CardGameCardChangTable 改牌卡。卡底按 shopGoodsId 显示商品名徽标，按 enhanceType 链接到 `enhance:<附术键>`，关联缺失时报告 missing-reference。
- `shop` 只将名称、说明或图片至少有一项可展示的 CardGameShopGoodsTable 商品按 slotType 分节。标题取 `modules.cardgame.slot.<slotType>`（4 牌包、5 卡牌变化），缺译时保留类型编号并报告 unknown-slot。其余商品合并到末尾，公开视图用 unnamedOffers 显示总数，开启隐藏信息时用默认收起的 c.section 列出 goodsId 和 slotType。第三个参数为 open，省略即收起。
- `relics` 排在同组单件之前，枚举 CardGameRelicInfoTable。occupySlotCount 为 0 时单独标明不占槽位，仅多种 rarity 并存时显示稀有度。`relic:<遗物键>`、`enhance:<附术键>` 用 detailHeaderOptions 传入大图和说明，保留 AKECatalog 的标题、分组筛选徽标和隐藏 ID 逻辑。
- `hands` 从 CardGameDoudizhuCardTypeTable 的 cardCombine1、cardCombine2 分别读取主牌和带牌，按数组顺序处理分号分隔的牌，用 + 分隔两部分。`timings` 读 LandLoardConst。`cards` 展示四花色各 13 点、CardGameConst 的两种颜色及 CardMaterialTable.cardType 样式。
- `room` 按 MultiplayerGameConst.achievementIds 取 AchievementTable，奖章读 displayTimeId，保留会话时长和游戏中心折叠区。`npcs` 按 MultiplayerNpcPoolInfoTable.templateId、avatarId 关联 CharacterTable 与 UserAvatarTable，头像取 icon 相对路径。用 narrow 网格展示干员链接、昵称，仅 signature 有内容时输出正文。`emoji` 按 MultiplayerEmojiTabTable.sortId、emojiIds 排列 MultiplayerEmojiInfoTable 的表情与 interjectionIds 数量，保留未编组项。

## 组件与限制

- `cg-gallery` 复用 ake-ui-card-grid 与 AKEUI.card。玩法、遗物、附术用 AKEUI.entryLink 将标题链接的点击范围扩至卡片，独立的图片按钮保留键盘焦点与 data-catalog-media 原位展开。不要嵌套交互元素。
- 图片均经 catalogImagePath。玩法封面取 MultiplayerGameCenterTable.gameSelectCardImgName，按卡宽等比显示，gameIntroIconName 缩小放在标题旁，两者目录均为 multiplayer。封面字段无法解析或图片加载失败时，改用标题图标作为预览和放大图，避免重复展示。表情取 multiplayer/emoji。
- 牌包用 cardgame/cardbagsmall，展开用 cardbag。遗物用 cardgame/iconrelicsmall，展开及详情用 iconrelic。效果用 iconrelic，附术与改牌用 iconchange。白色图标和带白光的遗物用 `cg-icon` 深色底板，展开时也保留底色。缺图沿用 AKEImageFallback，保留文字与链接。
- 商店底板为 5.5rem。公共 showMedia 将按钮替换为 `.ake-ui-table-shell` 后，仅在 `.cg-icon` 内让图片随容器等比缩小，宽度上限 24rem。玩法封面展开时卡片占整行，图片上限 38.25rem。教学示意图沿用公共滚动行为。
- `cg-hand` 内的 `cg-group` 可换行，牌略重叠。`cg-card` 以 aria-label 标识牌面。仅花色和点数按固定枚举拼 cardgame/iconsuit/icon_suit_*、cardgame/iconrank/icon_rank_1 至 13。14、15 用文字王，未知 token 报 unknown-card。黑桃、梅花用 blackSuitColor，红桃、方块用 redSuitColor，仅六位十六进制可传入 --cg-face，异常报 invalid-color 并用中性底板。点数或花色触发公共缺图占位时改显牌面文字。
- 样式在 [light.css](../../../apps/web/public/theme/light.css) 的 `[data-ake-module="cardgame"]` 作用域。暗色在 dark.css 覆盖底板变量，护眼沿用主题文字色与表面色。三套主题的牌面边框均使用 --desc-color。界面词条维护 CH、EN 的 modules.cardgame。仅 c.hidden() 为真时显示游戏 ID，缺名走 c.name，未知类型保留可识别字段并用 c.issue 报告。
