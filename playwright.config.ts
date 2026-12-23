import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/browser',
  outputDir: './test-artifacts/results',
  reporter: 'list',
  use: {
    baseURL: process.env.RETROFIN_TEST_URL || 'http://127.0.0.1:5173',
    ...devices['Desktop Chrome'],
    channel: 'chrome',
    headless: true,
    screenshot: 'only-on-failure',
  },
});
