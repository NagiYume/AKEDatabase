# Vue 站点预览与发布

在仓库根目录操作。Windows 双击 [start-preview.cmd](../../../start-preview.cmd) 可以预览当前源码，关闭对应命令窗口即可停止。

在发布环境安装锁文件指定的依赖，重新构建当前分支，再上传静态资源。

```powershell
pnpm install --frozen-lockfile
pnpm build
npx wrangler@4 deploy --config wrangler.jsonc
```

[Wrangler 配置](../../../wrangler.jsonc) 指向现有 Worker `akedatabase-vue`，静态目录为 `apps/web/dist`。Cloudflare 源站使用 `vue-cf.akedata.wiki`，`vue.akedata.wiki` 预留给 EdgeOne CDN。Wrangler 使用已登录的发布账号或发布环境提供的凭据。游戏数据沿用网站配置的数据源。

发布后比较线上与本次构建的首页、入口 JS 和 `/version.json`，并从 `/?plugin=v3_item` 打开物品页。需要回退时，在该 Worker 的 Deployments 中选取上一个已验证版本。
