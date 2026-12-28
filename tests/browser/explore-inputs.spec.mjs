import {test,expect} from '@playwright/test';
const status=page=>page.locator('#status');
const pose=async page=>(await status(page).getAttribute('data-pose')).split(',').map(Number);
async function ready(page){await page.goto('/explore/');await expect(status(page)).toHaveAttribute('data-state','ready',{timeout:20000});await page.locator('#viewport').focus()}
async function waitChange(page,before){await page.waitForFunction(b=>{const [x,,z,yaw,pitch]=document.querySelector('#status').dataset.pose.split(',').map(Number);return Math.hypot(x-b[0],z-b[2])>.07&&Math.hypot(yaw-b[3],pitch-b[4])>.015},before)}
test('default free-cursor drag, explicit native lock when available, Escape releases without recapture',async({page})=>{
 test.setTimeout(90000);await page.setViewportSize({width:800,height:600});
 await ready(page);const v=page.locator('#viewport'),b=await v.boundingBox();
 // Wait for the actual browser decision; a slow successful request is not
 // evidence that pointer lock is unsupported (particularly software WebGL).
 await page.evaluate(()=>{const viewport=document.getElementById('viewport');window.lockOutcome=typeof viewport.requestPointerLock==='function'?'pending':'unsupported';document.addEventListener('pointerlockerror',()=>{window.lockOutcome='rejected'},{once:true});document.addEventListener('pointerlockchange',()=>{if(document.pointerLockElement===viewport)window.lockOutcome='locked'})});
 await page.mouse.click(b.x+b.width/2,b.y+b.height/2);expect(await page.evaluate(()=>document.pointerLockElement===null)).toBe(true);await expect(status(page)).toHaveAttribute('data-mouse','drag');
 await page.getByRole('button',{name:'Lock mouse'}).click();
 const outcome=await (await page.waitForFunction(()=>window.lockOutcome!=='pending'?window.lockOutcome:false,null,{timeout:20000})).jsonValue();
 expect(['locked','rejected','unsupported']).toContain(outcome);const locked=outcome==='locked';
 test.info().annotations.push({type:'pointer-lock',description:locked?'actual Chromium lock and Escape':outcome+' context; drag fallback verified'});
 if(locked){await expect(status(page)).toHaveAttribute('data-mouse','locked');await expect(page.getByRole('button',{name:'Release mouse'})).toHaveAttribute('aria-pressed','true');await page.keyboard.press('Escape');await expect(status(page)).toHaveAttribute('data-mouse','drag');await expect(page.getByRole('dialog',{name:'Play menu'})).toBeVisible();await page.getByRole('button',{name:'Resume play'}).click();}
 else await expect(status(page)).toHaveAttribute('data-mouse','drag');
 const before=await pose(page);await v.focus();await page.mouse.move(b.x+b.width*.35,b.y+b.height*.45);await page.waitForTimeout(300);expect(await pose(page)).toEqual(before);expect(await page.evaluate(()=>document.pointerLockElement===null)).toBeTruthy();
 await page.mouse.down();await page.mouse.move(b.x+b.width*.45,b.y+b.height*.40);await page.mouse.up();expect((await pose(page))[3]).not.toEqual(before[3]);await expect(status(page)).toHaveAttribute('data-mouse','drag');
});
test('late pointer-lock grant after Escape or viewport blur is immediately released',async({page})=>{
 test.setTimeout(90000);await page.setViewportSize({width:800,height:600});
 // Explicitly model a browser whose asynchronous pointer-lock grant arrives
 // after user cancellation. The separate test above uses native Chromium.
 await page.addInitScript(()=>{let locked=null,resolveGrant;window.delayedLock={requests:0,releases:0,grant(){locked=document.getElementById('viewport');document.dispatchEvent(new Event('pointerlockchange'));resolveGrant?.();}};
 Object.defineProperty(document,'pointerLockElement',{configurable:true,get:()=>locked});
 Object.defineProperty(Element.prototype,'requestPointerLock',{configurable:true,value(){delayedLock.requests++;return new Promise(resolve=>resolveGrant=resolve)}});
 Object.defineProperty(document,'exitPointerLock',{configurable:true,value(){delayedLock.releases++;locked=null;document.dispatchEvent(new Event('pointerlockchange'))}});
 });
 await ready(page);await page.getByRole('button',{name:'Lock mouse'}).click();await expect.poll(()=>page.evaluate(()=>delayedLock.requests)).toBe(1);
 await page.keyboard.press('Escape');await page.evaluate(()=>delayedLock.grant());
 await expect.poll(()=>page.evaluate(()=>delayedLock.releases)).toBe(1);await expect(status(page)).toHaveAttribute('data-mouse','drag');expect(await page.evaluate(()=>document.pointerLockElement===null)).toBe(true);await expect(page.getByRole('dialog',{name:'Play menu'})).toBeVisible();await page.getByRole('button',{name:'Resume play'}).click();
 await page.getByRole('button',{name:'Lock mouse'}).click();await expect.poll(()=>page.evaluate(()=>delayedLock.requests)).toBe(2);
 await page.getByRole('button',{name:'God View'}).focus();await page.evaluate(()=>delayedLock.grant());
 await expect.poll(()=>page.evaluate(()=>delayedLock.releases)).toBe(2);await expect(status(page)).toHaveAttribute('data-mouse','drag');expect(await page.evaluate(()=>document.pointerLockElement===null)).toBe(true);
});
test('preconnected standard gamepad discovery, concurrent stick input, focus neutral gate, God View and disconnect',async({page})=>{
 test.setTimeout(90000);
 // No connected-event is dispatched for the first focused stick sample. This
 // emulates browsers exposing an already attached pad only on first gesture.
 await page.addInitScript(()=>{let exposed=false;const pad={connected:true,mapping:'standard',index:0,id:'Virtual standard test pad',axes:[0,0,0,0],buttons:Array.from({length:16},()=>({pressed:false,value:0}))};Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>exposed?[pad]:[]});window.virtualPad={set(axes,visible=true){pad.axes=axes;exposed=visible;pad.connected=visible},button(n,on){pad.buttons[n]={pressed:on,value:Number(on)}},disconnect(){exposed=false;pad.connected=false;window.dispatchEvent(new Event('gamepaddisconnected'))}}});
 await page.setViewportSize({width:800,height:600});await page.emulateMedia({reducedMotion:'reduce'});await ready(page);const before=await pose(page);
 await page.evaluate(()=>virtualPad.set([0,-.85,.65,0]));await waitChange(page,before);await expect(status(page)).toHaveAttribute('data-gamepad','connected');
 await page.getByRole('button',{name:'God View'}).focus();const paused=await pose(page);await page.waitForTimeout(400);expect(await pose(page)).toEqual(paused);
 await page.locator('#viewport').focus();await page.waitForTimeout(400);expect(await pose(page)).toEqual(paused);
 await page.evaluate(()=>virtualPad.set([0,0,0,0]));await page.waitForTimeout(300);await page.evaluate(()=>virtualPad.set([0,-.70,.50,0]));await waitChange(page,paused);
 await page.evaluate(()=>virtualPad.disconnect());await expect(status(page)).toHaveAttribute('data-gamepad','disconnected');const disconnected=await pose(page);await page.waitForTimeout(400);expect(await pose(page)).toEqual(disconnected);
 await page.evaluate(()=>virtualPad.set([0,0,0,0]));await expect(status(page)).toHaveAttribute('data-gamepad','connected');await page.waitForTimeout(300);
 await page.evaluate(()=>virtualPad.button(3,true));await expect(status(page)).toHaveAttribute('data-projection','orthographic');await page.waitForTimeout(500);await expect(status(page)).toHaveAttribute('data-projection','orthographic');expect(await pose(page)).toEqual(disconnected);
 await page.evaluate(()=>virtualPad.button(3,false));await page.waitForTimeout(300);
 await page.evaluate(()=>virtualPad.set([0,-.65,.9,0]));await page.waitForFunction(before=>{const p=document.querySelector('#status').dataset.pose.split(',').map(Number);return Math.hypot(p[0]-before[0],p[2]-before[2])>.08},disconnected);
 await page.evaluate(()=>virtualPad.set([0,0,0,0]));await page.waitForTimeout(300);const godMoved=await pose(page);expect(godMoved.slice(3)).toEqual(disconnected.slice(3));
 await expect(status(page)).toHaveAttribute('data-god-marker','visible');
 await page.evaluate(()=>virtualPad.button(3,true));await expect(status(page)).toHaveAttribute('data-projection','perspective');expect(await pose(page)).toEqual(godMoved);await expect(status(page)).toHaveAttribute('data-god-marker','hidden');
 await page.evaluate(()=>virtualPad.button(3,false));
});
test('portrait real Chromium simultaneous joystick and viewport drag, independent pointer cancellation and exit/re-entry reset',async({browser})=>{
 test.setTimeout(90000);const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1,reducedMotion:'reduce'});const page=await context.newPage();try{
  await page.addInitScript(()=>{window.touchIds={};document.addEventListener('pointerdown',e=>{const pad=e.target.closest?.('.pad');if(pad)window.touchIds[pad.id]=e.pointerId},true)});
  await page.goto('/homestead/');await expect(status(page)).toHaveAttribute('data-state','ready',{timeout:20000});await page.locator('.world-mobile>summary').tap();await page.getByRole('link',{name:'Play',exact:true}).tap();await expect(status(page)).toHaveAttribute('data-state','ready',{timeout:20000});
  const client=await context.newCDPSession(page);const move=page.locator('#move-pad'),turn=page.locator('#look-pad'),viewport=page.locator('#viewport');await expect(move).toBeVisible();await expect(turn).toBeHidden();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();const mb=await move.boundingBox(),tb=await viewport.boundingBox(),x=mb.x+mb.width/2,y=mb.y+mb.height/2-29,tx=tb.x+tb.width*.70,ty=tb.y+tb.height*.30;
  const points=[{x,y,id:1},{x:tx,y:ty,id:2}],before=await pose(page);
  await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[points[0]]});await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:points});
  await client.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[points[0],{x:tx+25,y:ty-13,id:2}]});await waitChange(page,before);
  // Chromium's CDP touchCancel cancels every active contact; dispatch the
  // individual PointerEvent cancel to exercise one-contact loss independently.
  await page.evaluate(()=>{const el=document.querySelector('#move-pad');el.dispatchEvent(new PointerEvent('pointercancel',{pointerId:window.touchIds['move-pad'],pointerType:'touch',bubbles:true}))});
  const paused=await pose(page);await page.waitForTimeout(350);const afterCancel=await pose(page);expect(afterCancel.slice(0,3)).toEqual(paused.slice(0,3));
  await client.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[points[0],{x:tx+43,y:ty-18,id:2}]});await page.waitForFunction(yaw=>Number(document.querySelector('#status').dataset.pose.split(',')[3])!==yaw,afterCancel[3]);expect((await pose(page)).slice(0,3)).toEqual(afterCancel.slice(0,3));
  await client.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});const allPaused=await pose(page);await page.waitForTimeout(300);expect(await pose(page)).toEqual(allPaused);
  await page.getByRole('button',{name:'God View'}).tap();await expect(status(page)).toHaveAttribute('data-projection','orthographic');await expect(move).toBeVisible();await expect(turn).toBeHidden();expect(await pose(page)).toEqual(allPaused);
  const godPad=await move.boundingBox(),godPoint={x:godPad.x+godPad.width/2,y:godPad.y+godPad.height/2-28,id:3};
  await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[godPoint]});
  await page.waitForFunction(before=>{const p=document.querySelector('#status').dataset.pose.split(',').map(Number);return Math.hypot(p[0]-before[0],p[2]-before[2])>.08},allPaused);
  await client.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});const godPaused=await pose(page);expect(godPaused.slice(3)).toEqual(allPaused.slice(3));await page.waitForTimeout(350);expect(await pose(page)).toEqual(godPaused);
  await expect(status(page)).toHaveAttribute('data-god-marker','visible');
  await page.getByRole('button',{name:'First person'}).tap();await expect(status(page)).toHaveAttribute('data-projection','perspective');await expect(move).toBeVisible();expect(await pose(page)).toEqual(godPaused);await expect(turn).toBeHidden();
  // Exit with both pointers active, then reenter. The new scene must start
  // neutral even though the test previously held both contacts.
  await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[points[0]]});await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:points});
  await page.getByRole('button',{name:'Open settings menu'}).tap();await page.getByRole('link',{name:'Return to homestead inspection'}).tap();await expect(page).toHaveURL(/\/homestead\/$/);await expect(status(page)).toHaveAttribute('data-state','ready',{timeout:20000});await client.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]}).catch(()=>{});
  await page.locator('.world-mobile>summary').tap();await page.getByRole('link',{name:'Play',exact:true}).tap();await expect(status(page)).toHaveAttribute('data-state','ready',{timeout:20000});await page.waitForTimeout(350);expect(await pose(page)).toEqual([0,.125,1.25,0,0]);
 }finally{await context.close()}
});
