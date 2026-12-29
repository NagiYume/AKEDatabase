# AKEDatabase 项目总览

AKEDatabase（站名 AKEData）是《明日方舟：终末地》的非官方静态查询与研究站。读者可以查对象详情、追踪材料和奖励、查看副本与战斗配置，也可以阅读研究或使用杂项工具。网站采用 Vue 3 单文件组件和 Vite。仓库根目录运行 pnpm install --frozen-lockfile、pnpm dev 或 pnpm build，静态发布目录为 apps/web/dist。桌面数据工具和 Linux 服务负责准备数据，浏览器从数据域消费已发布的文件。

接手已有改动时，先读[仓库开发规则](akedatabase-development/SKILL.md)，查[项目记忆](memory.md)里相应版本、模块及待核验事项，然后核对当前分支的源文件。面向使用者的介绍和更新明细分别在[项目主页](../README.md)和[站内日志](../apps/web/public/public/CH/tip.md)。

**修改某个模块时，直接从[模块维护索引](modules/index.md)按站内名称或路由 ID 进入。** 每个现行业务模块各有一份 skill，列出页面组件、实际脚本、数据关联及具体排查点。桌面工具与 Linux 数据服务由原工具项目维护。

## 从访问入口到条目详情

各模块起始页和目录使用[原生条目链接](modules/misc/SKILL.md)，浏览器右键和中键可直接打开详情。普通点击默认仅跨模块时新开标签，页内切换与返回概览复用当前模块。三种打开方式见[全局设置](modules/settings/SKILL.md)。首屏主题由 Vite 注入版本的 [index.html](../apps/web/index.html) 提前加载，新旧亮色共用 light.css，设置与教程共用 [themes.js](../apps/web/src/themes.js)。App.vue 承载第一次加载进度，index-app.js 并行准备语言、清单与目标页面。首页和模块分开导入。启动时序与失败回退见[导航维护](modules/misc/SKILL.md)。

| 要回答的问题 | 从哪里读 | 需要追踪的关系 |
| --- | --- | --- |
| 哪些内容会触发版本改动提示？ | [版本变更](modules/version-changes/SKILL.md)、[展示数据](../apps/web/src/runtime/version-views.js) | 目录与详情共用原位标记范围。九个页面通过 [section-changes.js](../apps/web/src/runtime/section-changes.js) 复用目录和玩法数据。吸顶栏与全局设置共用数据版本和更早的基准热更新。条目按含新增、仅修改、普通排序，混合条目显示双标签。查看底部配置改动需同时开启隐藏模块和默认关闭的「显示配置文件改动」。 |
| 页面怎样启动，某个模块为何可见？ | [首页](../apps/web/index.html)、[应用控制器](../apps/web/src/runtime/index-app.js)、[模块清单](../apps/web/public/plugin/manifest.json) | apps/web/src/main.js 初始化版本与数据服务，App.vue 挂载网站外壳。模块清单记录入口、顺序和可见性，路由按模块 ID 加载 page 字段指定的 Vue 组件或跳转到 `externalUrl`。[数据库首页](../apps/web/src/Home.vue) 展示[数据同步状态](../apps/web/src/HomeDataStatus.vue)、[当前寻访](modules/gacha/SKILL.md)、[进行中与即将到来的活动](modules/activity/SKILL.md)、网站信息、[四类新增](modules/version-changes/SKILL.md)和本机浏览记录。新手教程按版本配置启用。桌面侧栏与移动抽屉共用常用区和折叠分类，首页与移动抽屉共用模块快速匹配，配置和更新提醒见[导航维护](modules/misc/SKILL.md)。 |
| 一个条目由谁取数、谁渲染？ | [v3 数据适配器](../apps/web/src/runtime/table-data.js)、清单指定的 Vue 组件及其导入的控制器 | 角色、敌人等 v3 入口复用既有控制器。商店、档案等有独立控制器。应由实际 Vue 组件的 import 追踪依赖，同名或同前缀不足以判断归属。 |
| 游戏表、补充配置、素材各在哪里？ | [数据源](../apps/web/src/runtime/ake-data-source.js)、[公共加载器](../apps/web/src/runtime/ake-data-loader.js)、[资产索引](../apps/web/src/runtime/ake-asset-index.js)、[数据调用指南](../DATA_API.md) | 数据域根清单选出游戏版本及 Hotfix 的 TableCfg 目录；共享资产索引记录这些版本的逐表文件，也索引 Json 与图片。表外数据如危机合约指标需核对专用文件与索引。 |
| 为什么换版本或刷新后看见旧内容？ | [网站版本清单](../version.json)、[缓存实现](../apps/web/src/runtime/ake-cache.js)、[Service Worker](../apps/web/public/ake-sw.js) | [强制刷新](modules/settings/SKILL.md)清理本站缓存，仅网站版本、数据源根清单和资产索引追加刷新时间戳。网站模块、脚本和 CSS 使用网站版本。游戏 Hotfix、根清单 sharedRevision、资产索引 revision 各有独立语义。首页 CDN 缓存另见开发规则。 |
| 怎样复用请求与目录？ | [共享请求](../apps/web/src/runtime/shared-request.js)、[目录索引](../apps/web/src/runtime/ake-asset-index.js) | 公共加载器统一缓存表与文本映射。取消只停止当前订阅，失败只清除原请求。目录随每份完整清单动态建立，不能按当前文件数或目录名单限制收录。网站清缓存后下次查询重新取清单。 |
| 搜索结果如何落到正确条目？ | [反向索引发布](akedatabase-development/references/search.md)、[浏览器检索](../apps/web/src/runtime/search-local.js)、[归属与跳转](../apps/web/src/runtime/search-data.js)、[模块内搜索](../apps/web/src/runtime/ake-module-search.js) | 全站搜索在浏览器中匹配语言表，通过最新反向索引取得来源，再按业务关联生成深链。模块内拼音筛选独立。 |

