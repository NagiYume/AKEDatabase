# VFS 热更新补丁契约

来源是 2026-11-03 至 11-05 的补丁会话、串行实现 `66a42277` 及后来收录并行改动的 `6dbcda26`。这是游戏资源更新器约定，不是网站发版规则。交付和验证状态见[项目记忆](../../memory.md#工具链与增量处理)。

## 资源与候选匹配

- 从 launcher 的 `get_latest_resources` 返回值读取当版 `resources.path`；补丁清单为其下 `patch.json`，补丁 URL 为 `resources.path + '/Patch/' + candidate.patch`，`Patch` 大小写有意义。直接把补丁相对路径接到 `files/` 的假设已被 404 与正确路径的实际下载推翻，不硬编码某次 Hotfix 的随机 CDN 目录。
- 在 `11343132-9` 样本中，124 个目标的大小与 MD5 均与 main/initial 完整索引并集吻合，`diffType` 均为 1。它是部分文件的差分计划，不是完整 VFS 清单；BLC 和未覆盖目标仍按完整索引处理，不外推其他 diffType 兼容性。
- 目标 `name` 是不带 `VFS/` 的相对路径，目标 `size/md5` 校验结果；`patch[]` 的 `base_file/base_size/base_md5` 标识候选旧文件，`patch/patch_size` 标识补丁。多个候选是可选基线，不是依次执行的补丁链；不能仅凭版本号或看似哈希的文件名认定基线相符。main 与 initial 资源版本相同时，main 清单可能覆盖 initial 目标。
- 当次补丁由 HDiffPatch 5.1.3 的 `hpatchz old.chk diff new.chk` 成功应用，样本头为 `HDIFFSF20`。实现先找 `AKE_HPATCHZ_PATH` 或 PATH，否则下载并校验固定版本工具归档；工具不可用也应回退完整文件。应用后必须校验目标大小及 MD5。

## 版本、持久化与共享调用

- 工作根下 `VFS/` 保留补丁基线；`vfs-versions.json` 的 schema 1 按 `blocks` 记录 `gameVersion/seedVersion/hotfixVersion/mainVersion/initialVersion`、`verified` 和 `files` 的大小/MD5。只更新本次实际准备的区块，不能把整个工作根标成同一新版。
- `VfsUpdater.mode()` 以 `gameVersion` 判定是否同一资源大版本；未知基线、首次初始化、跨大版本不用补丁。目标文件已正确时先复用工作文件；只有完整初始化模式允许桌面从游戏目录复制。普通热更新补丁失败也不能转去游戏目录，而是下载目标原文件。服务端不配置游戏目录。
- 旧 `vfs_validation_records` 仅在记录的 `vfsRoot` 指向当前持久 VFS 且记录已验证时导入身份；导入后仍标为未验证并重新校验。解析 job 快照不应作为持久 VFS 的版本证明。
- 桌面 TableCfg 的 `pipeline.py`、图片/Json 的 `image_assets.py` 与服务端 `worker.py` 消费相同更新策略。Json 依赖 TableCfg、Json、InitialExtendData、ExtendData；图片涉及 Bundle、InitialBundle、BundleManifest。服务器该次部署仍只承担 TableCfg，更新器共享不意味着服务器新增 Json 解析能力。
- 持久 VFS 与解析 job 快照分离，旧任务清理不能先删除补丁基线。每区块先在 `vfs-staging/` 准备并校验所有输出，再记录 `verified=false` 和目标 `pending`，逐文件 `os.replace`，CHK 先于 BLC；成功后清旧文件并写新版本。单文件替换是原子的，整区块不是事务回滚：提升中断可能混合新旧文件，必须依赖 pending/未验证状态重试，不能声称取消在任意阶段都会恢复旧区块。工作根 `.vfs-update.lock` 由操作系统锁保护。

## 并行维护边界

两侧 `vfs_update.py::_patch_batch()` 使用最多 `min(4, downloader.concurrency, jobs数)` 个固定 worker，每个文件内部仍按下载 → 应用 → 校验执行，不同文件重叠。不是下载器 32 路与应用器 4 路的独立双队列。共享清单/工具准备使用资源锁，实际下载由下载器独立会话完成；回调串行调用、统计累加受锁保护，同一基线的摘要计算按路径串行。

delta 临时文件以资源路径、目标名、补丁路径组合的 SHA-256 命名，避免复用候选时互相覆盖及 Windows 长路径问题；规范化目标路径不得重复。异常或取消停止派发，等待活动线程退出后再清理或提升；可恢复的补丁失败留给完整下载。改变调度时同时检查两端调用方，当前副本已有后续差异，勿整文件互相覆盖。

## 桌面和流式工具的 BLC 适配

- 两个工具共用 `tools/ake-data-tool/ake_tool/blc.py`。Table、Json 和仓库内 UnityPy 的 `endfield.py` 保留各自条目类型。客户端版本只用于锁定资源和运行时。已知布局 3、4、5 按区块、引用、边界、计数、大小、尾部和 CRC32 检查。允许 CHK 中有未引用区间。
- 已知布局无法解释索引时，根据名称长度和区块 ID 定位头部，尝试不同的 CHK 标记及文件标记宽度。仅接受唯一候选，并抽至多两个非空正文复核明文 MD5。损坏、歧义、缺少摘要和未识别的补丁优先级均不能直接采用。布局提示在工作区 `.ake-cache/blc-layouts/`，对不同的 BLC 必须重新证明。单个导出失败沿用各解码器的异常处理。
- 已有工具入口向本次工作目录限定 `index_session`，历史基线不得使用目标 URL。桌面 Table 在回退同版 IL2CPP 宿主前核对任务快照和持久记录。Json 和图片沿用现有版本宿主。宿主可报告 VFS 类型、字段名，并为 Table 提供另一组运行时参数重试一次。内存字段不能直接当作磁盘布局。旧 Json 无字符串池时，同时确认运行时没有对应类型，缺片仍失败。
- 调整共享解析器时同步维护 Table、Json 和图片解析指纹。离线回归入口见 `tools/ake-data-tool/tests/test_blc.py` 和 `tools/ake-stream-tool/tests/test_stream.py`。服务端拥有独立代码，本项不修改其监听、校验或上传流程。

流式图片导出使用独立的 [PNG 复用约定](../../../tools/ake-stream-tool/DEVELOPMENT.md#图片按清单路径复用)。清单完整路径与资源大小决定同图，命中的 PNG 不触发根包选择。共享图片进程仅在传入 `--reuse-images` 时合并命中结果。桌面发布的历史 Map 判断保持原有语义。

## 桌面增量解包

- 工具的 `ake_tool/extract_cache.py` 在工作根 `.ake-cache/` 下按数据集保存 SQLite 缓存。每个逻辑名称保留一个结果，缓存不是 VFS 校验或发布凭证。首次运行需要生成缓存；可用进程环境变量 `AKE_DISABLE_EXTRACT_CACHE=1` 禁用该缓存做对照。它不关闭历史 Map 差分，也不改变 VFS 下载策略。工具完全退出后可重建缓存，无需迁移现有 VFS。
- `unpacker.py` 与 `json_host/export_json.py` 先按索引中的正文长度、MD5 和解析上下文查缓存。首次写入该键前要核对解密正文，摘要缺失或不符则用正文 SHA-256。Json 使用实际来源条目，另比较 Schema、Python 宿主及运行时指纹，非 raw 还纳入已加载路径哈希和 GlobalConst，MemoryPack 还纳入字符串池。仍然枚举全部输入、重建独立完整输出并重试失败项。GUI 汇总进度，逐文件日志查 `json-output/parser.log`，报告中 `reused` 是写出数的子集。
- 图片按 profile 隔离缓存。`image_bundle_cache.py` 比较当前根 Bundle、依赖闭包、匹配路径、配置、解析器、运行时与内置资源，按逻辑归属重新填入当前 CHK 和偏移。依赖缺失、部分失败的结果不写缓存；历史 Map 仍需新 PNG 时由 worker 解析；忽略 Map 时绕过图片对象缓存。共享历史哈希文件仅在本次运行的临时目录内使用。
- 远端 manifest 校验通过后，历史 Map 缓存未命中可复用以前运行目录中大小和 SHA-256 一致的候选。不要依据文件名或版本猜测。增量 Map 不等于 PNG 清单：按 `native_asset_map.validate_delta_outputs` 核对纹理路径，非纹理差分允许零 PNG，缺少或多出 PNG 仍拒绝。发布始终以已授权的 `deltaExportPaths` 为范围，不删除历史图片。解析器摘要变化后按受影响的 profile 重新解析、发布本地并重建比较计划。
- 验证由用户决定。离线回归入口 `tools/ake-data-tool/tests/test_incremental_export.py`。实测分冷缓存、同版复用、热更新、停用解析缓存四类，在隔离目录对照逐文件摘要、Map 字节、跳过和失败清单、取消重跑结果及日志阶段耗时。不得把命中条目数换算成耗时提升。

## Linux 服务端增量解包

- `vendor/tablecfg_parser.py` 读取 BLC 逐表的正文 MD5。只有正文首次解密核对一致后才能把结果存入按解析器、路径、长度及 MD5 匹配的缓存。后续命中时跳过对应表的 CHK 区段读取和解密。流式路径遇到摘要缺失或不匹配时回退 VFS，完整文件校验后允许按正文 SHA-256 判断。
- 自动监听及 `once` 默认先由 `VfsUpdater` 准备完整 TableCfg 区块，再从任务快照解包。仅服务配置显式设置 `"stream_download_enabled": true` 时，`worker.py` 才对新资源身份优先调用 `tablecfg_extract.py --stream`。`vendor/unpacker.py` 与本地流程共用路径检查、缓存和导出。独立的 `stream.py` 仅为未命中项请求严格区间，输入限定为本轮 main/initial 索引。服务端不读写桌面流式索引。流式准备或解包失败回退旧流程，取消和发布失败不回退。
- 发布成功后 `completed.json.vfs_pending` 记录备用 VFS 待办，可在同版重启后单独重试。`vendor/vfs_update.py` 在区块锁内校验完整流式文件后移到 staging，部分区间不能复用。流式任务没有完整的 source/VFS 快照。详见[热更新与备用 VFS](../../../tools/ake-server-tool/OPERATIONS.md#热更新与备用-vfs)。离线回归入口为 `tools/ake-server-tool/tests/test_stream.py`。
- 任何表都以当前版本的完整计划为准。普通发布可按文件大小和 MD5 从历史目录复制独立对象，失败则本地上传。源和目标分别使用 `CopySourceIfMatch` 与 R2 专用的 `cf-copy-destination-if-none-match`。见 [R2 条件写入](https://developers.cloudflare.com/r2/api/s3/conditional-operations/)。禁止跨版本引用代替本版文件。缺失、冲突、多余对象均不得提交清单。登录后可分别查看本地上传、桶内复制和回退数。

- `tools/ake-server-tool/ake_server/worker.py` 将本任务工作根作为 `--cache-root` 传给 `tablecfg_extract.py`。常驻任务跨版本使用 `.ake-cache/tables.sqlite3`，模拟任务使用其独立工作根。单独调用解析器时省略该参数即可关闭缓存。仅同步 TableCfg 相关代码，服务端的 `vendor` 可独立部署。
- 同步 `vendor/tablecfg_parser.py`、`vendor/unpacker.py` 与 `vendor/extract_cache.py` 时保留服务端逐表进度的 `file_name/size/md5/sha256` 和末条进度的 `cache_hits/total`。导出时直接对内存中的写出字节计算摘要，由 worker 汇成计划。正常发布及重传不再回读所有表、验证 JSON 根节点或检查必需表。仍保留上传路径限制、Content-MD5、远端冲突检查和条件写入。
- 任务状态的 `table_cache_hits` 是命中表数，`parser_seconds` 是解析子进程用时，`extraction_seconds` 还包含计划落盘。已完成版本的自动检查可能直接跳过解析，不能计作解析缓存命中。
- `parser_digest()` 绑定 Python、cryptography 和解析依赖。摘要变化后恢复监听会重新核对当前版本。不要手改完成记录绕过核对。上线前用隔离输出比对对应版本计划中每个文件的名称、大小、MD5 和 SHA-256。暂停监听后检查 `watch_enabled` 与 `watch_state`，页面可能同时显示上一次模拟任务。

## 小样本诊断入口与证据限制

获得验证授权后，先用隔离基线、输出和状态做小样本。已验证的官方样本：TableCfg 旧文件 `42A8FCA6/0E700A084A75431674C44490772CA79A.chk`，旧 MD5 `ca36ffb2445212cba08286cac3c4b75c`；目标 `42A8FCA6/6293F2DEACBD94B42D66CE749689D160.chk`，44 字节补丁生成 68,316 字节，目标 MD5 `9d8f4f564cc1afa4854cc0a3c703e4ee`，目标 Hotfix `11343132-9`。历史 CDN 路径可从 `tools/ake-data-tool/logs` 查版本响应；临时 fixture 是否仍存在需先确认。

串行版七项覆盖成功、同版复用、坏补丁回退、跨大版本游戏复制、跨大版本服务器下载、错误基线、应用阶段取消。Linux 曾因工具下载超时回退完整文件而未进入取消注入点；复用已校验的 hpatchz 后才实际覆盖该路径。诊断必须确认走到了待测分支，不能把 fallback 成功当作 patch 成功。

Linux 端已用隔离样本验证同一基线的并行补丁和损坏补丁回退。取消及重跑、Windows 端并行行为、真实 CDN 补丁吞吐仍需分别验证。清单估算节省量不包含未覆盖文件、重试和工具下载。
