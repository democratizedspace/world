import {test,expect} from '@playwright/test';
test.use({viewport:{width:960,height:720},reducedMotion:'reduce'});
const status=p=>p.locator('#status');
async function shellMeshDelta(page){const generated=Number(await status(page).getAttribute('data-shell-generated-visible')),hidden=Number(await status(page).getAttribute('data-shell-authored-hidden'));expect(generated).toBeGreaterThan(0);expect(hidden).toBeGreaterThanOrEqual(0);return generated-hidden;}
async function ready(page,path){await page.goto(path);await expect(status(page)).toHaveAttribute('data-state','ready',{timeout:25000});await page.waitForFunction(()=>typeof window.worldDepthAudit==='function');}
async function check(page,label){
 const r=await page.evaluate(()=>window.worldDepthAudit());
 console.log('WORLD_BROWSER_DEPTH_AUDIT',label,JSON.stringify({meshCount:r.meshCount,triangleCount:r.triangleCount,tolerance:r.planeTolerance,camera:r.camera,contacts:r.contacts.length,hidden:r.hidden.length,exposed:r.results.length}));
 if(r.results.length)await test.info().attach('z-fight-'+label,{body:await page.screenshot(),contentType:'image/png'});
 expect(r.results,`Z-FIGHT AUDIT FAILED ${label}: ${JSON.stringify(r.results)}`).toEqual([]);
 expect(r.meshCount).toBeGreaterThan(2);expect(r.triangleCount).toBeGreaterThan(100);expect(r.camera.depthBits).toBeGreaterThanOrEqual(16);
 return r;
}
async function move(page,key,index,min,max){
 await page.evaluate(({key,index,min,max})=>{window.depthStopObserver?.disconnect();window.depthStopReached=false;const status=document.querySelector('#status'),viewport=document.querySelector('#viewport');const observer=new MutationObserver(()=>{const value=Number(status.dataset.pose.split(',')[index]);if(value<min||value>max)return;observer.disconnect();viewport.dispatchEvent(new KeyboardEvent('keyup',{key,code:key.startsWith('Arrow')?key:'Key'+key.toUpperCase(),bubbles:true}));window.depthStopReached=true;});observer.observe(status,{attributes:true,attributeFilter:['data-pose']});window.depthStopObserver=observer;},{key,index,min,max});
 await page.keyboard.down(key);try{await page.waitForFunction(()=>window.depthStopReached,{},{timeout:25000});}catch(error){throw Error('Route '+key+' expected '+min+'..'+max+' actual '+await status(page).getAttribute('data-pose'),{cause:error});}finally{await page.keyboard.up(key);await page.evaluate(()=>window.depthStopObserver?.disconnect());}
}
test('actual inspection cameras and all item views audit their composed visible scene',async({page})=>{
 test.setTimeout(180000);
 await ready(page,'/starter?depthAudit=1');const canvas=page.locator('#viewport canvas');
 const initial=await canvas.screenshot();const orbit=await check(page,'starter-orbit');expect(orbit.meshCount).toBe(188);
 await page.getByRole('button',{name:'God View'}).click();await expect(status(page)).toHaveAttribute('data-projection','orthographic');await check(page,'starter-god');
 expect((await canvas.screenshot()).equals(initial)).toBe(false);
 await ready(page,'/homestead/?depthAudit=1');const overview=await check(page,'layout-overview');expect(overview.meshCount).toBe(623+await shellMeshDelta(page));
 expect(overview.camera.near).toBeGreaterThan(.1);
 // Zoom away via real wheel input; adaptive clipping preserves close/dock views.
 const bounds=await canvas.boundingBox();await page.mouse.move(bounds.x+bounds.width/2,bounds.y+bounds.height/2);await page.mouse.wheel(0,260);
 const distant=await check(page,'layout-orbit-perturbed');expect(distant.camera.near).toBeGreaterThan(.1);
 await page.getByRole('button',{name:'Dock horizon'}).click();const dock=await check(page,'layout-dock');expect(dock.camera.near).toBe(.1);
 await ready(page,'/items?depthAudit=1');const options=await page.locator('#asset option').evaluateAll(items=>items.map(o=>o.value));expect(options).toHaveLength(9);
 for(const key of options){await page.locator('#asset').selectOption(key);await expect(status(page)).toHaveAttribute('data-state','ready',{timeout:20000});await expect(status(page)).toHaveAttribute('data-asset',key);await check(page,key);}
});
test('actual first-person traversal, oblique perturbation and all-interior God View use the same geometry audit',async({page})=>{
 test.setTimeout(240000);
 await ready(page,'/explore/?depthAudit=1');await page.locator('#viewport').focus();
 await check(page,'play-spawn');
 await move(page,'w',2,-1.84,-1.65);await move(page,'d',0,1.57,1.85);
 await check(page,'bedroom-door-front');
 const canvas=page.locator('#viewport canvas'),before=await canvas.screenshot(),p0=await status(page).getAttribute('data-pose'),bounds=await canvas.boundingBox();
 const cx=bounds.x+bounds.width/2,cy=bounds.y+bounds.height/2;
 await page.mouse.move(cx,cy);await page.mouse.down();await page.mouse.move(cx+12,cy+4);await page.mouse.up();
 expect(await status(page).getAttribute('data-pose')).not.toBe(p0);await check(page,'bedroom-door-oblique');expect((await canvas.screenshot()).equals(before)).toBe(false);
 // Reset to the known spawn and follow the canonical clear route without residual drag.
 await page.getByRole('button',{name:'Reset position'}).click();await page.locator('#viewport').focus();
 await move(page,'w',2,-2.20,-1.80);await move(page,'d',0,1.55,1.90);
 await move(page,'w',2,-6.25,-5.98);await expect(status(page)).toHaveAttribute('data-room','common');await check(page,'play-common');
 await move(page,'a',0,-4.1,-3.7);await expect(status(page)).toHaveAttribute('data-room','garden');await check(page,'play-garden');
 await move(page,'d',0,1.55,1.90);await move(page,'w',2,-10.7,-10.3);await expect(status(page)).toHaveAttribute('data-room','maintenance');await check(page,'play-maintenance');
 await move(page,'s',2,-6.25,-5.98);await move(page,'d',0,11.4,11.8);await expect(status(page)).toHaveAttribute('data-room','garage');await check(page,'play-garage');
 await page.keyboard.press('v');await expect(status(page)).toHaveAttribute('data-projection','orthographic');const god=await check(page,'concealed-garage-god');expect(god.meshCount).toBe(583+await shellMeshDelta(page));await expect(status(page)).toHaveAttribute('data-visible-modules','5');await expect(status(page)).toHaveAttribute('data-exterior-meshes','0');
 await page.keyboard.press('v');await expect(status(page)).toHaveAttribute('data-projection','perspective');
 // Do not fake the reveal. Approach the actual gate and interact.
 await move(page,'ArrowRight',3,-1.63,-1.52);await expect(page.getByRole('button',{name:'Open door',exact:true})).toBeEnabled();await check(page,'closed-garage-door');
 await page.keyboard.press('f');await expect(status(page)).toHaveAttribute('data-ocean','revealed');
 await page.locator('#viewport').focus();await move(page,'w',0,14.1,14.6);await expect(status(page)).toHaveAttribute('data-room','dock');await check(page,'play-dock-revealed');
 await page.getByRole('button',{name:'God View'}).click();await expect(status(page)).toHaveAttribute('data-projection','orthographic');const revealed=await check(page,'revealed-god');expect(revealed.meshCount).toBe(654+await shellMeshDelta(page));
});

