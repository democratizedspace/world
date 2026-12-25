import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './tests/browser',
  workers: 1,
  use: {
    baseURL: 'http://127.0.0.1:4173',
    browserName: 'chromium',
    launchOptions: {
      ...(process.env.CHROMIUM_BIN ? { executablePath: process.env.CHROMIUM_BIN } : {}),
      args: ['--enable-webgl', '--enable-unsafe-swiftshader'],
    },
  },
  webServer: {
    command: 'node scripts/serve-proof.mjs',
    url: 'http://127.0.0.1:4173/',
    reuseExistingServer: false,
  },
});