## 业务与维护入口

| 范围 | 工作入口 |
| --- | --- |
| 角色、武器、装备、物品、商店、养成 | 从模块清单进入详情，追踪主表、材料、获取途径与关联对象。涉及收录、配方或枚举例外时查[数据契约](akedatabase-development/references/data-contracts.md)。 |
| 战斗机制、技能动作与状态 | [战斗](modules/combact/SKILL.md) 先展示玩法速览、触发示例和养成变化，再按技能组解释连段、试算、状态与跨组联动。[Skill](modules/skill/SKILL.md) 保留单动作与节点图，[Buff](modules/buff/SKILL.md) 支持独立状态、逐层施加来源和按等级复查。 |
| 商店、危机合约和缘缘庄的商品售价 | [shopGoodsPrice](../apps/web/src/runtime/shop-price.js) 统一计算 ShopGoodsTable 商品的原价、折后价和折扣标签，规则见[商店](modules/shop/SKILL.md)。 |
| 敌人、副本、危机合约、战争回响、影拓丰碑 | 先区分玩法提供的场景、变种和 Buff，再看[公共属性计算](../apps/web/src/runtime/ake-stats.js)与[怪物渲染器](../apps/web/src/runtime/ake-enemy-renderer.js)。技能与 Buff 逻辑图由[动作图](../apps/web/src/runtime/ake-action-graph.js)组织。 |
| [寻访](modules/gacha/SKILL.md) | 独立模块 `v3_gacha` 展示角色与武库寻访时段、可歪阵容和未复刻统计。按角色池或武库池键定位，武库池与[商店](modules/shop/SKILL.md)的对应商品双向跳转。 |
| 活动、任务、档案、Baker、地区建设 | 从实体记录追踪文本、选项、附件及地区。档案会跨表和关卡索引，证据与差分边界见[文本关联案例](tablecfg-analysis/references/narrative-analysis.md)。 |
| 帝江号、缘缘庄、工业科技树、杂项 | 后勤筛选有[类型化参数案例](tablecfg-analysis/references/spaceship-skills.md)。查生产上下游、替代配方、画布导出时读[配方流程](akedatabase-development/references/recipe-flow.md)。 |
| AKEGF 交换规范 | [模块维护入口](modules/akegf/SKILL.md) 包含分语言 Markdown、v1.1 与 v1.2 规范以及站内校验工具。 |
| AKEGF 公钥目录 | [公钥服务维护入口](akegf-verify/SKILL.md) 包含认证项目的公钥登记、撤销与 HTTPS 部署。 |
| 公共界面、翻译、研究 | [共享组件](../apps/web/src/runtime/ake-ui.js)与 `theme/` 维护展示。界面键在 `apps/web/public/public/<语言>/i18n.json`，研究、AKEGF、公告的 Markdown 均通过 [共享渲染器](../apps/web/public/plugin/js/article-markdown.js) 接入 marked.js 和 highlight.js。研究正文示例在 [CH/research](../apps/web/public/public/CH/research)。游戏文本另从对应语言的数据表读取。 |

## 按任务选 skill

- 日常开发、版本管理及交付遵循[项目开发 skill](akedatabase-development/SKILL.md)。本地预览与 Cloudflare 发布见[部署说明](akedatabase-development/references/vue-deploy.md)。
- 新增独立模块时读[模块创建](akedatabase-module-creation/SKILL.md)。涉及页面布局、目录或详情组件时读[页面风格](akedatabase-ui-style/SKILL.md)。
- 查字段含义、文本外键、收录或素材来源时读 [TableCfg 分析](tablecfg-analysis/SKILL.md)。保留数据版本和关联证据。
- 历史决定、完成情况和待确认项集中在[项目记忆](memory.md)。旧会话按[回填提示词](akedatabase-development/history-backfill.md)将有新增价值的内容合入同一处。
