import {test,expect} from '@playwright/test';
test.use({viewport:{width:800,height:600}});
const spawn=[0,.125,1.25,0,0];
async function ready(page){await page.goto('/homestead/');await expect(page.locator('#status')).toHaveAttribute('data-state','ready',{timeout:20000});await page.getByRole('link',{name:'Play'}).click();await expect(page).toHaveURL(/\/explore\/$/);await expect(page.locator('#status')).toHaveAttribute('data-state','ready',{timeout:20000});await page.locator('#viewport').focus();}
const pose=async page=>(await page.locator('#status').getAttribute('data-pose')).split(',').map(Number);
async function until(page,key,index,min,max){
 // The native key press starts actual movement. Stop at the exact rendered
 // target via the same keyup handler in the page's event loop, rather than
 // overshooting a narrow doorway while DevTools waits on software WebGL.
 await page.evaluate(({key,index,min,max})=>{window.routeStopObserver?.disconnect();window.routeStopReached=false;const status=document.querySelector('#status'),viewport=document.querySelector('#viewport');
 const observer=new MutationObserver(()=>{const x=Number(status.dataset.pose.split(',')[index]);if(x<min||x>max)return;observer.disconnect();viewport.dispatchEvent(new KeyboardEvent('keyup',{key,code:key.startsWith('Arrow')?key:'Key'+key.toUpperCase(),bubbles:true}));window.routeStopReached=true;});observer.observe(status,{attributes:true,attributeFilter:['data-pose']});window.routeStopObserver=observer;},{key,index,min,max});
 await page.keyboard.down(key);try{await page.waitForFunction(()=>window.routeStopReached,{},{timeout:25000});}finally{await page.keyboard.up(key);await page.evaluate(()=>window.routeStopObserver?.disconnect());}
 const current=(await pose(page))[index];expect(current).toBeGreaterThanOrEqual(min);expect(current).toBeLessThanOrEqual(max);
}
// The animation frame may turn by up to .168 radians (100ms cap).
// A narrower polling range can be skipped under software rendering. First
// use keyboard within a safe .22 rad window, then use a real small drag to
// align the traversal heading without accumulating lateral drift.
async function turnTo(page,key,desired){
 await until(page,key,3,desired-.11,desired+.11);
 const yaw=(await pose(page))[3],dx=(yaw-desired)/.004;
 const b=await page.locator('#viewport').boundingBox(),x=b.x+b.width*.5,y=b.y+b.height*.5;
 await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+dx,y);await page.mouse.up();
 expect(Math.abs((await pose(page))[3]-desired)).toBeLessThan(.008);
}
const doorState=async(id,page)=>JSON.parse(await page.locator('#status').getAttribute('data-doors')).find(d=>d.id===id);
const expectDoor=async(page,id,value)=>expect.poll(async()=> (await doorState(id,page)).progress,{timeout:15000}).toBe(value);
async function hold(page,key,ms){await page.keyboard.down(key);try{await page.waitForTimeout(ms)}finally{await page.keyboard.up(key)}}
test('homestead Play, all connected rooms, deliberate exterior doorway and pose-stable camera return',async({page})=>{
 test.setTimeout(300000);await page.emulateMedia({reducedMotion:'no-preference'});const loaded=[],errors=[];page.on('request',req=>loaded.push(new URL(req.url()).pathname));page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});await ready(page);
 expect(await pose(page)).toEqual(spawn);expect(Number(await page.locator('#status').getAttribute('data-drawn-triangles'))).toBeGreaterThan(1000);
 expect(loaded.some(p=>p.includes('homestead-common'))).toBeTruthy();await expect(page.locator('#status')).toHaveAttribute('data-ocean','concealed');await expect(page.locator('#status')).toHaveAttribute('data-visible-water-triangles','0');await expect(page.locator('#status')).toHaveAttribute('data-foam-particles','0');await expect(page.locator('#status')).toHaveAttribute('data-drawn-foam-points','0');await expect(page.locator('#status')).toHaveAttribute('data-ocean-profile','desktop');await expect(page.locator('#status')).toHaveAttribute('data-ocean-triangles','86528');
 await until(page,'w',2,-.12,.15);await until(page,'a',0,-1.62,-1.53);await hold(page,'a',800);let p=await pose(page);expect(p[0]).toBeGreaterThanOrEqual(-1.6151);expect(p[1]).toBeCloseTo(.125,4);
 await page.getByRole('button',{name:'Reset position'}).click();await page.locator('#viewport').focus();
 await until(page,'w',2,-.12,.15);await until(page,'d',0,1.56,1.645);await hold(page,'d',800);p=await pose(page);expect(p[0]).toBeLessThanOrEqual(1.6451);expect(p[1]).toBeCloseTo(.125,4);
 await page.getByRole('button',{name:'Reset position'}).click();await page.locator('#viewport').focus();
 // Clear the desk's expanded proxy through the center; strafe into the actual doorway.
 await until(page,'w',2,-2.20,-1.80);await until(page,'d',0,1.55,1.90);
 const bedroomDoor='bedroom:rear-door~common:south',exteriorDoor='garage:east~dock:west';
 await expect(page.locator('#status')).toHaveAttribute('data-door-target',bedroomDoor);await expect(page.locator('#location')).toContainText('Close door [F]');
 await page.keyboard.press('f');await expectDoor(page,bedroomDoor,0);await hold(page,'w',900);expect((await pose(page))[2]).toBeGreaterThan(-3.06);
 await expect(page.locator('#location')).toContainText('Open door [F]');await page.keyboard.press('f');await expectDoor(page,bedroomDoor,1);
 await until(page,'w',2,-6.25,-5.98);await expect(page.locator('#status')).toHaveAttribute('data-room','common');await expect(page.locator('#status')).toHaveAttribute('data-ocean','concealed');
 await until(page,'a',0,-4.1,-3.7);await expect(page.locator('#status')).toHaveAttribute('data-room','garden');
 await until(page,'d',0,1.55,1.90);await expect(page.locator('#status')).toHaveAttribute('data-room','common');
 await until(page,'w',2,-10.7,-10.3);await expect(page.locator('#status')).toHaveAttribute('data-room','maintenance');
 await until(page,'s',2,-6.25,-5.98);await until(page,'d',0,11.4,11.8);await expect(page.locator('#status')).toHaveAttribute('data-room','garage');
 await hold(page,'d',1500);p=await pose(page);expect(p[0]).toBeLessThan(12.69);await expect(page.locator('#status')).toHaveAttribute('data-ocean','concealed');await expect(page.locator('#action')).toBeDisabled();
 await turnTo(page,'ArrowRight',-Math.PI/2);await expect(page.locator('#status')).toHaveAttribute('data-door-target',exteriorDoor);await expect(page.locator('#location')).toContainText('Open door [F]');
 const keyChecks=await page.locator('#viewport').evaluate(el=>['KeyQ','KeyE'].map(code=>{const e=new KeyboardEvent('keydown',{code,bubbles:true,cancelable:true});el.dispatchEvent(e);return e.defaultPrevented}));expect(keyChecks).toEqual([false,false]);
 const modified=await page.locator('#viewport').evaluate(el=>{const e=new KeyboardEvent('keydown',{code:'KeyF',ctrlKey:true,bubbles:true,cancelable:true});el.dispatchEvent(e);return e.defaultPrevented});expect(modified).toBe(false);
 await expectDoor(page,exteriorDoor,0);await expect(page.locator('#status')).toHaveAttribute('data-ocean','concealed');
 const concealedPose=await pose(page);await page.keyboard.press('v');await expect(page.locator('#status')).toHaveAttribute('data-projection','orthographic');await expect(page.locator('#status')).toHaveAttribute('data-ocean','concealed');await expect(page.locator('#status')).toHaveAttribute('data-visible-modules','5');await expect(page.locator('#status')).toHaveAttribute('data-visible-water-triangles','0');await expect(page.locator('#status')).toHaveAttribute('data-drawn-foam-points','0');await expect(page.locator('#status')).toHaveAttribute('data-exterior-meshes','0');await expect(page.locator('#status')).toHaveAttribute('data-door-target',exteriorDoor);await expect(page.locator('#action')).toBeEnabled();expect(await pose(page)).toEqual(concealedPose);
 if(process.env.WORLD_DOOR_CAPTURE_DIR)await page.screenshot({path:process.env.WORLD_DOOR_CAPTURE_DIR+'/interior-god.png'});
 await page.keyboard.press('v');await expect(page.locator('#status')).toHaveAttribute('data-projection','perspective');
 await until(page,'s',0,11.25,11.65);await expect(page.locator('#status')).toHaveAttribute('data-door-target',exteriorDoor);
 if(process.env.WORLD_DOOR_CAPTURE_DIR)await page.screenshot({path:process.env.WORLD_DOOR_CAPTURE_DIR+'/garage-door-closed.png'});
 await page.keyboard.press('f');await expect(page.locator('#status')).toHaveAttribute('data-ocean','revealed');await expect(page.locator('#status')).toHaveAttribute('data-visible-water-triangles','86528');await expect(page.locator('#status')).toHaveAttribute('data-waves','animated');await expect.poll(async()=>Number(await page.locator('#status').getAttribute('data-drawn-foam-points')),{timeout:20000}).toBeGreaterThan(0);expect(Number(await page.locator('#status').getAttribute('data-drawn-foam-points'))).toBeLessThanOrEqual(168);await expectDoor(page,exteriorDoor,1);await expect(page.locator('#status')).toHaveAttribute('data-visible-modules','6');expect(Number(await page.locator('#status').getAttribute('data-exterior-meshes'))).toBeGreaterThan(0);
 if(process.env.WORLD_DOOR_CAPTURE_DIR)await page.screenshot({path:process.env.WORLD_DOOR_CAPTURE_DIR+'/garage-door-open.png'});
 await until(page,'w',0,14.1,14.6);await expect(page.locator('#status')).toHaveAttribute('data-room','dock');await expect(page.locator('#action')).toBeDisabled();
 if(process.env.WORLD_OCEAN_CAPTURE_DIR)await page.screenshot({path:process.env.WORLD_OCEAN_CAPTURE_DIR+'/adaptive-play-dock.png'});
 await turnTo(page,'ArrowLeft',Math.PI/2);await expect(page.locator('#status')).toHaveAttribute('data-door-target',exteriorDoor);await expect(page.locator('#location')).toContainText('Close door [F]');
 if(process.env.WORLD_DOOR_CAPTURE_DIR)await page.screenshot({path:process.env.WORLD_DOOR_CAPTURE_DIR+'/dock-door-open.png'});
 await page.keyboard.press('f');await expectDoor(page,exteriorDoor,0);
 if(process.env.WORLD_DOOR_CAPTURE_DIR)await page.screenshot({path:process.env.WORLD_DOOR_CAPTURE_DIR+'/dock-door-closed.png'});
 await hold(page,'w',1200);expect((await pose(page))[0]).toBeGreaterThan(12.69);
 await page.keyboard.press('f');await expectDoor(page,exteriorDoor,1);await until(page,'w',0,11.4,11.8);await expect(page.locator('#status')).toHaveAttribute('data-room','garage');
 // Deliberately close and reopen again from interior, after exterior crossing.
 await turnTo(page,'ArrowRight',-Math.PI/2);await expect(page.locator('#status')).toHaveAttribute('data-door-target',exteriorDoor);
 await page.keyboard.press('f');await expectDoor(page,exteriorDoor,0);await hold(page,'w',700);expect((await pose(page))[0]).toBeLessThan(12.69);
 await page.keyboard.press('f');await expectDoor(page,exteriorDoor,1);
 const bounds=await page.locator('#viewport').boundingBox();await page.mouse.move(bounds.x+bounds.width*.5,bounds.y+bounds.height*.5);await page.mouse.down();await page.mouse.move(bounds.x+bounds.width*.5+90,bounds.y+bounds.height*.5-20);await page.mouse.up();
 const before=await pose(page);expect(before[3]).not.toBe(0);expect(before[4]).not.toBe(0);
 await page.getByRole('button',{name:'God View'}).click();await expect(page.locator('#status')).toHaveAttribute('data-projection','orthographic');expect(await pose(page)).toEqual(before);
 await page.getByRole('button',{name:'First person'}).click();await expect(page.locator('#status')).toHaveAttribute('data-projection','perspective');expect(await pose(page)).toEqual(before);
 await page.getByRole('button',{name:'Open settings menu'}).click();await page.getByRole('link',{name:'Return to homestead inspection'}).click();await expect(page).toHaveURL(/\/homestead\/$/);await expect(page.locator('#status')).toHaveAttribute('data-state','ready',{timeout:20000});await expect(page.getByRole('button',{name:'Overview'})).toHaveAttribute('aria-pressed','true');expect(errors).toEqual([]);
});
test('reduced motion snaps mode, keyboard focus clears held movement and keyboard view toggle preserves pose',async({page})=>{
 test.setTimeout(90000);await page.emulateMedia({reducedMotion:'reduce'});await ready(page);
 await page.keyboard.down('w');await page.keyboard.down('ArrowRight');await page.waitForFunction(()=>{const [, ,z,yaw]=document.querySelector('#status').dataset.pose.split(',').map(Number);return z<1.10&&yaw<-.05});
 await page.getByRole('button',{name:'God View'}).focus();const paused=await pose(page);
 await page.waitForTimeout(500);expect(await pose(page)).toEqual(paused);
 // Release both physical keys while the game viewport is unfocused.
 await page.keyboard.up('w');await page.keyboard.up('ArrowRight');await page.locator('#viewport').focus();
 await page.waitForTimeout(650);expect(await pose(page)).toEqual(paused);
 // An OS-generated repeat arriving after an interrupted focus session must
 // not start movement without a fresh deliberate key press.
 await page.locator('#viewport').dispatchEvent('keydown',{code:'KeyW',repeat:true,bubbles:true});
 await page.locator('#viewport').dispatchEvent('keydown',{code:'ArrowRight',repeat:true,bubbles:true});
 await page.waitForTimeout(350);expect(await pose(page)).toEqual(paused);
 await page.keyboard.press('v');await expect(page.locator('#status')).toHaveAttribute('data-projection','orthographic');expect(await pose(page)).toEqual(paused);
 await page.keyboard.press('v');await expect(page.locator('#status')).toHaveAttribute('data-projection','perspective');expect(await pose(page)).toEqual(paused);
 await page.keyboard.down('w');try{await page.waitForFunction(before=>document.querySelector('#status').dataset.pose!==before,paused.map(v=>v.toFixed(5)).join(','));}finally{await page.keyboard.up('w')}
 const resumed=await pose(page);expect(Math.hypot(resumed[0]-paused[0],resumed[2]-paused[2])).toBeGreaterThan(.001);expect(resumed[3]).toEqual(paused[3]);
 // Mouse uses drag capture, not pointer lock. An interrupted drag releases
 // capture; refocus and plain mouse movement don't turn or recapture.
 const bounds=await page.locator('#viewport').boundingBox();const mx=bounds.x+bounds.width*.5,my=bounds.y+bounds.height*.5;
 await page.mouse.move(mx,my);await page.mouse.down();await page.mouse.move(mx+20,my+10);
 await page.getByRole('button',{name:'God View'}).focus();const dragPaused=await pose(page);
 await page.mouse.move(mx+100,my+30);await page.mouse.up();await page.locator('#viewport').focus();await page.mouse.move(mx+140,my+45);await page.waitForTimeout(300);
 expect(await pose(page)).toEqual(dragPaused);expect(await page.evaluate(()=>document.pointerLockElement===null)).toBeTruthy();
});

