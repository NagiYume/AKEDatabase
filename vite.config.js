import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import sirv from 'sirv'
import siteVersion from './version.json'

const publicText = resolve('apps/web/public/public')
const tipHashes = Object.fromEntries(
  readdirSync(publicText, { withFileTypes: true })
    .filter(entry => entry.isDirectory())
    .map(({ name }) => [name, resolve(publicText, name, 'tip.md')])
    .filter(([, path]) => existsSync(path))
    .map(([language, path]) => [
      language,
      createHash('sha256').update(readFileSync(path)).digest('hex')
    ])
)

export default defineConfig({
  root: 'apps/web',
  define: {
    __AKE_SITE_VERSION__: JSON.stringify(siteVersion),
    __AKE_TIP_HASHES__: JSON.stringify(tipHashes)
  },
  plugins: [
    vue({template: {transformAssetUrls: false, compilerOptions: {isCustomElement: tag => tag === 'endfield-viewer'}}}),
    {
      name: 'ake-version',
      transformIndexHtml(html) {
        return html.replace('__AKE_THEME_VERSION__', siteVersion.appversion)
          .replace('__AKE_THEME_DEBUG__', String(siteVersion.debugmode === true))
      },
      configureServer(server) {
        // Serve the local data snapshot in development without copying it into dist.
        for (const directory of ['TableCfg', 'Json', 'images', 'cc_data', 'Prefab']) {
          server.middlewares.use('/public/' + directory, sirv(resolve('public', directory), { dev: true }))
        }
        server.middlewares.use('/version.json', (_req, res) => {
          res.setHeader('Content-Type', 'application/json')
          res.end(readFileSync('version.json'))
        })
      },
      generateBundle() {
        this.emitFile({type: 'asset', fileName: 'version.json', source: readFileSync('version.json')})
      }
    }
  ],
  build: {target: 'es2022', license: {fileName: 'dependency-licenses.md'}}
})
