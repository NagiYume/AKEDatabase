# 网站部署

`main` 与 `beta` 使用 Vue 3。Windows 可双击 [start-preview.cmd](../../../start-preview.cmd) 本地预览。用 `pnpm install --frozen-lockfile` 安装依赖，`pnpm run build` 生成 `apps/web/dist`。

| 分支 | Cloudflare 发布配置 | Worker 源站 | EdgeOne 入口 |
| --- | --- | --- | --- |
| main | wrangler.main.jsonc | cf.akedata.top | www.akedata.wiki |
| beta | wrangler.beta.jsonc | cf-beta.akedata.wiki | beta.akedata.wiki |
| 1.3 | wrangler.legacy.jsonc（旧分支内） | v1d3-cf.akedata.wiki | v1d3.akedata.wiki |

GitHub 推送触发对应 Worker 的构建，部署命令使用该分支对应的配置文件。旧版站发布 Git 中的静态资源，游戏数据沿用独立数据域。

正式站和 beta 共用 EdgeOne 规则 `Website cache - beta and production`。`/assets/` 下带 Vite 内容哈希的文件匹配一年节点缓存和 180 天浏览器缓存，无需 `?v=`。保留固定 URL 的资源按既有查询参数规则缓存。`/version.json` 的节点缓存为 60 秒，首页节点缓存为 30 天。发布时按[版本规则](versions.md)更新首页缓存，并与源站对照入口文件、`version.json` 和各语言公告。
