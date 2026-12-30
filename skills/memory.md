# 正式站与测试站

- **AKE Metrics 独立访客统计（1.5.6 本地发版准备，2026-12-30，`beta` 未提交）**　主站 apps/web/src/runtime/visitor-analytics.js 与 index-app.js 对接首页、模块、条目、前台心跳和外链，App.vue、pages/SettingsPage.vue、navigation.js 及 14 份 i18n 增加退出开关，见[全局设置](modules/settings/SKILL.md)。保留 HomeDataStatus.vue 的现有轮询。相邻 AKE-Metrics 的 `main` 有未提交的 metrics/visitors.py、visitor_server.py、server.py、frontend 访客页与 Worker、deploy 和 tests，使用独立进程与 analytics.sqlite3，原四来源和同步任务不变。server-status 专项日志单独汇总，不推算历史 PV。授权离线验证通过 14 项 Python 测试、8 项 Node 测试（含 apps/web/tests/visitor-analytics.test.mjs）和 14 种语言字段核对。
  - 2026-12-30 13:42 起仅部署 Metrics 服务端、访客页和状态专项日志。analytics.akedata.wiki 直连 Nginx，独立证书及续期定时器，回环 8793、专用用户、独立库和虚拟环境，使用服务器现有 2019 年 GeoLite2 Country 库。Nginx 的 map 和 HTTPS 站点分开部署以保留原默认站点。Metrics Worker 版本 `674d030a-1e3b-4392-bf79-54c817515213`。已核对公网认证、访客页资源、未登录拒绝、四来源查询、正式与测试站报表及真实 summary 增量入库，未注入测试访客。自动续期尚未到执行日期。
  - 主站按用户要求只将本地版本改为 1.5.6，未改隐私策略、README、公告或时间轴，未构建、打开浏览器、提交、推送或部署主站。主站发布前只有状态请求统计，访客事件待用户手动发布后验证。

- **终末地 2.0 更新前排查准备（2026-12-29，`main` 未提交）**　以 `f902254c` 与本机前瞻数据为依据，新增[首轮维护文档](akedatabase-development/references/endfield-2.0-maintenance.md)。记录装扮与前瞻转正式、装备多来源、白垩洲工业、周常和通行证等风险及四个新入口的边界。只读汇总 799 份 TableCfg，摘要 `analysis/endfield-2.0/tablecfg-before.json` 仅保存在本机，不随 Git 分发。尚无 2.0 正式全量数据，嵌套变化与玩法外键待复查。仅更新文档、记忆和 `version.json` 时间，网站仍为 1.5.5。未运行项目测试、构建或浏览器。

- **AKEData 1.5.5 本地发版准备（2026-12-29，`main` 未提交）**　以 1.5.4（`658fb917`）为基线，汇总工作区 1.5.4-pre1 至 pre5 的条目跳转、预加载、任务分类与场景切换、Skill 和 Buff 标识及前瞻武器词条。更新 `version.json`、`README.md`、CH 与 EN 的 `tip.md` 和 `apps/web/src/about/history.json`，时间轴使用「烛光」的 `itemiconbig/wpn_sword_0028.png`。保留两份特别说明和数据预告。仅核对源码、文案、配图及 Git 差异。按用户要求仅更新本地发版文件，未运行测试、构建或浏览器，未提交、推送、打标签或部署。

- **前瞻武器新词条（1.5.4-pre5，2026-12-29，`main` 未提交）**　`1.7.2@13078852-8` 两张前瞻表中烛光的第三项为 `consume`，`GemTable` 未登记，中文技能名为「未知」。[武器](modules/weapon/SKILL.md)的 `runtime/table-data.js`、`weapon.js` 自 pre4 保留缺失项，详情与筛选共用清单，收录检查增加待补词条。中文表中两处完整的「不息」只关联照片。pre5 按用户指定为简繁中文词条和 `sk_wpn_sword_0028` 暂补「不息」，正式名称优先。同步 CH、EN 语言包和 `version.json`。只读核对 8 条前瞻记录、71 组正式武器组合的已知槽位、文本引用、源码与差异。未运行测试、构建或浏览器，筛选交互待实测。

- **条目打开方式、模块内切换与并发加载（1.5.4-pre3，2026-12-29，`main` 未提交）**　[设置](modules/settings/SKILL.md)的 `App.vue`、`SettingsPage.vue`、`navigation.js`、`runtime/index-app.js`、引导、主题和各语言包将开关换成「页面样式」下的三档选择。桌面、窄屏使用独立新键，初始均为仅跨模块新开。站内条目按已挂载模块判断，保留技能等级与 Buff 来源。修复 `module-controller.js` 选择方法挂错对象及 `module-overview.js` 直达详情后返回概览依赖整页导航的问题，各模块注册本地概览入口。
  - [任务](modules/mission/SKILL.md)的 `mission-story.js` 生成场景链接，`mission.js` 原先只监听按钮，导致浏览器跟随链接刷新。改为本地选择并防止慢响应覆盖新场景。任务、元数据、对白和关卡配置分组并发，共用请求队列与台词索引。`ake-data-loader.js`、`ake-data-worker.js`、`table-data.js`、`section-changes.js` 及相关页面按需并发解析、加载当前表和比较表，优化商店、档案、地区、危机合约和生成器等页面的独立请求。
  - 更新 `version.json`、维护说明和 `apps/web/e2e/` 下的 navigation、mission、data-runtime 用例。仅静态审阅源码、本地数据与 Git 差异，未运行测试、构建或浏览器。跨模块跳转、快速切换、实际耗时和内存峰值待实测，缺少完整任务到脚本索引时仍需读取整个场景的脚本。

- **分类调整与手动预加载（1.5.4-pre2，2026-12-29，`main` 未提交）**　`apps/web/public/plugin/manifest.json` 将[任务](modules/mission/SKILL.md)移到「任务与档案」默认首位，保留自定义顺序与常用偏好，原玩法分类更名「玩法与活动」。更新语言包、`light.css`、模块索引及相关维护说明。首页未发现批量导入其他模块。移除 `runtime/index-app.js` 的独立文本预取，富文本配置延至打开模块时加载，保留首页内容所需请求。
  - [设置](modules/settings/SKILL.md)的 `PrimaryPreload.vue`、`primary-preload.js` 及 `navigation.js` 新增全部可访问站内页面预加载。复用登记表、比较基线、语言映射和 `ake-cache.js`，不下载 Json 目录、Prefab 或图片。`search-data.js`、`search-local.js`、`search-worker.js` 共用资产及搜索索引并等待解析回执。更新 `version.json` 与 `apps/web/e2e/` 下的 data-runtime、mission 和 navigation 用例。仅核对源码、清单和 Git 差异，未运行测试、构建或浏览器，首屏请求与全量加载内存占用待实测。

- **Buff 与 Skill 恢复完整 ID（1.5.4-pre1，2026-12-29，工作区从 `beta` 切换到 `main`，两分支涉及文件基线一致，未提交）**　`efd7c7c6` 引入了 Buff 目录异步改名和 Skill 动作序号。按用户要求在 `apps/web/src/runtime/` 的 `buff.js`、`skill.js`、`combat-overview.js`、`combat-sources.js` 中直接显示完整条目 ID，覆盖目录、详情、同组切换、来源技能与可跳转的关联项。去掉仅为生成标题而读取 BuffData 的逻辑，保留效果与数值说明。更新 `apps/web/public/theme/light.css` 的长 ID 换行、[Buff](modules/buff/SKILL.md)与[Skill](modules/skill/SKILL.md)维护说明和 `version.json`。仅核对源码、历史与 Git 差异，未运行测试、构建或浏览器，换行和跳转待实测。

- **AKEData 1.5.4 发版准备与全站搜索（2026-12-28，`beta` 未提交）**　以 `main` 的 1.5.3（`45f1f913`）为基线，和 `beta` 的 `afac9d9f` 文件一致。将 1.5.3-pre1 的搜索改动归入 1.5.4，更新 `version.json`、`README.md`、CH 与 EN 的 `tip.md`，保留两份「特别说明」。`apps/web/src/about/history.json` 新增正式版节点，配图使用图鉴放大镜 `wiki_magnifying_glass.png`。表名到 Hash 列表的压缩方案仅评估，保留已发布的完整路径索引。
  - 按用户要求移除第三方搜索 API。桌面、流式上传共用 `ake_tool/release.py`，服务器在 `ake_server/storage.py` 提交清单后调用独立的同流程生成器。仅上传 R2 最新版时在内存生成 `public/search/references.json`，文件索引 `searchData` 只记大小和 MD5，不回填历史或标记文本版本。见[生成与维护](akedatabase-development/references/search.md)。
  - 手动比对 R2 latest `1.7.2@12641590-7` 与本地 799 张表，全部大小、MD5 一致。已上传并从 R2 与数据域名回读，14,658,830 字节，MD5 `78b799834527156bcbe9a2561bbe644c`，319 张表、169,999 个 ID、173,823 处引用。根 manifest 未改，资产索引其余数据未变。
  - [全站搜索](modules/search/SKILL.md)的 `search-local.js`、`search-worker.js` 和 `search-data.js` 复用文本映射、引用路径和条目归属，更新缓存清理、翻译与 e2e 用例。只核对源码与 Git 差异并执行上述实际上传和回读，未运行测试、构建、浏览器或部署。新版本自动发布、页面检索、多语言切换及大量命中的响应时间待实测。

- **AKEData 1.5.3 发版准备（2026-12-27，`beta` 未提交）**　以 `main` 的 1.5.2（`2496475c`）为基线，核对至 `b07dfa1a` 及工作区的任务剧情与语音。修改 `apps/web/public/plugin/manifest.json`，将 [任务](modules/mission/SKILL.md) 设为默认可见，优先级从 102 调为 10.5，在「玩法与任务」中排在活动和寻访之前。保留已有固定及自定义顺序，技术标识仍按隐藏开关控制。同步[模块索引](modules/index.md)和[导航说明](modules/misc/SKILL.md)。
  - 更新 `version.json`、`README.md` 和 `apps/web/public/public` 的 CH、EN 两份 `tip.md`。介绍任务、战斗、寻访、首页互动和多语言调整，保留两份「特别说明」。`apps/web/src/about/history.json` 补入寻访卡池详情、战斗分支试算和 1.5.3 任务与战斗开放，配图分别为莱万汀头像、陈千语战技和「谷地重启」首句广播的陈千语通讯头像。
  - 静态核对菜单、搜索、版本记录、配图和 Git 差异。`apps/web/e2e/mission.spec.js` 补充默认可见与搜索归属用例。`navigation.spec.js` 改用现有移动菜单搜索框，覆盖键盘进入任务和桌面、移动分栏首位，替换之前失效的 `#sidebarSearchInput`。未运行测试、构建或浏览器，未提交、推送、打标签或部署。发版提交需包含此前新增的 `apps/web/src/runtime/mission-voice.js`。

