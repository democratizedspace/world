import {test,expect} from '@playwright/test';
async function waterDifference(page,first,second){
 return page.evaluate(async ({first,second})=>{
   async function decode(base64){const image=new Image();image.src='data:image/png;base64,'+base64;await image.decode();const c=document.createElement('canvas');c.width=image.width;c.height=image.height;const ctx=c.getContext('2d');ctx.drawImage(image,0,0);return {w:c.width,h:c.height,data:ctx.getImageData(0,0,c.width,c.height).data};}
   const a=await decode(first),b=await decode(second);if(a.w!==b.w||a.h!==b.h)throw Error('Capture size drift');
   // Fixed dock camera: this rectangle is open water between horizon and rail;
   // no button, sky, dock geometry or status text contributes to the score.
   let changed=0,total=0,sum=0;for(let y=Math.floor(a.h*.45);y<Math.floor(a.h*.58);y++)for(let x=Math.floor(a.w*.15);x<Math.floor(a.w*.85);x++){
     const i=(y*a.w+x)*4,d=(Math.abs(a.data[i]-b.data[i])+Math.abs(a.data[i+1]-b.data[i+1])+Math.abs(a.data[i+2]-b.data[i+2]))/3;sum+=d;total++;if(d>=10)changed++;
   }return {fraction:changed/total,mean:sum/total};
 },{first:first.toString('base64'),second:second.toString('base64')});
}
test('real modular layout and dock horizon render; waves visibly move, calm and restart',async({page})=>{
  test.setTimeout(120000);await page.setViewportSize({width:1000,height:740});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.goto('/homestead');
  const status=page.locator('#status');
  await expect(status).toHaveAttribute('data-state','ready',{timeout:20000});
  await expect(status).toHaveAttribute('data-modules','6');await expect(status).toHaveAttribute('data-connections','5');
  await expect(status).toHaveAttribute('data-view','overview');
  await expect(status).toHaveAttribute('data-ocean-profile','desktop');await expect(status).toHaveAttribute('data-ocean-triangles','86528');expect(Number(await status.getAttribute('data-drawn-triangles'))).toBeLessThanOrEqual(171000);
  if(process.env.WORLD_OCEAN_CAPTURE_DIR)await page.screenshot({path:process.env.WORLD_OCEAN_CAPTURE_DIR+'/adaptive-overview.png'});
  expect(Number(await status.getAttribute('data-drawn-triangles'))).toBeGreaterThan(65000);
  await expect(status).toHaveAttribute('data-waves','animated');
  await expect(status).toHaveAttribute('data-foam-cap','168');
  await expect.poll(async()=>Number(await status.getAttribute('data-drawn-foam-points')),{timeout:20000}).toBeGreaterThan(0);
  expect(Number(await status.getAttribute('data-drawn-foam-points'))).toBeLessThanOrEqual(168);
  expect(Number(await status.getAttribute('data-foam-emitters'))).toBeGreaterThan(0);
  await page.getByRole('button',{name:'Waves'}).click();
  await expect(status).toHaveAttribute('data-waves','static');
  await expect(status).toHaveAttribute('data-foam-particles','0');await expect(status).toHaveAttribute('data-drawn-foam-points','0');
  const time=await status.getAttribute('data-wave-time');
  await page.waitForTimeout(200);
  expect(await status.getAttribute('data-wave-time')).toBe(time);
  const first=await page.locator('canvas').screenshot();
  await page.getByRole('button',{name:'Dock horizon'}).click();
  await expect(status).toHaveAttribute('data-view','horizon');
  const dock=await page.locator('canvas').screenshot();expect(dock.equals(first)).toBe(false);
  await page.waitForTimeout(350);const calmAgain=await page.locator('canvas').screenshot();expect(await waterDifference(page,dock,calmAgain)).toEqual({fraction:0,mean:0});
  await page.getByRole('button',{name:'Waves'}).click();await expect(status).toHaveAttribute('data-waves','animated');
  const resumed=Number(await status.getAttribute('data-wave-time'));await page.waitForFunction(t=>Number(document.querySelector('#status').dataset.waveTime)>t+.3,resumed,{timeout:15000});
  const activeA=await page.locator('canvas').screenshot(),phase=Number(await status.getAttribute('data-wave-time'));
  await page.waitForFunction(t=>Number(document.querySelector('#status').dataset.waveTime)>t+.85,phase,{timeout:15000});
  const activeB=await page.locator('canvas').screenshot(),motion=await waterDifference(page,activeA,activeB),contrast=await waterDifference(page,dock,activeA);
  console.log('OCEAN_PIXEL_MOTION',JSON.stringify({motion,contrast}));
  if(process.env.WORLD_OCEAN_CAPTURE_DIR)await page.screenshot({path:process.env.WORLD_OCEAN_CAPTURE_DIR+'/adaptive-dock.png'});
  expect(motion.fraction).toBeGreaterThan(.08);expect(motion.mean).toBeGreaterThan(3);expect(contrast.fraction).toBeGreaterThan(.08);
  expect(errors).toEqual([]);
});
test('mobile compact inspection honors reduced motion without horizontal overflow',async({browser})=>{
  const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  try{
    const page=await ctx.newPage();await page.goto('/homestead');
    const status=page.locator('#status');await expect(status).toHaveAttribute('data-state','ready',{timeout:20000});
    await expect(status).toHaveAttribute('data-waves','static');await expect(status).toHaveAttribute('data-ocean-profile','mobile');await expect(status).toHaveAttribute('data-foam-cap','84');await expect(status).toHaveAttribute('data-foam-particles','0');await expect(status).toHaveAttribute('data-drawn-foam-points','0');await expect(status).toHaveAttribute('data-ocean-triangles','56448');expect(Number(await status.getAttribute('data-drawn-triangles'))).toBeLessThanOrEqual(141000);await expect(page.getByRole('button',{name:'Waves'})).toBeDisabled();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await page.getByRole('button',{name:'Dock horizon'}).tap();await expect(status).toHaveAttribute('data-view','horizon');
    if(process.env.WORLD_OCEAN_CAPTURE_DIR)await page.screenshot({path:process.env.WORLD_OCEAN_CAPTURE_DIR+'/adaptive-mobile-dock.png'});
    await page.getByRole('button',{name:'Overview'}).tap();await expect(status).toHaveAttribute('data-view','overview');
  }finally{await ctx.close();}
});

