# AKE Stream Tool

Windows 流式工具当前只开放 TableCfg、标准图片和完整图片。Json、GlobalBuff、Prefab 的桌面、监听和命令行入口已暂停，旧记录仍可查看。AKEDataTool 继续按原来的正则与本地 VFS 流程工作，不读写流式索引。

## 桌面界面

TableCfg 上传共用 AKE Data Tool 的 `ReleaseManager.upload_table_cfg`。仅当本次为 R2 的 latest 时，在内存中生成唯一的 `public/search/references.json`，同步 `asset-sync-index.json` 的 `searchData` 后才记录上传完成。解包和发布到本地 public 均不生成反向索引。

双击 [run-gui.bat](run-gui.bat) 或在本目录运行 `python -m ake_stream gui`。使用安装桌面工具依赖的 Python 环境，另需安装本目录 [requirements.txt](requirements.txt) 中的 zstandard。

两套工具从云端 `tool-config.json` 读取共享参数，从 `asset-sync-index.json` 的 `imageParsingConfigs` 读取标准和完整图片正则。工具配置页提供同步共享设置和重新读取选项，图片页可单独同步当前档案。机器路径、连接信息、发布授权、自动清理等开关保存在本机。网络失败使用本地配置后备。默认工作根为 `E:\AKEImageWork`，流式任务独立存放在 `ake-stream` 子目录。

- 手动更新仅处理 TableCfg，支持检查版本、流式解包、发布到 public、上传到 R2 四步，允许勾选和单步执行。单步发布要有同版完整结果，旧任务没有表格清单摘要时须先流式解包，可复用缓存。指定版本时填写 Windows Seed 版本和 rand_str，仅影响手动 TableCfg，默认保留已有 latest。
- 启动时后台读取共享设置，按本机开关继续读取图片规则。启动终端、手动更新页实时日志和状态栏显示读取进度及结果，包括回退本地配置的情况。命令行将进度写入 stderr，stdout 保留结果 JSON。
- [publication.py](ake_stream/publication.py) 复用桌面端本地目录同步与 R2 发布流程。工具配置页填写 public 根目录、rclone 程序、远端名、Bucket 及上传并发。手动执行按所选步骤直接发布，版本、文件数、目标和 latest 策略写入日志，不再二次确认。同步 `public/TableCfg` 会移除本版已不存在的表。上传前核对 public 与本次导出，从同版完整快照上传到 `public/<Seed 版本>/<main.version>/TableCfg`，补齐远端缺失项，拒绝覆盖同名冲突。完整清单与远端一致后同步资产索引及 manifest。
- 图片页可编辑容器正则或逐项维护包含、排除规则。完整图片沿用 AKE Data Tool 的完整路径配置。每个解析页可以单独检查版本、仅准备稀疏输入或直接导出。导出流程会按本次范围自行准备所需输入。
- 自动监听只在本窗口运行期间有效，默认只选 TableCfg，间隔、启动时补齐和监听上传 R2 开关沿用共享配置。关闭补齐时以首次检查为基线。监听按所选范围自动执行，检查 `table-release.json` 确定已完成的发布阶段。上传失败后复用完整导出，public 一致时跳过重复同步。监听忽略手动版本，匹配游戏、Seed、Hotfix、main 和 initial 版本。图片还需匹配配置与正则摘要。部分导出和准备输入均不能充当完整导出。手动与监听任务互斥，停止会等待当前请求或子进程退出。
- 历史任务页显示版本、用时、VFS 流量和清理计划。命令行和界面的新任务都在 `history/` 写入独立记录，旧任务无需迁移。缺少详细记录的旧目录可能不显示版本或耗时。默认按模块及输入、导出类别各保留最近 3 次，额外保护当前记录和最近一份完整导出。手动清理可展开目录明细确认，执行时在工作锁内重新核对范围。成功后自动清理默认关闭。清理保留正文、解析缓存、运行时及所有索引。
- [gui.py](ake_stream/gui.py) 负责界面，[desktop_tasks.py](ake_stream/desktop_tasks.py) 负责后台工作线程和轮询，[history.py](ake_stream/history.py) 管理历史记录。两套桌面工具复用 [desktop_ui.py](../ake-data-tool/ake_tool/desktop_ui.py) 的样式与日志显示。

## 命令行

在 `tools/ake-stream-tool` 下使用已经安装桌面工具依赖的 Python 环境。查看参数可用 `python -m ake_stream --help`。以下命令会访问远端服务。跨版本运行时保留同一工作目录。

```powershell
python -m ake_stream table --strict-ranges
python -m ake_stream image --export --filter 'assets/.*/icons/.*'
```

| 参数 | 行为 |
| --- | --- |
| `table` | 按本版索引直接导出全量 TableCfg。命中结果缓存的正文不请求 CHK，不需要本地 CHK 文件 |
| `image` | 默认准备命中正则的差异输入。加 `--export` 导出变化 PNG 和差异 Map，结束时清理临时输入。需要 Windows 运行时 |
| `--strict-ranges` | CHK 只请求缺失条目覆盖的字节。相邻或重叠区间可合并。拒绝忽略 Range、区间不符、编码不符、截断或摘要异常的响应，不回退整包 |
| `--work-dir` | 本次覆盖共享工作根。默认流式目录为 `E:\AKEImageWork\ake-stream` |
| `--baseline` | 可选，指向独立的历史 `VFS` 目录。仅读取符合目标摘要的文件或条目 |
| `--filter` | 覆盖图片的路径正则。图片按选中资源导出本地 PNG 和 Map |
| `--concurrency` | 下载并发沿用共享配置，正文同时处理的 CHK 数上限为 8 |

