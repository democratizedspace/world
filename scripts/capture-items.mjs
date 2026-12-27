import {chromium} from '@playwright/test';
import {readFile,realpath,writeFile} from 'node:fs/promises';
import {versionIdentity} from './release-version.mjs';
import {resolve} from 'node:path';
import {itemVariants} from '../web/item-catalog.mjs';
import {proofBrowserLaunchOptions} from './proof-browser.mjs';
import {assertProofServerRunning,startProofServer,stopProofServer} from './proof-server.mjs';
const choices=process.argv.slice(2);if(new Set(choices).size!==choices.length||choices.some(k=>!itemVariants.some(v=>v.key===k)))throw Error('Unknown or duplicate item capture selection');const captures=choices.length?itemVariants.filter(v=>choices.includes(v.key)):itemVariants;
const {version}=versionIdentity(JSON.parse(await readFile('package.json','utf8')),JSON.parse(await readFile('package-lock.json','utf8')));
if(!/^\d+\.\d+\.\d+$/.test(version))throw Error('Capture requires a stable World version');
if(await realpath('docs/images')!==resolve(await realpath('.'),'docs/images'))throw Error('Screenshot directory must not be a symlink');
const {child,url}=await startProofServer();let browser;
try{browser=await chromium.launch(proofBrowserLaunchOptions());const page=await browser.newPage({viewport:{width:960,height:777},deviceScaleFactor:1});const errors=[];page.on('pageerror',error=>errors.push(error.message));await page.goto(new URL('items',url).href);for(const v of captures){await page.locator('#asset').selectOption(v.key);const proof=page.locator(`#status[data-state=ready][data-asset="${v.key}"]`);await proof.waitFor();await page.locator('#app-version').filter({hasText:'World v'+version}).waitFor();if(await page.locator('#app-version').textContent()!=='World v'+version||errors.length)throw Error('Incorrect browser version or page error '+errors);assertProofServerRunning(child);const path=`docs/images/${v.key}-v${version}.png`;await writeFile(path,await page.screenshot({fullPage:true}),{flag:'wx'});console.log(v.key,await proof.getAttribute('data-triangles'),await proof.getAttribute('data-visible-pixels'),path);}}
finally{try{await browser?.close();}finally{await stopProofServer(child);}}
