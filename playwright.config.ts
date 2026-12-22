import { defineConfig } from '@playwright/test'
// A Mac draws WebGL on its GPU. CI machines have none, so Chromium draws it in software there.
const gpu = process.platform === 'darwin'
  ? ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist']
  : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']

export default defineConfig({
  testDir: 'tests-browser',
  fullyParallel: true,
  workers: 3,
  timeout: process.env.CI ? 60_000 : 25_000,
  use: { viewport: { width: 1000, height: 700 }, launchOptions: { args: gpu } },
  webServer: [
    { command: 'npx vite tests-browser/fixture --port 5199 --strictPort --host 127.0.0.1', url: 'http://127.0.0.1:5199', reuseExistingServer: true },
    { command: 'npx vite site --port 5188 --strictPort --host 127.0.0.1', url: 'http://127.0.0.1:5188', reuseExistingServer: true },
  ],
})
