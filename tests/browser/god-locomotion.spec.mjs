import {test,expect} from '@playwright/test';
const status=page=>page.locator('#status'),pose=async page=>(await status(page).getAttribute('data-pose')).split(',').map(Number);
const bedroom='bedroom:rear-door~common:south',garage='garage:east~dock:west';
const door=async(page,id)=>JSON.parse(await status(page).getAttribute('data-doors')).find(d=>d.id===id);
const checkMarker=async page=>{await expect(status(page)).toHaveAttribute('data-god-marker','visible');const p=await pose(page),m=(await status(page).getAttribute('data-god-marker-position')).split(',').map(Number);expect(m[0]).toBeCloseTo(p[0],4);expect(m[1]).toBeCloseTo(p[1]+.32,4);expect(m[2]).toBeCloseTo(p[2],4);};
async function ready(page){await page.goto('/explore/');await expect(status(page)).toHaveAttribute('data-state','ready',{timeout:20000});await page.locator('#viewport').focus();}
async function walk(page,keys,index,min,max){
 await page.evaluate(({keys,index,min,max})=>{
  window.godStopObserver?.disconnect();window.godReached=false;const s=document.querySelector('#status'),v=document.querySelector('#viewport');
  const obs=new MutationObserver(()=>{const value=Number(s.dataset.pose.split(',')[index]);if(value<min||value>max)return;obs.disconnect();
   for(const key of keys)v.dispatchEvent(new KeyboardEvent('keyup',{key,code:'Key'+key.toUpperCase(),bubbles:true}));window.godReached=true;});
  obs.observe(s,{attributes:true,attributeFilter:['data-pose']});window.godStopObserver=obs;
 },{keys,index,min,max});
 for(const key of keys)await page.keyboard.down(key);
 try{await page.waitForFunction(()=>window.godReached,null,{timeout:30000});}finally{for(const key of keys)await page.keyboard.up(key);await page.evaluate(()=>window.godStopObserver?.disconnect());}
 await checkMarker(page);
}
async function hold(page,keys,ms){for(const key of keys)await page.keyboard.down(key);try{await page.waitForTimeout(ms)}finally{for(const key of keys)await page.keyboard.up(key)}}
async function capture(page,name){if(process.env.WORLD_GOD_CAPTURE_DIR)await page.screenshot({path:process.env.WORLD_GOD_CAPTURE_DIR+'/'+name+'.png'});}
test('God View screen-relative walking follows real connected collider, targets doors locally and preserves first-person heading and reveal',async({page})=>{
 test.setTimeout(240000);await page.setViewportSize({width:1000,height:750});await page.emulateMedia({reducedMotion:'reduce'});await ready(page);
 const viewport=page.locator('#viewport'),canvas=viewport.locator('canvas'),b=await viewport.boundingBox();
 await page.mouse.move(b.x+b.width*.5,b.y+b.height*.5);await page.mouse.down();await page.mouse.move(b.x+b.width*.5+35,b.y+b.height*.5-10);await page.mouse.up();
 const first=await pose(page);expect(first[3]).not.toBe(0);expect(first[4]).not.toBe(0);
 await page.keyboard.press('v');await expect(status(page)).toHaveAttribute('data-projection','orthographic');await checkMarker(page);expect(await pose(page)).toEqual(first);
 await expect(status(page)).toHaveAttribute('data-ocean','concealed');await expect(status(page)).toHaveAttribute('data-visible-modules','5');await expect(status(page)).toHaveAttribute('data-exterior-meshes','0');await expect(status(page)).toHaveAttribute('data-door-target','');
 await page.keyboard.press('f');expect((await door(page,garage)).progress).toBe(0);
 const before=await canvas.screenshot();await capture(page,'god-marker-bedroom');
 // W+D = world north at fixed isometric 45-degree yaw; both axes contribute.
 await walk(page,['w','d'],2,-2.15,-1.8);expect((await pose(page)).slice(3)).toEqual(first.slice(3));expect((await canvas.screenshot()).equals(before)).toBe(false);
 // S+D = world east. Move into the real bedroom portal's approach.
 await walk(page,['s','d'],0,1.5,1.87);await expect(status(page)).toHaveAttribute('data-door-target',bedroom);
 await page.keyboard.press('f');await expect.poll(async()=> (await door(page,bedroom)).progress).toBe(0);await hold(page,['w','d'],1100);expect((await pose(page))[2]).toBeGreaterThan(-3.06);
 await expect(status(page)).toHaveAttribute('data-door-target',bedroom);await capture(page,'god-closed-bedroom-door');
 await page.keyboard.press('f');await expect.poll(async()=> (await door(page,bedroom)).progress).toBe(1);
 await walk(page,['w','d'],2,-6.25,-5.98);await expect(status(page)).toHaveAttribute('data-room','common');await capture(page,'god-marker-common');
 // Cross the common room into the garage, then deliberate exterior reveal.
 await walk(page,['s','d'],0,11.4,11.8);await expect(status(page)).toHaveAttribute('data-room','garage');
 await hold(page,['s','d'],900);expect((await pose(page))[0]).toBeLessThan(12.69);await expect(status(page)).toHaveAttribute('data-ocean','concealed');await expect(status(page)).toHaveAttribute('data-door-target',garage);
 await capture(page,'god-marker-garage-concealed');
 await page.keyboard.press('f');await expect.poll(async()=> (await door(page,garage)).progress).toBe(1);await expect(status(page)).toHaveAttribute('data-ocean','revealed');
 await walk(page,['s','d'],0,14.0,14.5);await expect(status(page)).toHaveAttribute('data-room','dock');await capture(page,'god-marker-dock-revealed');
 // Return to first person at this exact shared body position and preserved heading.
 const dockPose=await pose(page);expect(dockPose.slice(3)).toEqual(first.slice(3));await page.keyboard.press('v');await expect(status(page)).toHaveAttribute('data-projection','perspective');expect(await pose(page)).toEqual(dockPose);await expect(status(page)).toHaveAttribute('data-god-marker','hidden');await capture(page,'first-person-dock-return');
});
test('God arrow movement and modal focus are safe; full shell marker remains visible without changing pose',async({page})=>{
 test.setTimeout(90000);await page.setViewportSize({width:900,height:650});await page.emulateMedia({reducedMotion:'reduce'});await ready(page);
 await page.keyboard.press('v');await expect(status(page)).toHaveAttribute('data-projection','orthographic');const before=await pose(page);
 await page.keyboard.down('ArrowUp');try{await page.waitForFunction(p=>{const q=document.querySelector('#status').dataset.pose.split(',').map(Number);return q[0]<p[0]-.05&&q[2]<p[2]-.05},before)}finally{await page.keyboard.up('ArrowUp')}
 const moved=await pose(page);expect(moved.slice(3)).toEqual(before.slice(3));await checkMarker(page);
 await page.keyboard.down('w');await page.getByRole('button',{name:'Open settings menu'}).click();const paused=await pose(page);
 await page.waitForTimeout(400);expect(await pose(page)).toEqual(paused);await page.keyboard.up('w');
 await page.getByRole('button',{name:'Shell: Cutaway'}).click();await page.getByRole('button',{name:'Resume play'}).click();await expect(status(page)).toHaveAttribute('data-shell-effective','full');await checkMarker(page);expect(await pose(page)).toEqual(paused);
 await page.locator('#viewport').dispatchEvent('keydown',{code:'KeyW',repeat:true,bubbles:true});await page.waitForTimeout(350);expect(await pose(page)).toEqual(paused);
 await capture(page,'god-marker-full-shell');
 await page.keyboard.press('v');await expect(status(page)).toHaveAttribute('data-projection','perspective');await expect(status(page)).toHaveAttribute('data-god-marker','hidden');expect(await pose(page)).toEqual(paused);
});
