import { defineConfig } from '@playwright/test'

const baseURL = 'http://127.0.0.1:4278'
export default defineConfig({
  testDir: './browser',
  outputDir: '../test-results',
  timeout: 60_000,
  workers: 1,
  reporter: 'list',
  use: {
    baseURL, reducedMotion: 'reduce', locale: 'en-US',
    channel: process.env.BROWSER_CHANNEL ?? (process.platform === 'win32' ? 'chrome' : undefined),
    screenshot: 'only-on-failure',
  },
  webServer: {
    cwd: '..',
    command: 'npm exec -- vite preview web --host 127.0.0.1 --port 4278 --strictPort',
    url: baseURL,
  },
})
