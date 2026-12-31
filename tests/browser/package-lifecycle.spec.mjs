import {test,expect} from '@playwright/test';
import {startPackedWorldServer} from '../fixtures/packed-world-server.mjs';
let server;
test.use({viewport:{width:900,height:1000}});
test.beforeAll(async()=>{test.setTimeout(180000);server=await startPackedWorldServer();});
test.afterAll(async()=>{await server?.stop();});
const mount=(page,id,mode,overrides={})=>page.evaluate(({id,mode,overrides})=>window.fixture.mount(id,mode,window.fixture.projection(overrides)),{id,mode,overrides});
const emit=(page,id,overrides)=>page.evaluate(({id,overrides})=>window.fixture.emit(id,overrides),{id,overrides});
const assetRequests=page=>{const requests=[];page.on('request',r=>{if(/\.glb(?:$|\?)/.test(r.url()))requests.push(new URL(r.url()).pathname)});return requests;};
async function load(page){await page.goto(server.url);await page.waitForFunction(()=>Boolean(window.fixture));expect(await page.evaluate(()=>window.fixture.load())).toEqual(['mountWorld']);}
test('actual nested packed entry is inert, locked and unmapped never request assets, two passive views remain independent',async({page})=>{
 test.setTimeout(90000);const requests=assetRequests(page),errors=[];page.on('pageerror',e=>errors.push(e.message));await load(page);
 expect(await page.evaluate(()=>({three:window.__THREE__,canvas:document.querySelectorAll('canvas').length}))).toEqual({three:undefined,canvas:0});expect(requests).toEqual([]);
 await mount(page,'compact-a','quest-preview',{status:'locked'});await expect(page.locator('#compact-a')).toContainText('preview locked');
 await mount(page,'compact-b','quest-preview',{items:[{itemId:'unknown',assetId:'unknown',count:1,placement:'unresolved'}]});await expect(page.locator('#compact-b')).toContainText('No mapped World asset');
 expect(requests).toEqual([]);
 await emit(page,'compact-a',{revision:2});await emit(page,'compact-b',{revision:2});
 const a=page.locator('#compact-a canvas'),b=page.locator('#compact-b canvas');await expect(a).toHaveCount(1,{timeout:30000});await expect(b).toHaveCount(1,{timeout:30000});
 await expect(page.locator('#compact-a')).toContainText('example asset; placement unresolved');
 expect(requests.length).toBeGreaterThanOrEqual(2);expect(requests.every(p=>p.startsWith('/nested/deps/@democratizedspace/world/assets/runtime/'))).toBe(true);
 await page.locator('#host-input').fill('host-owned');await page.keyboard.press('w');await expect(page.locator('#host-input')).toHaveValue('host-ownedw');
 await page.evaluate(()=>{const c=document.querySelector('#compact-a canvas');window.oldContext=c.getContext('webgl2');window.fixture.select('compact-a','other-item');});
 await expect(page.locator('#compact-a')).toContainText('No authorized item to preview');await page.evaluate(()=>window.fixture.dispose('compact-a'));
 await expect(a).toHaveCount(0);await expect(b).toHaveCount(1);await page.waitForFunction(()=>window.oldContext.isContextLost());
 await page.evaluate(()=>window.fixture.stale({revision:90}));await expect(a).toHaveCount(0);await expect(b).toHaveCount(1);
 await page.evaluate(()=>{const gl=document.querySelector('#compact-b canvas').getContext('webgl2');gl.getExtension('WEBGL_lose_context').loseContext();});
 await expect(page.locator('#compact-b')).toContainText('World rendering unavailable');await expect(b).toHaveCount(0);
 await page.evaluate(()=>window.fixture.dispose('compact-b'));expect(await page.evaluate(()=>window.fixture.calls)).toEqual({subscribe:3,unsubscribe:3,dispatch:0});expect(errors).toEqual([]);
});
test('immersive packed view has scoped movement, host-controlled door/ocean projection, revocation and disposal',async({page})=>{
 test.setTimeout(90000);await page.emulateMedia({reducedMotion:'reduce'});const errors=[];page.on('pageerror',e=>errors.push(e.message));await load(page);
 const openDoors=['bedroom:rear-door~common:south','common:east~garage:west','common:west~garden:east','common:north~maintenance:south'];
 const scene={homesteadAllowed:true,revealOcean:false,openDoors};
 await mount(page,'immersive','immersive-preview',{scene});await mount(page,'compact-a','quest-preview');
 const status=page.locator('#immersive [data-world-part=status]'),viewport=page.locator('#immersive [data-world-part=viewport]');
 await expect(status).toHaveAttribute('data-state','ready',{timeout:30000});await expect(page.locator('#compact-a canvas')).toHaveCount(1,{timeout:30000});
 expect(await page.evaluate(()=>document.querySelectorAll('#viewport,#play-menu,#status').length)).toBe(0);
 await mount(page,'secondary','immersive-preview',{scene});
 const secondary=page.locator('#secondary [data-world-part=status]');await expect(secondary).toHaveAttribute('data-state','ready',{timeout:30000});
 const secondaryPose=await secondary.getAttribute('data-pose');
 const initial=await status.getAttribute('data-pose');await page.locator('#host-input').focus();await page.keyboard.down('w');await page.waitForTimeout(300);await page.keyboard.up('w');expect(await status.getAttribute('data-pose')).toBe(initial);
 await viewport.focus();await page.keyboard.down('w');await page.waitForFunction(()=>Number(document.querySelector('#immersive [data-world-part=status]').dataset.pose.split(',')[2])<1.12);await page.keyboard.up('w');expect(await secondary.getAttribute('data-pose')).toBe(secondaryPose);
 await page.evaluate(()=>window.fixture.dispose('secondary'));
 await page.keyboard.press('v');await expect(status).toHaveAttribute('data-projection','orthographic');await page.keyboard.press('f');expect(await page.evaluate(()=>window.fixture.calls.dispatch)).toBe(0);
 await emit(page,'immersive',{revision:2,scene:{...scene,revealOcean:true,openDoors:[...openDoors,'garage:east~dock:west']}});await expect.poll(async()=>JSON.parse(await status.getAttribute('data-doors')).find(d=>d.id.includes('dock')).progress).toBe(1);
 await emit(page,'immersive',{revision:3,scene});await expect.poll(async()=>JSON.parse(await status.getAttribute('data-doors')).find(d=>d.id.includes('dock')).progress).toBe(0);
 await emit(page,'immersive',{sessionId:'session-b',revision:1,status:'locked'});await expect(page.locator('#immersive')).toContainText('preview locked');await expect(page.locator('#immersive canvas')).toHaveCount(0);
 await emit(page,'immersive',{sessionId:'session-a',revision:99,scene});await expect(page.locator('#immersive canvas')).toHaveCount(0);await expect(page.locator('#compact-a canvas')).toHaveCount(1);
 await page.evaluate(()=>{window.fixture.dispose('immersive');window.fixture.dispose('compact-a')});expect(await page.evaluate(()=>window.fixture.calls)).toEqual({subscribe:3,unsubscribe:3,dispatch:0});expect(errors).toEqual([]);
});
test('late real packed GLB response cannot resurrect selection or disposed view',async({page})=>{
 test.setTimeout(90000);await load(page);let release,started;const startedRequest=new Promise(resolve=>started=resolve),gate=new Promise(resolve=>release=resolve);
 await page.route('**/assets/runtime/smart-plug-loose.glb',async route=>{started();await gate;try{await route.continue()}catch{/* old aborted fetch is expected */}});
 try{
  await mount(page,'compact-a','quest-preview');await startedRequest;
  await emit(page,'compact-a',{revision:2,status:'locked'});await expect(page.locator('#compact-a')).toContainText('preview locked');release();
  await page.evaluate(()=>window.fixture.dispose('compact-a'));await expect(page.locator('#compact-a .world-mount')).toHaveCount(0);
  await page.evaluate(()=>window.fixture.stale({revision:99}));await expect(page.locator('#compact-a canvas')).toHaveCount(0);expect(await page.evaluate(()=>window.fixture.calls.dispatch)).toBe(0);
 }finally{release();}
});
