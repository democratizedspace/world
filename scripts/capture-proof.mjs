import { chromium } from '@playwright/test';
import { mkdir, realpath, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { proofBrowserLaunchOptions, proofCaptureOutput } from './proof-browser.mjs';
import { assertProofServerRunning, startProofServer, stopProofServer } from './proof-server.mjs';

const output=proofCaptureOutput(process.argv.slice(2));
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
  if(await realpath('docs/images')!==resolve(await realpath('.'),'docs/images'))throw new Error('Screenshot directory must not resolve outside its canonical path');
  await writeFile(output, screenshot, {flag:'wx'});
} finally {
  try {
    await browser?.close();
  } finally {
    await stopProofServer(child);
  }
}
