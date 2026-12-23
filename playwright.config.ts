import { defineConfig, devices } from '@playwright/test';

const browser = process.env.RETROFIN_BROWSER;
const device = browser==='firefox' ? devices['Desktop Firefox'] : browser==='webkit' ? devices['Desktop Safari'] : devices['Desktop Chrome'];

export default defineConfig({
  testDir: './tests/browser',
  outputDir: `./test-artifacts/results/${browser || 'chrome'}`,
  reporter: 'list',
  use: {
    baseURL: process.env.RETROFIN_TEST_URL || 'http://127.0.0.1:5173',
    ...device,
    channel: browser==='firefox'||browser==='webkit' ? undefined : 'chrome',
    headless: true,
    screenshot: 'only-on-failure',
  },
});
