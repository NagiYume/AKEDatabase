import { defineConfig } from '@playwright/test'

const baseURL = 'http://127.0.0.1:4173'

export default defineConfig({
  testDir: './apps/web/e2e',
  use: {baseURL, channel: process.env.PLAYWRIGHT_CHANNEL || undefined},
  webServer: {
    command: 'pnpm dev --host 127.0.0.1 --port 4173 --strictPort',
    url: baseURL,
    reuseExistingServer: !process.env.CI
  }
})
