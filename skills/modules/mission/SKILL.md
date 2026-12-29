---
name: mission
description: 维护 AKEDatabase 的任务模块（v3_mission）。loadCore 从 MissionRuntimeAsset 资产索引建立清单，再由 loadMission / loadMeta 获取任务运行文件和补充信息。
---

# 任务

loadCore 从 MissionRuntimeAsset 资产索引建立清单，再由 loadMission / loadMeta 获取任务运行文件和补充信息。关卡脚本、敌人、对话及奖励按需补齐。

## 从哪里开始

- 注册入口 `/?plugin=v3_mission`，默认显示在「任务与档案」首位。[模块清单](../../../apps/web/public/plugin/manifest.json) 使用 `category: "archive"`、`priority: 10.5`，沿用用户的固定与排序偏好。全站搜索默认可跳转，技术标识仍需开启「显示隐藏模块」后在任务目录内勾选。页面在[MissionPage.vue](../../../apps/web/src/pages/MissionPage.vue)。
- 相关脚本包括 [mission-story.js](../../../apps/web/src/runtime/mission-story.js)、[mission.js](../../../apps/web/src/runtime/mission.js)、[ake-asset-index.js](../../../apps/web/src/runtime/ake-asset-index.js)。

## 源码定位

| 修改点 | 文件与搜索词 |
| --- | --- |
| 资产目录与基础索引 | [mission.js](../../../apps/web/src/runtime/mission.js) · `loadCore` |
| 任务运行文件 | [mission.js](../../../apps/web/src/runtime/mission.js) · `loadMission` |
| 步骤前置、场景和条件关联 | [mission-flow.js](../../../apps/web/src/runtime/mission-flow.js) · `questFlow`、`branchTimes`、`loadMissionLocations` |
| 接取、步骤与失败条件 | [mission-details.js](../../../apps/web/src/runtime/mission-details.js) · `missionDetails` |
| 实例、脚本及目标追踪 | [mission-instances.js](../../../apps/web/src/runtime/mission-instances.js) · `missionInstances`、`instanceScriptIds`， [mission-tracking.js](../../../apps/web/src/runtime/mission-tracking.js) · `trackedDialogueBindings`、`npcDialogueBindings` |
| 事件及对白衔接 | [mission-actions.js](../../../apps/web/src/runtime/mission-actions.js) · `missionClientEvents`、`missionScriptEvents`、`levelScriptDialogFlow`、`inheritScriptStages`、`scriptRadioQuests` |
| 剧情目录、导航和时间轴 | [mission-story.js](../../../apps/web/src/runtime/mission-story.js) · `storyIndex`、`storyView`、`cuePositions`、`videoUrl` |
| 分 P 与逐条顺序 | [mission-video.json](../../../apps/web/src/runtime/mission-video.json)、[mission-transcript.json](../../../apps/web/src/runtime/mission-transcript.json) → [mission-recording.js](../../../apps/web/src/runtime/mission-recording.js) · `indexRecording`、`sceneMarker`、`dialogueSequence`、`dialogueFragments` |
| 聊天、文件和过场 | [mission-messages.js](../../../apps/web/src/runtime/mission-messages.js) · `snsGroup`、`snsAttachment`、`documentGroups` |
| 逐句语音 | [mission-voice.js](../../../apps/web/src/runtime/mission-voice.js) · `missionVoiceIndex`、`resolveMissionVoice`、`missionVoices`，共用 [ake-voice-player.js](../../../apps/web/src/runtime/ake-voice-player.js) |
| 精确搜索 | [mission-search.js](../../../apps/web/src/runtime/mission-search.js) · `missionSearchTargets`，同步维护 `search-data.js`、`search-index.js` |
| 回归用例 | [mission.spec.js](../../../apps/web/e2e/mission.spec.js)、[mission-branches.spec.js](../../../apps/web/e2e/mission-branches.spec.js) |

## 顺序对照的唯一例外

