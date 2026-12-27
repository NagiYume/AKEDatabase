---
name: akedatabase-development
description: 按任务定位 AKEDatabase 审阅、开发和发版所需的项目规则。
---

# AKEDatabase 开发

遵循根 [AGENTS.md](../../AGENTS.md)。根据用户的问题、模块名或文件路径选读下表；任务涉及多个领域时补读对应项。新会话本身不触发批量读取。同一会话复用已读内容，任务范围或规则变化时再补读。

**游戏数据来源**　后续所有模块的游戏内容只允许基于仓库根 `public/` 内的数据及其派生索引解析。唯一例外是[任务模块的剧情阅读顺序](../modules/mission/SKILL.md#顺序对照的唯一例外)，只有该顺序可以硬编码对照、与 B 站视频交叉核对，并用 URL 超链接跳转到对应分 P 和时间点。任务模块其余内容及其他模块均不得使用录像、外部资料或按实体预写的结果补全数据。缺失或不确定时保留可识别信息和诊断。

| 任务线索 | 读取入口 |
| --- | --- |
| AKE Data Tool 解包、AKE Server Tool、VFS 准备或解析缓存 | 读[VFS 与解析缓存](references/vfs-hotfix-updates.md)。桌面端另读[工具约定](../../tools/ake-data-tool/AGENTS.md)，服务端另读[运维说明](../../tools/ake-server-tool/OPERATIONS.md)。 |
| AKE Stream Tool、流式桌面与 TableCfg 发布监听、远端分片获取、流式解包 | 读[流式工具开发说明](../../tools/ake-stream-tool/DEVELOPMENT.md)。与 AKEDataTool 共读云端配置和工作根。仅流式工具维护下载索引和任务状态。 |
| 已知页面或模块 | 直接读目标模块的 `skills/modules/<模块名>/SKILL.md`（杂项在 `misc/` 下，目录名以连字符代替下划线）。只知道中文名或路由时，用 `rg -n -F '关键词' skills/modules/index.md` 定位。 |
| 新建模块、取数、缓存、复用或性能优化 | 先读[复用、请求合并与索引](references/table-data.md#复用请求合并与索引)，核对现有入口与失效边界。 |
| 新建模块、调整页面 | 新建读[模块创建规范](../akedatabase-module-creation/SKILL.md)。前端代码、文案或样式读[公共能力与界面](references/frontend.md)；新模块界面或布局调整再读[页面风格](../akedatabase-ui-style/SKILL.md)。 |
| 取数、计算或收录 | 读[数据与扩展性](references/table-data.md)。追踪表关系读 [TableCfg 分析](../tablecfg-analysis/SKILL.md)，来源例外或诊断读[数据契约](references/data-contracts.md)，配方画布读[配方约定](references/recipe-flow.md)。 |
| 搜索，或新增模块、调整用表、关联、收录、路由 | 读[搜索索引维护](references/search.md)。 |
| 正式站和测试站预览、构建或部署到 Cloudflare | 读[Vue 站点部署](references/vue-deploy.md)。 |
| 修改仓库文件或发版 | 读[版本与发版规则](references/versions.md)。更新 `version.json` 的 `updatedAt`，按实际影响判断是否递增唯一的网站版本号 `appversion`。 |
| 开发时间轴 | 仅在网站正式发版时按[发版规则](references/versions.md#正式版开发时间轴)更新 [history.json](../../apps/web/src/about/history.json)。预发布期间不改节点，发正式版时按里程碑择要补录。配图拿不准时向用户询问。 |
| 入口不明、跨模块数据流、接续历史决定 | 按关键词定位[总览](../overview.md)或[项目记忆](../memory.md)的相关段落，例如 `rg -n -F -C 2 '模块名' skills/memory.md`。先核对当前分支源码与差异。 |

## 接续项目工作

修改前查看当前分支及已有改动。每轮实际修改后更新 [项目记忆](../memory.md)，合并同一事项，记录原因、证据、实际验证、遗留事项及未提交工作所在分支和文件。交付说明改动范围、适用版本、例外和实际验证情况。

写入 `skills/memory.md` 时，按最近一次实际工作时间由近及远排列。只移动当前 Git 差异中新增或更新的记录，连同子项一起归位，保留其余历史记录的内容和相对顺序。同日优先按实际时间倒排，时间不详时同一基础版本按预发布号数值倒排（如 `pre30` 在 `pre8` 前）。回填旧事按原发生时间归位。交付前核对未提交记录的顺序。

新建模块时同步创建其 skill 并登记[模块索引](../modules/index.md)。修改模块或工具时更新维护方式受影响的 skill，写清路由、源码、数据关联、修改落点和限制。迁移、更名或停用模块时更新索引，跨模块结构或入口变化时更新总览。可复用的数据契约和流程归入对应专项 skill，由记忆链接。集中整理旧会话时使用[历史回填说明](history-backfill.md)。
