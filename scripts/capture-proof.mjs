import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { proofBrowserLaunchOptions } from './proof-browser.mjs';
import { assertProofServerRunning, startProofServer, stopProofServer } from './proof-server.mjs';

const { child, url } = await startProofServer();
let browser;
try {
  browser = await chromium.launch(proofBrowserLaunchOptions());
  const page = await browser.newPage({ viewport: { width: 960, height: 640 }, deviceScaleFactor: 1 });
  assertProofServerRunning(child);
  await page.goto(url);
  await page.locator('#status[data-state=ready]').waitFor();
  const screenshot = await page.screenshot();
  assertProofServerRunning(child);
  await mkdir('docs/images', { recursive: true });
  await writeFile('docs/images/pipeline-proof.png', screenshot);
} finally {
  try {
    await browser?.close();
  } finally {
    await stopProofServer(child);
  }
}