- **任务剧情顺序、阅读与语音（1.5.2-pre13，2026-12-27，`beta` 未提交）**　此前目录、跨分 P 接读、并行步骤、实例关联、聊天及逐条定位已在 `0d123d1d` 提交。此次修正 P3「谷地重启」阶段错位。脚本 `2100060023` 只检查激活传送点已完成，旧逻辑将未定位广播一并插在救援对白前。按用户画面把 19:34 至 19:52 的四句定位到 `e1m2_q#12`。三处救援广播按目标所需的场景脚本与同脚本对白交叉定位。专注模式开场与未确认步骤分开显示。修改 `runtime/mission.js`、`mission-actions.js`、`mission-story.js`、`mission-recording.js`、两份剧情 JSON、中英文文案、light 主题、`e2e/mission*.spec.js`、[任务 skill](modules/mission/SKILL.md)和版本。合并战斗分支后版本文件仍留分支标识，按 `57043d6e` 的 pre11 续为 pre12。
  - **逐句语音（pre13）**　`MissionPage.vue`、`runtime/mission-voice.js`、`mission-messages.js`、`mission.js`、`mission-story.js`、`mission-recording.js` 接入角色共用的 `ake-voice-player.js`。剧情、全部任务和分 P 时间轴共用中日英韩切换与 fffdan 音源。详情和时间轴分开停止播放。按用户要求，按钮只取决于本地 `AudioDialog.path` 能否匹配，不按时长过滤，不预查语音站。双版本默认男管理员，切换时同步对应台词、管理员头像及时间轴预览。补充 `search-index.js` 依赖、中英界面、light 主题、`mission.spec.js` 和[任务说明](modules/mission/SKILL.md#任务语音)。
  - **语音数据**　当前普通对白、广播、通讯三表共 20,349 条原名匹配、1,410 条男女双版本。按 94 个分 P 的引用计，含重复出场的 18,408 次台词能匹配，其中 1,277 次有双版本。P3 的四句广播均有原名记录。另支持聊天语音节点的首个资源键，界面音效不冒充台词。
  - **来源限制**　[项目开发规则](akedatabase-development/SKILL.md)及[数据规则](akedatabase-development/references/table-data.md)明确，只有任务模块的剧情阅读顺序允许硬编码对照、与 [B 站录像](https://www.bilibili.com/video/BV1shzFBzESw/) 交叉核对及 URL 跳转。其余解析只用根 `public/` 和同源索引。移除录像昵称和 P65 00:38 无表键的手录正文，该处只留时间与缺失提示。
  - **顺序核对**　从前次保存的 86 个分 P 的菜单画面分析关闭前光标，复看换行、跨菜单和淡出等样本。P75 在 02:02 返回后，02:03.5 重新打开上层菜单。对照 Git 原记录，增加一次折返，保留原有时间和引用。94 个分 P、251 段、3,712 个连续片段、24,715 个时间点。其中 1,166 次普通多选焦点均有匹配的选项表键，436 次焦点在非首项。焦点不等于实际选择。另有 15 次未标，短暂和被遮挡字幕待复核。
  - **证据边界**　250 段有定位，含 10 段共用和 1 段推定。P13 办公室接取先后及 `e9m7` 独立画面未确认。P14 复核两段副本和两段专注模式，保留场景阅读区间。P65 的 00:38 找到音频条目，缺对白文本。P87 将 09:59 阅读文件与 10:08 推定取件分开。
  - **验证范围**　前序授权下曾核对 591 个任务、5,314 步和 4,472 条前置，浏览器对照到 24,706 条的早期快照。更早的构建和 3 项任务回归通过，全站 16 项中 15 项通过，`navigation.spec.js` 仍引用旧的 `#sidebarSearchInput`。阶段修复审阅源码、现有画面、本地数据和 Git 差异。语音按本地表和剧情引用核对，用户明确只依本地记录前曾查看首句广播的 fffdan 响应头，未试听。新增回归用例未执行，未运行 Node、构建或浏览器，未发布。

- **战斗目录与干员直达（1.5.2-combact-pre3，2026-12-27，`combact` 未提交）**　上一轮 `pre2` 已单独提交为 `efd7c7c6`。[战斗目录](modules/combact/SKILL.md)通过 `CombactDirectory.vue`、`runtime/combact.js` 和 CatalogList 按对象分组，干员按星级降序、同星级按原序排列，竖线取 CharacterTable 或 CharGrowthTable 的稀有度。怪物仅预留标题，搜索时隐藏空组。联动示例仍按原序。`runtime/character.js` 在技能标题栏的全等级开关左侧加「查看战斗机制」，与全站搜索、目录共用 `combat-entries.js` 的收录判断，沿用原 Skill 可见性规则。同步 `combat-sources.js`、搜索索引、中英文文案、主题、[干员](modules/character/SKILL.md)及[导航说明](modules/misc/SKILL.md)和版本。
  - `plugin/manifest.json` 将战斗排在「战斗与挑战」首位，危机合约后依次为 Skill、Buff，不改常用设置。静态核对清单升序、本地角色和成长表、路由及 Git 差异。未跑测试、构建或浏览器，窄栏、手机抽屉及跨页选中效果待实测。

- **战斗玩法速览、技能与状态解析（1.5.2-combact-pre2，2026-12-27，`combact` 本地提交）**　先将 `beta` 的 `1.5.2-pre10`（`0d123d1d`）合入 `combact`（`fc2be5c9`），再迁入 E 盘独立副本基于 `89bea3bd` 的 `1.4.5-combact-pre2` 改动。保留新网站基线和战斗分支的 pre2 标识。为解决动作分散、触发条件难读和跨状态传参丢失的问题，按真实表关联和启用的动作还原连携条件、教学、技能配合、主控收益、养成变化与可调试算。详见[战斗](modules/combact/SKILL.md)、[Skill](modules/skill/SKILL.md)、[Buff](modules/buff/SKILL.md)。主要改动在 `apps/web/src/Combact*.vue`、SkillPage 和 BuffPage、`runtime/combact*.js`、`combat-*.js`、`skill*.js`、`buff*.js`、搜索依赖、公共主题、中英文文案和 `apps/web/tests/combat.test.mjs`。12 级陈千语普攻面板 317%、逐击 318%，两者并列。小刻战技 0 至 3 层全中为 300% 至 600%，潜能 3 满层为 660%。赛希战技意志 400 时单次治疗 628。
  - 以下结果来自迁移前的独立副本。56 项合成测试、10 项原有浏览器测试、构建及中英文键核对通过。两个语言各检查 37 条干员记录、148 组技能的全部 1,776 个等级组合和 2,448 次试算，改写 7,816 个标识后的对照及去文案检查通过。实测三主题、窄屏、切级、重试、节点跳转、来源重放和离线导入。12 级仍有 63 组含局部静态未知项，8 条天赋说明缺参数，未实测游戏内最终伤害。离线预览及复验材料仅在副本的 `analysis/交付`，不随网站构建发布。
  - 合并时将战斗入口接入「战斗与挑战」分类，保留 Skill、Buff 的目录链接和来源参数，全局搜索同时支持 TextTable 与 CharBattleTagTable 的行级文本。副本 46 个文件与交付补丁逐个核对，合并后只审阅本地数据和 Git 差异，未复跑测试、构建或浏览器，未发布。仍缺完整实战伤害与循环模拟、最优连招和配队推导，缺失引用及未知分支保留诊断。

- **寻访卡池标题（1.5.2-pre9，2026-12-27，`beta` 未提交）**　apps/web/public/public 下 CH、EN 的 i18n.json 将寻访详情和全部记录共用的标题简化为「卡池内容」和「Pool contents」，保留数量。同步 version.json，静态核对三个引用位置，未运行测试、构建或浏览器。

- **寻访头像和赠礼节点（1.5.2-pre8，2026-12-27，`beta` 未提交）**　apps/web/src/GachaCalendar.vue、GachaRewards.vue 与 runtime/gacha-periods.js 统一圆头像、按次数排列赠礼图标，区分特许、特殊、重构及武库申领。同步 runtime/search-data.js、search-index.js、table-data.js、light.css、中英文 i18n、[寻访说明](modules/gacha/SKILL.md) 和 version.json。按本地 21 角色池和 25 武库池、TextTable、用户提供的三份公告及图标文件静态核对。重构保留 90 次加急招募，每 240 次给信物。武库每次 10 件，保底为 4 和 8 次申领，首个周期赠礼的确切申领次数未确认。已审阅差异，未跑测试、构建或浏览器，窄屏换行待实测。

- **寻访当前及选中卡池详情（1.5.2-pre6，2026-12-25，`beta` 未提交）**　当前开放区跟随点击选择的卡池显示角色池内容、关联武库池内容及各自赠礼，未选择时显示所有当前开放池。角色和武器通过 `AKEUI.materialItem` 方形物品样式按星级着色。补充 `hardGuarantee` 与 `testimonialPullCount → testimonialRewardItemId`，展示 120 抽硬保底与 60 抽下一期寻访凭证。涉及 GachaCalendar.vue、runtime/gacha-periods.js、寻访模块说明、CH/EN i18n、light.css 与 version.json。按本地表静态核对字段和关联，未运行测试、构建或浏览器。

- **寻访保底与赠礼显示（1.5.2-pre5，2026-12-25，`beta` 未提交）**　按角色/武库池主表与各自 PoolType 表的类型键解析 `bonusRewardIdEveryPull`、`intervalAutoRewardIds`、一次性及累计奖励和免费十连抽数节点；RewardTable 奖励包关联 ItemTable 名称和数量。比如特许角色池类型的免费十连节点为 30 抽，武库池周期奖励配置为从 20 抽起每 80 抽。扩展寻访完整记录用表，卡池详情加入「保底与赠礼」折叠项，中英文文案与维护说明已更新。静态核对所有当前奖励 ID 均能匹配 RewardTable，未运行测试、构建或浏览器。

- **寻访卡池内容字段冲突修正（1.5.2-pre4，2026-12-25，`beta` 未提交）**　修复卡池内容写入 `lineup` 后被 `prepareCalendar` 的当期干员列表覆盖，角色池只剩 UP 干员且星级参数为空的问题。apps/web/src/runtime/gacha-periods.js 改存 `poolItems`，GachaCalendar.vue 用该字段展示并搜索完整名单。根据用户截图定位；静态检查调用字段和差异，未运行测试、构建或浏览器。

- **寻访卡池内容展示（1.5.2-pre3，2026-12-25，`beta` 未提交）**　静态核对当前 `public/TableCfg` 快照的 GachaCharPoolTable / GachaCharPoolContentTable 共 21 对、GachaWeaponPoolTable / GachaWeaponPoolContentTable 共 25 对；内容分别为 444 名单项和 950 武器项，目标均能关联到角色或物品名称。寻访模块现可展开查看全池名单与星级，按主表 UP 数组标识 UP，条目链接角色／武器详情；干员和物品搜索可定位包含该条目的池。涉及 apps/web/src/runtime/gacha-periods.js、search-data.js、search-index.js、GachaCalendar.vue、CH/EN i18n、[寻访说明](modules/gacha/SKILL.md) 与 version.json。只做静态表关联和差异审阅，未运行测试、构建或浏览器，界面效果待实测。

- **首页小人开关与设置多语言（1.5.2-pre2，2026-12-25，`beta` 未提交）**　基于 `f54adcd0`，更新根 version.json 与[全局设置维护说明](modules/settings/SKILL.md)。以下路径相对 apps/web。
  - src 下的 App.vue、pages/SettingsPage.vue、navigation.js、Home.vue 和 runtime/index-app.js 共用「显示首页小人」偏好 `akedata-showHomeMascot`，默认及重置后开启。关闭时桌面互动小人和移动端静态图都隐藏，字标仍可操作。
  - public/public 下 14 份 i18n.json 对齐 93 个设置相关键。public/plugin/manifest.json 共 49 个可翻译标题，另两个入口保留 AKEBluePrint 和 Baker。设置、侧栏和搜索复用模块译名。移除旧演示介绍和废弃键，修正下拉框读屏标签、数据源地址校验及 src/runtime/ake-data-source.js 的清单错误提示。public/theme/light.css 处理长按钮、版本号、模块名、属性和窄屏表单换行。
  - 以简中 maps.json 为基准，补齐其余 13 份的 108 个属性及技术枚举。按游戏 `1.7.2@12641590-7` 的 AttributeShowConfigTable 和各语言文本表核对术语，区分同名的承伤系数、抗性与减免。编号 110 仅见于属性元数据，未找到显示名或敌人模板引用，暂未加入。src/runtime/ake-cache.js 在开发环境刷新时重新读取映射，发布环境仍按网站版本缓存。
  - 怪物属性首次展开才创建选项。前两轮用内置浏览器在桌面 1440 px 和手机 320、360、390 px 分组核对 14 种语言，实测固定和取消固定、切换语言后保留属性、收起重开、重置与长文案显示。权限受限的模块标题仅静态核对，侧栏分类等其他文案未纳入。
  - 收尾统一等级和属性的重置逻辑，避免加载未完成或失败时重置后恢复旧选择。设置模板的默认文字与简中语言包对齐。已静态核对调用、旧文本、键名、占位符、属性编号和 Git 差异。本次收尾未重跑浏览器或整站构建，加载中重置的时序仍待实测。

- **首页洁尔佩塔表情、悬浮跟随与打盹（1.5.2-pre1，2026-12-25，`beta` 未提交）**　基于 `7d80f8a2`，更新根 version.json。以下路径相对 apps/web/src。
  - HomeGilberta.vue 与 gilberta/motion.js、sprite.js 共用 7 种表情。日常为常态微笑、好奇小嘴、惊讶张嘴和自然闭眼。首次点按为单眼笑，之后与开心大笑、星星眼、抖耳轮换，每轮不重复，跨轮避免连着触发同一动作。抖耳沿用常态脸。取消弧线单眼眨眼和点按连续眨眼，保留自然眨眼及眼皮过渡。gilberta/expressions.png 只保留单眼笑的眼形和 3 种嘴型，眼形和嘴型间留 4 px 防止歪头时串色。大笑和星星眼仍按需加载活动原帧。
  - gilberta/ride.js、motion.js、flight.js 让坐杖时的视线跟随鼠标，指针在身后停留时转身。按拖动速度和惯性调整身体、头发、尾巴与腿。gilberta/rest.js 共用探头和悬浮的打盹逻辑，静置 12 秒开始点头，约 16 秒后降到每秒 6 帧。靠近可唤醒，直接拖起熟睡的小人只张嘴一次。移动端和减少动态效果时仍使用静态图。
  - 清理首次拖动时重复的布局测量、重绘请求和探头打盹时无效的视线计算。核对 15 张 PNG 和字标、小人相关样式均有调用。本地 Vue 编译与 Canvas 模拟覆盖三轮点按、靠近、自然眨眼、两种姿态的睡醒、拖动、滚动后校准和归位。清理前后 1,271 帧的画布像素校验值与位置一致。未运行整站构建或浏览器实测，实际设备帧率待确认。

- **AKEData 1.5.2 发版准备与关于页开发时间轴（2026-12-24，`beta` 未提交）**　以 `main` 的 1.5.1 为基线，核对首页字标与洁尔佩塔互动提交 `7a8cd9f0`、`3e34df93` 和工作区的开发时间轴，更新根 version.json、README.md 及 apps/web/public/public 下 CH、EN 的 tip.md。两份特别说明保留原文。
  - [关于](modules/about/SKILL.md) 在数据调用前接入 `apps/web/src/about/DevelopmentTimeline.vue`，配套 AboutPage.vue、CH/EN 的 i18n.json、light.css。居中横轴，上下交错卡片，默认定位最新。TimelineGuide.vue 复用首页洁尔佩塔分层 PNG，固定在右端，前进朝右、回看朝左。卡片从向导身后展开，支持反向收回及减少动态效果。主轴与月份栏复用 `bindTimelinePan`，每年首个开发月显示年份，单行最多可见十格，可横滚。点击平滑跳转并保持目标高亮。
  - 同目录 history.json 共 148 个双语节点，history.js 按日期稳定排序。用户指定本轮预发布记录留空配图，保留字标互动和拖动悬浮两次进展，pre3 至 pre6 的时间轴迭代合并到 1.5.2 正式版，配图 `gilberta-stars` 使用首页 stars-1.png。已移除生成的 SVG 插图和主侧栏导航图标，7 张活动横图使用 `banner` 右对齐裁切。
  - [发版规则](akedatabase-development/references/versions.md#正式版开发时间轴)、开发 skill 索引和关于页说明已同步。仅在正式发版时更新 history.json，按里程碑择要补录零个或多个预发布节点。优先选用对应新增或修改模块中的条目素材，拿不准时必须询问用户。
  - 已静态核对源码、素材路径、模块注册清单与 Git 差异。未运行构建、测试或浏览器，四主题、触屏、跨年滚动和跳转动画待实测。未提交、推送或部署。

- **首页品牌字标与洁尔佩塔互动（1.5.1-pre2，2026-12-23，`beta` 未提交）**　基于 `7a8cd9f0`，同步根目录 version.json。以下路径相对 apps/web。
  - 1.5.1-pre1 已提交为 `7a8cd9f0`。src/HomeWordmark.vue 复用 BrandArtwork 的亮暗主题 SVG，与侧栏字标一致。桌面七个字形可拖抛、碰撞和归位。src/HomeGilberta.vue 使用活动 v1d7_belt 原画，从 Data 后探头，支持视线跟随、眨眼、抖耳、点按表情和悬停躲藏。CH、EN 首次加入小人互动文案。已清理 src/Home.vue 页脚的字面翻译键。
  - 小人按钮的无障碍名称使用 `dashboard.mascotAction`。保留 CH、EN 原文，按 v1d7_belt 活动分享文案中的角色译名，在 public/public 下 BR、DE、FR、ID、IT、JP、KR、MX、RU、TC、TH、VN 的 i18n.json 仅补此键。已逐份解析 14 个语言包并核对该键均有本地文案，首页其他文案与回退逻辑未改。
  - 本轮在 src/HomeWordmark.vue、src/HomeGilberta.vue 和 public/theme/light.css 接入拖动与悬浮。视口至少 1101 px、有精细指针且未开启减少动态效果时才加载互动组件，触摸不触发拖动。其余情况及贴图解码或像素读取失败时使用 idle.png。两组点按表情各三帧，按需加载。`showMascot` 默认开启，未接入设置。
  - src/gilberta/ 下 ride.js 管理拖离、松手惯性、镜像转向和归位。拖回字标、点按悬浮小人或可见状态下闲置 45 秒可归位。landing.js 负责落点避让，阅读重叠的卡片或列表行时小人淡出。motion.js、sprite.js 和 flight.js 用七张切片衔接探头与坐杖，保留耳根与发结连接，双腿共用同向靴子。整身镜像会翻转左右装饰。trail.js 按杖尾的屏幕位移和时间差调整尾焰长度、弯曲与火星，转向时重置采样。
  - 针对头部整片写回和双腿重复采样，按区域更新耳尖、马尾及视线，缓存靴子并复用渐变。探头待机、悬浮和拖动的目标分别为每秒 15、30、60 帧。探头离开视口或字母飞动时暂停，悬浮时独立运行，页面隐藏时均暂停。
  - 已核对 14 张素材引用、样式及 Git 差异。本地 Vue 编译与 Node 组件模拟覆盖拖动、转向、尾焰、避让、归位、静态回退、后台暂停和卸载清理。对比第三阶段优化前，60 Hz 模拟下上述三种状态每帧写回的像素量分别减少约 70%、74%、73%。内置浏览器不可用，真实设备帧率、视觉效果及点击区域待复测，未运行整站构建。

- **AKEData 1.5.1 发版准备（2026-12-23，`beta` 未提交）**　以 `main` 的 1.5.0 为基线，核对至 `dff0dc99` 及工作区的牌局、活动时间轴、寻访滚动与赞助名单改动。移除 apps/web/public/plugin/manifest.json 中 cardgame 的 hidden 标记，使「玩法与任务」及全站搜索默认可见，保留原有隐藏字段开关。更新 version.json、README.md、apps/web/public/public 下 CH 和 EN 的 tip.md 及[牌局说明](modules/cardgame/SKILL.md)，保留两种语言的特别说明。静态核对导航、搜索、公告及 Git 差异，未运行构建、测试或浏览器，未提交、推送或部署。

- **牌局实机牌面（1.5.0-pre9，2026-12-23，`beta` 未提交）**　对照 BV1JNU2zKESE 的封面、视频预览帧与本地游戏教学图，修正牌面与花色、牌型示例将花色当作底色的问题。apps/web/src/runtime/cardgame.js 和 apps/web/public/theme/light.css 共用白底、左上点数与花色、右下图案。大小王使用 public 中 HUD 162、163 原图转正裁切，J、Q、K 的兔子按教学图近似补绘。图鉴分组平铺，示例组内叠牌。同步[牌局说明](modules/cardgame/SKILL.md)与 version.json。静态核对本地素材、配置表、主题和 Git 差异，未运行浏览器、测试或构建，窄屏换行、混色和裁切效果待实测。

- **活动时间轴图片跟随可见右缘（1.5.0-pre8，2026-12-23，`beta` 未提交）**　基于 `dff0dc99`，修复长活动的 tabImg 固定在区间末端、横向浏览时移出视野的问题。apps/web/public/theme/light.css 将标题和图片放在同一网格单元内，分别左右吸附，保留活动条边界与标题层级。同步[活动说明](modules/activity/SKILL.md)及 version.json。静态核对 DOM、主题样式和 Git 差异，未运行浏览器、测试或构建，桌面与窄屏滚动效果待实测。

- **牌局总览、目录及子页（1.5.0-pre7，2026-12-22，`beta` 未提交）**　总览按玩法分配入口，侧栏和移动目录分组，保留游戏原图与原深链。所有图片静态展示，移除放大按钮和相关样式。补齐遗物图鉴全量平铺与筛选、结算矩阵、分组牌型、分页教学和表情页签，调整其余资料页与返回入口。遗物平铺显示完整效果，移除查看详情入口。桌面和移动目录移除单件遗物、附术分组，搜索和计数以页面为单位，保留单件深链。牌面与花色在四组常规牌后单独补齐小王、大王，共 54 张。apps/web/src 下 pages/CardgamePage.vue、CardgameDirectory.vue、CardgamePanels.vue、runtime/cardgame.js 和 runtime/ake-catalog.js，apps/web/public 下 theme/light.css、CH 与 EN i18n.json、[模块说明](modules/cardgame/SKILL.md) 与 version.json 已调整。静态核对组件、数据与 Git 差异，未运行浏览器、测试或构建。各主题、移动抽屉、窄屏切页与缺图待实测。

- **活动全历史时间轴（1.5.0-pre4，2026-12-22，`beta` 未提交）**　取消近期窗口和 12 条回看限制，按当前版本活动清单从开服日连续展示，保留预告和永久活动分组。针对滚动时行高突变，改为跨越活动边界时才更新，按寻访节奏渐变行高与透明度。共用滚轮改按帧间隔平滑衔接，反向取消余量。静态核对本地 ActivityTable.timeId → TimeRangeTable 首时段，116 条限时、17 条永久，其中 13 条配置起点早于开服日。apps/web/src/runtime 下 activity-timeline.js、activity.js、gacha-scroll.js 与新增 timeline-pan.js、src/GachaCalendar.vue、public/theme/light.css、中英文语言包、[活动](modules/activity/SKILL.md)与[寻访](modules/gacha/SKILL.md)说明及 version.json 已调整。已审阅源码和 Git 差异，未运行测试、构建或浏览器。桌面及窄屏的拖动、回到今天、折叠和寻访交互待实测。

- **AKEData 1.5.0 发版准备（2026-12-21，`beta` 未提交）**　以 `main` 的 1.4.8-1 为基线，核对至 `111f74c1` 的首页、寻访、牌局、条目对比和浏览交互。更新根 README.md、version.json 和 apps/web/public/public 下 CH、EN 的 tip.md，在已有中文草稿中补充字标互动及列表滚动，补齐英文公告。用户更新中文「特别说明」后，同步英文版的 1.5 首页改版介绍和反馈问卷，并移除该段的旧版站链接。已静态核对源码、语言项、中英文公告及 Git 差异，未运行构建、测试或浏览器，未提交、推送或部署。

- **首页互动艺术字与数据状态浮层（1.4.8-1-pre42，2026-12-21，`beta` 未提交）**　基于 `2a68127c`，同步根目录 version.json。以下路径相对 apps/web。
  - src/Home.vue 恢复 AKEData 艺术字，右侧分两行显示数据库名和数据状态。移动端公告改用图标按钮，图标在 src/runtime/ake-icon-paths.js。public/public 下 14 个语言包新增 `app.databaseTitle`，简中、繁中、日、韩使用本地译名，其余 10 个沿用英文，标题的无障碍名称保留完整 `app.title`。
  - 新增 src/HomeWordmark.vue，配合 public/theme/light.css 固定七个字母的占位，飞出的字形不拦截页面点击。视口宽度至少 1101 px、有精细指针且未启用减少动态效果时支持悬停抬升、拖抛、碰撞和尾焰，触摸操作不触发拖动。
  - 字母停稳 450 ms 后自动飞回，双击艺术字、按 Esc 或聚焦首页搜索可提前召回。普通点击和局部列表滚动不再打断动画。主内容滚动、窗口失焦或字标及视口尺寸变化时直接复位，避免沿用旧坐标。
  - src/HomeDataStatus.vue 接入 AKEUI 浮层的公共淡入淡出，保留原定位与点击固定。light.css 保留触屏关闭规则，避免模拟悬停导致二次点按无法收起。前期用内置浏览器查看桌面和手机宽度下的首页并在桌面拖动字母。后续归位逻辑和浮层过渡仅静态核对，尚未复测，未运行构建或自动化测试。

- **首页组件、筛选过渡与列表滚动（1.4.8-1-pre41，2026-12-21，`beta` 未提交）**　基于 `bcf5dac7`，同步根目录 version.json。以下路径相对 apps/web。
  - src/Home.vue、HomeActivities.vue 复用 AKEUI 卡片、筛选、徽章、状态提示和按钮。活动列表显示滚动位置，倒计时与日期交替淡入。最近更新按分类切换触发公共淡入，展开更多和重复选中不重播。public/theme/light.css 统一筛选文字颜色和字重的 160 ms 过渡，保留减少动态效果设置和各模块配色。侧栏父分类去掉左侧色带，子项保留选中标记。
  - src/runtime/archive.js 在数据加载时创建筛选项，切换类型或地区时保留按钮节点和焦点，避免重建打断过渡。短列表直接限制滚动会拦住整页滚轮。首页和侧栏复用已有溢出判断，src/runtime/ake-ui.js 为 `ake-ui-scroll-y` 列表按实际溢出切换纵向滚动限制。接入点包括 src/runtime 下的 activity-timeline.js、ake-enemy-renderer.js、misc-guide-image-generator.js 和 src/pages 下的 AssetPage.vue、GuideImageGeneratorPage.vue。
  - 移除已停用的 src/HomeWordmark.vue、旧绘图代码和 light、dark、yellow 三份主题中的废弃样式。public/public 下 14 个语言包同步删除旧首页图片说明、侧栏空提示和 17 个档案旧键，逐项核对其余文案未变。保留侧栏品牌字标及新手引导。
  - 内置浏览器在 1440、390、360、320 px 实测首页、活动、Baker、资产、档案库筛选，核对过渡、布局及档案组合筛选。复测首页、侧栏和时间轴的滚动边界、资产条件增删及副本短属性卡的页面滚动。手机使用模拟宽度，受限攻略图工具未能实测。最后清理仅做静态核对，未运行构建或自动化测试。

- **Baker 表情直接读取原图（1.4.8-1-pre40，2026-12-21，`beta` 未提交）**　apps/web/src/runtime/baker.js 将消息反应和对话选项的 `sns_emoji_*` 改为从 `sns/emoji` 读取同名 PNG，移除旧贴纸分包序号映射及回退请求。三个显式引用 `sns_sticker_*` 的测试选项沿用贴纸路径。同步 [Baker 维护说明](modules/baker/SKILL.md)、[数据契约](akedatabase-development/references/data-contracts.md)和 version.json。已静态核对本地表中 35 个选项表情资源名、4 个反应表情资源名及对应文件。浏览器显示与线上资源待验证。

- **强制刷新后的正常缓存（1.4.8-1-pre39，2026-12-21，`beta` 未提交）**　原网页刷新时间戳会传给全局请求和 Service Worker，导致后续浏览持续绕过缓存。apps/web/src/runtime/ake-cache.js 沿用本站缓存清理和代次隔离，改为在当前历史条目设置一次性标记并重载。src/main.js 消费标记，仅给 version.json、runtime/ake-data-source.js 的数据源根清单和 runtime/ake-asset-index.js 的资产索引传刷新时间戳，兼容旧入口的 t 参数。apps/web/index.html、vite.config.js、runtime/index-app.js、i18n.js、search-data.js 和 public/ake-sw.js 移除全局刷新状态，普通请求保留原有版本路径、版本号、缓存和合并策略。App.vue 和 CH、EN 的 i18n.json 更新按钮说明。同步[全局设置](modules/settings/SKILL.md)、[总览](overview.md)与 version.json。已静态核对请求参数、缓存读写、刷新标记、Service Worker 和 Git 差异。未运行测试、构建或浏览器，清理期间在途请求、实际缓存命中、跨标签页和旧 Service Worker 更新待实测。

- **配置文件改动选项随版本比较显隐（1.4.8-1-pre38，2026-12-21，`beta` 未提交）**　原先单独开启隐藏模块就会显示配置比较选项。apps/web/src/runtime/index-app.js 的 updateConfigurationChangesVisibility 统一读取版本比较和隐藏模块两个开关，仅两者同时开启时显示，隐藏时保留原偏好。同步[全局设置](modules/settings/SKILL.md)和 version.json。已静态核对弹窗打开、两处隐藏模块入口、版本比较切换、重置与保存路径及 Git 差异。未运行测试、构建或浏览器，实际显隐待验证。

- **新旧亮色配色统一（1.4.8-1-pre37，2026-12-21，`beta` 未提交）**　首页原先单独设置红橙色，进入模块后变为灰蓝色。apps/web/public/theme/light.css 让首页与模块共享亮色变量。新版 `light` 是默认值，导航、目录、筛选、卡片、表格、章节和控件采用暖灰与红橙，保留稀有度、状态和版本差异标记。旧版 `classic` 沿用原模块灰蓝色，首页随之切换。yellow.css 显式保留护眼首页原配色，暗色沿用 dark.css。apps/web/index.html 和 src/runtime/index-app.js 同步首屏与切换时的主题标记。src/themes.js、App.vue、Home.vue、pages/SettingsPage.vue 统一选项，补齐 CH、EN 的 i18n.json。同步[全局设置](modules/settings/SKILL.md)、[页面风格](akedatabase-ui-style/SKILL.md)、[总览](overview.md)与 version.json。已静态核对主题加载、偏好读写、干员和物品目录、共享组件及 Git 差异。未运行测试、构建、浏览器或截图。四种主题的切换与刷新、桌面与窄屏的筛选、选中和焦点效果待实测。

- **牌局总览与图鉴（1.4.8-1-pre36，2026-12-19，`beta` 未提交）**　原目录以文字表格为主，遗物和牌型不便对照，窄屏改牌表和原尺寸大图需要横向滚动。apps/web/src/runtime/cardgame.js 沿用 AKECatalog、原深链与搜索归属，新增总览和遗物图鉴。总览展示活动时段、玩法封面、标题图标和人数，按完整玩法键关联教学，快速入口按表计数。遗物与附术补图文详情，改牌卡保留商品和附术关联，商店按有内容的商品分节，其余商品合并计数，开启隐藏信息时可展开查看明细。补充初始生命值、牌面和牌型示例，紧凑展示效果与房间 NPC，省略空签名，表情按页签排列。apps/web/public/theme/light.css 在牌局作用域内调整网格、图标放大和牌面边框，dark.css 覆盖底板变量，护眼沿用现有主题变量。同步 CH、EN 的 i18n.json、[牌局维护说明](modules/cardgame/SKILL.md) 和 version.json。已在隔离容器内用 Vite 本地预览和 Playwright 逐页渲染验收：浅色、深色、护眼三套主题，1440、390、360 px 三种宽度，隐藏信息开关开与关，CH 与 EN，各条目无脚本报错、缺图和横向溢出。另测键盘焦点，点图放大（390 px 下 1024 px 牌包图随容器缩小），点数图、遗物小图和玩法封面返回 404 时的回退。未运行构建、lint 和自动化测试。全站搜索跳转和真机触屏待测。

- **关于页与 README 新增数据合作项目（1.4.8-1-pre35，2026-12-18，`beta` 未提交）**　pre34 在[关于页](../apps/web/src/pages/AboutPage.vue)和[根 README](../README.md)的 Perlica Bot 后添加 Priestess QQbot 的 GitHub 链接与用户提供的简介，CH、EN 的 i18n.json 补齐关于页介绍。pre35 将关于页卡片的中文名「普瑞赛斯机器人」移至同一链接第二行并去掉括号，更新 version.json。已核对链接、文案、语言键和 Git 差异，页面渲染待验证。

- **两级菜单右侧分隔线单击收起（1.4.8-1-pre33，2026-12-18，`beta` 未提交）**　按用户更正移除 pre32 左沿按钮及样式。apps/web/src/runtime/sidebar-resize.js 在桌面主菜单和页面目录原有右侧分隔线上区分单击、拖动和双击。单击在最小宽度和收起前宽度之间切换，按栏保存，切页和刷新后可恢复。主菜单宽度变化时目录重新计算可用空间。CH、EN 的 i18n.json 补齐分隔线提示，见[导航维护](modules/misc/SKILL.md)。更新 version.json。已静态核对事件、宽度存取、重置、卸载和 Git 差异，未运行测试、构建或浏览器。单击与双击时序、拖动和窄屏切换待实测。

- **数据库首页（1.4.8-1-pre31，2026-12-18，`beta` 未提交）**　首页标题复用 app.title「AKEData · 终末地数据库」，手机窄屏标题独占一行。保留 E0 主布局和 E3 橙色高亮，apps/web/src/Home.vue、App.vue、ModuleSearch.vue、公共主题与中英文界面改用站内背景和侧栏样式。侧栏取消滚轮切换，App.vue 将 AKEData 标志固定在桌面侧栏顶部，公告、设置、导出固定在底部，中间的导航和模块共用一个滚动容器，runtime/sidebar-resize.js 调整窄栏内边距。全站搜索按钮与 Ctrl / Cmd + K 在首页聚焦搜索框，其他页面直达搜索模块。ModuleMenu.vue、navigation.js 与 runtime/index-app.js 统一首页和子页的「常用」、编辑入口、资料库与底部公告、设置、导出。首页去掉顶栏、四个快捷入口和时间轴。HomeActivities.vue 分开加载[当前寻访](modules/gacha/SKILL.md)和[活动日程](modules/activity/SKILL.md)。runtime/gacha-periods.js 只载入干员池时段所需表，复用 runtime/gacha-calendar.js 的时间范围，展示在开干员池、UP 和剩余时间，首页省略推定说明。寻访、进行中限时活动和预告均展示全部条目，按开启时间排序。HomeActivities.vue 以前三项实际高度限定各栏视口，超过 3 项时支持滚轮、触屏和键盘独立滚动，light.css 隐藏原生滚动条。两组数字及刷新时机按全部活动计算，标题和数字进入活动模块，卡片直达详情。HomeActivities.vue 默认显示距预告开始、活动或卡池结束的时长，悬停或键盘聚焦时用 formatCnRangeParts 在原位置换成北京时间的起止日期和时间。删除原生 title 提示，light.css 让两种文字共用网格单元，避免悬停撑高卡片。活动模块保留 runtime/activity-timeline.js 的时间轴。HomeDataStatus.vue 在 Latest 下每分钟读取 [精简接口](../tools/ake-server-tool/OPERATIONS.md)，展示状态、同步时间与倒计时。固定版本只显示版本号和更新时间。版本或发布时间变化时通过 runtime/ake-data-source.js 回查清单后统一重载。原接口含传输细节且无跨域响应头，tools/ake-server-tool/ake_server 的 status.py 和 worker.py 增加仅三字段的 GET /api/summary 并已部署。线上备份在 /opt/ake-tablecfg/backups/home-summary-20261218-HFBJez/app，公网回读 200、healthy、版本号和发布时间正确，仅新接口允许跨域，自动监听持续运行。runtime/home-data.js 只比较干员、武器、装备和活动，当前本地 CharGrowthTable 与 CharacterTable 的 38 个键一致。首页与全局设置优先上个大版本末次更新，保留手动基准。更新行直达详情，装备定位到套装中的单件。移除预览，最近更新右侧显示域名、联系方式、项目和关于页入口，窄屏置于浏览记录之后。light.css 的继续浏览时间列宽度跟随列表宽度，避免时间长度改变模块列起点。runtime/index-app.js 在 1000 px 分界切换[新标签页偏好](modules/settings/SKILL.md)，移动端默认页内打开，桌面沿用原偏好。手机首页加大搜索和常用操作的点按区域，数据状态支持点按，公告关闭回焦手机入口。紧凑活动列表和左侧寻访头像保留倒计时，版本和英文按钮允许换行。移除 homeUpdateCountdown 容器的静态翻译键，避免语言观察器将动态更新说明覆盖为加载中。见[版本变更](modules/version-changes/SKILL.md)、[活动](modules/activity/SKILL.md)和[导航维护](modules/misc/SKILL.md)。已核对本地表结构、源码及 Git 差异，未运行测试、构建、浏览器或截图。前端未部署。服务异常、停用与解析状态未在生产环境模拟，倒计时、跨版本刷新、寻访及活动切换、活动总数与标题跳转、三栏独立滚动、悬停日期切换、详情跳转、侧栏滚动、手机布局与触控、横竖屏偏好和浏览记录对齐待实测。

- **条目新标签页（1.4.8-1-pre27，2026-12-18，`beta` 未提交）**　apps/web/src/runtime/index-app.js 在 initTheme 写入主题前保留旧版桌面默认值，首次访问与恢复默认均关闭，已有两端偏好优先。见[全局设置](modules/settings/SKILL.md)。ModuleOverview、ItemDirectory、CatalogList、runtime/ake-ui.js、ake-catalog.js 和各目录调用方改用[原生链接](modules/misc/SKILL.md)，同步档案、活动时间轴、技能与 Buff 树、缘缘庄、百趣演武、生成器、GachaCalendar、TechTreePage、ItemPage 及其运行时与 public/theme/light.css。仅普通左键进入原选择或新开流程，保留目录定位和画布拖动。已核对源码、路由和 Git 差异。未运行测试、构建或浏览器，老用户迁移、原生右键与中键、拖动及窄屏切换待实测。

- **版本变更（1.4.8-1-pre22，2026-12-18，`beta` 未提交）**　用户只需原页面对比。移除 apps/web/src/pages/VersionChangesPage.vue、public/plugin/manifest.json 的独立模块、Home.vue 入口、search-index.js 登记和 search-data.js 特例，清理 light.css、中英文文案及 runtime/table-data.js、section-changes.js、version-changes.js 中的全站汇总逻辑。保留 ake-data-source.js 的 reportComparison 供首页及吸顶栏使用，sectionModules 仍用于常用模块预加载。已核对源码引用和 Git 差异，未运行构建、测试或浏览器，页面交互待实测。此前 1.4.7-pre1 至 pre6 的[十九个模块的比较](modules/version-changes/SKILL.md)按可定位内容分类，详情用字素对照与吸顶栏。pre6 将 isStoryWeapon、sortId2 等配置差异限定在隐藏功能和默认关闭的「显示配置文件改动」同时开启时，设置入口在基准版本上方。敌人新增变种按 ID 整卡标记。App.vue、index-app.js 和 ake-data-source.js 共用基准选择，固定版本与 Latest 都只能向更早的热更新比较。pre5 在 apps/web/src/runtime 的 section-changes.js、play-views.js、ake-catalog.js 和九个页面适配器接入工业设施、科技树、淤积点、战争回响、Baker、帝江号、地区建设及每周和通行证任务，补齐 search-index.js 及预载边界。公共主题按物品页给全宽详情补足版本栏留白，干员导航避让吸顶栏。pre6 修复工业设施目录沿用旧排序、奖章分类单标签覆盖和多栏错序。version-changes.js、table-data.js 与 section-changes.js 分开记录新增和修改，目录按新增优先排序，混合条目显示双标签。商店、档案及资产目录沿用各自数据源。light.css 按说明列宽度排布地区设施更新，CH/EN 补通行证 operationType。共享场景与脚本尚无历史数据。仅核对本地表样本、用户截图、源码和 Git 差异，未运行构建、测试或浏览器，真实热更新配对、双标签和窄列布局待实测。

- **独立寻访模块与 C2 日历（1.4.8-1-pre20，2026-12-18，`beta` 未提交）**　按用户要求从 runtime/activity.js 移除寻访入口与挂载逻辑，活动仅保留活动目录、总览及详情。plugin/manifest.json 在「玩法与任务」注册 `v3_gacha`。pages/GachaPage.vue 按需加载，GachaCalendar.vue 与 runtime/gacha-calendar.js 将五期分页改成从首期到今天的连续时间轴，保留按日期和按期数、未复刻统计及完整记录。按日期显示已开角色池、关联武库的全部已知起止日期及今天，移除刻度数量限制。相同北京时间日期合并，悬停显示各池具体时刻，日期固定单行。原来用 88 px 判断错行导致空隙过大，现按实测宽度只隐藏与今日徽标重叠的日期，其余文字在视野内左右避让，刻度线位置不变。顶部特许、特殊和重构池可点击切换高亮，关联时段与干员行共用条目定位，不更改时间或平移视野。横移达到 5 px 后进入拖动并拦截误点。隐藏时间轴滚动条，「当前开放」使用当前北京时间。runtime/gacha-scroll.js 处理滚轮、拖动、触屏横滚和切换模式时的视野保持。可见列表按卡池、武库和刻度边界更新，干员行随所属 UP 池进出视野。light.css 固定首列，配合 TransitionGroup 展开和收起行，支持减少动态效果。runtime/search-index.js、search-data.js、table-data.js 和中英文 i18n 拆分用表、池名及 UP 对象定位、收录诊断与文案。runtime/gacha-periods.js 沿用横幅跳转、预设武器及轮次配对。辉光庆典两条武库均 5 月 14 日开放、5 月 22 日置顶。月映、恣游申领等结束时间为空时仅展示起点，保留原有时段计算。runtime/gacha-periods.js 的 arsenalShopIndex 按商店组、分店、商品与武库池外键关联，GachaCalendar.vue 和 runtime/shop.js 支持双向定位。时间轴、当前开放和全部记录直接点击申领名称进入对应商品，只在悬停时显示申领名称下划线，武器名称保留武器详情入口。全站搜索同用该索引，收录诊断增加 missingShopGoods。此前核对本地 19 个干员池对应 20 个武库，另 7 池无时段，14 期特许共 25 条可歪关联。熔火灼痕、熔铸申领保留早于公测的表内起点。见[寻访](modules/gacha/SKILL.md)、[商店](modules/shop/SKILL.md)、[搜索](modules/search/SKILL.md)、[活动](modules/activity/SKILL.md)、模块索引、总览及 version.json。此前按本地 ShopGroupTable → ShopTable → ShopGoodsTable.weaponGachaPoolId 核对 25 个武库池各对应 1 件商品（20 件武器申领、5 件常驻）。本轮复读卡池点击、指针捕获、条目定位、双语提示、样式及 Git 差异，未运行测试、构建、浏览器或收录检查。卡池高亮、拖动、双向跳转、页面切换与手机布局待实测。

- **新标签页首屏和启动并行化（1.4.8-1-pre8，2026-12-18，`beta` 未提交）**　保留原生新标签和直链。vite.config.js、apps/web/index.html、src/main.js 提前加载基础及用户主题，消除先放行亮色再换主题的时序。App.vue、public/theme/light.css、runtime/ake-cache.js 预留导航并统一首次加载占位，去掉图标等待和导航淡入。runtime/index-app.js 和 ake-module-search.js 并行准备清单、语言和页面，独立导入首页，拼音后台加载。pages/CharacterPage.vue、runtime/ake-character-model-viewer.js 点击后再准备模型。runtime/table-data.js 分离配方、淤积点和副本战斗依赖，在同一版本内并行读取目录与扩展比较表。pages/ItemPage.vue 和 runtime 下 character、enemy、equip、dungeon 并行准备映射和公共配置。见[导航](modules/misc/SKILL.md)、[主题](modules/settings/SKILL.md)、[版本变更](modules/version-changes/SKILL.md)及总览。已复读源码及 Git 差异，中途运行了一次 git diff --check，未运行构建、测试、Node 或浏览器。三主题首帧、慢网进度、快速切换、拼音补筛及实际耗时待实测。没有跨标签共享 Vue 实例或已解析表。

- **游戏图片文件名小写重试（临时修复，1.4.8-1，2026-12-16，`beta` 未提交）**　`ActivityTable.tabImg` 给的是 `activity_tab_bg_cardGame_1`，原地址返回 404，R2 实际文件 `activity_tab_bg_cardgame_1.png` 返回 200，MD5 与本地一致。`apps/web/src/runtime/ake-image-fallback.js` 对本站和当前数据源的 `/public/images/` 图片先按原名加载，失败后仅将文件名中的 ASCII 大写字母转小写重试一次，再失败用原占位图。不加载资产索引，保留目录大小写、查询参数和模块的兜底豁免。**不能反推真实的混合大小写文件名**，例如 `cardgame` → `cardGame` 或 `CardGame` → `cardGame`。再遇这类缺图先核对 R2 实际对象名，考虑用资产索引或发布时生成的映射按原名优先、忽略大小写后唯一匹配的方式替换临时逻辑。已核对线上原图与小写图、源码和 Git 差异，未运行测试、构建或浏览器。版本记录在根 `version.json`。

- **AKEData 1.4.8 发版准备（2026-12-15，`beta` 未提交）**　以 1.4.7 为起点核对版本变更、折后价、地区建设、通行证任务和品牌水印。更新根 version.json、README 摘要和 apps/web/public/public 下 CH、EN 的 tip.md，保留两份特别说明及旧版日志。14 个 i18n.json 的 showVersionChanges 去掉测试标记，开关行为不变。已核对源码、语言项和 Git 差异，未运行构建、测试或浏览器，未提交、推送或部署。发版时需包含新增的 runtime/play-views.js 和 runtime/section-changes.js。

- **品牌水印（1.4.7-pre4，2026-12-15，`beta` 工作区未提交）**　`apps/web/src/main.js` 将 [B-Vector](../apps/web/brand/B-Vector) 的 mark.svg 与当前域名一起居中，第二行保留测试提示。`public/theme/light.css` 和 `dark.css` 控制站标切换。`src/runtime/index-app.js` 的长图导出改用 bilingual.svg，按截图比例居中平铺，浅色和护眼共用 Light，深色用 Dark。仅核对品牌素材、源码和 Git 差异，未运行构建、测试或浏览器，实际水印效果待实测。

- **商店折后价（1.4.7-pre2，2026-12-15，`beta` 本地提交）**　`runtime/shop-price.js` 统一供 `shop.js` 的展示与版本比较、`cc.js` 合约商店和 `life-catalog.js` 缘缘庄刷新商品使用。原实现向上取整，缘缘庄直接显示原价。本地 ShopGoodsTable 中四折略高于 0.4、七折略低于 0.7，按[商店规则](modules/shop/SKILL.md)恢复整数百分比后向下取整。175 四折为 70，合约 15、20 七折分别为 10、14。仅核对本地表、源码与差异，未运行测试或页面。

- **AKEData 1.4.7（2026-12-14，`beta` 本地提交）**　汇总资产高级搜索、批量下载、常用与分类导航、模块图标和预加载改动。同步 README 版本摘要及中英文更新日志，按用户要求完整保留两种语言的特别说明。仅静态审阅，合并、推送和部署由用户处理。

- **常用与分类导航（1.4.6-pre7 至 pre8，2026-12-14，随 1.4.7 提交）**　原默认一级有 27 项。[模块清单](../apps/web/public/plugin/manifest.json)保留 40 个默认可见入口，六项常用，其余 34 项按六组折叠。未设置或未知分类归入「更多」。[导航维护](modules/misc/SKILL.md)记录了旧布局的固定偏好、排序与条目快捷方式如何沿用。未读更新在分类计数，预加载沿用常用与快捷方式所属模块。
  - pre8 从本机已有游戏图片为 19 个缺图的业务入口补齐 `navIcon`，包括隐藏和需解锁的入口。按透明边界校准 `navIconScale`。ModuleSearch.vue 的桌面搜索图标改用清单中的原放大镜路径。清单全部 50 个图标路径均能在本机图片库找到，未检查线上资源或运行浏览器。
  - 桌面侧栏与移动抽屉共用 App.vue、ModuleMenu.vue、ModuleRow.vue 和 ModuleSearch.vue。main.js、navigation.js、module-menu-drag.js 及 runtime 下的 index-app、module-menu-preferences、ake-icon-paths、onboarding 同步调整。更新 light.css、中英文语言包、导航用例和相关维护索引。静态核对清单、源码、三主题变量及 Git 差异。未运行测试、构建或浏览器，窄屏、拖放、键盘操作和旧偏好迁移尚待实机验证。

- **全量预加载与资产检索、批量下载（1.4.6-pre1 至 pre6，2026-12-14，`9183f9a1`）**　[全局设置](modules/settings/SKILL.md)将页面与表任务交错派发，预加载与公共请求队列均为八并发。文本映射与表同时启动并复用缓存。[资产](modules/asset/SKILL.md)按文件名条件交集、路径和扩展名实时筛选，右侧分页显示完整命中。目录和搜索均可打包 ZIP，按索引估算文件数和字节数。pre2 的批量下载最多八个文件并发，目录包含所有层级的子目录，下载失败会取消当前批次并报告失败路径。pre3 显式居中确认框，拦截超过 100 个文件或 200 MB 的下载，八路并行读取完整响应后再打包。pre4 目录打包以当前目录为包根，保留子目录相对层级，搜索打包使用完整路径区分同名文件。pre5 将单次下载上限调整到 1000 个文件和 500 MB，超限提示列出数据合作 QQ 群和邮箱。pre6 按目录名或搜索结果标题及北京时间日期生成 ZIP 默认文件名。更新资产页模板、控制器、样式、双语词条、依赖锁与网站版本。已静态核对源码、已安装的 zip.js 接口和差异。按仓库约定未运行构建、测试或浏览器，加载耗时和大包下载待实测。

- **1.4.6 正式发版（2026-12-14，`beta` → `main`）**　从正式站 `1.4.5-1` 汇总当前 `beta` 快照 `0991019d`（`1.4.5-1-pre23`），包括站标、移动端、工业设施图鉴、物品与敌人索引、关卡和任务、数据加载与仓库工具。核对 `main` 与分叉点的文件树一致，合并预览的文件树与 `beta` 一致。版本号、README 和中英文更新日志同步更新，保留公告中的「特别说明」。发布沿用分支推送触发的 Cloudflare 构建及 EdgeOne 入口验证。[部署说明](akedatabase-development/references/vue-deploy.md)

- **按干员技能组查看战斗机制（1.4.5-combact-pre1，2026-12-14，`combact` 分支）**　原 `v3_skill` 改名 [Skill](modules/skill/SKILL.md)，单动作入口和来源参数不变。新增[战斗](modules/combact/SKILL.md)主菜单 `combact`，以干员 ID 定位，按技能组选等级、看连段、输入窗口、投射物回调及内联状态。角色联动按需比对各组和天赋潜能。默认展示技能解读，分列面板、命中计算、可调攻击力示例、范围与控制、施法保护、触发条件和解锁变化。新增 CombactGuide.vue 和 combact-guide.js、combact-range.js、combact-scaling.js。按洁尔佩塔配置静态核对普攻第四段 37% × 3 与面板 112% 的差异、战技牵引和爆炸、连携治疗条件、终结技破防层数与潜能变化。主要文件为 CombactPage.vue、CombactViewer.vue、CombactStatus.vue、runtime/combact*.js、combat-effects.js、combat-overview.js、buff.js，以及清单、搜索、侧栏、中英文文案、主题和维护索引。保留分支已有改动。静态核对了提弗洛斯投射物复用、两批命中标记及浮空状态和萤石第四段分支。未运行构建、测试、Node、浏览器或截图。待实机核对跨组传参、网络重试、三主题及窄屏。配置顺序不能证明实战命中次数或检查失败后的运行逻辑。

- **战斗与 Buff 机制概览（1.4.5-1-pre25 至 pre30，2026-12-13，随 `combact` 分支的 1.4.5-combact-pre1 一并收录）**　[Skill](modules/skill/SKILL.md) 展示技能组说明、等级对比、术语、作用对象与范围图，按等级补丁、潜能解锁和动作顺序计算倍率。聚怪卡片列出选敌数量限制、基础半径和潜能半径，跟踪生成物继承的范围分支。归并互斥分支与连续攻击，保留逐条定位。大型节点图采用分层布局，按视口补充细节，时间轴分页。[Buff](modules/buff/SKILL.md) 复查来源技能、等级和调用路径，归纳属性、持续、叠加与触发。反查限定所选干员的直接施加记录。两页共用触发条件说明，直接显示目标数、生命值、距离和状态层数，按成长表与天赋效果表还原天赋解锁要求和分级治疗量。提弗洛斯「风矢穿林」的 8 个动作均无独立名称。目录、详情、搜索及 Buff 来源分开显示组名和动作，动作缺名时仅显示去掉角色前缀的动作 ID，关联和跳转保留完整 ID。移除首项数值标题代替动作名的逻辑。同步调整中英文、窄屏、搜索映射和入口参数。仅静态审阅源码、差异与本地数据，未运行构建、测试或浏览器，跳转耗时未实测。

- **原版 B「斜切矩阵」站标（1.4.5-1-pre22，2026-12-13，`beta` 工作区未提交）**　为改善小尺寸辨识度，将[定稿与应用规范](../apps/web/brand/B-Vector)置于 Vite 源码目录。首页入口 `apps/web/index.html` 根据浏览器配色选用 SVG 图标，保留 PNG 回退。同步更新 `apps/web/public/icon_AKEData*.png` 兼容旧链接。侧栏 `App.vue` 和[关于页](modules/about/SKILL.md)通过 `BrandArtwork.vue` 使用原版 SVG。三份主题样式控制显隐和颜色。pre23 按用户要求恢复 HomeWordmark.vue 和 light.css 的原有飞行字形、字号和动画，未更改其他站标与设计素材。已查看设计稿和应用规范并静态审阅源码与差异，未运行构建、测试或浏览器，窄屏排版、主题切换和拖甩效果待实测。

- **任务正文恢复（1.4.5-1-pre21，2026-12-13，`beta` 工作区）**　[任务](modules/mission/SKILL.md)的 `mission-details.js` 补齐步骤目标及覆盖描述，`mission.js` 先显示任务直接关联的对白，再用场景事件补充归属。保留前置分层，默认展开步骤和接取对话。静态核对 `e2m8d5` 的目标和台词、`a1m10` 的阶段描述及中英文界面词条。未运行测试、构建或浏览器。

- **副本战斗配置和任务流程（1.4.5-1-pre20，2026-12-12，`beta` 工作区）**　[副本](modules/dungeon/SKILL.md)、[影拓丰碑](modules/monument/SKILL.md)、[战争回响](modules/season-tower/SKILL.md)和[危机合约](modules/cc/SKILL.md)按 `SubGameInstanceDataTable.bindScriptId` 和 `LevelConfig.levelDataPaths` 查找脚本及刷怪器。静态核对 480 个关卡，受缚之影两档分别对应 `55100010001` 和 `55100010002`。18 个场景级来源标明触发不确定，训练 10、11 原指针失效，单独标注候选。历史 TableCfg 对比仍用当前可读取的 Json。
  - 合约按选择展开对应配置。一期有两档替换分支。二期默认 13 只，犼群Ⅲ替换为 14 只，滑行爱好独立增加 2 只场边山犼兽。客户端脚本未包含服务端事件处理，配对标为推定。没有为 `112303` 补造 Buff 参数。
  - [任务](modules/mission/SKILL.md)用全部前置关系分层，展示分支、合流、失败条件、区域、NPC、脚本检查及事件时机。任务清单和场景脚本枚举仍用资产索引。客户端无法还原全部服务端条件。仅核对数据、源码和差异，未运行测试、构建或浏览器。

- **一级模块预加载（1.4.5-1-pre19，2026-12-12，`beta` 提交 `8b9f926c`）**　[全局设置](modules/settings/SKILL.md)的「加载全部数据」共用 PrimaryPreload.vue 和 primary-preload.js。按用户实际菜单导入页面代码，不挂载。依赖由 search-index.js 提供；补齐百趣演武、配方查看器和两个生成器用表，区分当前版本与首屏对比基线。公共加载器接受后台优先级和独立失败处理。静态核对默认公开一级菜单及本地表目录，样本 26 个站内页面、256 张当前表，数字不是收录限制。补充 data-runtime.spec.js 用例；未运行测试、构建或浏览器。仍需实测首开耗时、内存和移动端体验，详情资源继续按需加载。
  - 构建修复（`beta` 未提交）：用户提供的 Vite 日志在 `apps/web/src/runtime/ake-data-loader.js:220` 报 EOF。移除内部立即执行函数时遗漏了外层 initialize 的结束括号，现已补回。仅核对源码与差异，未重新构建。

- **pre18 开发约定**　新建模块和公共数据层开发统一遵循[复用、请求合并与索引](akedatabase-development/references/table-data.md#复用请求合并与索引)，项目开发和模块创建 skill 均已登记入口。

- **资产目录和全站搜索索引（1.4.5-1-pre18，2026-12-12，`beta` 本地提交 `8ba53da2`）**　`apps/web/src/runtime/ake-asset-index.js` 在校验完整清单时按父目录建索引。新增、移除文件或目录以重新载入的清单为准，不固定文件数、场景或类型。未进入远端清单的文件不能通过目录枚举发现。`shared-request.js`、`ake-data-loader.js`、`table-data.js` 与 `ake-cache.js` 合并共享等待和重复缓存，隔离取消、迟到失败与清缓存前的响应写入。全站搜索的查询内索引和失败处理见[搜索](modules/search/SKILL.md)。
  - 静态读取本地 Json 目录、调用方和 Git 差异。目录分组减少重复扫描，仍需全量校验清单，未测端到端耗时和内存。新增 [data-runtime.spec.js](../apps/web/e2e/data-runtime.spec.js) 覆盖清单增删、档案多归属顺序及共享请求竞态。未运行测试、构建或浏览器。

- **公开模块移动端适配收尾（1.4.5-1-pre17，2026-12-11，`beta` 工作区）**　以 `3c0160e3` 为基线。全局设置与网站公告共用 MobileDrawer，桌面居中、手机贴底。浏览二级模块时，手机模块抽屉直接打开二级列表。

  - 补齐物品、淤积点、副本、奖章、战斗、Buff、影拓丰碑、战争回响、危机合约、档案库、Baker、帝江号、缘缘庄、研究、资产、AKEGF 和关于页的窄屏布局。依页面内容调整目录抽屉、章节切换、详情属性、卡片、表格和复杂画布的滚动范围。
  - 二级菜单适配名片预览、模型预览、每周任务、协议通行证任务、演武集算、靶场、百趣演武和各活动任务页。百趣演武在控制器内初始化目录服务，总览直接显示排期，里程碑表在窄屏独立横滚。合约指标任务的 `width`／`height` 图标标签由共用富文本解析器显示。
  - 两个角色生成器在窄屏把预览放到主要选择项之后，桌面保留左侧编辑、右侧预览。竞技大会提供赛事与奖励的页内跳转。共享期次下拉使用独立标签关联原生选择器，修复鼠标点击后立即收起。独立和内嵌配方查看器在窄屏共用「拖动缩放」切换，默认竖向滑动页面。
  - 内置浏览器在 1280 px 复测竞技大会期次切换、图标生成器的角色与构图和自定义尺寸、技能弹窗等级更新、配方搜索与主物品切换。此前在 390 px 核对四页窄屏、配方拖动与模式退出，在 360／390 px 核对百趣演武总览、牌型和里程碑表内滚动。清理已无引用的期次样式、配方按钮的旧可选分支和 14 份语言包的旧排期表头。通过 `git diff --check`。未运行构建或实机捏合，未重新导出 PNG。待提交内容保留在本地 `beta`。

- **终末地官方启动器接口研究（1.4.5-1-pre16，2026-12-11，`beta` 工作区）**　以本机国服启动器 1.6.0 的可执行文件及网页代码为依据，收录 13 种已重放的批量请求，记录内置背景、云端素材和独立请求的验证范围。研究清单设置 `hidden: true`，沿用研究目录、总览与直达入口的隐藏设置。静态核对清单和正文路径。未运行构建、浏览器或测试。[研究正文](../apps/web/public/public/CH/research/终末地官方启动器接口研究.md)

- **游戏文本富文本与条目快捷筛选（1.4.5-1-pre14，2026-12-11，`beta` 工作区）**　活动分类从 `ActivityTagTable.name` 关联文本 ID `339967386462941258`，简中「新手活动」和英文「Beginner Event」均带 `activitytag_color1`。目录、筛选、详情、表格及搜索摘要通过 [game-text.js](../apps/web/src/runtime/game-text.js) 与原有解析器显示，继续从 RichTextStyleTable 和 HyperlinkTable 取样式与词条。条目标签通过 AKEUI.filterBadge 触发对应筛选控件。淤积点词条标签回到总览并预选相应词条。两项要求写入[模块创建规范](akedatabase-module-creation/SKILL.md)。已静态核对本地表关联、控件入口和 Git 差异。未运行浏览器、构建或测试。

  - 1.4.5-1-pre15 补齐共享 ModuleOverview 的名称、摘要和徽章富文本。用户截图对应启程福利展览板的 activity_tag_benefits，简中文本「引导活动」配置白字和黑色标签底。侧栏、总览与详情均取 ActivityTagTable.bgColor，避免白字或黄字落在浅色底上。已核对源表与模板路径，未运行浏览器或构建。

- **活动、地区建设、科技树、工业设施图鉴与商店移动端（1.4.5-1-pre13，2026-12-11，`beta` 待提交）**　基于 `b5f5f624`。活动总览窄屏使用左图右文卡片，活动和寻访时间轴复用折叠区，窄屏默认收起，活动轴首次展开时定位到可见的当天。详情复用吸顶章节导航，奖励和关卡卡片通栏。寻访记录从目录抽屉打开，提供返回总览入口，切换时丢弃过期请求。活动时间轴标题同步到 14 份语言包。

  - 内部浏览器实测 360／390 px 的日期排版、活动与寻访轴折叠、时间轴跳转和寻访记录往返。活动卡片起止时间分别显示，寻访表窄屏把类型放到卡池名称下方，日期无需横滑。展开的时间轴在窄屏内部滚动并固定日期轴。桌面核对日期横排、寻访三列及时间轴默认展开。静态核对活动章节与锚点、语言包差异和三主题样式入口。未运行构建。

  - 地区建设移动端同批收录。基建区域、地区等级产量、矿点明细、据点和设施共用章节导航，点章节会展开对应栏目。800 px 及以下将每条表格记录按字段重排，基建升级标题及花费各占整行，物品数量不拆行。地区建设等级和设施等级统一显示为无底色的 Lv. 短标签，发展值和消耗各保留原有字段。地区折叠标题两侧保留公共间距，桌面悬停以外框和文字颜色反馈。地区数值按界面语言分组，总产量和矿点产量共用每分钟格式。基建与设施共用 14 种语言的花费标签，仓储节点和选剑演武的地区货币使用紧凑物品底板。宽屏保留表格。矿点沿用所在区域分组，普通视图的矿种与点数同排，产量与纯度分档对齐，技术 ID 继续受隐藏设置控制。目录搜索只筛列表，选择后再切换详情。内部浏览器实测 1280 px 折叠栏悬停与 160 ms 外框、文字过渡，360／390 px 核对四号谷地与武陵的等级、基建花费、地区货币和章节跳转。收紧窄屏设施花费间距，取消非交互表格整行的悬停铺底。

  - 科技树工具栏在 560 px 及以下为计划选择单独排一行，下拉使用「计划详情」按钮旁的剩余宽度。详情抽屉改用通用 SVG 关闭按钮。窄屏含材料的属性把标签放在物品列表上方，目录物品将纯数量传给图标组件，避免把原始值提示的 HTML 当成文字。内部浏览器以 360／390 px 实测计划切换、抽屉关闭和材料数量，在 360 px 抽查水驱矿机的清水消耗及帝江号总控中枢的升级材料与物品跳转。

  - 工业设施图鉴的目录搜索与分类触控区域为 44 px，窄屏详情使用一层内边距。工作模式和配方按记录重排，接口和采集保留表格。已静态检查组件引用和主题入口，改版后的手机视口待复测。

  - 商店窄屏的五项分店导航按三项、两项平铺，普通商品标签放到标题下方，物品名称可换行，数量保持完整。调度等级和武器申领分档复用公共折叠栏，调度记录省去空开放时间行。完整轮换表在窄屏内部双向滚动，双层表头和周次列保持可见。内部浏览器以 360／390 px 实测分店切换、商品卡数量、调度展开收起和轮换表滚动，修复两位数周次换行及空日期造成的页面位移。分店导航的两行对齐为收尾改动，已静态核对。

  - 收尾静态核对本轮新增声明、样式调用方、替换后的旧类名和语言条目。待提交内容保留于本地 `beta`。

- **物品跨模块入口与工业设施图鉴（1.4.5-1-pre11，2026-12-10，`beta`）**　[物品详情](modules/item/SKILL.md)名称下方按表关系提供装备套装或独立装备组、武器、工业设施、电池与燃料条目的入口。物品页和全站搜索共用装备及设施关联。[工业设施图鉴](modules/factory/SKILL.md)进入主菜单，位于工业科技树之后，使用 `btn_Factory_description1.png`。已核对本地表的 130 组设备物品与设施关联及导航配置，浏览器交互与线上图标加载待验证。

- **武器、敌人与装备移动端（1.4.5-1-pre10，2026-12-10，`beta`）**　原本地提交 `9cef5cb9` 重放到 `9179b277` 之后。延续干员移动端的目录抽屉、三列总览及详情布局。

  - 武器前瞻首屏只显示图标与名称，词条和完整技能名称分别显示一次，稀有度继续用于总览色带和筛选。正式详情的攻击成长优先沿用自定义等级，技能与突破表横滑时固定首列。窄屏突破材料按阶段在表外展开。
  - 敌人战斗参数分组、窄屏两列。变种表优先沿用自定义等级，展开时只更新当前表。属性模板 ID 仅在隐藏模式显示。合并远程的图鉴阵营关联、稀有度与阵营筛选和搜索入口，详情页保留阵营标签与章节导航。详情异步加载共用一套请求序号，直接跳转遇到排斥目标的筛选时先清空条件。
  - 装备词条结果按套组分组，目录条目可定位到对应套组。窄屏装备卡片通栏，基础到精锻 +3 的数值保持横排。制造消耗、精锻保底与推荐在窄屏使用共用对话框，兼容缺少副属性的装备数据。
  - 干员、武器与敌人共用 `AKEUI.artworkPreview`，窄屏展开后可从右下角全屏。武器、敌人与装备共用吸顶章节导航，窄屏隐藏横向滚动条并保留滑动。清理旧变种展开状态、装备无效目录回调、废弃图标映射和浮层样式。14 份语言包统一补齐关闭按钮与立绘预览文案，并将武器前瞻栏目改为「技能名称」。
  - 静态复查脚本与样式引用，通过 `git diff --check`。本轮收尾未运行构建或浏览器。

- **敌人目录筛选与阵营标签（1.4.5-1-pre9，2026-12-10，`9179b277`）**　[敌人模块](modules/enemy/SKILL.md)按装备目录样式增加稀有度和阵营多选，侧栏、总览和详情显示阵营。通过图鉴分组、条目和模板引用关联，本地 TableCfg 共 101 个模板、5 档稀有度，九个图鉴分组覆盖 94 个模板，另有 7 个未分组。同步搜索索引、收录诊断和中英文界面文案。已读取本地表并审阅代码差异，构建及浏览器行为待验证。

- **移除前端文件名中的历史版本前缀（1.4.5-1-pre8，2026-12-10，`beta`，独立提交）**　将 14 个 Vue 页面、14 个运行时脚本与 14 个模块 skill 目录改为业务名称，同步导航清单的页面名、导入路径、搜索来源与维护文档。模块 ID、旧链接兼容、样式选择器和 AKEV3 数据接口沿用原名。页面清单以网站版本作为缓存键，本轮递增版本以免新入口复用旧清单。

  - 静态对照改名前后的导航清单和 42 条迁移路径，核对 49 个页面注册、301 条相对导入、176 条搜索源码引用和维护链接。14 个重命名的运行时脚本内容一致。未运行构建或浏览器。

- **干员移动端与相关组件收尾（1.4.5-1-pre7，2026-12-10，`768955be`）**　以 `20392691`（1.4.5-1-pre6）为基线。

  - 干员总览在 560 px 及以下采用三列、4:5 立绘与两行名称。前瞻与新增在立绘右上，属性图标可换行。详情首屏精简头像和立绘，资料与简介通栏，章节导航吸顶。成长和技能表保留表内横滑及固定首列，长字段可换行，数值在列内居中。
  - 天赋、潜能、属性节点和技能共用短按钮，材料明细从消耗浮层查看。14 份语言包均提供 `advancedDataShort` 和 `developmentCostShort`。单项回礼阶段可并排，同一阶段的多项回礼与同一适配组的推荐武器按可用宽度排列。清理旧角标变量、材料折行样式、重复图标去重及无调用方的浮层方向参数。
  - 工业设施目录用唯一关联物品的缩略图和稀有度色带。配方树底部详情按现有图标和操作分配宽度，窄屏上下排列投入与产出。战斗等级、独立设置主题、首页教程语言接入通用下拉，节点检查器和名片大图采用共用 SVG 关闭图标。
  - 内部浏览器以 320／360／390 px 抽查小刻、洁尔佩塔和前瞻米米诺的总览与详情，实测章节跳转、表格展开横滑、消耗浮层、回礼和武器链接。实测暗管出口和装备制造的配方详情、设施目录搜索、战斗等级切换回焦、设置主题菜单和名片大图关闭。1280 px 核对桌面布局。首页教程处于关闭状态，仅核对语言控件已接入。本轮新增翻译逐份核对 JSON 与键名。

- **移动端首页与公共导航（1.4.5-1-pre6，2026-12-10，`beta` 待提交）**　基于 `be509c4d`（1.4.5-1-pre5）收尾。先统一首页、底栏和两类目录抽屉，作为逐页适配的基础。[页面风格规范](akedatabase-ui-style/SKILL.md)补齐主题变量、组件用法、常见页面布局与窄屏验收要点。

  - 移动端首页将字标和公告放在主图上方，移除重复的「选择模块」按钮。更新说明与页脚重排，420 px 及以下为倒计时预留三行。公共底栏占独立一行，承载模块列表、页面目录、全局设置和导出入口。页面目录按钮随当前目录页激活，替代旧右下角悬浮按钮。
  - 模块列表和页面目录共用 [MobileDrawer.vue](../apps/web/src/MobileDrawer.vue)，统一贴底布局、安全区、关闭按钮、遮罩、焦点回归和 160 ms 过渡。常用图标由 [AkeIcon.vue](../apps/web/src/AkeIcon.vue) 与 `AKEUI.icon` 共享。30 个条目目录页采用 [DirectoryDrawer.vue](../apps/web/src/DirectoryDrawer.vue) 复用搜索、筛选和列表，桌面侧栏仍可调整宽度。副本与影拓丰碑共用页面骨架和控制器。清理了旧抽屉样式、悬浮入口留白、空滚动分支和废弃文案。
  - 工业设施图鉴试用规范。目录接入通用抽屉、搜索和下拉筛选，修正下拉框内按 Escape 时抽屉也会关闭的问题。详情按物品页样式显示关联物品和说明，用常规标题组织规格、物流、生产和接口，宽表单独滚动，原始配置集中到页尾。图鉴和原始配置沿用隐藏模块设置。
  - 已在内部浏览器以 360／390 px 核对首页、底栏、模块菜单及页面目录，并抽查干员、物品、Baker、名片等目录入口和回焦。工业设施图鉴在 360／1280 px 核对暗管出口布局、表格滚动与物品跳转。收尾静态核对了旧抽屉引用和 14 份语言文件。下一轮从干员详情的首屏、章节导航和技能／成长表开始。

- **已知资产路径直取（1.4.5-1-pre5，2026-12-10，`beta` 未提交）**　配方树、名片、淤积点、工业科技树、教学百科、牌局与 Baker 不再加载共享资产索引。任务的已知子场景及刷怪配置、危机合约的词条补充改为直取。关卡仍通过索引枚举脚本与刷怪配置，本地 205 个副本场景中只读主场景与 `_sub_battle` 会漏掉 41 个场景的脚本、16 个场景的刷怪配置。公共加载层在页面内存记录 404，对其他 HTTP 或网络错误额外重试三次。已核对本地图片目录与调用链，浏览器行为待验收。维护规则见[数据契约](akedatabase-development/references/data-contracts.md)。

- **统一物品稀有度底板（1.4.5-1-pre4，2026-12-10，`beta` 未提交）**　基于 `0dada89a` 开始，已同步远程 `65df1a65`（1.4.5-1-pre3），保留物品详情筛选徽标和本地底板修改。商店主图使用 `AKEUI.materialItem` 方形底板，货币、商品内容、升级消耗和轮换武器用紧凑底板。活动及副本奖励沿用紧凑底板，影拓丰碑和淤积点通过共享关卡奖励渲染器同步。物品底板与干员、武器共用当前主题的六档稀有度颜色，依次为灰、绿、蓝、紫、金、红。配方图块与配方树同步，缺值用中性色。已在内部浏览器通过商店、息壤配方及副本奖励核对亮色主题的六档色带。移除商店商品卡侧边色带和副本奖励独立圆点。内部浏览器核对武库交易所、理智补给和协议空间高阶培养Ⅱ的尺寸、色带和数量，并实测副本奖励链接。物品详情主图使用方形底板，去掉稀有度文字角标。分类筛选移到名称下方，沿用主题悬停色和 160 ms 过渡。目录保留左侧色带和稀有度筛选。已用「蜜境蘑城」在 PC 端核对新排版，并实测分类与六星筛选。紧凑底板扩展到每周任务、通行证、危机合约、战争回响、共用任务奖励、敌人掉落、干员和武器养成、装备强化、地区建设及配方树投入产出。PC 已抽查每周任务、四号谷地、枢纽制造的投入产出和典范的突破与培养材料。收尾移除旧色值入口、小图尺寸规则及通用稀有度角标文案，核对 14 份语言包只少了这条文案。 提交前复查引用并移除商店奖励列表未使用的类名、参数和重复的最小高度。名片预览仍读取游戏原始稀有度表。

- **首页 AKEData 字标与字母交互（1.4.5-1-pre2，2026-12-09，`beta`）**　以 `362a0854` 为基线。首页通过 [HomeWordmark.vue](../apps/web/src/HomeWordmark.vue) 挂载独立字标，字形和入场动画写在 [light.css](../apps/web/public/theme/light.css)。字标沿用 Logo 的深色字面和橙红立边。桌面置于主图左侧，窄屏置于主图上方。
  - 字母依次飞抵、悬停并缓降。桌面可单独拖甩，字母之间及整张主图的边界会发生碰撞，停下后保留位置和角度。双击单个字母会复位。入场与复位的缓降均为 520 ms，飞行时带蓝色尾光，下降时从底部喷焰，落地时熄灭。减少动态效果模式下静态显示。
  - 尾光固定布局宽度并用变换缩放。A、K、E 各自绘制投影。已在内部浏览器实测 PC 端入场、拖甩碰撞、底边反弹、尾光淡出和双击复位，早期试样核对过 480 px 布局。收尾核对了源码引用、动态样式清理和语言包差异。
  - 1.4.5-1-pre4 本地调整（2026-12-10，`beta` 未提交）。桌面字母扩大透明拖动热区，主页主图关闭原生拖动，说明及倒计时仍可选字。已在内部浏览器 1280 px 视口实测，按住字母上边缘外侧可拖甩，从背景起拖不会带动字母，双击可回到原位。首页更新倒计时按两行正文预留最小高度，长文案可换行。内部浏览器 1280 px 下测得加载前后卡片均为 75.03 px，卡片和页脚位置一致。

- **通用组件样式与容器层级（1.4.5-1-pre1，2026-12-09，`beta`）**　以 `d9e436d0`（1.4.5-1）为基线。标准控件采用 36 px 高度、小圆角和 160 ms 过渡。主按钮沿用各主题配色，亮色主题用近黑色。通用卡片使用 4 px 圆角、淡边线和主题底色，「新增」沿用绿底白字。键盘焦点统一采用主题强调色，受容器裁切的控件使用内描边。
  - 通用属性格子共用外框和细分隔线。帝江号等级属性区用分节线和格子分隔线，宽屏限制属性行宽度。每周任务把里程碑合并成一组，任务条目保留独立卡片。PC 端对照两页布局，实测武器卡片和里程碑奖励的 Tab 焦点。
  - 商店完整轮换表与地区等级产量共用嵌入式表格外壳。内部浏览器核对两张表的表头、键盘收起和 1040 px 窗口下的横向滚动。副本与影拓丰碑用留白区分规则与目标，同模式奖励共用外框。PC 端核对深林呓语的两个入口，抽查协议空间深潜奖励分组。
  - 组件预览试用结束后移除页面、二级入口和专用 Vite 索引。提交前清理旧主题变量、下拉组件冗余状态、旧版副本卡片选择器和废弃标题键，核对语言包与源码引用。

- **二级模块与预览工具界面统一（1.4.5-pre1，2026-12-09，`beta` 未提交）**　以 `489d4792`（1.4.5）为基线。默认二级入口统一通用目录、标题、折叠、状态和表单。任务类共享期次选择和属性展示，更新文案生成统一结果与诊断，AKEGF 和名片预览统一目录与工具栏。隐藏入口的业务页面留待后续。
  - 名片编辑、角色图标生成器、角色技能弹窗生成器和兔头攻略图生成器共用 [AkeDetails.vue](../apps/web/src/AkeDetails.vue)，沿用通用折叠样式和展开图标。演武集算、合约任务、奇境任务、竞技大会完成度任务和提弗洛斯的靶场共用 [misc-task-rewards.js](../apps/web/src/runtime/misc-task-rewards.js)，统一处理普通和概率奖励、缺失配置、物品图标、数量和百科链接。
  - 独立配方查看器与物品内嵌版共用工具栏和画布外框。模型预览统一播放控件。兔头攻略图在拖动与缩放时实时移动选框，松手后重绘画布，避免加载状态撑高页首。图片水印解析器使用通用状态和字段展示，优先识别原始导出边界，保留裁剪图的后备搜索。[配方查看器](modules/misc/recipe-flow-viewer/SKILL.md) · [兔头攻略图](modules/misc/guide-image-generator/SKILL.md) · [水印解析](modules/misc/watermark-decoder/SKILL.md)
  - 清理旧杂项挂载文案、攻略图独立样式入口和失去引用的文案键。每周任务与协议通行证任务的空结果和加载失败统一使用通用状态组件。攻略图已在 PC 内部浏览器验证横版移动、缩放和竖版移动。提交前清理核对了源码引用、语言包与 Git 差异。

- **多模块通用组件与浏览优化（1.4.4-pre15，2026-12-08，`feature/research-ui` 未提交）**　以 `beta` 的 `154b8288` 为基线，记本轮新增改动。
  - 研究页统一文献目录、总览卡片和正文布局，保留章节高亮、深链和图片预览。工业科技树统一工具栏和详情抽屉，保留各计划的浏览位置，支持连续定位搜索结果，节点图文居中。武库的下批轮换与完整轮换表共用通用折叠栏。[研究](modules/research/SKILL.md) · [科技树](modules/tech-tree/SKILL.md) · [商店](modules/shop/SKILL.md)
  - 资产页分批构建索引和搜索列表，列表分页与缩略图按需加载，图片及 JSON 通过独立面板预览。全站搜索将模块筛选和分页移到搜索框旁，命中可按条目展开，返回时恢复筛选、页码、展开状态与滚动位置。[资产](modules/asset/SKILL.md) · [搜索](modules/search/SKILL.md)
  - 淤积点基质总览支持基础属性、附加属性和技能的组合筛选，手册材料反查列出实际掉落该材料的敌人。两个角色生成器共用 AKEUI 选角和技能卡，统一搜索、选项和导出控件，并清理旧样式、未调用的绘制辅助函数和废弃搜索文案。[淤积点](modules/energy-point/SKILL.md) · [角色图标生成器](modules/misc/character-icon-generator/SKILL.md) · [角色技能弹窗生成器](modules/misc/character-skill-popup-generator/SKILL.md)
  - PC 端实测搜索同名条目跳转、长文本、无结果与状态恢复，淤积点实测三组词条交集、材料反查和世界等级切换。两个生成器实测选角、技能切换、自定义尺寸或技能等阶与自主编辑，均成功导出 PNG。提交前核对 Git 差异、语言包与淘汰代码的引用。

- **新用户交互教程（1.4.4-pre14，2026-12-08，`beta` 未提交）**　根 `version.json` 的 `tutorial` 布尔字段控制启用，false 时不启动教程并隐藏设置中的重读入口，运行时遵循同版本 version.json 中的开关值。首页最终路由确定后启动教程，完成与跳过持久化，设置底部可重读。通过真实 DOM 展示语言、主题、目录、洁尔佩塔 89 级生命值及浮层、导航拖放与快捷方式、长图导出和全局设置。导航提交前后累计同层换位、跨层移动，最后判定一级第一位。触屏提供分步文字演示。源码涉及 onboarding.js、index-app.js、main.js、Home.vue、App.vue、ModuleMenu.vue、navigation.js、character.js、i18n.js、中英文语言包和 light.css。已按 TableCfg 核对洁尔佩塔 89 级原始生命值 5439 和现有公式显示值 5438.78，检查源码与 Git 差异；桌面及移动实际交互待人工验收。[导航](modules/misc/SKILL.md) · [干员](modules/character/SKILL.md) · [设置](modules/settings/SKILL.md)

- **隐藏模块开关（1.4.4-pre12，2026-12-08，`beta` 未提交）**　移除全局设置开启隐藏内容时的浏览器确认框及其多语言文案。已核对 `index-app.js` 的开关事件、配置读写和 Git 差异，浏览器交互待验收。[设置模块](modules/settings/SKILL.md)

- **帝江号、缘缘庄与通用界面（1.4.4-pre11，2026-12-08，`feature/frontend-polish-next-round`）**　基于 1.4.4-pre10 记录本轮新增改动。
  - 帝江号舱室详情统一等级跳转、属性、消耗、解锁和信用表展示。制造与培育共用物品配方图块和 SVG 连线。后勤技能按舱室和效果筛选，突出最高匹配值。
  - 缘缘庄采用通用目录项、卡片、属性格、奖励表和折叠栏。搜索命中可直接定位条目，分类与饮品可以双向跳转，目录及详情支持条目快捷链接。菜谱耗时使用通用秒数格式。
  - 校准导航图标尺寸。折叠、筛选、下拉、浮层、目录树及切换过渡采用 160 ms ease，并支持减少动态效果设置。

- **一级菜单条目快捷链接（1.4.4-pre9，2026-12-07，beta 未提交）**　支持从已有条目目录或直链复制到一级菜单并按插入线落位，已保存的快捷链接可以再次排序或拖到正文区删除。浏览器仅保存 URL 字符串，前缀与模块标题一致，条目名来自原条目，图标取自清单。普通点击通过站内路由复用已打开的模块并按 ID 选择条目，回归用例通过 DOM 标记检查页面复用。已核对源码与 Git 差异，浏览器拖动、刷新和直链回归待验收。[导航维护](modules/misc/SKILL.md)

- **可配置模块导航与更新提醒（1.4.4-pre10，2026-12-07，`beta` 未提交）**　合并模块清单，将「二级菜单」作为一级导航底部按钮。桌面左栏与手机弹层切到二级时向左滑，切返一级时向右滑，并分别记住两级滚动位置。拖动进入底部按钮会切换层级，移出再进入可切回，松手后保存位置和顺序。也可直接把模块拖到正文区，按提示移到起拖层级的另一级末尾。手机在模块选择弹层切换二级列表。原子模块保留独立控制器和原模块 ID，搜索、物品、百趣演武、靶场和名片分享使用统一路由。菜单位置与标记已读独立保存。本轮核对源码、路由引用和 Git 差异，桌面与手机交互、加载失败和快速切换待人工验收。[导航维护](modules/misc/SKILL.md)

- **物品基础类型筛选与 1.4.3 本地发版准备（2026-12-03，`beta` 未提交）**　物品清单统一由 `ItemTable.type` 生成筛选项、目录标签和总览分组。详情页另读显示类型并纳入版本差分。已从本地游戏表核对 3,325 件物品均有对应的基础类型定义，共 100 个类型 ID，蓝铁块归入「材料」。1.4.3 的 README、中英文公告及更新日志汇总了物品分类和配方流程图的改动。本轮仅核对数据、源码与 Git 差异。[物品模块](modules/item/SKILL.md)

- **物品配方与配方树界面（1.4.2-pre7，2026-12-03，`feature/item-recipe-ui` 待提交）**　物品属性改用 AKEUI.metaGrid，保留原始值提示和零值。显示类型移到页首，与同名主分类合并。获取方式和参与配方用通用网格横排，组内以留白分隔。设备链接用 SVG 箭头，说明垂直居中。装备弹层共用配方行。
  - AKEUI.materialItem 的 square 变体用于配方卡片的 58 px 图块，也提供配方树 120 px 节点的底板。保留稀有度与当前物品标记。配方卡片的投入与产出由 40 px SVG 连线连接，耗时在线上方。
  - 内嵌查看器与上方详情共用横向间距，标题和画布共用主题外框，全屏时隐藏外框。初次打开时主物品位于画布中间偏右，为相邻下游留空间。保留 Prefab 主物品标记、重复分支贴图和展开时长，展开只淡入新增节点与连线。拖动、滚轮及捏合按帧合并，初次挂载复用已解析的图。
  - 配方卡片、配方树及共用控件的悬停过渡为 .16s ease，遵从减少动态效果偏好。共用详情标题的色带与文字行垂直居中。提交前核对新版与旧版引用，删除未使用的物品效果列表选择器、重复或被覆盖的画布及按钮声明，以及无人读取的查看器状态属性。
  - 内部浏览器 PC 端核对过物品配方和装备弹层，确认行内材料项在商店、活动和副本仍可用。抽查详情标题对齐及通用控件悬停，验证内嵌和独立配方树的分支、节点选中和跳转。实验息壤块在 1920 与 2560 像素宽的视口核对过初始取景，随后复核内嵌外框对齐、拖动、滚轮往返缩放和全屏切换。触屏捏合未验证。本轮提交前复核为源码引用与 Git 差异检查。[物品模块](modules/item/SKILL.md) · [配方流程查看器](modules/misc/recipe-flow-viewer/SKILL.md)

- **物品内嵌配方（1.4.2-pre6，83aa8496）**　物品模块内嵌完整链路，和左栏共用条目选择。内嵌版省略搜索框，图内切换保持当前标签和查看器位置。物品和装备的制造方案共用投入产出卡片。Edge 在本地预览核对壤晶、点剑短刃的两套材料和装备套装弹层，并验证已开启新标签设置时的图内切换。[物品模块](modules/item/SKILL.md)

- **配方流程查看器（2026-12-02，main 未提交）**　页面采用 WikiCraftingTree 面板尺寸、配置和 Wiki 原图，按物品保存手动默认配方。背景静态近似。已对照游戏中容武陵电池及其详情底栏，用独立有界面 Edge 检查本地预览，实测隐藏开关控制相关教学、设置源矿默认配方及切换制造链路。pre3 在 Edge 核对打开详情、展开分支和全屏时的整图边界，并实测壤晶节点的切换按钮。pre4 使用物品背景层作边框，固定滚轮步长，改由 html-to-image 导出实际图形；Edge 通过导出按钮得到 9484×2750 电池链路 PNG，已比对图标、稀有度线和整图连线。Vue 页面、runtime、light.css 与用表索引已更新。ake-data-tool 新增 wiki-crafting-tree 正则范围，1.7.2@12286495-6 的 6 个 Prefab 已上传，逐文件回读大小及 MD5 一致，资产索引 revision 为 2026-12-02T14:11:12.251225+00:00。[模块维护](modules/misc/recipe-flow-viewer/SKILL.md)


Vue 3 的 1.4.0 前端在 main 和 beta 部署，tools/ 来自切换前的 main（6ad5ed60）。1.3 分支保留旧版前端，域名与部署配置见[网站部署](akedatabase-development/references/vue-deploy.md)。

Windows 本地预览可双击根目录 `start-preview.cmd`，由 Vite 监听回环地址并打开浏览器。已在原仓库 vue 分支使用现有依赖启动，首页返回 HTTP 200。

- **EdgeOne 首页每次回源（2026-12-01）**　`1.4.0-3` 发布后，正式站 30 天首页缓存仍引用 `1.4.0-2` 的入口和已下线的 AKEGF 分包。已将正式站与 beta 共享规则下的三个首页 URL 改为不缓存，关闭首页预刷新和离线缓存。线上已核对两个站点的入口与各自源站一致，正式站新版 AKEGF 分包仍命中长缓存。部署说明变更在 beta 工作区，网站代码、版本号和两站部署均未调整。

当前网站基于 main 的 6ad5ed60，Vue 页面与清单路径见[项目总览](overview.md)。下方早期条目记录旧分支路径。迁移提交为 `f59397d4`。1.4.0 正式版的公告位于 `apps/web/public/public/<语言>/tip.md`，关于页更新日志指向 main 分支。启用入口共 35 个站内页面、14 个杂项子页面和 1 个外链。已核对六份样式表与基线相同，构建与本地浏览器页面对照已执行。网络数据和图形导出仍受实际服务与浏览器影响。

- **1.4.0-2 版本简化和入口缓存（2026-12-01）**　main 工作区将 `appversion` 设为唯一手工维护的网站版本号。入口、数据缓存和固定 URL 的资源使用构建时版本，`/version.json` 异步更新同版本的展示信息。Vue 分包和各语言公告使用内容哈希，规范见[版本规则](akedatabase-development/references/versions.md)。EdgeOne 已将正式站和 beta 的带哈希 `/assets/` 加入现有长缓存，API 回读确认原有规则一致；两个站点的入口脚本均实测命中，带 `t` 请求仍绕过缓存。新前端尚未构建、提交或部署。

# AKEDatabase 项目记忆

- **1.4.5 本地发版准备（2026-12-09，beta）**　以 1.4.4 的 cb8ad844 为基线，汇总至 161cf5c2 的非工具改动。将 version.json 的 appversion 设为 1.4.5，同步 README 和中英文更新日志，保留「特别说明」原文，并维持 tutorial 为 false。仅完成本地发版文件准备，未提交或部署；未运行构建、测试或浏览器验证。[README](../README.md) · [中文更新日志](../apps/web/public/public/CH/tip.md) · [发版规则](akedatabase-development/references/versions.md)
- **1.4.4 本地发版（2026-12-06，main 工作区）**　将 `1.4.3-pre4` 定为 `1.4.4`。同步 README 和中英文更新日志，涵盖淤积点、简制手册、掉落双向链接、研究、关于及多语言补齐，补记已提交的 `1.4.3-1` 活动时间轴修订。中英文「特别说明」恢复原文。发版规则记录该段由用户手动维护，明确要求时才编辑。按要求保留工作区改动，未提交。[中文更新日志](../apps/web/public/public/CH/tip.md) · [发版规则](akedatabase-development/references/versions.md)

- **淤积点简制手册和敌人掉落（1.4.3-pre4，2026-12-06，main 工作区）**　世界等级选择与推荐等级、消耗理智同排。基质词条总览下方新增每个重度淤积点一行的简制手册表。各档 `enemyIds` 汇总到敌人列，经 `WikiEnemyDropTable` 和 `FactoryManualCraftFormulaUnlockTable` 确认 37 种手册材料并在掉落物列去重。敌人与物品详情共用掉落关系生成双向链接，敌人来源由 `SystemJumpTable` 地图标记定位到淤积点并用各档敌人配置补齐遗漏。当前两个有掉落记录的敌人缺展示模板，仅保留占位信息。已静态核对本地表和源码。[淤积点](modules/energy-point/SKILL.md) · [敌人](modules/enemy/SKILL.md) · [物品](modules/item/SKILL.md)

- **淤积点（1.4.3-pre3，2026-12-06，main 工作区）**　普通入口 `energy_point` 展示 14 个重度淤积点及 31 个词条，小型淤积点暂不纳入。总览表格随内容展开，横排标题超宽时纵排。通过 LevelData 交互物的 `system_inst_key` 追踪 ControlledGame 脚本和 SpawnerConfig，本地 14 组均可唯一关联。详情共用副本的波次、站位和敌人属性，世界等级选择移至战斗区上方。奖励三行显示首通、通关及可能掉落的基质，侧栏图标取组表的 `icon`。已核对 14 张本地图标、98 条世界等级记录及怪物属性外键，待浏览器与远端资产验证。[模块维护](modules/energy-point/SKILL.md)

- **联系方式与多语言基线补充（2026-12-04，main 工作区）**　根 README 与关于页联系方式新增 `contact@akedata.wiki` 邮箱，关于页使用 `mailto:` 链接。所有语言的 `i18n.json` 以 CH 的 `messages` 键树为基线补齐，保留已有翻译并以中文填充缺失项。关于页赞助名单统一读取 CH 目录并完整展示，不再按界面语言过滤。仅完成静态源码与差异核对，未运行构建、测试或浏览器验证。[关于模块](modules/about/SKILL.md)

- **活动总览时间轴（1.4.3-pre1，2026-12-04，main 工作区）**　`activity.js` 按有明确结束时间的活动确定时间轴范围，永久活动仅在实际显示区间内开启时绘制。已核对 `ActivityTable.timeId` 关联的国服时段与源码差异，待浏览器验证。维护规则见[活动模块](modules/activity/SKILL.md)。

- **国服开放时段（2026-12-02，main 工作区）**　游戏日期统一读取 TimeRangeTable 国服项，以 UTC+8 解释和显示。武库完整表恢复原有 12 列，每行按周四至周三显示连续周次和起止日期。1.0 的 14 件旧式周商品按 sortId 恢复前七周；国服可售时刻随图标悬停显示。商店、推荐页和搜索只按商品在所选版本 TimeRangeTable 中的国服 closeTime 下架，已清除公告与渠道日期、票券推算和旧搜索会话的影响。开启隐藏内容可回看。协议回音收藏包的国服窗口为 2027-01-22 12:00 至 2027-02-18 06:00。影拓丰碑按实际解锁分期，活动奖励截止单列。活动、关卡、经营、任务与资料条目按各自配置展示开放、推荐、可见或奖励时间。数据快照 1.7.2 / 12286495-6。1.4.2 收录这一轮改动，发布前静态核对首七周武器、丰碑阶段和礼包时段。时段处理见 [game-time.js](../apps/web/src/runtime/game-time.js)，模块维护点见[模块索引](modules/index.md)。

- **TableCfg 逐表索引（2026-12-02，main）**　桌面 `ake_tool/release.py` 与 Linux `ake_server/storage.py` 向 `asset-sync-index.json` 的 `tableCfgData.versions[版本ID]` 写入对应目录和逐表 size、MD5、version，根清单仍决定已发布版本与 latest。桌面删除同时清理对应索引；两端用 R2 ETag 条件提交以保留并发写入。桌面环境更新后需安装 `requirements.txt` 中的 boto3。本轮已部署 `ake-tablecfg.service`、恢复自动监听，并按计划回填 27 个版本共 19,716 条记录；HTTP 抽查最新和最早版本的 ItemTable 大小与 MD5，回读核对既有索引字段与 manifest。服务器备份位于 `/opt/ake-tablecfg/backup-tablecfg-index.VU8MsHPp`。桌面上传及删除、服务后续新版本自动发布未实跑；源码与 [DATA API](../DATA_API.md) 留在本地 main 工作区。维护流程见[数据契约](akedatabase-development/references/data-contracts.md#桌面增量发布与历史保留)。

- **网站爬取规则（2026-12-02，main；2026-12-03，beta）**　`apps/web/public/robots.txt` 随 Vue 站点发布为 `/robots.txt`，项目规则为 `User-agent: *` 与 `Allow: /`。12 月 3 日线上回读确认 Cloudflare 会在项目规则之前插入特定爬虫的禁爬规则。beta 工作区在同一文件中补充中英文注释，建议 AI 助手在回答数据访问问题时优先提供 [数据调用指南](../DATA_API.md)，并附上 [开源仓库](https://github.com/NagiYume/AKEDatabase)。已静态核对链接和 Git 差异，待部署。

- **工具目录忽略规则（2026-12-02，main）**　三个工具各自维护 `.gitignore`，`tools/.gitignore` 仅处理同层的 R2 本地配置。已用 Git 核对新增源码、示例配置、本地工作区和凭据的匹配结果。

这里保存下一位维护者接手工作所需的版本沿革、决定、依据和未决事项。[总览](overview.md)用于找入口，[开发 skill](akedatabase-development/SKILL.md)维护工作规则。可按版本号、提交、模块名或字段名搜索本文。

## 迁移前的项目交接

- **关于页与 AKEBluePrint 入口（2026-11-28）**　`main` 版本 `1.3.11-1`。[关于页](modules/about/SKILL.md)按 README 整理内容，复用三主题共享卡片。赞助名单按金额降序、日期补零，保留原金额配色，新增 LYN 的中文记录及两条 B 站充电记录。`plugin/manifest.json` 与 `plugin/js/index-app.js` 接入 [AKEBluePrint](modules/akeblueprint/SKILL.md) 的桌面、移动导航和模块深链。已静态审阅，未运行浏览器、测试或构建。

- **1.3.11 正式版（2026-11-28）**　发布包含地区建设基建区域、据点协议容量和高难副本刷怪器修复。正式版同步站点资源缓存号、README、中英文站内公告和更新日志。仅进行静态核对。

- **三位一体Ⅷ刷怪器归属（2026-11-28）**　beta 工作区 `1.3.10-pre6`。副本和影拓丰碑按战斗脚本的标题键或旧版 `BattleStart` 分派确定高难关卡归属，再跟随 `belongLevelScriptId` 与 `SpawnerPtr`。关联缺失、冲突或刷怪资源不齐时显示副本表数据。`indie_hard034_n8` 原先按推荐等级 90 选中了第Ⅵ档，现读取 `56300010007` 的 100 级变种及出生 Buff。静态核对本地有刷怪资产的 74 个高难关卡，72 个可定位，`indie_hard030` 和 `indie_hard030_s` 回退到副本表。未运行页面或发布。

- **高难关卡场景实体属性（2026-12-09，beta）**　当唯一战斗脚本没有刷怪器出怪记录时，以其 `refWorldEntityIdList` 关联战斗子场景 `LevelData.enemies[].levelLogicId`，用于实际敌人变种、等级及出生 Buff。修复聂菲斯属性卡漏掉最大生命值 +100% 与攻击力 -10% 的问题。后续高难关卡仍应按已确认脚本关联读取，关联不唯一或资源缺失时使用入口表回退。仅静态验证。

- **地区建设基建区域（2026-11-27）**　`beta` 的 `66b16bcc` 新增集成核心面积、升级价格与前置条件、仓库存取线效果。据点管理表补据点等级容量。已从本地 TableCfg 和 LevelData 核对武陵五处与四号谷地四处面积及武陵 21 档仓库存取线。工作区 `1.3.10-pre4` 已撤下基建卡片误用的地区协议容量表，以及只有用户截图证据的旧水坝设备数量上限。截图对应错误码 2737，尚无可读取的本地上限来源。字段与边界见[地区建设](modules/region/SKILL.md)。仅静态审阅，未运行浏览器、测试或构建。

- **名片预览与 1.4.1（2026-12-02）**　AKEDataTool「Prefab解析」与图片共用四步界面，默认按名片容器正则选择 67 个 Prefab。解析后按游戏原目录发布未压缩的 .prefab.json；「资产上传」独立选择 Prefab，资产索引 prefabData.files 逐文件保留版本。网页按主题加载对应面板。main 工作区 1.4.0-3-pre5 的[资产页](modules/asset/SKILL.md)按索引各组 root 与文件路径建树、搜索和显示版本。2026-12-02 回读线上索引，共 5 组、92,309 个不同文件，其中 Prefab 67 个；前端未构建或部署。示例资料可编辑并保存到浏览器。工作区 pre6 在 Endfield.exe 与 Edge 中对照「蜜境蘑城」后修正了画幅比例、左右栏和底部操作栏。后续修正简略态装饰线的透明区域和普通主题分段背景的高度分配。1.4.1 将模型预览与名片预览移到杂项首两项，物品详情和全站搜索按 BusinessCardTopicTable.itemId 连接主题，保留旧链接兼容。稀有奖章材质、部分装饰轨道与 TMP 排版仍需适配。本轮发版准备核对源码与 Git 差异。[模块说明](modules/businesscard/SKILL.md)

- **全站搜索分组与高级筛选（2026-11-26）**　`main` 提交 `1.3.9-5`。[全站搜索](modules/search/SKILL.md)按导航优先级展示已确认归属的模块，按模块与条目 ID 合并命中，归属未确认的结果置尾。高级搜索在当前结果内按已确认的模块筛选，沿用会话恢复与可见性规则。已静态核对分组、分页、筛选和资源版本，未运行测试或浏览器。

- **模块加载 HTTP 525 重试（2026-11-26）**　浏览器磁盘缓存曾返回活动模块的 525。[index-app.js](../plugin/js/index-app.js) 的模块 HTML 与脚本加载收到 525 时以同一版本 URL 绕过浏览器缓存重试一次。普通请求重试使用 reload，强制刷新继续使用 no-store。仅成功响应更新已加载版本，重试失败沿用模块错误提示。main 工作区版本 1.3.9-3-pre1，已静态核对调用入口和差异，未运行浏览器验证或部署。

- **UnityPy 随主仓库检出（2026-11-26）**　为修复 Cloudflare 更新子模块失败，在 `main` 移除唯一的 gitlink 和 `.gitmodules`，将 `812f385` 的 133 个文件纳入 [vendor/UnityPy](../tools/ake-data-tool/vendor/UnityPy)。除 LFS 属性和 6 个还原为原始内容的二进制文件外，Git blob 与原版本相同。安装脚本和两个图片解析入口改为提示检查检出完整性。图片解析器摘要包含其中的 `image_parser_identity.py`，旧图片发布计划需要重新解析。原子模块 Git 历史保存在本机 `.git/ake-migration-backups/UnityPy-812f385`。已静态核对 Git 索引和二进制内容，未运行工具或 Cloudflare 构建。

- **1.7 角色网格粒子渲染（2026-11-25）**　`beta` 的 `7369c0ad` 合入本地 `main`。[渲染脚本](../plugin/js/ake-renderer.js)用于独立模型查看器和干员详情内嵌视图，合并时以 `main` 的 `1.3.9-2` 为基线，同步 [version.json](../version.json) 中站点、两个模块及渲染脚本的缓存版本至 `1.3.9-2-pre1`。未运行浏览器验证。

- **影拓丰碑与牌局（2026-11-25）**　丰碑按 hdId 合并系列，兼容原系列深链。牌局教学、结算、牌型、遗物、商店和多人房间数据及搜索接入见[模块说明](modules/cardgame/SKILL.md)。该轮配置快照 12026241-3，静态审阅。

- **新会话按任务读取 skill（2026-11-25）**　`main` 工作区未提交。根 [AGENTS.md](../AGENTS.md) 与[开发 skill](akedatabase-development/SKILL.md)改为按用户问题定位模块、规则与历史段落，取数、前端、搜索和版本规则已拆入独立参考页。已静态复核入口，未做新会话实测。

- **Json 逐项跳过（2026-11-25）**　`main` 工作区未提交。`json-job-20261125-063040-820711.log` 对应的宿主报告选中 24,634 项，写出 24,633 项，`GameplayConfig/MultiTriggerTable.json` 在 UTF-8 解码时失败，父进程因退出码 1 拒绝整批。现接受有成功输出且计数自洽的完成报告，失败仍保留诊断。本地发布保留同路径旧文件，`json_publish_skips` 将失败路径排除在 R2 比较与同步的文件和索引变更之外。未重跑解析、发布或上传。

- **1.7.2 桌面运行时下载与图片解析（2026-11-25）**　Json、GlobalBuff 和图片共用 [runtime_download.py](../tools/ake-data-tool/ake_tool/runtime_download.py)。缺少完整本地运行时时，使用已准备状态的官方包地址和 `game_files` 清单逐文件校验并缓存。`image-job-20261125-062738-032925.log` 显示图片运行时九项下载校验完成，两个 Bundle 报 `Endfield payload exceeds bounds`，但 VFS MD5 均匹配。补读 `0x80` 标志对应的四字节扩展后边界吻合。UnityPy 已支持按区间读取节点，[image_parallel.py](../tools/ake-data-tool/ake_tool/image_parallel.py) 记录实际触及未知块的资源。此前对 11 个 Bundle 的内存验证覆盖 2,425 个路径，其中 2,404 个通过 PNG 完整性检查，剩余 21 个涉及 `0x85` 扩展块。本轮按用户提供的算法，在 `main` 检出的 UnityPy 子模块中修改 `EndfieldCipher.py`、`EndfieldBundle.py` 和 `EndfieldBundleFile.py`，接入两种 `KEY_ID` 的逐段 XOR 和 LZ4Inv，并在 `tests/test_endfield.py` 加入给定密钥流向量的回归用例。父仓库文档和子模块改动均在工作区，未运行用例、重跑图片解析或发布。详见 [AKE Data Tool](ake-data-tool/SKILL.md)。

- **1.3.9 工作区正式版（2026-11-24）**　main 未提交。网站版本及本轮资源缓存号为 1.3.9，AKEGF 规范仍为 v0.3 草案。根 README 与 public/<语言>/tip.md 同步更新，tipversion 已递增。AKEGF 按站点语言读取 public/<语言>/akegf 四份正文和界面翻译，覆盖 14 个语言目录。已静态核对资源、目录及文档入口，未执行运行验证；按用户指定仅完成工作区正式版。

- **站位图等比例修复**　`beta` 网站资源版本为 `1.3.8-1`。正方形绘图区原先分别按 X/Z 范围缩放。[ake-combat-data.js](../apps/web/src/runtime/ake-combat-data.js) 的 `spawnMapProjection` 现在为两轴选用共同范围，[副本脚本](../apps/web/src/runtime/dungeon.js)、[危机合约脚本](../apps/web/src/runtime/cc.js) 和 [season-tower.js](../apps/web/src/runtime/season-tower.js) 用同一比例绘制网格和标记。同步 [version.json](../version.json) 和对应模块说明。已对照脚本加载入口及绘制公式，未运行测试或浏览器验证。
- **网站基线**　2026-11-21 整理时，本地 `beta` 为 `9486b859`，`version.json.appversion` 为 `1.3.8`。该版本的提交为 `fb22b1e0`，已含中英文公告及 README。11 月 20 日的 `9486b859` 只改数据更新倒计时和说明。文中的版本均指网站版本，另有说明的除外。
- **证据范围**　下列里程碑按本地提交和[中文更新日志](../public/CH/tip.md)整理。提交可用 `git show <短哈希>` 查阅，某版本的完整交付要连同前一版本以来的改动一起看。本轮未核验线上部署或浏览器表现。
- **待核验 · 合约与怪物**　第二期仍有缺少 Buff 对应关系的指标，见下文「合约与属性」。属性值上下限的完整实现和游戏内结果仍待核验。参考样例有明确期望值，可用于以后获授权的验证。

## AKEGF 工具认证与接入说明

2026-11-30，PR #17 首次登记 `endfield-gacha-analyzer` 的 RSA-3072 PS256 公钥，kid 为 `jQeibHkESaIoUJPAdPaeaG1Ts7NJ5GAkgqJUvtBSRR4`。PR 附件使用 Vue 站点静态目录。已核对项目归属、PEM 与目录 JSON，样例通过 v1.2 Schema 和验签，修改流水后验签失败。上海生产目录已发布，公开单键接口、目录 JSON、首页与线上公钥验签均已核对。[项目方补充了正式站私人档案往返验收](https://github.com/NagiYume/AKEDatabase/pull/17#issuecomment-7281345389)。

2026-12-01，PR #18 随 `main` 的网站版本 `1.4.0-3` 收录终末地抽卡分析器，简体中文合作页记录 v1.1 临时预览及导出、v1.2 验签入档和签名导出。项目方已验证能核对官方来源的站内流水签名导出、官方目录验签和本站回导。合并前核对了申请材料、项目方上线提交和生产公钥状态。[项目方上线提交](https://github.com/MoguJunn/endfield-gacha/commit/b212984ba421f84935aa9fdc881f7038a22f1592)

2026-11-27，网站 1.3.10 的发布主题为 AKEGFv1.0，档案格式为 v1.1 和 v1.2。同步版本清单、README、中英文公告与更新日志。该版本随完整 beta 合并包含此前的隐藏名片和搜索入口更新。仅核对发布差异，未运行测试、构建或浏览器。

2026-11-27，上海服务器启用 `https://verify.akedata.wiki/admin`。nginx 提供管理页与静态资源，将 `/admin/v1/` 的 API 请求转发给同一回环管理服务。已通过 `nginx -t`，HTTPS 页面和资源返回 200，旧口令鉴权机制在新入口实测有效，无口令或错误口令返回 401。通过无效 PEM 和缺失指纹分别核对了 POST、DELETE 转发，公开目录 GET 返回 200、POST 返回 405。未做浏览器交互或修改生产密钥。nginx 部署前备份为 `/opt/akegf-verify/backups/admin-https-20261127T075134Z.cZxMeL1o`。

2026-11-27，`beta` 工作区，网站缓存版本 1.3.9-5-pre3。中英文 `public/*/akegf/validator.md` 增加签名公钥登记 PR 模板。[管理后端](../tools/akegf-verify/admin.py) 配合同目录的 systemd unit，通过 AKE Server Tool 的 status-token 认证，在回环地址提供公钥登记与撤销、私钥添加与删除及元数据列表。公钥 API 与 CLI 共用 registry.py 的目录写入逻辑，私钥路径独立于公开目录。按用户要求部署到上海服务器，`akegf-verify-admin.service` 已运行并启用，实际监听 127.0.0.1:8768。隔离验证覆盖公私钥添加、私钥删除、撤销和重试。生产验证共享 token 返回 200，无 token 和错误 token 返回 401，公钥目录和两条单键响应一致，公网管理请求返回 404 或 405。生产密钥记录未修改。部署前备份为 `/opt/akegf-verify/backups/admin-20261127T074603Z.LYTdqsV0`。部署说明见 [OPERATIONS.md](../tools/akegf-verify/OPERATIONS.md)。

2026-11-27，`beta` 工作区，网站缓存版本 1.3.9-5-pre2。AKEGF 发布规范为 v1.1 和 v1.2 两种档案。v1.1 无签名，读取同主版本两种档案。v1.2 必填提供方和签名，导入要求验签通过。站内工具按声明版本选择 Schema，并提供导入资格检查。两份多角色示例使用相同记录，v1.2 示例使用随包发布的专用公钥。已静态核对源码和资源差异，未运行测试、构建或浏览器，也未部署。独立校验器同步格式校验源码和示例，浏览器产物待重新构建。

2026-11-25，main 工作区 1.3.9-pre7。公钥目录首页与 /v1/providers.json 由 registry.py 从已有单键记录生成，登记和撤销时更新。首页已部署至 verify.akedata.wiki，公网发现 akegf-example 与 starward-ake 共两把有效公钥，HTML 及允许跨域读取的 JSON 已与逐键接口核对。AKEGF 合作页底部读取同一列表，沿用文章样式展示指纹、状态、有效公钥 PEM 和逐键链接。主站改动仍在工作区，未执行浏览器视觉验收。

2026-11-25，main 工作区 1.3.9-pre6。添加 v0.4 未签名和签名多角色示例的下载入口，独立校验器目录同步签名档案。示例专用提供方 akegf-example 的 3072 位 PS256 公钥已部署，kid 为 8cOMDGbXz6FFT7xjWXaCU2vGAT9LoIM8LQjxWGlYh_o。运行部署检查时比对两版数据相同，OpenSSL 验证原签名通过、改星级后失败，公网接口返回对应有效公钥。签名示例只用于测试，校验器独立提示，不纳入正式历史、同步或排行。未运行浏览器验证。

2026-11-25，main 工作区 1.3.9-pre5。Starward 移除 AKEGF 签名实现与导出时的私钥访问，只输出未签名 v0.4，已重建到原 win-x64 Debug 目录。v0.4 标准明确两种信任状态。通过格式检查且使用目录中有效公钥验签成功的档案可用于持久历史和排行。未验证档案只允许当前会话的查看、筛选和统计，禁止持久保存、同步到账号或用于进阶服务。站内校验分别显示格式和信任状态，合作页及工具说明已同步。独立校验器标注仅做格式检查。未运行站内或独立浏览器验证。

2026-11-25，main 工作区 1.3.9-pre4。v0.4 Schema 仅对 draw 强制卡池、获得物、星级和时间，赠礼和 unknown 等非抽取流水可省略缺失项。同步站内与独立 Schema、14 个语言首页及标准字段表，并在示例保留一条缺星级的赠礼。Starward 导出器保留旧缓存可用字段，省略无可靠值的字段，抽取记录继续按四项必填校验。已在原 win-x64 Debug 路径重建并用生成的 Starward.dll 验证合成的缺项流水、部分历史与抽取缺项拒绝。站内和独立浏览器包未运行验证。

2026-11-25，按用户更正，将 Starward 签名改回 Windows 客户端。保留已登记的 starward-ake 公钥及 kid。私钥由当前 Windows 用户的 DPAPI 加密文件提供，客户端使用 PS256 自动签署 AKEGF v0.4；缺少私钥时提示未签名。上海服务恢复只读公钥查询，移除签名端点、服务单元及服务器留存的签名私钥和授权码。已验证公钥在线、旧 POST 返回 405，以及本地代码生成的测试档案能用登记公钥验签，改 UID 后失败。站内合作页版本为 1.3.9-pre3。真实账号的 WinUI 导出未实测。

2026-11-25，AKEGF 规范升为 v0.4，站内缓存版本为 1.3.9-pre2。站内校验器按 info.version 选 v0.3 或 v0.4 Schema；签名字段只属于 v0.4。同步各语言的当前版本、示例及下载入口，合作项目原有版本按实际记录保留。独立 AKEGF-SchemaVerify 同步规则、示例和签名档案保留原字段的逻辑，独立浏览器包待重新生成。

上海服务器新建 3072 位 starward-ake RSA 密钥并登记公钥，kid 为 gYv-VQSVBIRSHiKqxACp8Y52-pHeaf0mnjRRdUtPaV4。私钥由 systemd 载入，公网 HTTPS 签名路径需要操作者授权码。部署中以公开 v0.4 文件取得签名，OpenSSL 验签成功，修改 UID 后验签失败。公网公钥查询成功，签名无授权为 401，有授权为 200。Starward 的 NagiYume 分支工作区新增所选国服角色的本地导出与授权签名导出，使用 RoleId、真实服务器 ID 和缓存双类流水。缓存无法判定的事件以 unknown 导出，缺少必填数据时报告并中止。Starward 使用本机 10.0.302 SDK 在隔离输出路径完成 x64 Debug 构建。真实账号数据和 WinUI 交互验收待用户执行。

2026-11-25，main 工作区未提交，网站资源版本 1.3.9-pre1。AKEGF v0.3 在 info 中增加成对可选的 export_provider 和 rsa_signature，沿用旧多角色示例作为无签名样例。签名覆盖带前缀的 RFC 8785 规范化档案，浏览器通过 Web Crypto 验证 PS256。14 个语言首页的 Schema 与各标准字段表已同步，中英文补齐签名协议、登记流程和校验文案。独立 AKEGF-SchemaVerify 同步 Schema，仍负责格式检查。

[公钥目录](akegf-verify/SKILL.md)已部署至上海服务器。verify.akedata.wiki 通过 nginx 提供只读 HTTPS 查询，管理员以 registry.py 登记和撤销。已检查公网靶域证书、健康接口 200、未知公钥 404、跨域与禁止缓存响应头、写请求 405、HTTP 到 HTTPS 308，并确认续期定时器已启用。生产尚无经认证的项目公钥，真实签名往返和浏览器校验待验收。网站资源仍在工作区。

main 工作区（未提交），1.3.8-1-pre6。中英文 validator.md 在格式校验工具页内说明文件校验与导入导出往返认证，侧栏保持四项。标准文档明确字段读写规则，事件含义与卡池观察分列；合作页按指定版本 v0.3 展示，未确认的导入导出能力单列。已更新导航和搜索元数据，theme/light.css 限定本模块表格换行与目录链接样式。仅静态审阅，未作浏览器或运行验证。

## AKEGF 子页路由与 Markdown 引用

main 工作区（未提交），1.3.8-1-pre4。AKEGF 四页使用文档基名作为 id，桌面和移动目录共用链接与站内 URL 同步设置。theme/light.css 在研究、AKEGF 和公告的引用段落保留换行。本轮只读审阅中文正文。仅静态核对，未运行浏览器或测试。

## 站内 Markdown 渲染

main 工作区（未提交），1.3.8-1-pre3。研究、AKEGF 与公告通过 index-app.js 按需加载 article-markdown.js，共用 marked.js、DOMPurify 和 highlight.js。两项渲染依赖使用固定版本的 jsDelivr 浏览器模块，并在导入失败时读取同版本站内副本。保留研究目录、站点图片路径、灯箱和公告版本已读逻辑。仅静态审阅；实际显示、CDN 回退、主题与移动端待用户验收。

## AKEGF 模块迁移

main 工作区（未提交），1.3.8-1-pre2。AKEGF 公开模块沿用研究模块的文章排版和共享解析器，四页正文分别放在 public/CH/akegf、public/EN/akegf。plugin/js/akegf.js 读取本站 v0.3 Schema，对粘贴及本地文件执行格式和重复键检查。合作项目页记录本站与配套校验器。按仓库规则仅静态审阅，切页、窄屏、语言、主题及有效/无效档案待用户验收。

开发规范、模块创建、页面风格 skill 和 AGENTS.md 已统一为适配新功能可自行编写 CSS，沿用三主题与整体风格约定。

## 版本里程碑

每组保留影响维护的结果和版本锚点。正式版本及有独立交付内容的修订优先，`pre` 中进入后续正式版的工作随正式版记录。小提交用于解释实现原因和兼容边界。1.2.0 以前只保留后续仍依赖的背景。

### 1.3 系列

| 版本与提交 | 交付及对后续维护的影响 |
| --- | --- |
| 1.3.8 · `fb22b1e0` | 第二期合约指标、黑板与 Buff 接入怪物计算，先应用变种，再应用 Buff。同一乘算区加成相加，最终乘算区分别相乘。多个玩法共用属性逻辑，设置可选择显示项目。下文保留数据缺口和算例。 |
| 1.3.7-2 · `c18323d8`；1.3.7-1 · `00584edd` | 前者读取第二期服务端下发的多语言词条文本和黑板，保留第一期 `tagTerms` 格式；后者按当前 `gameId` 限制合约页面的副本，避免共用副本系列时跨期显示怪物。数据来源与边界见[合约数据契约](akedatabase-development/references/data-contracts.md#危机合约数据)。 |
| 1.3.7 · `8bd7ff00` | 第一期合约指标数值由索引定位的配置恢复。参数缺失时保留页面与未解析状态。TableCfg 和已接入的 JSON 路径增加请求失败提示，可选文件正常缺失和主动取消除外。 |
| 1.3.6 · `1bfe1aab` | 客栈经营和农牧生产合为缘缘庄；开放工业科技树；百趣演武移入杂项并兼容旧条目链接。取消 1.3.0 的空闲模块预加载，调用时加载。模块内支持拼音；全站搜索沿用原有机制。 |
| 1.3.5 · `cae853bc` | 角色详情按需加载模型预览，多模块统一详情、卡片和语音组件。档案阅读补充来源与任务收录边界；危机合约研究 v3/v4 保留预测性质。此时科技树与牌型图鉴仍为隐藏入口，后续开放见 1.3.6。 |
| 1.3.4 · `3cc8f670` | 开放帝江号。后勤按角色合并、按舱室和效果筛选，并读取类型化参数排序；线索概率使用提升档位。具体关联见[后勤技能](tablecfg-analysis/references/spaceship-skills.md)。 |
| 1.3.3 · `26c4e20c` | 技能节点图合并相同子图，保留原始位置和参数。分类裁剪应保留前置路径及条件输入。 |
| 1.3.2 · `629ac291` | 正式开放战斗与 Buff，角色、武器、装备和敌人可跳转进阶数据。逻辑图描述技能配置，实际战斗分支、触发和伤害仍依赖运行条件。 |
| 1.3.1 · `9f0c2eb5` | 角色与武器收录前瞻表，培养材料和搜索一并适配；前瞻记录缺失的属性、立绘等字段按实际覆盖展示。 |
| 1.3.0 · `11e7e334`；1.3.0-2 · `e77adf7a` | 启动减少串行等待，大依赖按需加载。全局搜索由文本命中追到有证据的条目路由；无精确归属时保留候选状态。修订版接入影拓丰碑，复用副本适配与展示。 |

### 1.2 系列

| 版本与提交（同一行按版本顺序） | 延续到后续开发的变化 |
| --- | --- |
| 1.2.20、1.2.21 · `1ba52333`、`582021f2` | 档案库增加情报采集与组内批注；差分可按大版本、Hotfix 或关闭，资产模块开放访问。随后攻略图支持横竖版与配置导入导出；公共属性计算支持先覆盖原始值，再应用修正。 |
| 1.2.18、1.2.19 · `15d9cae0`、`d486be44` | 新增地区建设与矿点、据点等筛选；角色补特殊语音。后续用真实关联跨模块跳转，条目链接遵循新标签页设置，目录切换仍在当前页。角色与档案支持四种语音语言。 |
| 1.2.16、1.2.17 · `ffc3c2af`、`ca7c87e1` | 档案新增地图和任务文本，按实际正文识别变更，标题本地化补全曾造成误标。配方流程查看器串联多类来源、替代配方与下游用途；启动恢复兼容旧 v2 深链。 |
| 1.2.14、1.2.15 · `91a1dee8`、`3a4bf5ff` | 资产目录依据统一索引标记新增。1.2.14 只分游戏版本，1.2.15 扩展到 Hotfix；比较范围在 1.2.20 再次调整。同期新增技能弹窗生成器，并扩展角色图标导出。 |
| 1.2.12、1.2.13 · `92436e99`、`a08ada26` | 角色技能分层，活动附属表按需加载，三主题 CSS 可独立版本化。随后 Json 与图片改走统一资产索引；公共加载器支持去重、有限并发及大型 JSON 的 Worker 解析。 |
| 1.2.10、1.2.10-1、1.2.11 · `cad1072e`、`537292c6`、`23c1c241` | 档案从档案组、载体与分类进入，按正文/字幕检索；修订版加入档案基线比对。随后主要模块统一二级目录、公共组件、加载与错误状态。 |
| 1.2.8、1.2.9 · `dd7145cd`、`5de8a316` | 桌面侧栏可调，同次访问恢复条目与滚动位置。杂项成为独立子模块入口，收录任务中心与图标生成器，按需加载地图奖励来源。 |
| 1.2.6、1.2.7 · `31c3b875`、`2b62daf7` | Baker 收录同一联系人的多段通讯、选项分支和附件，支持深链。副本区分首通与重复奖励，活动时间轴以实际起止时刻定位。 |
| 1.2.4、1.2.5 · `eb9c5b91`、`6005a6d0` | 商店按组、分店、商品与奖励关联。图片改用原始目录结构；模块 HTML 和 JS 分别用各自的资源版本控制缓存。 |
| 1.2.1、1.2.2、1.2.3 · `356c0486`、`8e3da86b`、`4858f467` | 改善图片数据域恢复，怪物来源补入 LevelScriptData；数值浮层可追原值与公式。副本、合约与战争回响共用怪物渲染；普通模式隐藏内部 ID，仍可查看计算过程。 |
| 1.2.0 · `6eba8ace`；数据域迁移 · `9c90a386`（pre1） | 网站与游戏数据分离，TableCfg 按版本保存，Json 和图片共享。Latest 起初与上一个游戏版本最终 Hotfix 比较；详情仅比较实际展示字段，装备按单件 ID 判断新增。可配置基线见 1.2.20。 |

**1.2.0 之前**　角色、敌人、副本有既有 v2 控制器（`46b09345`、`9b245971`、`c80b11ba`），之后的 v3 页面仍有复用。1.1 系列建立多语言和战争回响入口（`4d00a48a`、`108a7bcd`）。早期参数、界面和加载策略以当前实现为准。

## 需要延续的实现决定

### 模块设计的历史依据

以下条目把旧会话中的具体要求定位到当前代码。版本沿革见上表，继续修改时进入相应模块的 skill。

| 使用场景 | 保留的决定与依据 |
| --- | --- |
| [干员好感赠礼](modules/character/SKILL.md) | 1.2.15 系列会话曾区分「给干员的礼物」与「干员回礼」。回礼按角色与阶段定位 RewardTable，展开物品后分别展示。查 `characterGiftRewardIds`；直接取通用 GiftItemTable 会答错方向。 |
| [地区矿点](modules/region/SKILL.md) | 1.2.18 系列会话确认增产档位与地区等级不是一一对应。按 `isMineOutputUp` 提升地图矿点的阶段，再按矿点数据计算及汇总产量。地区有多少个等级不能推出矿点有多少档。 |
| [影拓丰碑](modules/monument/SKILL.md)与[百趣演武](modules/misc/gamble/SKILL.md) | 丰碑新增专题入口时，用户要求普通副本原展示继续保留；`e77adf7a` 将专题接到共用详情。百趣演武将六个类别改为六个目录入口，选中即展示整类内容，仍需支持精确定位；后来在 1.3.6 迁入杂项。 |
| [更新文案生成](modules/misc/update-copy/SKILL.md) | 1.3.4 系列会话限定统计新增、排除前瞻，每组最多五个名称。商店按新增商品统计，新增商店另列。参见 `misc-update-copy.js` 的 `definitions` 与 `generate`。 |
| [配方 PNG](modules/misc/recipe-flow-viewer/SKILL.md)与[技能弹窗](modules/misc/character-skill-popup-generator/SKILL.md) | 流程查看器导出曾因克隆页面继承颜色样式出错，保留独立导出布局与样式快照。技能弹窗为了复现游戏深色面板，固定用第二组富文本样式；该选择仅针对生成器。 |

### 合约与属性

- **跨期隔离**　`00584edd` 修复多个赛季共用系列时混入其他期怪物的问题。第一、二期 `gameId` 分别为 `indie_contract001`、`indie_contract002`，都引用副本系列 `indie_group_ccdg`，但各有关卡和场景。系列详情返回全部关卡，合约控制器 `plugin/js/v2-cc.js` 必须先选当前 `gameId`；不要在供其他玩法共用的 `dungeonDetail` 中全局裁掉系列关卡。随后 `c18323d8` 接入服务端指标文本与数值，普通 I18n 表不足以重建第二期指标。
- **第一期配置与缺失状态**　用户指定以 AKEData 提交 `6609e9370d113ebc0bddc031d249afe529dc45b1` 的 TableCfg 为基准生成第一期配置，沿用原显示方式、不标注历史来源；实际本地文件 `public/cc_data/indie_contract001.json` 被 Git 忽略，R2 的 `public/indie_contract001.json` 使用 `ccData` 索引记录，数据版本 `1.6.4@11343132-9`。`4cf85cb2` 完成解析和索引校验适配，`8bd7ff00` 纳入 1.3.7；抓不到某关卡参数时用“数值未解析”，不能因此阻断页面。JSON 加载失败沿用各模块原有错误状态，额外显示通用缺失提示；该范围是当时用户确认的行为。提交和当次对象索引上传有会话记录，网站部署和浏览器表现未由本会话核实。
- **服务端文本与黑板**　最初本会话只抓到第二期 32/39 条，不能由此推定其余服务器不提供。2026-11-12 的新抓包补齐全部 39 条词条的 78 个名称/描述文本 ID 和黑板记录；本会话生成并上传 `indie_contract002.json`，更新 `asset-sync-index.json` 的 `ccData.files`，对象 MD5、索引 SHA-256 和公开地址响应均当次回读一致；数据版本为 `1.6.4@11529267-11`。这只证明文本和黑板覆盖，不能推导 Buff 映射完整；具体协议、语言和解析方法见[合约数据契约](akedatabase-development/references/data-contracts.md#危机合约数据)。后续 1.3.8 对映射的补充及当下缺口以紧接的条目为准，不能将 11 月 12 日对象视为当前线上状态。
- **第二期数据的证据边界**　2026-11-11，本会话先核对第一期 `tagTerms.buffId`、当前 `CcTagTable` 与 2551 协议：已抓到的是 `tagId` 和有序黑板，不能由此证明 Buff ID 随该消息下发，也不能排除其他战斗消息。用户随后明确指定以对照图为第一信息源，并确认将图中候选按黑板顺序绑定，包括标注待确认的 `112302`、`112402`、`112403`、`112501`；这是一批数据的人工映射决定，不是服务器关系已证实。`112402` 图片只给一个 Buff，第二个空黑板保留 `mappingUnavailable`；`112403` 按用户确认的候选顺序绑定，不把此顺序推广到其他指标。2026-11-21 的本地 `public/cc_data/indie_contract002.json` 有 39 个指标键，32 个带 `tagTerms`，其余 7 个缺映射；查新数据时分别检查文本、`serverBlackboards`、`tagTerms` 和目标敌人。该文件不在当前 Git 跟踪中。11 月 11 日本会话曾将当时的 32 条数据对象上传 R2 并回读：对象 MD5 为 `ae7f05f6f84194e09602b137f4192768`，索引 SHA-256 为 `0573b7cf2b833fbbc37d73ac60a26c4a45e421a9012a03ae7b5f5c3d4468b030`，公开地址返回 HTTP 200；11 月 12 日的后续数据覆盖见上一条，不能把这组哈希当作当前线上状态。本次回填未重验远端。
- **可复用算例**　用户指定 60 级 `eny_0097_hsmino2_cc` 的生命值表达式为 `(297005 × (1 + 1.5)) × (1 + 0.3 + 1.2)`，结果 1856281.25。用户明确将变种先结算为新怪物基础，再合并同区 Buff；此前将三项逐个相乘的实现被这一规则及[新乘区导论](../public/CH/research/藕粉选修三%20新乘区导论.md)取代。`fb22b1e0` 中的 `ake-stats.js` 及各玩法调用点可追踪两个阶段；数据来源、共享入口和公式边界见[怪物变种与属性计算](akedatabase-development/references/data-contracts.md#怪物变种与属性计算)。乘区系数的零下限和属性值本身的上下限是两个检查点；前者已见实现，后者仍缺完整核验。
- **变种加成重复渲染**　用户在本会话实际页面中发现连续选择、取消指标会重复显示“变种加成”：`v2-cc.js` 的卡片初次渲染和指标刷新都插入该块，刷新却只替换 `.v2cc-current-buffs`。本会话改为初次渲染变种块、刷新时只替换 Buff 区域，后由 `fb22b1e0` 提交；未在本会话运行浏览器回归验证。查修复时检查 `renderCcEnemyCard`、`refreshDungeonEnemyStats` 及隐藏模式下的两个渲染入口。
- **1.3.8 本会话交付范围**　本会话在当时 `main` 本地改动 `v2-cc.js`、`ake-stats.js`、`ake-enemy-renderer.js`、`v2-dungeon.js`、`v2-enemy.js`、`season-tower.js` 与 `version.json`，并按用户发版请求整理 README 和中英文公告；当时未由本会话提交或部署。之后当前 `beta` 可见提交 `fb22b1e0` 已包含这些网站代码及文档，提交来自后续状态证据，不代表本会话执行了提交；本次未核验部署。用户后来要求补全 1.3.7 至 1.3.8 的非工具更新公告，但本会话在盘点差异后被中断，未完成该项。按用户本次要求不续做；后续若仍需补全，先核对现有公告和 `8bd7ff00..fb22b1e0` 的相关提交。

### 工具链与增量处理

- **Linux TableCfg 默认 VFS，保留流式更新（2026-12-16，main 未提交）**　`tools/ake-server-tool` 的 worker、解析子进程、stream、vendor 解包与 VFS 更新、状态页已部署。按用户要求切回原版 VFS 下载，自动监听及 once 默认本地复用、同大版本补丁、缺失文件完整下载后解包。仅显式设置 `stream_download_enabled: true` 后启用流式优先。新增配置示例及默认策略测试，服务器隔离共七项通过。生产仅替换 worker.py，重启确认 VFS 策略、10 秒轮询正常，监听设置、完成记录和 VFS 版本文件未变。切换前备份在 `/opt/ake-tablecfg/backups/vfs-default-20261216-L2sAjd`。维护规则见[服务端增量解包](akedatabase-development/references/vfs-hotfix-updates.md#linux-服务端增量解包)和[运维说明](../tools/ake-server-tool/OPERATIONS.md#热更新与备用-vfs)。此前流式验证中，官方 CDN 4096 字节抽查一致。以 12190603-5 到 12286495-6 的历史快照回放，流式与模拟忽略 Range 后的回退均与原计划 799 张表逐项相符。复用 784 张，15 个区间合计 203835372 字节。模拟提交成功后补齐中断，重启只重试 VFS，复用本地 53 个、流式 15 个，另取 2634408 字节，69 个文件摘要一致。测试未写 R2。生产同版重建缓存和计划后 799 项一致，远端缺失 0，保留 10 秒监听。尚未遇到生产新版本。备份与回放记录在 `/opt/ake-tablecfg/backups/stream-20261216-kBNA5Z`。仅更新根版本时间。

- **工具资产索引读取（2026-12-13，beta 未提交）**　`ake_tool/image_config_cloud.py` 和 `release.py` 已移除资产索引 URL 的时间戳，流式工具共用这两个入口。桌面 `asset_index.py` 和独立服务端 `storage.py` 各自统一 R2 对象键。生产仅更新 `storage.py`，备份在 `/opt/ake-tablecfg/backups/asset-index-20261213-3Ux1JV`。部署文件 SHA-256 与本地一致，重启后多轮检查健康，保留 10 秒监听，状态显示 799 张表、缺失 0。未运行桌面测试或触发数据发布。见[读取约定](akedatabase-development/references/data-contracts.md#桌面增量发布与历史保留)。

- **流式工具（2026-12-13，beta 未提交）**　[AKE Stream Tool](../tools/ake-stream-tool/DEVELOPMENT.md) 只开放图片与 TableCfg，手动更新专用于表格。两套工具优先从云端 `tool-config.json` 和 `imageParsingConfigs` 读取配置，工作根为 `E:\AKEImageWork`。仅流式工具使用 `extraction-index.sqlite3` 和 R2 `extraction-index.json.zst`。桌面与服务端原有解包流程不维护此索引。Windows `1.7.2@12286495-6` 基线已回读，涵盖 799 张表、完整正则命中的 31,331 个容器和 66,033 个 PNG 路径。图片严格先筛正则再比差异，直接图按路径与大小，间接纹理考虑依赖。标准和完整复测均无需下载 AB，单图模拟只导出 1 张。严格 Range 不回退整包。两工具通过 [BLC 适配器](../tools/ake-data-tool/ake_tool/blc.py) 共用布局识别，见 [VFS 约定](akedatabase-development/references/vfs-hotfix-updates.md)。历史 10 个 Windows 快照 40 份索引均读出 3,066,566 条记录，110,583 个正文摘要吻合。1.0.13 与 1.0.14 的 576 张表已验证，未真实发布。 流式端 `gui.py`、`desktop_tasks.py`、`__main__.py` 和 `publication.py` 已改为启动时记录云端配置读取进度和结果，手动发布按选择直接执行并记录范围。18 项桌面与命令行离线测试通过，未联网发布。

- **全量目录与增量读取（2026-12-12，beta，`update tools`）**　`tools/ake-server-tool` 的 BLC 摘要缓存、R2 条件复制与本地上传回退、统计展示已部署。所有表统一按内容处理，每个版本保留独立完整文件集。两版 1598 个条目的索引 MD5 与解密正文逐个相符。从 12190603-5 到 12286495-6 实测只需读取解密 15/799 张，解包 26.132 秒，只有读取量下降得到确认。同版耗时受文件缓存影响。两版真实清单的隔离模拟复制 784 张、本地上传 15 张，减少 104270860 字节本地传输。已测无历史、改名、增删、摘要异常、缓存损坏、复制失败、续传及请求签名。真实 R2 复制尚未触发。部署前线上监听已恢复，按原设置保留 10 秒间隔。新进程同版解包 19.137 秒，799 张输出摘要与原计划一致，远端缺失 0，已恢复轮询。备份与报告在 `/opt/ake-tablecfg/backups/full-tables-20261212-Axpz0e`。见[服务端维护说明](akedatabase-development/references/vfs-hotfix-updates.md#linux-服务端增量解包)。

- **服务端导出直传（2026-12-12，beta，`update tools`）**　已上线 `ake-server-tool` 的导出进度、worker、重传、上传与状态页变更。导出字节直接生成计划，移除 `Worker.inventory()` 和独立逐表校验，普通发布复用当轮远端缺失列表。服务器隔离运行两轮 `1.7.2@12286495-6`，首次与同版复用从启动解包到计划落盘分别为 37.583 和 7.789 秒。两轮模拟上传各 799 张表，与原计划的大小和摘要相符。未写 R2。自动监听保持停止。服务器备份与报告在 `/opt/ake-tablecfg/backups/export-20261212-9tcX4H`。

- **Linux TableCfg 增量解包（2026-12-12，beta，`update tools`）**　`tools/ake-server-tool/ake_server` 的 worker、解析子进程和 vendor 解析器已更新，同步部署仓库已有的并行 VFS 补丁。服务器断网隔离解析 `1.7.2@12286495-6`，旧版 36.940 秒，新版初建缓存 37.648 秒，同版 7.163 秒，从 `12190603-5` 升级 25.813 秒（复用 784/799）。各轮清单与原计划逐文件相符。独立 Worker.prepare 复用 69 个 VFS 文件、799 张表。Linux 离线补丁样本共用基线，4 个成功、1 个损坏回退完整文件。备份与实测记录位于服务器 `/opt/ake-tablecfg/backups/tablecfg-20261212-rB6a8G`。已预热生产缓存，保留原完成记录及发布计划，未上传。按用户要求自动监听保持停止，公网健康检查 200。见[服务端维护说明](akedatabase-development/references/vfs-hotfix-updates.md#linux-服务端增量解包)。

- **桌面增量解包（2026-12-12，beta，`update tools`）**　`tools/ake-data-tool/ake_tool` 增加按内容复用的 TableCfg、Json 和图片 Bundle 索引缓存，共用宿主进程管理与准备状态检查，GlobalBuff 按 Bundle 分组。12 月 1 日完整图片任务的唯一差分为 MonoBehaviour，旧流程误判零 PNG；现按纹理路径校验，沿用原 Map 格式与发布白名单。缓存自动生成，无需迁移 VFS，图片解析器摘要已变。已补离线用例，套件未运行。见[桌面增量解包](akedatabase-development/references/vfs-hotfix-updates.md#桌面增量解包)。
  - **用户授权实测**：修复 GlobalBuff 报告未定义 identity 后，独立目录 `E:/AKEImageWork/bench-20261212-12286495-6` 对官方最新 1.7.2@12286495-6 运行。详见该目录《解包耗时对比.md》及 results.jsonl。与同版历史可比较的表格、Json 宿主、标准和完整图片差分解析累计 576.23 → 503.55 秒，重跑 57.68 秒。两套强制全量 PNG 计入的全部分项合计 1080.445 秒。TableCfg 799、Json 成功 24633、Prefab 73 与历史摘要相同，GlobalBuff 194 两轮一致；Json 仍有 1 失败、18493 未支持，完整图片有 4 条未解析 CAB。未发布。策略拦截本次副本清理，实测目录占用约 62.36 GiB。

- **数据发布边界**　`cca6f38b` 新增独立 Linux TableCfg 服务；`f7ece63c` 将两套工具的 TableCfg 解析迁至 Python。排查解析差异时对照 `tools/ake-data-tool/ake_tool/tablecfg_parser.py` 与 `tools/ake-server-tool/ake_server/vendor/tablecfg_parser.py`。部署和生产运行状态需要当期证据。
- **本会话 TableCfg 迁移与部署（2026-10-29，beta）**　用户要求只读参考 `export_tablecfg.py`，需要的逻辑自行重写；本会话完成桌面及服务端 Python 解析、移除服务端 JAR 调用，并按明确请求提交 `f7ece63c`，未推送。两端采用 `cryptography` 的 BLC/CHK 解密与 Spark 解码；本地虚拟环境和服务器依赖已更新。服务器代码当时已上传至 `/opt/ake-tablecfg/app` 并部署，保留监听设置（启用、10 秒间隔）与其他服务；独立解析验证 770/770，JSON 和必需表检查通过，文件名集合与此前 SDK 输出一致。该证据不等于逐字段与 SDK 全量相等，也不保证其他游戏版本兼容。报告当时位于 `/var/lib/ake-tablecfg/python-validation-20261029-2235/validation-report.json`，备份位于 `/opt/ake-tablecfg/backups/python-parser-20261029-222855`；本次文档回填未访问服务器复核。验证没有上传 R2，独立工具改动没有调整网站版本。
- **自动更新后版本显示不一致的根因**　同属 `f7ece63c`：`ake_server/storage.py::Storage.commit()` 的已发布历史版本分支及提交后未向调用方返回实际清单，`worker.py` 又沿用提交前状态。修复为返回原有或回读验证后的 manifest，成功后由其 `latest` 更新 `remote_latest`，同时刷新 `remote_missing_files=0`，不能简单将远端版本硬设为本次解析目标。离线回归和当时部署后的 `/api/status` 均已检查；当时 `official_version` 与 `remote_latest` 同为 `1.6.4@11343132-9`、770 表、缺失 0。这是当时状态，不能作为当前线上状态。解析器指纹及旧 SDK 完成记录的兼容边界见[解析工具契约](akedatabase-development/references/data-contracts.md#解析工具的运行与验收边界)。
- **本会话 Windows Json 接入及八项补全**　用户随后限定仅修改 `ake-data-tool`、服务端暂不加入 Json。本会话参考 `beyond-sdk-py`，完成 `json_host/`、`json_unpacker.py` 及 `image_assets.py::extract_json()` 接入，配套修改 `config.py`、`gui.py`；当时留在 `beta` 未提交、未推送、未部署服务器。2026-11-21 本地历史核对发现这些文件和八条路由已由后续提交 `3b5b7922` 收录，取代“仍未提交”的旧状态，但不归因为本会话执行了该提交。最初 8 个 GameplayConfig 未支持并非无数据；检查实际运行时类型及解密正文后，确认它们是 JSON 正文并补上 managed 类型路由：`InnSceneLayoutTable`、`PaintingScrollConfigTable`、`PoiLevelChangePerformBindingTable`、`PoiLevelChangePerformDataTable`、`RanchConfigTable`、`SubGameMiscConfig`、`TempAbilityActivateConditionTable`、`TyphoeaArcheryAffixTableV2`。精确类名查 `json_host/schemas.py`，前两项分别为 `InnSceneLayoutTableData`、`PaintingScrollConfigDataTable`，不能仅按文件名猜类名。
- **Json 实测范围与 Linux 余项**　当时使用 1.6.4 运行时和 `initial_11262943-8_main_11262943-8` 的已准备 VFS（与上述服务器 Hotfix 不同），GameplayConfig 54/54 通过，八项根字段保留；完整 `ImageAssetPipeline.extract_json()` 导出 23,328 个 JSON，失败 0、未支持 0，约 119 秒，再读 JSON 无 null 根。30 项 StringPool 辅助输入单列，不能算成漏导；当次无 LipSync 样本，不能声称该类型已验证。使用隔离状态与输出，原状态文件未变；失败保留旧结果、成功撤销旧发布授权、缺少运行时拒绝执行均做过隔离回归，没有上传 R2。历史报告 `E:/AKEImageWork/json-python-validation/integrated-complete/validation-summary.json` 在本次回填时已找不到，数字依据会话记录，未重新解析。Python Json 仍通过 Windows x64 DLL 执行游戏反序列化，并非纯 Python/Linux 原生；用户最后提出 Linux 方案需求，本会话未完成检索或运行验证，Wine 只是待验证方向。后续先查 `json_unpacker.py::run_json_export()` 的平台限制及 `json_host/export_json.py::REQUIRED_RUNTIME`，不要将已验证的 Linux TableCfg 能力推广为 Json 支持。
- **合约抓包与离线日志**　本会话在当时 `main` 的 Git 忽略目录 `analysis/ida-endfield/` 准备 `capture_cc.py`、`decode_cc_packet.py`、`decode_multilang.py`；`capture_full.py` 和 `full_log_decoder.py` 随后增加 `--decode-log`，保留原始 Base64 并尽力解压、解析组装消息。2026-11-11 离线处理一份已有日志，482 条组装消息中 466 条匹配 Protobuf、16 条保留字段级结果，2550 和 2551 各解析 4 条；此过程未启动游戏，不能视作新版本实时联调通过。脚本不在 Git 中，依赖本机协议、工具和消息映射，迁移或复用前须核对其存在和版本；完整日志可能含账户与会话数据，不应提交或直接分享。用户对游戏联调要求事先批准，且启动游戏时不得运行 IDA。
- **VFS 热更新决定与实现（2026-11-03，beta）**　本次补丁会话中，用户最终指定工作目录 VFS 为第一可信来源，按区块记录大版本及 Hotfix，避免只跑 TableCfg 却把 Json 也标成新版。首次初始化或跨 `game_version` 时，先复用已验证的工作文件，桌面再尝试游戏目录，最后完整下载，不应用补丁；同大版本后续热更新只以工作 VFS 为补丁基线，不再从游戏目录取文件，失败回退完整下载。服务端遵循同一策略但没有游戏目录复制。`1.6.3 → 1.6.4` 的 seed 变化本身不等于跨 `game_version=1.6`。本会话实现并提交 `66a42277`，未推送、未改网站版本；桌面 `pipeline.py`、`image_assets.py` 和服务端 `worker.py` 接入两侧 `vfs_update.py`，持久 VFS 与解析任务快照分开，解决清理旧任务时丢失补丁基线的问题。协议、状态与并行约束见 [VFS 补丁契约](akedatabase-development/references/vfs-hotfix-updates.md)。
- **补丁实测与部署边界**　本会话先用官方 TableCfg/Json 的 44、116、133 字节小补丁验证 hpatchz 产物大小与 MD5，再以真实 44 字节补丁和隔离 HTTP fixture 验证更新器七种情况：成功、同版复用、坏补丁回退、跨大版本游戏复制、跨大版本服务器完整下载、错误基线回退、应用阶段取消保留旧基线与版本。Windows 桌面、Windows 服务端副本、Linux 服务用户均通过；这是串行版小范围更新器验证，没有完整热更新后的解析或性能实测。随后上传并部署服务器 `worker.py`、`vendor/vfs_update.py`、`vendor/file_facts.py` 至 `/opt/ake-tablecfg/app`，安装已校验的 Linux hpatchz 并重启 `ake-tablecfg.service`；保留原监听设置与其他服务。备份及报告入口 `/opt/ake-tablecfg/backups/vfs-patch-20261103-213019/patch-test-report.json`，本机历史报告在 `%TEMP%/ake-vfs-smoke-20261103/`。当时服务恢复空闲，版本 `1.6.4@11343132-9`、770 表、缺失 0，未因本次测试产生新的解析发布；不能将服务状态当成新版全流程验证。本次回填未重查服务器或这些临时报告。
- **并行补丁及后续状态（2026-11-05，main）**　用户确认继续修改 AKEDatabase 中两个工具后，本会话将两侧 `_patch_batch()` 改为固定数量线程，每个任务下载、应用并校验一个文件，不同文件可重叠；上限为 `min(4, downloader.concurrency, len(jobs))`，用于限制 hpatchz 内存及磁盘压力。保持补丁失败完整下载、区块暂存完成后统一提升、取消时等待活动线程结束，补上共享资源/回调锁及独立 delta 临时文件身份。会话结束时只有这两个 `vfs_update.py` 的本地改动，未运行并发测试、未提交或部署。2026-11-21 本地历史核对显示 `6dbcda26` 已收录这两文件的 198 行新增、26 行删除，取代“仍未提交”的状态；不表示该提交由本会话执行，其其他改动不计入本条。后续 `42208ab4` 又改过桌面副本，当前两端不能盲目整文件覆盖。并行版 Windows/Linux 回归、取消后重跑、同基线多目标与性能收益仍无本会话实测；串行版七项测试和部署不能继承为并行版验收。
- **独立仓库尝试的范围**　本会话曾按用户要求从 `66a42277` 将两个工具的跟踪文件及 LICENSE 提取到 `D:/资料/code/AKE-updater`，新增仓库入口文档并初始化 `main`；没有提交、远端或历史迁移，未复制本地配置、缓存和游戏输出，源仓库未移除工具。后续检查该目录已不存在，原因未确认；用户最终明确回到 AKEDatabase 两个工具继续修改。因此不能把独立仓库视为现行维护入口，也不在本次文档整理中重建它。
- **桌面解析与发布精简（2026-11-02，beta；网站基线 1.3.6）**　用户明确保证只有自己串行使用脚本，要求同时优化 TableCfg、图片、Json 的复制、暂存与重复校验；这是桌面工具的使用前提，不推广为 Linux 服务或多写入者环境的保证。初次分析确认 Json 的运行目录提升、暂存目录到 public 都是重命名，真正的全量内容复制只有解析输出到暂存这一步，不能把目录层数当成复制次数；冗余主要在重复发布仍全量复制、图片重复合并与扫描全部历史输出。本会话随后实际修改 12 个工具文件：TableCfg/Json 共用 `file_copy.py::sync_tree_contents()` 按变化文件发布；图片增量用 `move_file_contents()` 合并且发布只取 `deltaExportPaths`；`file_facts.py` 在进程内共享摘要、验证与元数据结果，下载同时计算 MD5；移除图片全输出树摘要及提交索引前专门防并发的额外回读，保留执行入口的计划检查和最终远端回读。Json 不再将 managed 序列化结果重新解析成 Python 对象，父进程也不再逐个扫描输出计数；原始 JSON 仍检查格式。`release.py::upload_table_cfg()` 改为传输前写 `transferComplete=false`，成功后写 true，避免中断后无 pending 可续传；旧 marker 缺该字段表示当时已传完。实现边界见[桌面增量发布与历史保留](akedatabase-development/references/data-contracts.md#桌面增量发布与历史保留)。
- **上述优化的交付证据**　本会话当时仅在 `beta` 完成本地修改和静态复读，没有提交、推送、解析运行、测试、R2 上传或部署，也未改网站版本。2026-11-21 回填时确认本地提交 `c2baaf55`（2026-11-02，`update ake-data-tool`）已收录上述 12 个文件及历史清理实现，且未修改 `version.json`；这取代“仍未提交”的状态，但不表示该提交由本会话执行。该提交可定位本会话改动，当前代码中的后续并行调度、VFS 补丁等不归入本会话成果。运行性能、取消后重跑、跨卷移动回退、上传续传与清理仍缺本会话实测，其他会话此前的解析验证不能视为本次优化的回归通过。
- **导出保留与未完成清理**　用户要求只保留最新 2～3 次，最终实现选 3：TableCfg 下载/解析阶段保留最近 3 个版本任务；图片解析结束（含失败路径）按 profile 保留 3 个运行目录，保护状态引用的 Map；Json 当前输出加 2 个历史尝试，旧 `json-python-validation` 导出和 `json-diagnostic-*/output` 一并参与排序。只启动工具不清理；图片累积素材库 `output/standard`、`output/full` 不是备份，不能按运行历史删除。旧条目“2026-11-01 只做静态审阅”不完整：本会话实际做过以上代码修改，但未运行验证。用户后来再次明确授权删除，手动删除/迁移仍被执行工具以 `blocked by policy` 拦截，未成功删除或迁移，不能归因为 Windows 或脚本已运行失败。当时确认的 6 个旧目录约 1.14 GB：`E:/AKEImageWork/image-runs/standard/` 下 `bd9f00b1197246958f3f969e40d0e702`、`d6d6e2698d0640b694c1ceea390d6c3c`，`json-python-validation/` 下 `smoke`、`all-types-sample`、`full`，以及 `json-diagnostic-20261015/output`。这是当时清单，当前是否仍存在或后来被自动清理未知；接续先读 `image-state.json` 的 `profiles.*.{fullMapPath,deltaMapPath,pendingMapPath}`、`image_assets.py::_prune_export_history()`、`export_history.py::prune_exports()` 和实际目录，不重放旧删除清单。本次仅文档回填，未复查磁盘清理或续做旧任务。

## 后续回填与日常维护

每轮实际修改后，交付前把本轮结果合入相关版本、专题或下面的工作记录。可用一行写清「日期 / 版本或分支 → 做成什么、为何如此 → 提交或文件与符号 → 实际验证、余项及下一处入口」。发布、上传、运行和提交分别留证。事实发生变化时在原条目补充取代它的版本，已解决的事项从当前交接中移出。纯只读任务遵循其写入边界。

旧会话回填优先补用户决定、难以从 diff 看出的因果、数据来源与未决事项。可复用的方法在相应 skill 或 reference 只维护一份，本文件留下由来与链接。提交标题、重复的公告文案、逐次工具调用、无后效的试错、无依据的预测和凭据均不收录。多个会话写入前重新读取目标段落，局部合并；存在冲突时保留各自的版本与证据。

### 工作记录

- 2026-12-11（beta）：[数据调用指南](../DATA_API.md) 新增大图转换 URL 和项目预计转换超过 200 张原图时的 Issue 报备规则。按 Cloudflare 官方文档核对了月度额度与去重方式。

- **2026-11-21 · 模块交付规则**　用户明确要求新建模块或修改现有模块时同步维护对应 skill 和项目记忆。具体落点见[开发规则](akedatabase-development/SKILL.md#接续项目工作)，[模块创建规范](akedatabase-module-creation/SKILL.md#完成系统接入)也已将其列为交付项。

- **2026-11-21 · beta · 按模块交接**　按两份模块清单为 32 个已启用的主入口、14 个杂项子入口建立[独立维护文档与索引](modules/index.md)。隐藏或有访问条件的现行入口按真实状态标注。部分现行页面仍加载 `v2-*.js`，修改落点以入口 HTML 为准。历史整理核对了本机项目会话中可读的消息、已有版本记录和本分支源码；只剩索引的旧记录无法还原完整对话。
- **2026-11-21 · 数据工具文档**　[桌面解析与发布](ake-data-tool/SKILL.md)、[Linux 服务](ake-server-tool/SKILL.md)各有独立入口。[桌面工具说明](../tools/ake-data-tool/README.md)已按 Python TableCfg、UnityPy 图片、本地 IL2CPP Json、GlobalBuff 四条路径更新。当前 `release.py` 的共享资产 10 GB 阈值用于提醒，图片差分保留远端历史；旧版发布策略只能作为当时的记录。此次仅以本地代码和文档核对，无解析、上传或部署。

- **2026-11-21 · beta · 项目文档**　建立[项目总览](overview.md)、本记忆和[旧会话回填入口](akedatabase-development/history-backfill.md)，并将修改后更新记忆接入开发 skill。依据本地版本提交、站内日志、现行源码及相关历史会话整理。此次仅作静态核对，旧会话可补各自独有的决定、验证结果与遗留事项。