流式入口始终严格请求 CHK 区间。只合并相邻或重叠的区间，拒绝无效 Range 响应，不回退整包。仍需读取版本清单、BLC、图片资源清单和必要的运行时。选中资源及依赖本身可能覆盖整个 CHK。

## 处理流程

1. `session.py` 固定同一次官方版本响应的 main、initial 清单，并行准备需要的运行时。新工具只使用自己的工作锁及完成记录。
2. `tables.py` 按新 BLC 检查输出路径和重名冲突。先查解析器指纹与正文身份对应的结果，旧版按逻辑名称保存的缓存也可命中。相同正文解码一次，可按本版多个名称写出。改名和删除由本版清单决定。
3. `acquisition.py` 按长度、明文 MD5 对缺失正文去重。先查跨版本正文缓存，再查可选历史输入，最后按目标 CHK 分组请求。复用与写入时核对摘要，换 CHK、偏移或加密参数仍能命中。异常时保留已经验真的条目，重试只处理未命中项。
4. `views.py` 先按本版 manifest.hgmmap 匹配容器正则，再通过 `image_delta.py` 排除未变化项。只有余下的 Bundle 及其依赖进入区间规划。Windows 需支持稀疏文件。
5. `image_worker.py` 将差异清单转换为精确匹配的正则，调用原桌面图片解析器。命中数量为零时跳过解码，记录空的 `changed-containers.json`。

## 缓存与输出

- `indexes/` 保存版本文件清单，`blc/` 按官方文件摘要保存索引，`objects/` 按内容存储已校验的明文，`.ake-cache/` 保存 TableCfg 解析缓存。当前没有自动容量淘汰。旧原型的历史输入保持原状。
- `exports/` 保存独立导出批次。仅准备时 `inputs/` 保存筛选后的稀疏输入及 `ready.json`。本工具不写 `vfs-versions.json`。
- `<kind>.json` 记录最近成功导出，`<kind>.inputs.json` 记录最近一次准备。图片有跳过的 Bundle 时单独写 `<kind>.partial.json` 并返回退出码 2。失败或取消不应覆盖成功记录。
- `counts` 内的 `range_bytes`、`full_bytes`、`index_bytes` 和对应的请求计数分别表示区间、整 CHK、BLC。统计包含实际读取的失败响应正文，排除版本查询、main/initial 清单、运行时与协议开销。判断是否重复下载 CHK 时重点看 `range_bytes` 与 `full_bytes`。首次没有缓存时需要读取所有目标正文。

## 图片按清单路径复用

`E:\AKEImageWork\extraction-index.sqlite3` 和 R2 的 `extraction-index.json.zst` 是同一份流式索引的本地库和云端快照。只有 AKEStreamTool 使用它。TableCfg 按正文大小、明文 MD5 和解析器指纹判断，复用 public 或已发布 JSON 时核对输出摘要，仍需全量输出。图片比较时只读取索引身份，无需先下载已有 PNG。路径和资源大小相同的直接图片视为相同，即使 AB 重新分配。间接引用没有独立纹理大小，按容器及相关 Bundle 的内容摘要判断。Map 记录不等于远端文件已存在。

本地差异导出更新本地库。TableCfg 发布后只将已与远端发布清单核对的表格记录合入云端。图片基线依据同版 VFS、已导出的完整 Map 和云端配置，用 `extraction_seed.py` 核对匹配容器和已发布文件。基线更新不上传 PNG 或改动原 Map。没有图片基线时停止图片下载，防止误判为全量新增。

2026-12-13 Windows `1.7.2@12286495-6` 基线包含 799 张表，完整正则命中 31,331 个容器，包含标准正则的 5,239 个。28,882 个直接图片和 2,449 个间接容器在 Map 中对应 131,556 条纹理引用、66,033 个去重路径，65,071 个路径有远端文件记录，962 个仅有 Map 路径。保留两个存在 CAB 警告的容器标记。常规回放两套正则均未选中 AB，模拟单图变化只导出一张 PNG。

## 索引适配

每次读取都由相邻工具的 `ake_tool/blc.py` 检查布局。已知结构不用额外探测 CHK。新布局从索引推断名称位置、区块和文件标记宽度，在结构唯一时从目标版本抽最多两条正文。首次验证不会仅凭历史缓存认定偏移正确。仅使用已通过整文件检查的本版输入或精确区间，抽样失败不回退完整 CHK。已验证的正文与后续导出共用对象缓存，稀疏输入也会包括复核需要的区间。

`layout_samples` 记录实际抽样数。相同 BLC 的 SHA-256 与上次布局记录同时匹配时，可用通过长度和 MD5 校验的正文复核，计入 `layout_sample_hits`。新 BLC 会重新抽样。范围与运行时流量口径沿用上文。Table 仅在已确认索引原文件、常规读取和推断都无法识别时才尝试准备同版 Windows 运行时。仍无法识别时保留上次完成记录。

## 验证范围

离线用例在 `tests/test_stream.py`、`tests/test_image_delta.py`、`tests/test_extraction_index.py` 和 `tests/test_desktop.py`。桌面用例使用 Qt 离屏模式、临时工作区和模拟版本源，覆盖按钮调度、配置、监听重试、退出取消及清理保护。覆盖空目录首次获取、跨版本复用、改名与删除、密钥流参数变化、仅取缺口、严格模式、损坏回退、取消和失败记录隔离。获授权后可在本目录执行 `python -m unittest discover -s tests`。真实版本需在隔离目录对照全量文件清单、摘要、警告、请求量和总耗时。2026-12-13 已通过合成离线测试和 Windows 历史样本回放。Windows 1.0.13、1.0.14 经界面分别发布 576 张表至临时 public，与导出逐文件一致，模拟上传均收到 576 项。云端共享配置与压缩索引已回读。本轮未实际发布网站数据或上传图片。
