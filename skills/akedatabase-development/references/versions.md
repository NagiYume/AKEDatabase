# 版本

- 每次修改项目文件时更新根 `version.json` 的 `updatedAt`（北京时间，`YYYY-MM-DD HH:mm:ss`）。仅修改规则、开发文档或独立工具时也更新该时间。保留 `updatedBy` 现有署名。`totime` 和 `desc` 用于下次数据更新预告，禁止改动。
- `appversion` 是唯一手工维护的网站版本号，值不加 `v`。用户指定正式版、修订号或候选版时采用指定值。否则沿用当前基础版本，每次交付需要用户刷新查看的可见迭代递增一次 `基础版本-pre{x}`。仅修改规则、开发文档或独立工具且不改变网站行为或资源时只更新 `updatedAt`。
- Vite 将版本配置注入入口，页面用构建时的 `appversion` 启动，用同版本的 `/version.json` 异步更新展示信息。数据源地址、清单路径和调试配置随构建生效。Vite 模块和模板使用构建产物的内容哈希，`public/` 中仍保留固定 URL 的站内资源使用 `?v=<appversion>`。不再维护 `pluginversion`、`jsversion`、`cssversion`、`htmlversion` 或 `tipversion`。
- TableCfg 版本、资产索引 revision 和数据根清单 sharedRevision 继续按各自的数据规则维护。
- 根 `version.json` 的 `tutorial` 布尔字段控制新手教程。设为 `false` 后，首页教程不启动，全局设置中的重读入口隐藏。未配置时沿用构建版本中的默认值。
- 根 `version.json` 的 `aglina` 控制首页洁尔佩塔小人，仅布尔值 `true` 开启。优先读取同版本的 `/version.json`，字段缺失或类型错误时关闭。请求失败或版本不符时沿用构建配置。
- 未获当前任务授权，不修改 README、公告和更新日志。用户要求发版时同步更新 README，并在 `apps/web/public/public/CH/tip.md` 和 `apps/web/public/public/EN/tip.md` 中补充更新日志。各语言的「特别说明」由用户手动维护，仅在用户明确要求修改该段时编辑。常规发版须原样保留该段的标题、正文、链接和格式。构建为各语言公告计算正文哈希，正文修改后随构建发布。仅调整版本号不视为发版授权。

正式站和测试站的首页源文件为 `apps/web/index.html`。保留稳定首页源文件，发布时部署整个 `apps/web/dist`。EdgeOne 对 `/`、`/index`、`/index.html` 禁用节点缓存，浏览器以 `max-age=0` 重新验证首页。部署成功后核对首页引用的入口哈希和按需分包，正常发布无需清理首页缓存。已打开的页面需要刷新才会加载新入口。若本轮直接编辑了首页源文件，在交付说明中注明。