test('active compact crest foam is localized and bounded, stops in reduced motion, with original water/triangle caps',async({browser})=>{
 test.setTimeout(120000);const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'no-preference'});
 try{
  const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  await page.goto('/homestead');const status=page.locator('#status');await expect(status).toHaveAttribute('data-state','ready',{timeout:20000});
  await expect(status).toHaveAttribute('data-ocean-profile','mobile');await expect(status).toHaveAttribute('data-ocean-triangles','56448');await expect(status).toHaveAttribute('data-foam-cap','84');
  await page.getByRole('button',{name:'Dock horizon'}).tap();await expect(status).toHaveAttribute('data-view','horizon');
  await expect.poll(async()=>Number(await status.getAttribute('data-drawn-foam-points')),{timeout:20000}).toBeGreaterThan(0);
  const first=await status.evaluate(el=>({particles:Number(el.dataset.foamParticles),drawn:Number(el.dataset.drawnFoamPoints),emitters:Number(el.dataset.foamEmitters),triangles:Number(el.dataset.drawnTriangles),time:Number(el.dataset.waveTime)}));
  expect(first.particles).toBe(first.drawn);expect(first.drawn).toBeLessThanOrEqual(84);expect(first.emitters).toBeGreaterThan(0);expect(first.emitters).toBeLessThanOrEqual(first.particles);expect(first.triangles).toBeLessThanOrEqual(141000);
  await page.waitForFunction(t=>Number(document.querySelector('#status').dataset.waveTime)>t+.4,first.time,{timeout:15000});
  await page.emulateMedia({reducedMotion:'reduce'});
  expect(await page.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(true);
  await expect(status).toHaveAttribute('data-waves','static');await expect(status).toHaveAttribute('data-foam-particles','0');await expect(status).toHaveAttribute('data-drawn-foam-points','0');
  await expect(page.getByRole('button',{name:'Waves'})).toBeDisabled();
  const calmTime=await status.getAttribute('data-wave-time'),calm=await page.locator('canvas').screenshot();
  await page.waitForTimeout(350);
  expect(await status.getAttribute('data-wave-time')).toBe(calmTime);
  expect(await waterDifference(page,calm,await page.locator('canvas').screenshot())).toEqual({fraction:0,mean:0});
  expect(errors).toEqual([]);
 }finally{await ctx.close()}
});
