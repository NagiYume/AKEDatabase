# 数据契约与例外

## 来源与收录

| 范围 | 关联与收录规则 |
| --- | --- |
| 主表目录 | `table-data.js` 的各 manifest 从主表枚举；装备以 EquipTable 检查单件收录，不仅检查套组 |
| 活动通用阶段/奖励 | `ACTIVITY_DETAIL_TABLES` 声明数据源，按 activity ID 关联；不按 panelId 限制通用表读取 |
| 活动特殊结构 | 无 activity ID 的生日阶段表仍按对应 panel 分派；`dungeon_fighting` 的专有表没有通用归属字段，不推测其他活动归属 |
| 装备配方 | `EquipFormulaTable.level -> EquipFormulaChainTable.chainList`；一个配方可有多条材料组合，两个页面共用 `AKEV3.equipmentRecipeVariants` |
| 工业环境 | `FactoryEnvDisplayTable.GenEnv`、`EnvIconAtlas`；两个页面共用 `AKEV3.factoryEnvironment` |
| 副本战斗配置 | 普通副本、影拓丰碑、战争回响和危机合约按 `DungeonTable.dungeonId → GameplayConfig/SubGameInstanceDataTable.dataTable[id].bindScriptId` 取主脚本。`LevelBasicInfoTable.idNum` 仅定位候选场景，按 `LevelConfig.levelDataPaths → LevelData.levelScriptBriefDataDict[id].dataPath` 核对归属及脚本 ID。刷怪器按放置记录的 `configId` 读取，不枚举资产索引。 |
| 战争回响 | `SeasonTowerTable.weeks.includeGameIdList → SeasonTowerGameGroupTable.stars.gameId → DungeonTable`。按实际星级读取主脚本及启用的附加脚本。多难度共享附加脚本时核对事件、组内后缀与实际出怪名单和等级，归属不明保留主配置并标记不完整。 |
| 资产 | 已知路径直接请求。枚举文件或读取业务元数据时使用 `akeAssetIndex` |

主表默认必需。仅显式 `{ optional: true }` 的表允许 HTTP 404 返回空对象；网络、其他 HTTP 状态、解析和结构错误仍失败。可选模式与必需模式分别缓存。历史基线必需表失败时，由差分调用方降级为不标记差分。

已知路径的资源共用 `akeFetch` 请求策略。404 仅按解析后的 URL 记录在页面内存。其他 HTTP 或网络失败最多额外重试三次，取消时停止。可选候选路径的 404 不弹缺失提示。固定路径的 Prefab 和指定图片通过 HTTP 重新验证缓存。

## 危机合约数据

- `ActivityContingencyContractTable.gameId → ContingencyContractTable.contractGroupMap.contractMap.tagId → CcTagTable` 决定词条收录；`CcTagTable.name.id`、`desc.id` 是可能超出 JavaScript 安全整数范围的文本 ID。任务则从活动的 `activityId` 经 `ActivityConditionalMultiStageTaskConfigTable.TaskConfigMap.taskGroupId` 关联任务组。按实际记录和精确 ID 匹配，不能从名称或排序推断关系。
- `cc.js` 的 `attachContractValues` 按 `gameId` 直接读取数据域 `public/<gameId>.json` 并通过 HTTP 重新验证缓存；本地 `public/cc_data/` 不纳入 Git。schema 1 的 `tags` 同时兼容第一期 `tagTerms` 和第二期服务端 `text.name`、`text.desc` 多语言数组及 `serverBlackboards`。文件和索引的游戏版本与网站版本、其他资产 revision 独立。
- 本会话对 1.6 的游戏二进制分析和实际抓包表明：消息 2550 `ScSyncMultiLangConfig` 的 repeated bytes 字段 1 是多语言正文；当次数据采用 `lz4:<解压长度>:<Base64>`，解压为文本 ID 到 14 语言字符串数组，简中下标 0、英文下标 1。消息 2551 `ScSyncClientConfig` 的 `config_type=1` 下发词条黑板；当次块经 Protobuf 解析得到 `tagId` 和有序黑板，不应把 bytes 在 JSON 里显示成 Base64 误认为内部格式就是 JSON。不能由黑板值反推效果类型或 Buff ID。
- 描述可能以 `{key:格式}` 或 `{@其他tagId@表达式:格式}` 引用值。`buildBlackboardValueMap` 优先读取服务端有序黑板，再用已知 `tagTerms` 补充，重复键保留首个值；`replacePlaceholders` 处理跨词条引用。未找到的值保持未解析，不能把缺失当成 0，也不能把 Buff 默认参数当作正式合约值。实际敌人计算另需可靠的 Buff 映射，`mappingUnavailable` 是明确缺口，不因抓到文本和黑板就自动补全。
- 合约按 `gameId → DungeonTable.dungeonSeriesId` 查系列。合约页调用 `dungeonSeries(seriesId, gameId)` 在加载战斗配置前限定当期。未传 `gameId` 的调用方仍读取完整系列。
- `cc-spawner-conditions.js` 从脚本启动时的全局 Buff 非零检查、事件及 `ResumeSpawner` 分支识别词条与配置。只匹配当期可选词条。经过 `CallServer` 的事件不能证明服务端具体赋值。二期 `112303` 的额外半血敌人仅用于推定替换配置，不生成 `tagTerms` 或修改属性。额外场边敌人独立判断。没有匹配结果时保留所有刷怪器。

