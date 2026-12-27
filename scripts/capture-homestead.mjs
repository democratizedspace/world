import {chromium} from '@playwright/test';
import {mkdir,realpath,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {proofBrowserLaunchOptions,proofCaptureOutput} from './proof-browser.mjs';
import {assertProofServerRunning,startProofServer,stopProofServer} from './proof-server.mjs';

const args=process.argv.slice(2),dock=args[0]==='--dock';
const output=proofCaptureOutput(dock?args.slice(1):args);
const {child,url}=await startProofServer();let browser;
try{
  browser=await chromium.launch(proofBrowserLaunchOptions());
  const page=await browser.newPage({viewport:{width:1200,height:830},deviceScaleFactor:1,reducedMotion:'reduce'});
  assertProofServerRunning(child);
  await page.goto(new URL('homestead',url).href);
  await page.locator('#status[data-state=ready]').waitFor();
  if(dock){await page.getByRole('button',{name:'Dock horizon'}).click();await page.locator('#status[data-view=horizon]').waitFor();}
  const screenshot=await page.screenshot({fullPage:true});
  assertProofServerRunning(child);
  await mkdir('docs/images',{recursive:true});
  if(await realpath('docs/images')!==resolve(await realpath('.'),'docs/images'))throw new Error('Screenshot directory invalid');
  await writeFile(output,screenshot,{flag:'wx'});
}finally{try{await browser?.close();}finally{await stopProofServer(child);}}
