# 网站部署

`main` 与 `beta` 使用 Vue 3。Windows 可双击 [start-preview.cmd](../../../start-preview.cmd) 本地预览。用 `pnpm install --frozen-lockfile` 安装依赖，`pnpm run build` 生成 `apps/web/dist`。

| 分支 | Cloudflare 发布配置 | Worker 源站 | EdgeOne 入口 |
| --- | --- | --- | --- |
| main | wrangler.main.jsonc | cf.akedata.top | www.akedata.wiki |
| beta | wrangler.beta.jsonc | cf-beta.akedata.wiki | beta.akedata.wiki |
| 1.3 | wrangler.legacy.jsonc（旧分支内） | v1d3-cf.akedata.wiki | v1d3.akedata.wiki |

GitHub 推送触发对应 Worker 的构建，部署命令使用该分支对应的配置文件。旧版站发布 Git 中的静态资源，游戏数据沿用独立数据域。正式站和 beta 的首页节点缓存为 30 天，切换入口时刷新首页缓存并与源站对照；版本号和公告分别从 version.json 和各语言 tip.md 核验。
