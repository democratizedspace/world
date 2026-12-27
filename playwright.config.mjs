import { defineConfig } from '@playwright/test';
import { proofBrowserLaunchOptions } from './scripts/proof-browser.mjs';
const port=process.env.WORLD_PROOF_PORT===undefined?4173:Number(process.env.WORLD_PROOF_PORT);
if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Invalid WORLD_PROOF_PORT');
const baseURL='http://127.0.0.1:'+port;
export default defineConfig({
  testDir: './tests/browser',
  workers: 1,
  reporter: [['list'], ['junit', { outputFile: 'test-results/junit.xml' }]],
  use: {
    baseURL,
    browserName: 'chromium',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    launchOptions: proofBrowserLaunchOptions(),
  },
  webServer: {
    command: 'node scripts/serve-proof.mjs',
    url: baseURL+'/',
    reuseExistingServer: false,
  },
});