## 怪物变种与属性计算

- 先由 `EnemyTable.attrTemplateId → EnemyAttributeTemplateTable` 取得对应等级的原始属性；`EnemyTable.attrModifiers` 属于怪物变种自身的修正，先单独结算，再把结果作为后续 Buff 的基础值。出生 Buff、刷怪器 `enemyLibrary[].bornBuffList` 和已选合约指标 Buff 在后续阶段按其属性与乘区聚合；条件性脚本 Buff 仅在对应预览中参与，不视为恒定生效。具体生效范围仍须以关联和实际条件为准。
- `plugin/js/ake-stats.js` 的 `analyzeAttrWithModifiers` 接收独立的 `variantModifiers`；同阶段 `BaseMultiplier`、`Multiplier` 按 `max(1 + 各项之和, 0)` 聚合，`BaseFinalMultiplier`、`FinalMultiplier` 按值相乘。各阶段顺序为基础加算、基础乘算、基础最终加算、基础最终乘算、加算、乘算、最终加算、最终乘算；原始属性覆盖在相应阶段的修正之前。`combineModifiers` 的展示汇总应与该聚合方式一致。公式仅在系数小于零时显示 `max`，保留变种与 Buff 的括号边界。
- 危机合约 `cc.js` 的初次卡片和切换指标刷新、副本及影拓丰碑 `dungeon.js`、敌人 `enemy.js`、战争回响 `season-tower.js` 经 `ake-enemy-renderer.js` 或直接调用共享计算器；修改其中一侧时同时追踪其他入口。合约中 `enemyIdPrefix` 约束图片映射的目标敌人；`buff_cc_eny_damage_resist` 的 `DuringBuffEnable → OverrideRawAttributeAction.attributeOverrides` 是原始抗性覆盖，不是普通加成。
- 对照算例：60 级 `eny_0097_hsmino2_cc`，模板生命 297005、变种 `attrModifiers` 的 `Multiplier` 为 1.5；第二期刷怪器对该敌人传入 `buff_common_maxhpup.ratio=0.3`，已映射指标 `buff_cc_enemy_common_hp_up_mult.hp_up=1.2`，期望 `(297005 × (1 + 1.5)) × (1 + 0.3 + 1.2) = 1856281.25`。参见 `public/TableCfg/EnemyTable.json`、`EnemyAttributeTemplateTable.json`、`public/Json/SpawnerConfig/indie_ccdg002/` 和 `public/cc_data/indie_contract002.json`。这是静态算例；完整属性上下限钳制、条件效果和游戏内结果仍需核验，不能宣称已完整模拟战斗。

## 解析工具的运行与验收边界

