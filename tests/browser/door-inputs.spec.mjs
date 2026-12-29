import {test,expect} from '@playwright/test';
const status=page=>page.locator('#status'),id='bedroom:rear-door~common:south';
const door=async page=>JSON.parse(await status(page).getAttribute('data-doors')).find(d=>d.id===id);
async function walkTo(page,key,index,min,max){
 await page.evaluate(({key,index,min,max})=>{
  window.stopDoorRoute?.disconnect();window.doorReached=false;
  const s=document.querySelector('#status'),v=document.querySelector('#viewport');
  const obs=new MutationObserver(()=>{const n=Number(s.dataset.pose.split(',')[index]);if(n<min||n>max)return;
   obs.disconnect();v.dispatchEvent(new KeyboardEvent('keyup',{code:key.startsWith('Arrow')?key:'Key'+key.toUpperCase(),bubbles:true}));window.doorReached=true;});
  obs.observe(s,{attributes:true,attributeFilter:['data-pose']});window.stopDoorRoute=obs;
 },{key,index,min,max});
 await page.keyboard.down(key);try{await page.waitForFunction(()=>window.doorReached,{},{timeout:25000});}finally{await page.keyboard.up(key);await page.evaluate(()=>window.stopDoorRoute?.disconnect())}
}
async function bedroomApproach(page,touch=false){
 await page.goto('/explore/');await expect(status(page)).toHaveAttribute('data-state','ready',{timeout:20000});
 await page.locator('#viewport').focus();await expect(status(page)).toHaveAttribute('data-door-target','');await expect(page.locator('#action')).toBeDisabled();
 await walkTo(page,'w',2,-2.2,-1.85);await walkTo(page,'d',0,1.57,1.88);await expect(status(page)).toHaveAttribute('data-door-target',id);await expect(page.locator('#location')).toContainText(touch?'Close door':'Close door [F]');await expect(page.locator('#interaction-prompt')).toHaveText(touch?'Tap to close door':'Close door [F]');
}
test('standard virtual gamepad A targets a nearby God View door and rejects held repeat; first-person reduced motion still sweeps obstruction',async({page})=>{
 test.setTimeout(120000);await page.setViewportSize({width:800,height:600});await page.emulateMedia({reducedMotion:'reduce'});
 await page.addInitScript(()=>{let exposed=false;const p={connected:true,mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:16},()=>({pressed:false,value:0}))};Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>exposed?[p]:[]});window.doorPad={show(){exposed=true},press(on){p.buttons[0]={pressed:on,value:Number(on)}}}});
 await bedroomApproach(page);await page.keyboard.press('v');await expect(status(page)).toHaveAttribute('data-projection','orthographic');await expect(status(page)).toHaveAttribute('data-door-target',id);
 await page.evaluate(()=>doorPad.show());await expect(status(page)).toHaveAttribute('data-gamepad','connected');
 await page.evaluate(()=>doorPad.press(true));await expect.poll(async()=> (await door(page)).progress).toBe(0);
 await page.waitForTimeout(500);expect((await door(page)).progress).toBe(0);
 await page.evaluate(()=>doorPad.press(false));await page.waitForTimeout(300);
 await page.evaluate(()=>doorPad.press(true));await expect.poll(async()=> (await door(page)).progress).toBe(1);
 await page.evaluate(()=>doorPad.press(false));await page.waitForTimeout(300);await page.keyboard.press('v');await expect(status(page)).toHaveAttribute('data-projection','perspective');
 // The capsule overlaps the closing path while still facing the open aperture.
 await walkTo(page,'w',2,-3.04,-2.79);await expect(status(page)).toHaveAttribute('data-door-target',id);
 const before=await status(page).getAttribute('data-pose');
 await page.evaluate(id=>{window.doorSamples=[];const s=document.querySelector('#status');new MutationObserver(()=>{window.doorSamples.push(JSON.parse(s.dataset.doors).find(d=>d.id===id))}).observe(s,{attributes:true,attributeFilter:['data-doors']});},id);
 await page.keyboard.press('f');
 await expect.poll(async()=> (await door(page)).target).toBe(1);await expect.poll(async()=> (await door(page)).progress).toBe(1);
 expect(await status(page).getAttribute('data-pose')).toBe(before);
 expect(await page.evaluate(()=>window.doorSamples.some(d=>d.obstructed))).toBe(true);
 await walkTo(page,'w',2,-4.5,-4.15);await expect(status(page)).toHaveAttribute('data-room','common');
});
test('phone touch action uses the same nearby physical door target in both views, returns focus and preserves reveal',async({browser})=>{
 test.setTimeout(120000);const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
 try{
  const page=await context.newPage();await bedroomApproach(page,true);
  await page.getByRole('button',{name:'Tap to close door',exact:true}).tap();await expect.poll(async()=> (await door(page)).progress).toBe(0);
  await page.getByRole('button',{name:'God View'}).tap();await expect(status(page)).toHaveAttribute('data-projection','orthographic');
  await expect(status(page)).toHaveAttribute('data-visible-modules','5');await expect(status(page)).toHaveAttribute('data-exterior-meshes','0');await expect(status(page)).toHaveAttribute('data-door-target',id);
  await page.getByRole('button',{name:'Tap to open door',exact:true}).tap();await expect.poll(async()=> (await door(page)).progress).toBe(1);
  await page.getByRole('button',{name:'First person'}).tap();await expect(page.getByRole('button',{name:'Close door',exact:true})).toBeEnabled();
  await walkTo(page,'w',2,-4.5,-4.15);await expect(status(page)).toHaveAttribute('data-room','common');
  await expect(status(page)).toHaveAttribute('data-ocean-profile','mobile');await expect(status(page)).toHaveAttribute('data-ocean-triangles','56448');await expect(status(page)).toHaveAttribute('data-visible-water-triangles','0');
  await walkTo(page,'w',2,-6.25,-5.98);await walkTo(page,'d',0,11.4,11.8);await expect(status(page)).toHaveAttribute('data-room','garage');await walkTo(page,'ArrowRight',3,-1.63,-1.52);
  await page.getByRole('button',{name:'Tap to open door',exact:true}).tap();await expect(status(page)).toHaveAttribute('data-ocean','revealed');await expect(status(page)).toHaveAttribute('data-visible-water-triangles','56448');await expect(status(page)).toHaveAttribute('data-waves','static');
  await page.waitForTimeout(350);await expect(page.locator('#viewport')).toBeFocused();
  await walkTo(page,'w',0,14.1,14.6);await expect(status(page)).toHaveAttribute('data-room','dock');
  if(process.env.WORLD_OCEAN_CAPTURE_DIR)await page.screenshot({path:process.env.WORLD_OCEAN_CAPTURE_DIR+'/adaptive-play-mobile-dock.png'});
 }finally{await context.close()}
});
test('settings pauses a moving leaf, F cannot interact through modal, backdrop resumes without click-through',async({page})=>{
 test.setTimeout(120000);await page.emulateMedia({reducedMotion:'no-preference'});
 await bedroomApproach(page);
 await page.evaluate(id=>{
  const status=document.querySelector('#status');
  const observer=new MutationObserver(()=>{
   const d=JSON.parse(status.dataset.doors).find(o=>o.id===id);
   if(d.progress>.15&&d.progress<.85){observer.disconnect();document.querySelector('#play-menu-btn').click();}
  });
  observer.observe(status,{attributes:true,attributeFilter:['data-doors']});
 },id);
 await page.keyboard.press('f');await expect(status(page)).toHaveAttribute('data-menu','open');
 const paused=await door(page),pose=await status(page).getAttribute('data-pose');
 expect(paused.progress).toBeGreaterThan(.15);expect(paused.progress).toBeLessThan(.85);expect(paused.target).toBe(0);
 await page.keyboard.press('f');await page.waitForTimeout(450);
 expect(await door(page)).toEqual(paused);expect(await status(page).getAttribute('data-pose')).toBe(pose);
 const dialog=await page.locator('#play-menu').boundingBox();await page.mouse.click(Math.max(1,dialog.x-10),Math.max(1,dialog.y-10));
 await expect(status(page)).toHaveAttribute('data-menu','closed');await expect.poll(async()=> (await door(page)).progress).toBe(0);
 expect((await door(page)).target).toBe(0);expect(await status(page).getAttribute('data-pose')).toBe(pose);
});
