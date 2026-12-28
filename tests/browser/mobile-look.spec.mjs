import {test,expect} from '@playwright/test';
const status=page=>page.locator('#status'),pose=async page=>(await status(page).getAttribute('data-pose')).split(',').map(Number);
const bedroom='bedroom:rear-door~common:south',door=async page=>JSON.parse(await status(page).getAttribute('data-doors')).find(d=>d.id===bedroom);
async function walk(page,key,index,min,max){
 await page.evaluate(({key,index,min,max})=>{window.mobileRouteObserver?.disconnect();window.mobileRouteReached=false;const s=document.querySelector('#status'),v=document.querySelector('#viewport');
  const obs=new MutationObserver(()=>{const n=Number(s.dataset.pose.split(',')[index]);if(n<min||n>max)return;obs.disconnect();v.dispatchEvent(new KeyboardEvent('keyup',{key,code:'Key'+key.toUpperCase(),bubbles:true}));window.mobileRouteReached=true;});obs.observe(s,{attributes:true,attributeFilter:['data-pose']});window.mobileRouteObserver=obs;},{key,index,min,max});
 await page.keyboard.down(key);try{await page.waitForFunction(()=>window.mobileRouteReached,null,{timeout:25000})}finally{await page.keyboard.up(key);await page.evaluate(()=>window.mobileRouteObserver?.disconnect())}
}
async function drag(client,start,points){await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...start,id:1}]});for(const p of points)await client.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...p,id:1}]});await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
async function capture(page,name){if(process.env.WORLD_MOBILE_CAPTURE_DIR)await page.screenshot({path:process.env.WORLD_MOBILE_CAPTURE_DIR+'/'+name+'.png'});}
test('portrait viewport drag turns without translation; direct contextual tap toggles the real door, prompt drags do not',async({browser})=>{
 test.setTimeout(120000);const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1,reducedMotion:'reduce'});try{
  const page=await context.newPage();await page.goto('/explore/');await expect(status(page)).toHaveAttribute('data-state','ready',{timeout:20000});await page.locator('#viewport').focus();
  const viewport=page.locator('#viewport'),move=page.locator('#move-pad'),turn=page.locator('#look-pad'),prompt=page.locator('#interaction-prompt'),client=await context.newCDPSession(page);
  await expect(move).toBeVisible();await expect(turn).toBeHidden();await expect(viewport).toHaveClass(/touch-look/);const joystick=await move.boundingBox();expect(Math.round(joystick.width)).toBe(96);expect(Math.round(joystick.height)).toBe(96);await expect(prompt).toBeHidden();
  await walk(page,'w',2,-2.2,-1.85);await walk(page,'d',0,1.57,1.88);await expect(status(page)).toHaveAttribute('data-door-target',bedroom);
  await expect(prompt).toHaveText('Tap to close door');expect((await prompt.boundingBox()).height).toBeGreaterThanOrEqual(44);
  const initial=await pose(page),r=await viewport.boundingBox(),a={x:r.x+r.width*.88,y:r.y+r.height*.23},b={x:r.x+r.width*.12,y:a.y-10};
  await drag(client,a,[{x:(a.x+b.x)/2,y:a.y-5},b]);await expect(prompt).toBeHidden();let turned=await pose(page);expect(turned.slice(0,3)).toEqual(initial.slice(0,3));expect(Math.abs(turned[3]-initial[3])).toBeGreaterThan(.30);expect(turned[4]).not.toBe(initial[4]);expect((await door(page)).progress).toBe(1);
  await drag(client,b,[{x:(a.x+b.x)/2,y:a.y-5},a]);await expect(prompt).toHaveText('Tap to close door');expect(await pose(page)).toEqual(initial);await capture(page,'mobile-tap-close-door');
  const bounds=await prompt.boundingBox(),center={x:bounds.x+bounds.width/2,y:bounds.y+bounds.height/2};


  await drag(client,center,[{x:center.x+30,y:center.y+5},center]);await page.waitForTimeout(250);expect((await door(page)).progress).toBe(1);expect(await pose(page)).toEqual(initial);
  await prompt.tap();await expect.poll(async()=> (await door(page)).progress).toBe(0);await page.waitForTimeout(350);expect((await door(page)).progress).toBe(0);await expect(viewport).toBeFocused();await expect(prompt).toHaveText('Tap to open door');expect(await pose(page)).toEqual(initial);await capture(page,'mobile-tap-open-door');
  await prompt.tap();await expect.poll(async()=> (await door(page)).progress).toBe(1);await page.waitForTimeout(350);expect((await door(page)).progress).toBe(1);await expect(viewport).toBeFocused();await expect(prompt).toHaveText('Tap to close door');
  // Begin looking on bare viewport, move across the prompt; capture keeps
  // this a look gesture instead of activating the button underneath.
  const current=await prompt.boundingBox(),outside={x:r.x+r.width*.86,y:current.y+current.height/2},inside={x:current.x+current.width/2,y:current.y+current.height/2};
  await drag(client,outside,[inside]);expect((await door(page)).progress).toBe(1);expect((await pose(page)).slice(0,3)).toEqual(initial.slice(0,3));expect((await pose(page))[3]).not.toBe(initial[3]);
  expect(await page.evaluate(()=>window.scrollY)).toBe(0);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
 }finally{await context.close()}
});

test('desktop contextual door button preserves native keyboard and mouse activation exactly once',async({page})=>{
 test.setTimeout(60000);await page.setViewportSize({width:800,height:600});await page.emulateMedia({reducedMotion:'reduce'});await page.goto('/explore/');await expect(status(page)).toHaveAttribute('data-state','ready',{timeout:20000});await page.locator('#viewport').focus();
 await walk(page,'w',2,-2.2,-1.85);await walk(page,'d',0,1.57,1.88);await expect(status(page)).toHaveAttribute('data-door-target',bedroom);
 const prompt=page.locator('#interaction-prompt'),before=await pose(page);await expect(prompt).toHaveText('Close door [F]');
 await prompt.focus();await page.keyboard.press('Enter');await expect.poll(async()=> (await door(page)).progress).toBe(0);await expect(prompt).toHaveText('Open door [F]');
 await prompt.focus();await page.keyboard.press('Space');await expect.poll(async()=> (await door(page)).progress).toBe(1);
 await prompt.click();await expect.poll(async()=> (await door(page)).progress).toBe(0);await page.waitForTimeout(250);expect((await door(page)).progress).toBe(0);expect(await pose(page)).toEqual(before);
});
