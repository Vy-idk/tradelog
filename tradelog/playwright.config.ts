import { defineConfig } from '@playwright/test'

const baseURL = 'http://127.0.0.1:5216/tradelog/'
const webkit = process.env.TRADING_BROWSER === 'webkit'

export default defineConfig({
  testDir: 'e2e',
  testMatch: '**/*.e2e.ts',
  timeout: 35_000,
  use: {
    baseURL,
    locale: 'en-US',
    browserName: webkit ? 'webkit' : 'chromium',
    channel: webkit ? undefined : (process.env.TRADING_BROWSER ?? 'chrome'),
    viewport: { width: 1366, height: 900 },
    screenshot: 'only-on-failure',
  },
  globalSetup: './e2e/preview.ts',
})
