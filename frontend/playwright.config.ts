import { defineConfig } from '@playwright/test';

const baseURL = 'http://127.0.0.1:4287';

export default defineConfig({
  testDir: './e2e',
  workers: 2,
  webServer: {
    command: 'ng serve --host 127.0.0.1 --port 4287 --no-live-reload --no-hmr',
    url: baseURL,
  },
  use: {
    baseURL,
    browserName: 'chromium',
    serviceWorkers: 'block',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  reporter: [['list'], ['html', { open: 'never' }]],
});
