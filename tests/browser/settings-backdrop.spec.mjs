import {test,expect} from '@playwright/test';
import {mkdir,readFile} from 'node:fs/promises';
const packageVersion=JSON.parse(await readFile(new URL('../../package.json',import.meta.url),'utf8')).version;
const status=p=>p.locator('#status');
const menu=p=>p.getByRole('dialog',{name:'Play menu'});
const gear=p=>p.getByRole('button',{name:'Open settings menu'});
const ready=async p=>{await p.goto('/explore/');await expect(status(p)).toHaveAttribute('data-state','ready',{timeout:30000})};
const capture=async(p,name)=>{await mkdir('.build/visuals',{recursive:true});await p.screenshot({path:'.build/visuals/'+name+'.png'});};
test('desktop: outside click dismisses settings without gameplay click-through, inside click and drag stay open',async({page})=>{
 test.setTimeout(90000);await page.setViewportSize({width:1280,height:800});await ready(page);
 await page.evaluate(()=>{window.backgroundInput=0;for(const id of ['viewport','lock'])for(const event of ['pointerdown','click'])document.getElementById(id).addEventListener(event,()=>backgroundInput++)});
 await gear(page).click();await expect(menu(page)).toBeVisible();const pose=await status(page).getAttribute('data-pose');
 await menu(page).getByRole('heading',{name:'Play menu'}).click();await expect(menu(page)).toBeVisible();
 const bounds=await menu(page).boundingBox();await page.mouse.move(bounds.x+bounds.width/2,bounds.y+5);await page.mouse.down();await page.mouse.move(10,400);await page.mouse.up();await expect(menu(page)).toBeVisible();
 await capture(page,'backdrop-settings-before-click');
 await page.mouse.click(10,400);await capture(page,'backdrop-settings-after-click');
 await expect(menu(page)).toBeHidden();await expect(page.locator('#viewport')).toBeFocused();expect(await status(page).getAttribute('data-pose')).toBe(pose);expect(await page.evaluate(()=>document.pointerLockElement)).toBeNull();
 // The backdrop covers the actual Lock mouse button: this click must not request lock.
 await gear(page).click();const lock=await page.getByRole('button',{name:'Lock mouse'}).boundingBox();
 await page.mouse.click(lock.x+lock.width/2,lock.y+lock.height/2);await expect(menu(page)).toBeHidden();expect(await page.evaluate(()=>document.pointerLockElement)).toBeNull();expect(await page.evaluate(()=>backgroundInput)).toBe(0);
 await gear(page).click();await page.waitForTimeout(200);await page.keyboard.press('Escape');await expect(menu(page)).toBeHidden();expect(await status(page).getAttribute('data-pose')).toBe(pose);
});
test('portrait: backdrop tap dismisses without moving or changing the touch pad setting',async({browser})=>{
 test.setTimeout(90000);const c=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1,reducedMotion:'reduce'});const p=await c.newPage();try{
 await ready(p);await expect(p.locator('#move-pad')).toBeVisible();await gear(p).tap();await expect(menu(p)).toBeVisible();
 const pose=await status(p).getAttribute('data-pose');await menu(p).getByRole('heading',{name:'Play menu'}).tap();await expect(menu(p)).toBeVisible();
 await capture(p,'backdrop-settings-mobile-before');await p.touchscreen.tap(5,42);await capture(p,'backdrop-settings-mobile-after');await expect(menu(p)).toBeHidden();await expect(p.locator('#move-pad')).toBeVisible();expect(await status(p).getAttribute('data-pose')).toBe(pose);expect(await p.evaluate(()=>document.pointerLockElement)).toBeNull();
 }finally{await c.close()}
});
test('unframed favicon preserves transparent corners and exact SVG pixels at native sizes on both themes',async({page})=>{
 await page.setViewportSize({width:900,height:500});await page.goto('/about/');await expect(page.locator('#app-version')).toHaveText('World v'+packageVersion);
 for(const size of [16,32]){
  const r=await page.evaluate(async size=>{const load=async src=>{const img=new Image();img.src=src;await img.decode();return img};const pixels=img=>{const c=document.createElement('canvas');c.width=c.height=size;const x=c.getContext('2d');x.drawImage(img,0,0,size,size);return [...x.getImageData(0,0,size,size).data]};const png=pixels(await load('/assets/branding/world-favicon-'+size+'.png'));const svg=pixels(await load('/assets/branding/world-favicon.svg'));return {same:png.every((v,i)=>v===svg[i]),corners:[png[3],png[(size-1)*4+3],png[(size*(size-1))*4+3],png[png.length-1]],opaque:png.filter((v,i)=>i%4===3&&v>240).length} },size);
  expect(r.same).toBeTruthy();expect(r.corners).toEqual([0,0,0,0]);expect(r.opaque).toBeGreaterThan(size);
 }
 await capture(page,'backdrop-icon-about');
 // Real raster display at native dimensions on light and dark browser-like chrome.
 await page.setContent('<html><body style="font:16px system-ui;background:#eee;margin:30px"><h1>World favicon · native raster comparison</h1>'+['#15212c','#f1f3f4'].map((bg,i)=>'<section style="background:'+bg+';color:'+(i?'#15212c':'#fff')+';padding:30px;display:flex;align-items:center;gap:24px;margin:12px"><span>'+(!i?'Dark':'Light')+' chrome</span>'+[16,32].map(n=>'<img src="/assets/branding/world-favicon-'+n+'.png" width="'+n+'" height="'+n+'" alt="'+n+' pixel favicon"> '+n+' px').join('')+'</section>').join('')+'</body></html>');
 await expect(page.locator('img')).toHaveCount(4);await page.evaluate(()=>Promise.all([...document.images].map(i=>i.decode())));await capture(page,'backdrop-icon-native-themes');
});