- TableCfg 的桌面实现位于 `tools/ake-data-tool/ake_tool/tablecfg_parser.py`、`unpacker.py`；服务端在 `tools/ake-server-tool/ake_server/vendor/` 保留副本，由 `tablecfg_extract.py` 独立进程调用。修复协议或错误处理时核对两套调用方。完整解析成功后才替换正式导出，取消或失败不能暴露半成品；服务健康、进程退出成功、文件数相同均不能单独证明解析内容等价。
- 服务端 `worker.py` 的计划和完成记录绑定 `parser_sha256`，`replay.py` 同样需要当前解析器身份。迁移时允许已发布且未变化版本的旧 SDK 完成记录通过既有检查，以免仅更换解析器就重复发布；新任务或显式 replay 仍按 Python 指纹生成计划。查 `legacy_completed` 的全部条件，不要把旧记录兼容扩展为绕过校验。发布状态应读取 `Storage.commit()` 返回的实际远端 manifest，历史版本发布不一定改变远端 `latest`。
- Json 的 Python 入口是 Windows x64 IL2CPP 宿主。`REQUIRED_RUNTIME` 包含 `GameAssembly.dll`、`UnityPlayer.dll`、`baselib.dll`、`Endfield.exe`、metadata 与资源文件。`json_host/icalls.json` 也是必要的宿主资源。桌面流水线通过 `runtime_download.py` 复用版本化运行时，缺失时从已准备 VFS 对应的鹰角 CDN 文件包下载。独立 worker 接收完整本地运行时后执行 MemoryPack、字符串池、转换器与游戏后处理。
- Json 路由依据实际载荷和运行时类型维护在 `json_host/schemas.py`。未知项保留报告，StringPool 等已识别辅助输入与未支持项分开统计。扩展路由先检查解密正文格式、managed 类型及是否需要后处理；文件名不保证与类型同名。检查 native 类型时先以 `class_from_type()` 将 `Il2CppType*` 转为 class，再传 `type_name()`，混用指针曾导致诊断进程访问冲突。
- 获得解析验证授权时，可先做每类小样本，再跑完整流水线；使用独立输出及隔离状态，记录 VFS/运行时版本、选中数、成功数、失败数、未支持与辅助项。复读产出 JSON 并检查根及关键字段，不把成功数视为完整语义证明；无实际样本的类型保留未验证状态。子进程由调用方直接管理取消和超时。桌面 Json 允许逐项失败，要求宿主报告计数自洽且有成功导出才提升运行目录。失败路径在本地发布时保留旧文件，并排除在后续 R2 文件与索引差异之外。解析验证与上传 R2 是独立动作，本会话“不要上传 R2”适用于当次验证，不是全仓禁止发布规则。

## 桌面增量发布与历史保留

AKE Data Tool 和 AKE Stream Tool 共用 `image_config_cloud.py` 和 `release.py`。云端图片配置与资产比较直接请求 `https://data.akedata.wiki/asset-sync-index.json`，重试和同步前复读也不拼时间戳。保留 `public_http.py` 的缓存请求头。两套桌面工具发布 TableCfg 和 Linux 服务端读写索引都直接使用 R2 根对象 `asset-sync-index.json`，保留 ETag 条件写入和回读。

以下边界来自桌面 `ake-data-tool` 的单用户串行使用决定及提交 `c2baaf55`，不自动适用于服务端或多个进程同时修改同一输出。该优化当次仅静态复读，未完成运行回归。

- **分清生成、移动与复制**　追踪磁盘开销时看实际 `write`、`copy_file_contents`、`rename/os.replace` 调用。Json 独立解析目录提升为 `json-output` 不复制内容；字符串池暂存属于解析辅助输入。TableCfg 和 Json 的本地发布共用 `file_copy.py::sync_tree_contents()`，只复制变化文件，保留解析源供重试；单文件仍临时写入后替换。其清理旧文件发生在对应目录文件写入成功后，整批发布不具备事务回滚，中断可能留下新旧混合结果，须重跑发布完成后再上传。不能把“完整解析后提升输出”与“整个 public 原子切换”混为一谈。
- **图片范围**　独立运行的增量文件移动至持久素材目录，同卷重命名，跨卷才复制后删除源。发布依据 `deltaExportPaths`，不重新扫描整个历史素材库；`output/<profile>/assets` 是累积库，`image-runs/<profile>` 才是历史运行记录。历史运行目录保留不代表保留每次完整素材快照。Map 摘要、配置与状态身份、上传前 `(size, md5)` 比较仍有意义，图片远端历史文件不因本地历史清理而删除。
- **共享缓存边界**　`file_facts.py` 供下载、文件复制、Map 摘要、资产索引和 TableCfg 验证复用；按路径、设备/文件身份、大小、纳秒时间、模式和链接数判定文件状态，最多 65,536 项，仅进程内有效，重启不继承信任。下载将已计算的 MD5 交给正式文件，复制可复用或边写边计算摘要，不能把这种复用写成“完全取消校验”。`asset_index.py::_json_meta()` 的 Mission 元数据还依赖同名 `_meta.json`，缓存身份必须包含该 sidecar 的存在与状态。新增依赖时同步扩展失效条件；不假定刻意保持全部文件元信息的外部改写可被发现。
- **续传标记兼容**　`release.py::upload_table_cfg()` 的 pending 包含 `version`、`remote` 和 `transferComplete`；新流程传输前写 false，完成后写 true，再提交 manifest。旧 marker 当初只在成功传输后生成，故缺字段按 true 兼容；不能将这一解释用于其他任意旧状态。传输中断、数据已传完但清单未提交是两个不同恢复阶段。
- **TableCfg 文件索引**　`asset-sync-index.json → tableCfgData.versions[版本ID]` 以对应清单的 `tableCfgPath` 为 root，以相对文件路径为键保存 size、md5、version。根清单继续决定已发布版本和 latest。桌面 `release.py` 与 Linux `storage.py` 均在表文件核对后以 ETag 条件写入共享索引，再发布根清单。桌面删除先移除根清单记录，再移除逐表索引和远端数据；索引阶段失败时按原 pending 重试。桌面 `r2_metadata.py` 用现有 rclone 远端配置和 boto3 提交共享索引；更新已有工具环境时运行 `setup-venv.bat` 安装依赖。Linux 可用 `index-tablecfg` 回填已发布版本，具体命令见[服务运维](../../../tools/ake-server-tool/OPERATIONS.md)。
- **清理触发与统计**　`export_history.py::prune_exports()` 按目录修改时间保留历史；有保护引用时优先保留，保护数量超过上限时不会强删。TableCfg 在下载或解析阶段处理 `jobs`，单位是版本任务，`keep_job_files=false` 仍可在发布后移除当前任务；图片/Json 由 `run_steps()` 的 finally 调用 `_prune_export_history()`，仅选择对应解析步骤才触发，失败尝试也参与保留。Json 有当前输出时保留 2 个历史、无当前输出时保留 3 个；旧验证目录须含 `data` 或 `output/data` 才纳入，另纳入旧诊断 `output`。启动 GUI 本身不触发；图片/Json 清理异常会记录日志待下次解析重试。需要证明磁盘已清理时，应读取日志及实际目录，不能只凭代码已合入或解析成功推断。

