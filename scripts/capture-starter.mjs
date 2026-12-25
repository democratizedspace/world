import { chromium } from '@playwright/test';
import { mkdir, realpath, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { proofBrowserLaunchOptions, proofCaptureOutput } from './proof-browser.mjs';
import { assertProofServerRunning, startProofServer, stopProofServer } from './proof-server.mjs';

const args=process.argv.slice(2),god=args[0]==='--god';
const output=proofCaptureOutput(god?args.slice(1):args);
const { child, url } = await startProofServer();
let browser;
try {
  browser = await chromium.launch(proofBrowserLaunchOptions());
  const page = await browser.newPage({ viewport: { width: 960, height: 740 }, deviceScaleFactor: 1 });
  assertProofServerRunning(child);
  await page.goto(new URL('starter',url).href);
  await page.locator('#status[data-state=ready]').waitFor();
  if(god){await page.getByRole('button',{name:'God View'}).click();await page.locator('#status[data-projection=orthographic]').waitFor();}
  const screenshot = await page.screenshot({fullPage:true});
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
