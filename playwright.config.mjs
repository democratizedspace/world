import { defineConfig } from '@playwright/test';
import { proofBrowserLaunchOptions } from './scripts/proof-browser.mjs';
export default defineConfig({
  testDir: './tests/browser',
  workers: 1,
  reporter: [['list'], ['junit', { outputFile: 'test-results/junit.xml' }]],
  use: {
    baseURL: 'http://127.0.0.1:4173',
    browserName: 'chromium',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    launchOptions: proofBrowserLaunchOptions(),
  },
  webServer: {
    command: 'node scripts/serve-proof.mjs',
    url: 'http://127.0.0.1:4173/',
    reuseExistingServer: false,
  },
});
