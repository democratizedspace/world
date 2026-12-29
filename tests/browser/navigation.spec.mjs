import {test,expect} from '@playwright/test';
import {mkdir,readFile} from 'node:fs/promises';
const packageVersion=JSON.parse(await readFile(new URL('../../package.json',import.meta.url),'utf8')).version;
const status=p=>p.locator('#status');
const menu=p=>p.getByRole('dialog',{name:'Play menu'});
const gear=p=>p.getByRole('button',{name:'Open settings menu'});
const pose=p=>status(p).getAttribute('data-pose');
const ready=async p=>{await p.goto('/explore/');await expect(status(p)).toHaveAttribute('data-state','ready',{timeout:30000})};
const capture=async(p,name)=>{await mkdir('.build/visuals',{recursive:true});await p.screenshot({path:'.build/visuals/'+name+'.png'});};
test('desktop navigation stays consistent; More opens and closes accessible, deep routes preserved',async({page})=>{
 test.setTimeout(180000);await page.setViewportSize({width:1280,height:800});
 for(const [route,label] of [['/','Pipeline'],['/starter/','Starter Room'],['/homestead/','Homestead'],['/items/','Assets'],['/about/','About']]){
  await page.goto(route);const nav=page.getByRole('navigation',{name:'World navigation'});await expect(nav).toBeVisible();
  for(const name of ['World','Play','Homestead','Assets'])await expect(nav.getByRole('link',{name,exact:true})).toBeVisible();
  const summary=nav.locator('.world-desktop details>summary');await summary.click();
  for(const name of ['Starter Room','Pipeline','About'])await expect(nav.getByRole('link',{name,exact:true})).toBeVisible();
  await expect(nav.getByRole('link',{name:label,exact:true})).toHaveAttribute('aria-current','page');
  if(route==='/homestead/'){await expect(status(page)).toHaveAttribute('data-state','ready',{timeout:30000});await capture(page,'navigation-desktop');}
  await page.keyboard.press('Escape');await expect(summary).toBeFocused();await expect(nav.getByRole('link',{name:'About',exact:true})).toBeHidden();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();
  if(route==='/about/'){await expect(page.locator('#app-version')).toHaveText('World v'+packageVersion);for(const [size,width] of [['16',16],['32',32]])expect(await page.getByRole('img',{name:'World icon at '+size+' pixels'}).evaluate((el,width)=>el.complete&&el.naturalWidth===width,width)).toBe(true);await capture(page,'navigation-icon-about');}
 }
});
test('gear and Escape share an accessible pause; movement clears and pose is retained',async({page})=>{
 test.setTimeout(90000);await ready(page);await page.locator('#viewport').focus();
 await page.keyboard.down('KeyW');await page.waitForTimeout(250);await page.keyboard.press('Escape');await expect(menu(page)).toBeVisible();
 await expect(page.getByRole('button',{name:'Resume play'})).toBeFocused();
 const frozen=await pose(page);await page.waitForTimeout(300);expect(await pose(page)).toBe(frozen);
 await capture(page,'navigation-play-settings');
 const controls=menu(page).getByText('Controls',{exact:true});await controls.focus();await page.keyboard.press('Space');await expect(menu(page).getByRole('heading',{name:'Keyboard & mouse'})).toBeVisible();await expect(menu(page).getByRole('heading',{name:'Gamepad'})).toBeVisible();await expect(menu(page).getByRole('heading',{name:'Touch'})).toBeVisible();await capture(page,'navigation-controls');
 await page.keyboard.press('Escape');await expect(menu(page)).toBeHidden();await expect(page.locator('#viewport')).toBeFocused();
 await page.waitForTimeout(300);expect(await pose(page)).toBe(frozen);await page.keyboard.up('KeyW');
 await gear(page).click();await expect(menu(page)).toBeVisible();await page.getByRole('button',{name:'Resume play'}).click();await expect(menu(page)).toBeHidden();
 expect(await page.evaluate(()=>document.pointerLockElement===null)).toBeTruthy();expect(await pose(page)).toBe(frozen);
});
test('standard Gamepad Start opens once per edge, held input never toggles repeatedly',async({page})=>{
 test.setTimeout(90000);await page.addInitScript(()=>{const pad={connected:true,mapping:'standard',index:0,id:'virtual',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))};Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[pad]});window.padStart=on=>{pad.buttons[9]={pressed:on,value:+on};};window.padMove=y=>{pad.axes=[0,y,0,0]}});
 await ready(page);await page.waitForTimeout(300);await page.evaluate(()=>padStart(true));await expect(menu(page)).toBeVisible();
 const frozen=await pose(page);await page.evaluate(()=>padMove(-.8));await page.waitForTimeout(500);await expect(menu(page)).toBeVisible();expect(await pose(page)).toBe(frozen);
 await page.evaluate(()=>padStart(false));await page.waitForTimeout(300);await page.evaluate(()=>padStart(true));await expect(menu(page)).toBeHidden();
 await page.waitForTimeout(500);await expect(menu(page)).toBeHidden();expect(await pose(page)).toBe(frozen);await expect(page.locator('#viewport')).toBeFocused();await page.evaluate(()=>{padStart(false);padMove(0)});
});
test('portrait disclosure, tablet-independent gear tap and touch pad setting',async({browser})=>{
 test.setTimeout(90000);const c=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1,reducedMotion:'reduce'});const page=await c.newPage();try{
  await page.goto('/homestead/');await expect(status(page)).toHaveAttribute('data-state','ready',{timeout:30000});const nav=page.getByRole('navigation',{name:'World navigation'});const summary=nav.locator('.world-mobile>summary');
  await expect(summary).toContainText('World');await expect(summary).toContainText('Homestead');await summary.tap();
  await expect(nav.getByRole('link',{name:'Play',exact:true})).toBeVisible();await capture(page,'navigation-mobile');
  await nav.getByRole('link',{name:'Play',exact:true}).tap();await expect(status(page)).toHaveAttribute('data-state','ready',{timeout:30000});await expect(page.locator('#move-pad')).toBeVisible();await gear(page).tap();await expect(menu(page)).toBeVisible();
  await menu(page).getByText('Controls',{exact:true}).tap();await expect(menu(page).getByRole('heading',{name:'Touch'})).toBeVisible();await capture(page,'navigation-controls-mobile');await menu(page).getByText('Controls',{exact:true}).tap();
  await expect(page.locator('#move-pad')).toBeHidden();const frozen=await pose(page);await page.getByRole('button',{name:'Touch controls'}).tap();await page.getByRole('button',{name:'Resume play'}).tap();await expect(menu(page)).toBeHidden();await expect(page.locator('#move-pad')).toBeHidden();expect(await pose(page)).toBe(frozen);
  await gear(page).tap();await page.getByRole('button',{name:'Touch controls'}).tap();await page.getByRole('button',{name:'Resume play'}).tap();await expect(page.locator('#move-pad')).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();await gear(page).tap();await page.getByRole('link',{name:'Return to homestead inspection'}).tap();await expect(page).toHaveURL(/\/homestead\/$/);
 }finally{await c.close()}
});
test('opt-in pinned stats.js panel samples actual rendering and stays out of interaction',async({page})=>{
 test.setTimeout(240000);
 // Stats legitimately rounds repeated low FPS to identical text/pixels.
 // Observe actual native draw and stats.js sample calls without altering either.
 await page.addInitScript(()=>{
  const proof=window.worldFpsProof={draws:0,samples:[]};
  const drawText=CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText=function(text,...args){
   const result=drawText.call(this,text,...args);
   if(this.canvas.closest('[data-world-fps="stats.js-0.17.0"]')&&/^\d+ FPS \(\d+-\d+\)$/.test(String(text)))proof.samples.push({text:String(text),draws:proof.draws});
   return result;
  };
  for(const Context of [window.WebGLRenderingContext,window.WebGL2RenderingContext])if(Context){
   for(const method of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']){
    const original=Context.prototype[method];if(typeof original!=='function')continue;
    Context.prototype[method]=function(...args){const result=original.apply(this,args);if(this.canvas.closest?.('#viewport')&&document.querySelector('[data-world-fps="stats.js-0.17.0"]'))proof.draws++;return result};
   }
  }
 });
 await ready(page);const panel=page.locator('[data-world-fps="stats.js-0.17.0"]');
 await expect(panel).toHaveCount(0);await gear(page).click();const button=page.getByRole('button',{name:'FPS display: off',exact:true});await expect(button).toHaveAttribute('aria-pressed','false');await button.click();
 await expect(page.getByRole('button',{name:'FPS display: on',exact:true})).toHaveAttribute('aria-pressed','true');await expect(panel).toHaveCount(0);
 await page.getByRole('button',{name:'Resume play'}).click();await expect(panel).toHaveCount(1);await expect(panel.locator('canvas').first()).toBeVisible();await expect(panel).toHaveCSS('pointer-events','none');
 await expect.poll(()=>page.evaluate(()=>worldFpsProof.samples.some(sample=>sample.draws>0)),{timeout:60000,intervals:[250,500,1000,2000]}).toBe(true);
 const proof=await page.evaluate(()=>worldFpsProof);expect(proof.draws).toBeGreaterThan(0);expect(proof.samples.some(sample=>/^\d+ FPS/.test(sample.text)&&sample.draws>0)).toBe(true);
 await capture(page,'navigation-fps-enabled');
 await gear(page).click();await expect(panel).toHaveCount(0);await page.getByRole('button',{name:'FPS display: on',exact:true}).click();await page.getByRole('button',{name:'Resume play'}).click();await expect(panel).toHaveCount(0);
 expect(await page.evaluate(()=>localStorage.getItem('dspace-world:fps-display'))).toBe('false');
 await gear(page).click();await page.getByRole('button',{name:'FPS display: off',exact:true}).click();await page.getByRole('button',{name:'Resume play'}).click();await expect(panel).toHaveCount(1);expect(await page.evaluate(()=>localStorage.getItem('dspace-world:fps-display'))).toBe('true');await page.reload();await expect(status(page)).toHaveAttribute('data-state','ready',{timeout:30000});await expect(panel).toHaveCount(1);
 await gear(page).click();await page.getByRole('link',{name:'Return to homestead inspection'}).click();await expect(page).toHaveURL(/\/homestead\/$/);await expect(panel).toHaveCount(0);
});
test('modifier shortcuts remain native; screenshot-friendly M frees cursor without modal or pose movement',async({page})=>{
 test.setTimeout(90000);
 await page.addInitScript(()=>{let locked=null,resolveGrant;window.delayedLock={requests:0,releases:0,grant(){locked=document.getElementById('viewport');document.dispatchEvent(new Event('pointerlockchange'));resolveGrant?.();}};
 Object.defineProperty(document,'pointerLockElement',{configurable:true,get:()=>locked});
 Object.defineProperty(Element.prototype,'requestPointerLock',{configurable:true,value(){delayedLock.requests++;return new Promise(resolve=>resolveGrant=resolve)}});
 Object.defineProperty(document,'exitPointerLock',{configurable:true,value(){delayedLock.releases++;locked=null;document.dispatchEvent(new Event('pointerlockchange'))}});
 });
 await ready(page);await page.getByRole('button',{name:'Lock mouse'}).click();await page.evaluate(()=>delayedLock.grant());await expect(status(page)).toHaveAttribute('data-mouse','locked');await expect(page.getByRole('button',{name:'Release mouse'})).toHaveText('Mouse: Captured · Release');await capture(page,'navigation-captured-cursor');
 const before=await pose(page);
 const allowed=await page.evaluate(()=>{const viewport=document.getElementById('viewport');const chords=[...['Digit3','Digit4','Digit5'].map(code=>({code,metaKey:true,shiftKey:true})),{code:'KeyS',ctrlKey:true,shiftKey:true},{code:'KeyW',metaKey:true},{code:'ArrowUp',ctrlKey:true},{code:'Escape',key:'Escape',ctrlKey:true},{code:'KeyV',metaKey:true,shiftKey:true},{code:'KeyF',altKey:true},{code:'KeyF',shiftKey:true},{code:'KeyM',metaKey:true}];return chords.map(chord=>{const e=new KeyboardEvent('keydown',{...chord,bubbles:true,cancelable:true});viewport.dispatchEvent(e);return !e.defaultPrevented})});
 expect(allowed.every(Boolean)).toBeTruthy();expect(await pose(page)).toBe(before);await expect(menu(page)).toBeHidden();await expect(status(page)).toHaveAttribute('data-mouse','locked');
 await page.keyboard.press('m');await expect(status(page)).toHaveAttribute('data-mouse','drag');await expect(page.getByRole('button',{name:'Lock mouse'})).toHaveText('Mouse: Free · Lock');await expect(menu(page)).toBeHidden();
 expect(await page.evaluate(()=>delayedLock.releases)).toBe(1);expect(await pose(page)).toBe(before);await page.waitForTimeout(250);expect(await page.evaluate(()=>document.pointerLockElement===null)).toBe(true);await capture(page,'navigation-free-cursor');
 // A fresh deliberate gesture is the only way to reacquire. If its delayed
 // grant arrives after M (or Escape), cancel it without reopening the menu.
 await page.getByRole('button',{name:'Lock mouse'}).click();await page.keyboard.press('m');await page.evaluate(()=>delayedLock.grant());await expect.poll(()=>page.evaluate(()=>delayedLock.releases)).toBe(2);await expect(menu(page)).toBeHidden();expect(await pose(page)).toBe(before);
});
test('recognized gameplay keys work on the active page without canvas focus; UI keyboard semantics remain native',async({page})=>{
 test.setTimeout(90000);await ready(page);const v=page.locator('#viewport');await expect(v).not.toBeFocused();
 const before=await pose(page);await page.keyboard.down('w');try{await page.waitForFunction(p=>document.querySelector('#status').dataset.pose!==p,before)}finally{await page.keyboard.up('w')}
 await page.getByRole('heading',{name:'World · Play prototype'}).click();await expect(v).not.toBeFocused();const moved=await pose(page);await page.keyboard.down('ArrowRight');try{await page.waitForFunction(p=>document.querySelector('#status').dataset.pose!==p,moved)}finally{await page.keyboard.up('ArrowRight')}
 // Recognized keys are not taken from interactive UI controls, text entry,
 // composing input or native browser shortcuts, and Space still activates.
 await gear(page).focus();const halted=await pose(page);await page.keyboard.down('w');await page.waitForTimeout(350);await page.keyboard.up('w');expect(await pose(page)).toBe(halted);
 await page.keyboard.press('Space');await expect(menu(page)).toBeVisible();await expect(page.getByRole('button',{name:'Resume play'})).toBeFocused();await page.keyboard.press('Tab');await expect(page.getByRole('link',{name:'Return to homestead inspection'})).toBeFocused();
 await page.getByRole('button',{name:'Resume play'}).focus();await page.keyboard.press('Space');await expect(menu(page)).toBeHidden();expect(await pose(page)).toBe(halted);
 // Space remains native on the actual gear/Resume controls above; it is now
 // deliberately consumed by active Play for one grounded jump instead of scroll.
 await expect(status(page)).toHaveAttribute('data-jump-count','0');
 const free=await page.evaluate(()=>{const target=document.getElementById('viewport'),s=document.getElementById('status');window.navigationAirborne=false;const o=new MutationObserver(()=>{if(s.dataset.grounded==='false'&&Number(s.dataset.pose.split(',')[1])>.2){window.navigationAirborne=true;o.disconnect()}});o.observe(s,{attributes:true,attributeFilter:['data-pose']});const events=[new KeyboardEvent('keydown',{code:'KeyW',isComposing:true,bubbles:true,cancelable:true}),new KeyboardEvent('keydown',{code:'KeyV',metaKey:true,bubbles:true,cancelable:true}),new KeyboardEvent('keydown',{code:'Space',isComposing:true,bubbles:true,cancelable:true}),new KeyboardEvent('keydown',{code:'Space',ctrlKey:true,bubbles:true,cancelable:true}),new KeyboardEvent('keydown',{code:'Space',bubbles:true,cancelable:true})];const result=events.map(e=>{target.dispatchEvent(e);return !e.defaultPrevented});target.dispatchEvent(new KeyboardEvent('keyup',{code:'Space',bubbles:true}));return result});expect(free).toEqual([true,true,true,true,false]);
 await expect(status(page)).toHaveAttribute('data-jump-count','1',{timeout:30000});await page.waitForFunction(()=>window.navigationAirborne,{},{timeout:30000});await expect(status(page)).toHaveAttribute('data-grounded','true',{timeout:30000});expect(await pose(page)).toBe(halted);
});
