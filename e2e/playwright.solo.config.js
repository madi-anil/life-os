import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env.SMOKE_SOLO_PORT || 3101);
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: '.',
  testMatch: 'solo-vault-feedback.spec.js',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  use: {
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'node e2e/start-smoke-server.mjs',
    url: `${baseURL}/health`,
    reuseExistingServer: !process.env.CI,
    cwd: '..',
    timeout: 30_000,
    env: {
      ...process.env,
      SMOKE_PORT: String(port),
      ENABLE_GROUP_CIRCLE: 'false',
    },
  },
  projects: [
    {
      name: 'iphone-390-solo',
      use: {
        ...devices['iPhone 13'],
        viewport: { width: 390, height: 844 },
        browserName: 'chromium',
      },
    },
    {
      name: 'laptop-1440-solo',
      use: {
        viewport: { width: 1440, height: 900 },
        browserName: 'chromium',
      },
    },
  ],
});
