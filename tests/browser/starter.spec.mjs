import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
test('authored starter loads actual room, camera transition, orbit restoration and reset',async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/starter');const status=page.locator('#status');
  await expect(status).toHaveAttribute('data-state','ready');
  const {version}=JSON.parse(await readFile('package.json','utf8'));
  await expect(page.locator('#app-version')).toHaveText('World v'+version);
  await expect(status).toHaveAttribute('data-meshes','188');
  await expect(status).toHaveAttribute('data-drawn-triangles','35980');
  expect(await status.getAttribute('data-center-pixel')).not.toBe(await status.getAttribute('data-background-pixel'));
  const yaw=await status.getAttribute('data-yaw');
  await page.getByRole('button',{name:'God View'}).click();
  await expect(status).toHaveAttribute('data-projection','transition');
  await expect(status).toHaveAttribute('data-projection','orthographic');
  await page.getByRole('button',{name:'Turn camera 90 degrees'}).click();
  await expect(status).toHaveAttribute('data-projection','orthographic');
  await page.getByRole('button',{name:'Orbit inspection'}).click();
  await expect(status).toHaveAttribute('data-projection','perspective');await expect(status).toHaveAttribute('data-yaw',yaw);
  await page.getByRole('button',{name:'Zoom in'}).click();await expect(status).toHaveAttribute('data-zoom','1.150');
  await page.getByRole('button',{name:'Reset'}).click();await expect(status).toHaveAttribute('data-zoom','1.000');
  expect(errors).toEqual([]);
});
test('reduced motion snaps true God View and pointer/keyboard work',async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});await page.goto('/starter');const status=page.locator('#status');
  await expect(status).toHaveAttribute('data-state','ready');
  await page.getByRole('button',{name:'God View'}).click();await expect(status).toHaveAttribute('data-projection','orthographic');
  await page.locator('#viewport').focus();await page.keyboard.press('ArrowRight');
  expect(await status.getAttribute('data-pan')).not.toBe('0.000,0.000');
  await page.keyboard.press('+');await expect(status).toHaveAttribute('data-zoom','1.150');
});
test('real multitouch pinch changes camera zoom in mobile context',async({browser})=>{
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  try{
    const page=await context.newPage();await page.goto('/starter');const status=page.locator('#status');
    await expect(status).toHaveAttribute('data-state','ready');
    const viewport=page.locator('#viewport'),b=await viewport.boundingBox();const y=b.y+b.height/2,x=b.x+b.width/2;
    const cdp=await context.newCDPSession(page);
    const touch=(type,points)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points});
    await touch('touchStart',[{x:x-35,y,id:1},{x:x+35,y,id:2}]);
    await touch('touchMove',[{x:x-55,y,id:1},{x:x+55,y,id:2}]);
    await touch('touchEnd',[]);
    await expect.poll(async()=>Number(await status.getAttribute('data-zoom'))).toBeGreaterThan(1.1);
  }finally{await context.close();}
});