全站有且仅有任务模块的剧情阅读顺序允许硬编码对照、与 [B 站 BV1shzFBzESw](https://www.bilibili.com/video/BV1shzFBzESw/) 及分 P 交叉核对，并用 URL 超链接跳转原片。范围限于任务段、步骤和段内事件的先后、跨 P 续接、对照键、分 P 标识及时间定位。链接由 `videoUrl` 生成，`p` 为页码，`t` 为本分 P 起算的秒数。换页或换源先按 BVID、CID、页码、标题和时长对应原片，再核对各时间点及续接位置。

其余部分只允许从根 `public/` 的表、Json、资源和同源索引解析，包括本模块的收录、名称、任务条件、步骤依赖、脚本归属、奖励、正文、分支和其他所有模块。外部字幕、录制者昵称和攻略不得写进游戏数据或检索正文。找不到对应文字键时保留时间和缺失提示，不猜键、不抄写字幕。不得把录像出现时间当作接取、解锁或触发时间。其他模块不能沿用此例外。

## 已实现的目录与阅读行为（1.5.3）

- 「全部任务」按 `MissionRuntimeAsset` 索引自动收录，支持内部任务、技术标识、类型与章节筛选。章节按 `MissionChapterSelectTable.selectChapter → missionChapter` 对应清单枚举，保留未知值。深链用任务 ID，未编入剧情的任务转到完整目录。新任务无需等待录像收录。
- 「剧情顺序」按首次出现列出每个任务 ID，同名任务用 `objectives` 里的目标键回查 `TextTable` 区分。概览、左右目录、手机抽屉及前后段导航共用索引。分 P 可折叠，搜索 `P32` 或 `P032` 均定位该集。P32 的顺序为 `sm1l1m7 → sm1l1m9 → sm1l1m8 → sm1l1m10`。缺失 ID 保留提示。
- `mission-video.json` 的 `ids` 记录目录，`intervals`、`inserts` 只在本分 P 标记阅读位置，`anchors` 指向片段或秒数。`shared`、`inferred`、`gaps` 分别表示共用场景、推定位置和仅有前后参照，`note` 对应中英文说明。副本使用主任务的对白编号时保留真实绑定。
- `mission-transcript.json` 以 CID 分组，按出现顺序保存组键和 `[秒数, 引用]`。引用为表键或组内后缀、选项键数组、消息节点或文件内容 ID，缺键用 `null`。重复打开、同屏多句、折返与跨 P 对白均保留。P2 的 `dlg_e0m2_5` 在 P3 从第 21 句续接。未定位的配置内容在最后一次出现后单列。时间轴支持按文字或时间过滤、逐个跳转命中、展开全文和跨 P 接读。
- 普通对白、阅读面板和选项分别查 `DialogTextTable`、`Dialog2DTextTable`、`DialogOptionTable`，另查 `RadioTable`、`RemoteCommonTable` 和过场对应的 `TextTable`。P9 的 01:36:32 位于 `e6m1d5` 的 `dlg_e6m1_9_013`，其后为选项、019、006。P27 日记翻页交错显示面板、旁白及选项。文件沿 `ReadingPopUpTable.contentId → RichContentTable` 展开，时间只代表打开，版本换文时提示缺失。
- 聊天按 `SNSDialogTable.dialogContentData → SNSDialogOptionTable.optionNextContentId` 解析。仅下一节点唯一对应某选项时标记选择，例如 P87 开场。配置视图可试选。图片查 `contentParam`，档案附件查 `contentParams.id → PrtsRecord`。全站搜索复用当前任务索引和实际展示的文字、选项、文件及附件键，保留一对多结果与隐藏开关。
- 实例由 `SubGameInstanceDataTable.dungeonMissionId` 或 `FocusModeInstanceTable.missionId` 关联，再核对 `subDataParentId`、`LevelBasicInfoTable.idNum`、`bindScriptId` 和实际加载的脚本。追踪实体须同时匹配场景、脚本及槽位。追踪 NPC 只采纳唯一匹配的对话，歧义保留待定。

## 任务语音

- 任务详情与分 P 时间轴都从 `renderDialogueLine` 取得语音键。对白查 `DialogTextTable.audioOverride`，广播查 `RadioTable.radioSingleDataList[].audioOverride`，通讯查 `RemoteCommonTable.remoteCommSingleDataList[].voiceId`，聊天语音消息查 `SNSDialogTable.dialogContentData` 中 `contentType === 5` 的 `contentParam[0]`。音效事件、背景音乐和缺失字幕不推算语音键。
- 按用户要求，只要当前数据版本的 `AudioDialog` 中有匹配记录就提供播放，不根据时长或远端资源状态筛选。取 `path` 末段去除可选的 `.wem`，忽略大小写匹配并保留文件名原样。先匹配原名，再查实际存在的 `_m` 和 `_f`。双版本默认跟随剧情的男管理员视角，切换时只更新双版本行的录音、管理员头像、对应的 `{M}` 与 `{F}` 文本和时间轴摘要。其他角色也可能有两种录音。
- `MissionPage.vue` 初始化角色模块共用的 `AKEVoicePlayer`。语言选择、暂停、互斥和 fffdan 备用源由该播放器维护。用户点击时才请求录音，站点缺文件时保留播放键。关闭时间轴、重绘正文和离开任务时用 `stopWithin` 限定停止范围。
- 只有详情或时间轴渲染了候选行才通过 `AKEV3.table` 读取语音表。按同一表对象复用反向索引，异步加载完成前检查原行是否仍在。读表失败可以原地重试，保留正文。依赖登记在 `search-index.js`，任务列表全文搜索不加载语音表，文件名不作游戏正文索引。

## 阶段定位与选项

- 先看 `dialogueData` 中的目标、脚本及追踪关联。剧情模式下无直接归属时，`indexRecording` 按本分 P 的 `questCues[组键][片段起始秒]` 取录像画面确认的 Quest ID，`cuePositions` 在当前任务的 `flow.byId` 中定位。步骤不存在、前置未解开或与前后定位冲突时，保留时间顺序与未确认提示。禁止将分 P 时间写入触发条件或跨次复用同组位置。
- P3「谷地重启」中 `radio_e1m2_2` 的 1174、1178、1184、1192 秒在 `e1m2_q#12`「前往预定部署区域」。`map01_lv001/2100060023` 的进区监听只要求 `e1m2_q#1` 已完成，不能据此推断当前步骤。早先整批插到下一段有归属的对白前，落在并行的战斗步骤之后。
- `scriptRadioQuests` 只提供阅读位置。递归取目标 `CheckLevelScriptStageReachMax.levelId + scriptId.constValue.scriptId`，与事件的场景及脚本号核对，同脚本对白也须由该目标唯一引用。脚本共用、归属冲突、动态值不采用。P3 的 `2100060024/25/26` 分别关联 `radio_e1m2_3/4/6` 与三处救援对白，目标为 `e1m2_q#3`。专注模式的首段若由 `EnterFocusModeFadeOut` 直接引出且无步骤绑定，排在第一步前，例如 P14 的 `dlg_e10m2_2`。
- 普通多选事件可写 `[秒数, 选项键数组, 焦点键]`，第三项沿用数组中的键或后缀。仅在看清菜单关闭前光标时标「画面焦点」。同一菜单再开须分次记录，不能用第一个选项或上次焦点补齐。P75 的 122 秒为跨组「返回」，123.5 秒重开 `dlg_a1m10_2`。当前版本缺少相应键时取消标注。`focusedId` 与聊天根据唯一后继得出的 `selectedId` 分开。

## 未完成与复核入口

当前快照共 94 个分 P、251 个任务段、3,712 个连续片段、24,715 个时间点。250 段有定位，其中 10 段共用场景、1 段为推定。计数仅用于交接对照，不能作为收录上限。

- P13 的 `e9m7` 检查 `dlg_e9m2_13` 结束标记 0，未见独立录像片段。保留 `dlg_e9m2_20` 与 `radio_e9m3_15` 前后参照。同室接取先后仍未知。P14 两段副本和两段专注模式已按脚本与任务目标复核阅读区间，不能据此认定准确的进出帧。P87 `gm02m27d4` 将 599 秒打开文件和 608 秒推定取件分开，后者仍缺物品名或任务标题。
- P65 的 00:38 只有 `AudioDialog[174775403]` 音频路径线索，当前 `DialogTextTable` 无对应正文，保留 `null`。1,181 次普通对白及阅读面板多选中，1,166 次标有画面焦点。缺少菜单结束画面或操作指示的有 P9、10、22、27、28、62、89 共 10 次，另有 P16、92 的 5 次阅读面板待核。短时、遮挡或同屏字幕也未全部核实。
- 前次浏览器对照的是 24,706 条的较早快照。取得验证授权后，用两个回归文件复查全量依赖、时间边界、版本缺键、搜索路由和跨 P 续接，重点看 P1 广播、P9、P13、P27、P65、P87 及窄屏目录。区分页面与索引一致、索引与原片一致两种结论。

## 修改与排查

剧情概览和详情顶部的任务段共用 `mission-story.js` 的 `segment`。保留真实链接、`data-ake-entry-target="self"` 和 `data-ake-local-select`。普通点击和键盘激活由 `mission.js` 的 `installEvents` 调用 `selectMission`，修饰键和中键交给浏览器。切段时立即展示新导航，保留目录和筛选，旧请求通过 `renderToken` 排除。可用 `mission.spec.js` 中 P3 连续切段用例复查模块是否仍是原实例。

任务与 `_meta` 同时以 `foreground` 进入 `akeDataLoader`，辅助表同步启动。已知场景脚本不等实例表和区域数据，实例关联补充新场景。整场脚本、敌人配置使用较低优先级，避免阻塞下一段。子场景先查候选，再分批并发查剩余清单，按清单顺序取首个匹配。刷怪数据按来源顺序合并。表组和场景的失败或不完整结果可重试，`dialogueIndex` 按对白表组对象复用台词、选项、摘要与聊天接取关联，保留角色视角和技术标识的即时渲染。

任务正文由 `mission-details.js` 和 `mission.js` 分别展示。目标逐条读取 `objectiveList[].description.key → TextTable`，启用 `overrideMissionDesc` 时展示 `descriptionOverride`，示例为 `a1m10_q#3`。步骤与接取对话默认展开，保留一键展开和收起。

对白先按任务文件和已加载的对话表显示，场景脚本就绪后再补事件和步骤归属。场景读取、条件解析或单张对话表失败时应保留已有正文。多步共用的对白默认在首个关联步骤展示一次全文，后续步骤保留跳转。接取对话独立展示。仅按相邻时间插入的对白标注「具体步骤未确认」，保留实际脚本关联。场景与对白表按版本和数据源复用共享请求，失败或不完整时允许重试。切换 SNS 选择只更新剧情容器，避免清空步骤和场景信息。可从 `e2m8d5_q#3` 的 `dlg_e2m8d5_1` 核对普通台词。

`questDic` 中的每个 Quest 保留独立目标、奖励及 `failedCondition`。`questFlow` 用 `prevQuestIdList` 作前置约束，沿 `mainPathQuests` 保留分支内连续路径，遇到分叉、合流或未满足的依赖停止延伸。其余按 `flowIndex` 和 ID 自然排序。保留并行字母标记，录像起点 `firstQuest` 只能在无前置的根中调整首项，例如 P87 的 `gm02m27d6_q#5`。重点检查 `e12m2`、`sm2l10m2` 的分支和合流。缺少前置或出现环时保留未定位步骤。可用 `e2m8d5` 核对主路径之前的前置及可选分支。

`branchTimes` 只在各候选链均已满足前置、都有唯一可定位的直接对话目标或 NPC 追踪依据，且至多一条链在主路径中时按录像时间排序。复用对白、复合条件和不唯一的追踪不作凭据。用 P11、P52 核对并行路径，P15 核对明确的前置关系。

接取方式查 `_meta.acceptMode`。`EnterArea` 按 `useMultiArea` 取单个区域或 `areas`，结合 `GameplayConfig/LevelBasicInfoTable.idNum → MissionAreaTable.m_areas` 读取位置、形状和范围。`ReachDestination` 目标同样按地图、区域定位。NPC 查 `NpcProxyTable` 和 `NpcProxyExDataTable`。接取对话、指定结束标记与 SNS 的 `linkMissionId` 单独保留。

任务客户端事件从 `clientActionMapKey` 与 `clientActionMapValue` 同下标的绑定开始。场景事件沿任务或步骤状态监听器的可达动作查找，保留多个关联和触发时机。`processingActions` 仅使用 getter 明确检查的 Processing 正向分支，剔除移除该边后仍可从其他入口到达的动作。仅当 `OnDialogExit` 来源唯一且步骤明确时继承定位。`taskMap.conditionDict` 中有关联的检查和专属脚本中的触发范围仅作线索。组合条件按表达式保留逻辑，只有同一种与或运算且操作数完整时才合并无索引映射的同级项。动态参数不取占位常量，服务端占位明确标注未知。

若全目录为空先检查索引中的任务基础字段，再查单文件。调整叙事收录同时对照档案库和搜索，记录任务独有与共用的内容来源。

按场景和任务 ID 确定的专属子场景，以及已知 `configId` 的刷怪配置，直接按路径请求。其余场景脚本及子场景候选由资产索引枚举。

推荐与重要度覆盖分别解析 MissionRuntimeAsset.recommendedCondition、importanceOverrideCondition。步骤目标从 objectiveList[].condition 下递归读取 subConditions，动态绑定的 _timeId 不使用常量猜测。ActivityTable 的引导和结束任务引用的是 questDic 的 Quest ID，条件阶段与摄影挑战则按 missionId 反查。活动和阶段的时间保留在关联活动区块中，单独标明关系。

专项依据见[叙事收录与差分](../../tablecfg-analysis/references/narrative-analysis.md)。

## 条目标签筛选

任务详情类型与章节徽章触发目录下拉的 change 事件。章节选项由清单中的实际章节生成。

[模块索引](../index.md) · [项目记忆](../../memory.md)
