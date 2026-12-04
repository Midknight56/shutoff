import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: 'tests',
  workers: 1,
  retries: 0,
  timeout: 60000,
  reporter: [['list']],
  use: { baseURL: 'http://127.0.0.1:5174', headless: true, launchOptions: { args: ['--mute-audio'] }, acceptDownloads: true },
  webServer: { command: 'node tools/serve.mjs dist 5174', url: 'http://127.0.0.1:5174/index.html', reuseExistingServer: false },
});
