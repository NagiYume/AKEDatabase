import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import sirv from 'sirv'

export default defineConfig({
  root: 'apps/web',
  plugins: [
    vue({template: {transformAssetUrls: false, compilerOptions: {isCustomElement: tag => tag === 'endfield-viewer'}}}),
    {
      name: 'ake-version',
      configureServer(server) {
        // Serve the local data snapshot in development without copying it into dist.
        for (const directory of ['TableCfg', 'Json', 'images', 'cc_data']) {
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
  build: {target: 'es2022'}
})
