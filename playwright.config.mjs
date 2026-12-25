import { defineConfig } from '@playwright/test';
import { proofBrowserLaunchOptions } from './scripts/proof-browser.mjs';
export default defineConfig({
  testDir: './tests/browser',
  workers: 1,
  use: {
    baseURL: 'http://127.0.0.1:4173',
    browserName: 'chromium',
    launchOptions: proofBrowserLaunchOptions(),
  },
  webServer: {
    command: 'node scripts/serve-proof.mjs',
    url: 'http://127.0.0.1:4173/',
    reuseExistingServer: false,
  },
});
