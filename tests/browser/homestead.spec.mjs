import {test,expect} from '@playwright/test';
test('real modular layout and dock horizon render; waves pause and restart',async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.goto('/homestead');
  const status=page.locator('#status');
  await expect(status).toHaveAttribute('data-state','ready');
  await expect(status).toHaveAttribute('data-modules','6');await expect(status).toHaveAttribute('data-connections','5');
  await expect(status).toHaveAttribute('data-view','overview');
  expect(Number(await status.getAttribute('data-drawn-triangles'))).toBeGreaterThan(65000);
  await expect(status).toHaveAttribute('data-waves','animated');
  await page.getByRole('button',{name:'Waves'}).click();
  await expect(status).toHaveAttribute('data-waves','static');
  const time=await status.getAttribute('data-wave-time');
  await page.waitForTimeout(200);
  expect(await status.getAttribute('data-wave-time')).toBe(time);
  const first=await page.locator('canvas').screenshot();
  await page.getByRole('button',{name:'Dock horizon'}).click();
  await expect(status).toHaveAttribute('data-view','horizon');
  const dock=await page.locator('canvas').screenshot();expect(dock.equals(first)).toBe(false);
  await page.getByRole('button',{name:'Waves'}).click();
  await expect(status).toHaveAttribute('data-waves','animated');
  await expect.poll(async()=>await status.getAttribute('data-wave-time')).not.toEqual(time);
  expect(errors).toEqual([]);
});
test('mobile compact inspection honors reduced motion without horizontal overflow',async({browser})=>{
  const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  try{
    const page=await ctx.newPage();await page.goto('/homestead');
    const status=page.locator('#status');await expect(status).toHaveAttribute('data-state','ready');
    await expect(status).toHaveAttribute('data-waves','static');await expect(page.getByRole('button',{name:'Waves'})).toBeDisabled();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await page.getByRole('button',{name:'Dock horizon'}).tap();await expect(status).toHaveAttribute('data-view','horizon');
    await page.getByRole('button',{name:'Overview'}).tap();await expect(status).toHaveAttribute('data-view','overview');
  }finally{await ctx.close();}
});
