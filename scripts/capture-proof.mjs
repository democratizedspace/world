import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';

const server = spawn(process.execPath, ['scripts/serve-proof.mjs'], { stdio: 'inherit' });
let browser;
try {
  // Wait for our server (never use an unrelated existing service).
  for (let i = 0; i < 50; i++) {
    if (server.exitCode !== null) throw new Error('Proof server exited');
    try {
      if ((await fetch('http://127.0.0.1:4173/')).ok) break;
    } catch {}
    if (i === 49) throw new Error('Proof server unavailable');
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  browser = await chromium.launch({ args: ['--enable-webgl', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 960, height: 640 }, deviceScaleFactor: 1 });
  await page.goto('http://127.0.0.1:4173/');
  await page.locator('#status[data-state=ready]').waitFor();
  await mkdir('docs/images', { recursive: true });
  await page.screenshot({ path: 'docs/images/pipeline-proof.png' });
} finally {
  await browser?.close();
  server.kill();
}
