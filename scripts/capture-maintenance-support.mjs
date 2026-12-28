import {chromium} from '@playwright/test';
import {writeFile} from 'node:fs/promises';
import {startProofServer,stopProofServer} from './proof-server.mjs';
import {proofBrowserLaunchOptions,proofCaptureOutput} from './proof-browser.mjs';
const args=process.argv.slice(2),oblique=args[0]==='--oblique';
const output=proofCaptureOutput(oblique?args.slice(1):args);
const {child,url}=await startProofServer();let browser;
try {
 browser=await chromium.launch(proofBrowserLaunchOptions());
 const page=await browser.newPage({viewport:{width:1200,height:830},deviceScaleFactor:1,reducedMotion:'reduce'});
 await page.goto(new URL('explore/',url).href);await page.locator('#status[data-state=ready]').waitFor({timeout:25000});
 await page.locator('#viewport').focus();
 const until=async (key,index,min,max)=>{
 await page.evaluate(({key,index,min,max})=>{window.depthStopObserver?.disconnect();window.depthStopReached=false;const status=document.querySelector('#status'),viewport=document.querySelector('#viewport');const observer=new MutationObserver(()=>{const value=Number(status.dataset.pose.split(',')[index]);if(value<min||value>max)return;observer.disconnect();viewport.dispatchEvent(new KeyboardEvent('keyup',{key,code:'Key'+key.toUpperCase(),bubbles:true}));window.depthStopReached=true;});observer.observe(status,{attributes:true,attributeFilter:['data-pose']});window.depthStopObserver=observer;},{key,index,min,max});
 await page.keyboard.down(key);try{await page.waitForFunction(()=>window.depthStopReached,{},{timeout:25000});}finally{await page.keyboard.up(key);await page.evaluate(()=>window.depthStopObserver?.disconnect());}
 };
 await until('w',2,-2.20,-1.80);await until('d',0,1.55,1.90);
 await until('w',2,-6.25,-5.98);await until('w',2,-10.7,-10.3);
 if(await page.locator('#status').getAttribute('data-room')!=='maintenance')throw Error('Expected actual maintenance room');
 if(oblique){const b=await page.locator('#viewport canvas').boundingBox(),x=b.x+b.width/2,y=b.y+b.height/2;await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+12,y+4);await page.mouse.up();}
 await writeFile(output,await page.screenshot({fullPage:true}),{flag:'wx'});
 console.log('CAPTURE',output,await page.locator('#status').getAttribute('data-pose'));
}finally{try{await browser?.close();}finally{await stopProofServer(child);}}