test('maintenance supports remain depth-clean in direct and oblique first-person and all-interior God View',async({page})=>{
 test.setTimeout(150000);
 await ready(page,'/explore/?depthAudit=1');await page.locator('#viewport').focus();
 await move(page,'w',2,-2.20,-1.80);await move(page,'d',0,1.55,1.90);
 await move(page,'w',2,-6.25,-5.98);await move(page,'w',2,-10.7,-10.3);
 await expect(status(page)).toHaveAttribute('data-room','maintenance');
 const front=await check(page,'maintenance-cabinets-front');expect(front.meshCount).toBe(631);
 const canvas=page.locator('#viewport canvas'),before=await canvas.screenshot(),pose=await status(page).getAttribute('data-pose'),b=await canvas.boundingBox();
 const x=b.x+b.width/2,y=b.y+b.height/2;
 await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+36,y+6);await page.mouse.up();
 expect(await status(page).getAttribute('data-pose')).not.toBe(pose);
 await check(page,'maintenance-cabinets-oblique');expect((await canvas.screenshot()).equals(before)).toBe(false);
 await page.getByRole('button',{name:'God View'}).click();await expect(status(page)).toHaveAttribute('data-projection','orthographic');
 const result=await check(page,'maintenance-cabinets-all-interior-god');
 expect(result.meshCount).toBe(583+await shellMeshDelta(page));await expect(status(page)).toHaveAttribute('data-visible-modules','5');
 await expect(status(page)).toHaveAttribute('data-exterior-meshes','0');await expect(status(page)).toHaveAttribute('data-visible-water-triangles','0');
});
