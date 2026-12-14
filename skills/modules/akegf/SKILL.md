---
name: akegf
description: 维护终末地抽卡交换格式说明与下载模块。
---

# AKEGF

公开路由 `/?plugin=akegf&id=<page>` 的 page 与 Markdown 文件基名一致，可取 home、standard、validator、partners。省略 id 时选择 home。目录通过公共路由同步地址，缓存视图使用 data-ake-current-page 保留当前页。[模块片段](../../../apps/web/src/pages/AkegfPage.vue) 和 [模块脚本](../../../apps/web/src/runtime/akegf.js) 维护桌面侧栏、移动目录、下载和校验操作。

首页、标准化文档、格式校验工具、合作项目按站点 14 种语言维护。模块通过 akeI18n.getLanguageInfo().directory 选择 public/<语言>/akegf，例如[简中](../../../apps/web/public/public/CH/akegf)、[英文](../../../apps/web/public/public/EN/akegf)、[日文](../../../apps/web/public/public/JP/akegf)。每个目录包含 home.md、standard.md、validator.md、partners.md。按钮和反馈文案使用 modules.akegf 翻译键。正文使用研究模块共用的 [Markdown 解析器](../../../apps/web/public/plugin/js/article-markdown.js)，通过 marked.js 解析文章，highlight.js 负责围栏代码块。校验表单的用户 JSON 始终作为文本处理。

[下载目录](../../../apps/web/public/plugin/data/akegf) 提供 v1.1 和 v1.2 的独立 JSON Schema。站内随包提供 Ajv 2020，按档案声明版本检查结构，再按缺省国服规则核对角色分组及组内流水唯一性。兼容规则同一主版本内适用，x.1 导入方读取 x.1 与 x.2，x.2 导入方只接受通过验签的 x.2。新增主版本时同步两份 Schema、页内导入版本选项和版本清单。更新标准时同步独立 AKEGF-SchemaVerify 的格式校验规则、示例和各语言文档（含首页 Schema 代码块）。正文和下载资源使用 AKEGF 模块版本作为缓存参数。

流水始终需要 kind，只有 draw 额外要求 pool_id、item_name、rarity 和 gacha_ts。赠礼及 unknown 等其他事件保留已有值并省略缺项。示例赠送武器刻意缺少 rarity，用于核对导入导出是否保留缺失状态。

validator.md 同页提供文件校验与工具认证说明，使用多角色示例说明往返认证，partners.md 分别维护支持版本和导入、导出能力。AKEGF 和研究的文章表格复用 `AKEUI.wrapArticleTables`，窄屏宽表在表内横滚，长字段允许换行。桌面和移动目录都使用 `AKEUI.directoryItem` 的 `entity` 布局，与研究目录共用卡片及选中样式，并保留子页链接。移动目录选页后关闭抽屉并将焦点移到正文。

中英文 validator.md 的签名公钥登记节提供可复制的 PR 正文，列出项目身份、提供方、指纹、公开公钥、签名示例、版本支持，以及轮换或认证所需的补充信息。

合作页页尾读取 verify.akedata.wiki 的 `/v1/providers.json`，沿用文章标题、代码块和 AKEUI 状态组件，展示所有已登记提供方、指纹、状态及有效公钥 PEM。切换子页会取消目录加载。验签仍读取单键接口判定状态。

多角色示例提供 v1.1 的 `example.json` 与 v1.2 的 `example-signed.json`，角色和流水相同。签名版使用随包发布的 `example-key.json` 中的 `akegf-example` 专用公钥，验签通过时显示示例状态。更新时同步验证页的公钥链接和独立 AKEGF-SchemaVerify 对应示例。

签名字段位于 info。v1.2 必填 export_provider 和 rsa_signature，v1.1 省略两项。格式通过后按 RFC 8785 规范化原始档案，忽略 rsa_signature 本身，并对带协议前缀的 UTF-8 字节执行 RSA-PSS SHA-256 验签。处理非法 UTF-8、重复 JSON 成员名和孤立代理项时保留独立错误反馈。角色缺省值只参与角色唯一性检查。正式档案的公钥从固定的 verify.akedata.wiki 读取，并核对公钥指纹、提供方和撤销状态。中英标准记录协议和认证流程，各语言维护兼容规则、Schema 与字段表。公钥目录的发布、撤销和续期见[公钥目录维护](../../akegf-verify/SKILL.md)。

校验表单位于工具说明上方。文件选择、版本下拉和 JSON 编辑区用 AKEUI 控件，选择文件后仍自动校验。窄屏按可用宽度排列文件选择、版本下拉和文档下载。560 px 及以下，结果标签显示在对应说明上方。载入和解析错误用通用状态组件，格式、签名和导入结论用通用分行组件与标签，切换 JSON 输入时清理旧结论。仅使用目录中的有效公钥通过验签的正式档案可信。选择 v1.1 导入模式时注明跳过验签，未验证档案限当前会话查看和统计。v1.2 导入必须验签通过。

本模块无 TableCfg 运行时依赖或条目级搜索路由。
