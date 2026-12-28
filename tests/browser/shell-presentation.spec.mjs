import {test,expect} from '@playwright/test';
test.use({viewport:{width:960,height:720},reducedMotion:'reduce'});
const status=p=>p.locator('#status');
const list=(page,key)=>status(page).getAttribute('data-shell-'+key).then(JSON.parse);
async function ready(page,path){await page.goto(path);await expect(status(page)).toHaveAttribute('data-state','ready',{timeout:25000});await page.waitForFunction(()=>typeof window.worldDepthAudit==='function');}
async function depth(page,label){
 const result=await page.evaluate(()=>window.worldDepthAudit());
 const drawnTriangles=Number(await status(page).getAttribute('data-drawn-triangles'));expect(Number.isFinite(drawnTriangles)&&drawnTriangles>0).toBe(true);
 console.log('WORLD_SHELL_DEPTH',label,JSON.stringify({meshCount:result.meshCount,triangleCount:result.triangleCount,drawnTriangles,exposed:result.results.length}));
 expect(result.results,label).toEqual([]);return result;
}
async function capture(page,name){if(process.env.WORLD_SHELL_CAPTURE_DIR)await page.screenshot({path:process.env.WORLD_SHELL_CAPTURE_DIR+'/'+name+'.png'});}
test('technical perspective cutaway keeps nonblocking walls; full shell, opposite orbit and top-down update actual render',async({page})=>{
 test.setTimeout(120000);await ready(page,'/homestead/?depthAudit=1');
 const canvas=page.locator('canvas'),button=page.getByRole('button',{name:'Shell: Cutaway'});
 await expect(status(page)).toHaveAttribute('data-presentation-zero-area-triangles-removed','128');
 await expect(button).toHaveAttribute('aria-pressed','false');await expect(status(page)).toHaveAttribute('data-shell-effective','cutaway');
 const firstHidden=await list(page,'hidden'),firstVisible=await list(page,'visible');
 expect(firstHidden.length).toBeGreaterThan(0);expect(firstVisible.some(id=>/:(?:west|east|north|south)-\d+$/.test(id))).toBe(true);
 const cut=await depth(page,'overview-cutaway'),first=await canvas.screenshot();await capture(page,'overview-cutaway');
 await button.focus();await page.keyboard.press('Space');
 await expect(page.getByRole('button',{name:'Shell: Full'})).toHaveAttribute('aria-pressed','true');
 await expect(status(page)).toHaveAttribute('data-shell-effective','full');
 expect(await list(page,'hidden')).toEqual([]);const full=await depth(page,'overview-full');expect(Number(await status(page).getAttribute('data-drawn-triangles'))).toBeLessThanOrEqual(171000);
 expect(full.meshCount).toBeGreaterThan(cut.meshCount);expect((await canvas.screenshot()).equals(first)).toBe(false);await capture(page,'overview-full');
 await page.getByRole('button',{name:'Shell: Full'}).click();
 const b=await canvas.boundingBox();await page.mouse.move(b.x+b.width*.32,b.y+b.height*.5);await page.mouse.down();
 await page.mouse.move(b.x+b.width*.32+b.height*.5,b.y+b.height*.5,{steps:8});await page.mouse.up();
 const opposite=await list(page,'hidden');expect(opposite).not.toEqual(firstHidden);expect(opposite.some(id=>!firstHidden.includes(id))).toBe(true);
 expect((await list(page,'visible')).some(id=>/:(?:north|south|east|west)-\d+$/.test(id))).toBe(true);
 await depth(page,'overview-opposite');await capture(page,'overview-opposite');
 // Real downward drag rotates the orbit toward zenith; all room roofs should cut away.
 await page.getByRole('button',{name:'Reset'}).click();await page.mouse.move(b.x+b.width*.5,b.y+b.height*.32);await page.mouse.down();await page.mouse.move(b.x+b.width*.5,b.y+b.height*.62,{steps:8});await page.mouse.up();
 const topHidden=await list(page,'hidden');for(const room of ['bedroom','common','garage','garden','maintenance'])expect(topHidden).toContain(room+':ceiling');
 await depth(page,'overview-topdown');await capture(page,'overview-topdown');
});
test('shared preference affects God View only; no premature ocean or dock, no pose change',async({page})=>{
 test.setTimeout(90000);await ready(page,'/homestead/?depthAudit=1');await page.getByRole('button',{name:'Shell: Cutaway'}).click();
 await ready(page,'/explore/?depthAudit=1');
 await expect(status(page)).toHaveAttribute('data-shell-mode','full');await expect(status(page)).toHaveAttribute('data-shell-effective','full');
 const pose=await status(page).getAttribute('data-pose');await page.getByRole('button',{name:'God View'}).click();
 await expect(status(page)).toHaveAttribute('data-projection','orthographic');await expect(status(page)).toHaveAttribute('data-shell-effective','full');
 await expect(status(page)).toHaveAttribute('data-ocean','concealed');await expect(status(page)).toHaveAttribute('data-exterior-meshes','0');await expect(status(page)).toHaveAttribute('data-visible-modules','5');
 await expect(status(page)).toHaveAttribute('data-visible-water-triangles','0');const full=await depth(page,'god-full-concealed');await capture(page,'god-full-concealed');
 await page.getByRole('button',{name:'Open settings menu'}).click();await page.getByRole('button',{name:'Shell: Full'}).click();await page.getByRole('button',{name:'Resume play'}).click();
 await expect(status(page)).toHaveAttribute('data-shell-effective','cutaway');await expect(status(page)).toHaveAttribute('data-ocean','concealed');expect(await status(page).getAttribute('data-pose')).toBe(pose);
 const cut=await depth(page,'god-cutaway-concealed');expect(cut.meshCount).toBeLessThan(full.meshCount);await capture(page,'god-cutaway-concealed');
 await page.getByRole('button',{name:'First person'}).click();await expect(status(page)).toHaveAttribute('data-projection','perspective');await expect(status(page)).toHaveAttribute('data-shell-effective','full');
 expect(await status(page).getAttribute('data-pose')).toBe(pose);expect(await list(page,'hidden')).toEqual([]);await depth(page,'first-full');
});
test('portrait touch shell toggle is accessible and stays inside viewport',async({browser})=>{
 const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
 try{const page=await ctx.newPage();await ready(page,'/homestead/?depthAudit=1');
  await page.getByRole('button',{name:'Shell: Cutaway'}).tap();await expect(page.getByRole('button',{name:'Shell: Full'})).toHaveAttribute('aria-pressed','true');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await depth(page,'mobile-full');expect(Number(await status(page).getAttribute('data-drawn-triangles'))).toBeLessThanOrEqual(141000);
  await page.getByRole('button',{name:'Shell: Full'}).tap();await expect(status(page)).toHaveAttribute('data-shell-effective','cutaway');await depth(page,'mobile-cutaway');
 }finally{await ctx.close();}
});