test('restored pre-reveal visibility redraws the snapped camera without new input',async({page})=>{
 test.setTimeout(90000);await page.emulateMedia({reducedMotion:'no-preference'});await ready(page);
 const status=page.locator('#status'),canvas=page.locator('#viewport canvas'),before=await pose(page),initial=await canvas.screenshot();
 // Deterministically model tab visibility in Chromium: hide synchronously
 // after the transition is requested, before its next animation frame.
 // This exercises the real visibility handler and WebGL render, without
 // relying on headless Chromium's background-tab scheduling heuristics.
 await page.evaluate(()=>{let hidden=false;Object.defineProperty(document,'hidden',{configurable:true,get:()=>hidden});
 window.setTestVisibility=value=>{hidden=value;document.dispatchEvent(new Event('visibilitychange'))};
 document.querySelector('#god').click();setTestVisibility(true);});
 await expect(status).toHaveAttribute('data-projection','perspective');
 await page.evaluate(()=>setTestVisibility(false));
 // No pointer, keyboard, resize or camera button intervention after restore.
 await expect(status).toHaveAttribute('data-projection','orthographic');
 await expect(status).toHaveAttribute('data-visible-modules','5');await expect(status).toHaveAttribute('data-exterior-meshes','0');await expect(status).toHaveAttribute('data-ocean','concealed');
 expect(await pose(page)).toEqual(before);expect((await canvas.screenshot()).equals(initial)).toBe(false);
 // Also restore an interrupted return to first person.
 await page.evaluate(()=>{document.querySelector('#first').click();setTestVisibility(true);});
 await expect(status).toHaveAttribute('data-projection','orthographic');await page.evaluate(()=>setTestVisibility(false));
 await expect(status).toHaveAttribute('data-projection','perspective');expect(await pose(page)).toEqual(before);
});