## 数据来源与历史映射

后续游戏内容解析只使用根 `public/` 及其派生索引。仅[任务模块的剧情阅读顺序](../../modules/mission/SKILL.md#顺序对照的唯一例外)允许硬编码对照、与 B 站视频交叉核对及按 URL 跳转。以下记录用于识别已有实现及其局限，不授权新增或扩展硬编码。维护时优先追回 `public/` 中的真实关联，无法确定的保留缺口。

- 环境文本 ID 和颜色：来自现有四环境显示映射，`FactoryEnvDisplayTable` 本身没有名称/颜色字段。本轮只合并实现，不将特效资源名视为颜色证据。适用于已映射的 GenEnv 1-4；未知值显示 `gasEnv ID`，标记 `unmapped`，不排除配方。
- 商店每日轮换：现有 21 日排期、2026-01-22 起点及刷新偏移是沿用的历史排期，不声称由 TableCfg 推导或已获当前版本验证。商品列表仍由商店/奖励表枚举；排期未覆盖商品进入诊断，不能按表中顺序编造日期。周轮换使用独立的国服配置窗口；按显式时段或带版本及周号的商品编号绑定。1.0 使用武器编号的老商品按 sortId 两件一周关联 time_weapon_shop_week_1_0_N。完整表从 2026-01-22 起按每七个日历日排一行，周武器的悬停时间从对应配置读取。未定位到期次的商品保留在周商店。
- 现金礼包的售卖起止仅取所选版本 TimeRangeTable 的国服项。商品显式 timeId 优先。协议回音收藏包对应 time_concert_01，EPIC 礼包对应 time_epic_giftpack_01，免费和付费信息更新支援包按商品期号对应 time_resetid_card_N。自动下架要求商品自己的窗口含 closeTime。按版本刷新的限购次数单独显示当前版本周期。
- 战争回响周时间 ID 仍遵循现有 `time_activity_seasontower_season_<season>_week_<week>` 约定，赛季周表没有显式 timeId；缺失时间不显示为进行中。有多个 ActivitySeasonTower 活动但无赛季关联时，使用模块名称而不任取一个活动。

## 手动诊断

这些调用会加载当前选择数据源的表，仅由用户主动执行，不在正常浏览时运行。先打开任一使用 AKEV3 的模块，在浏览器控制台执行：

```javascript
const report = await window.AKEV3.auditCoverage();
console.log(JSON.stringify(report, null, 2));
```

也可传 `['activity', 'item']` 限定范围。报告包含主表数量、实际适配列表数量、明确排除项、缺失/额外 ID、活动阶段覆盖、装备配方断链和表加载状态。`state: 'error'` 不等于零条数据。

此报告目前覆盖九类 v3 兼容适配器，不代表独立模块和所有奖励类型均已完整审计。它调用实际列表与活动详情构造函数，新增源表类型仍需要维护适配器与诊断；不能用报告无缺失证明未知玩法已被理解。

```javascript
window.AKEV3.getTableDiagnostics();
window.__akeBakerDiagnostics?.(); // 打开 Baker 后查看已展示内容中未解析的表情
window.__akeShopController?.getRotationDiagnostics(); // 打开商店后检查旧排期与当前商品
```

公共脚本修改时，应追踪 `index.html` 的启动脚本、模块 HTML 中的直接依赖和 `misc.js` 的动态加载入口，更新实际受影响模块版本。
