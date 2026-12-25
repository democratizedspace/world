import { test, expect } from '@playwright/test';

test('cold browser loads Blender GLB and renders the proof', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready');
  await expect(page.locator('#status')).toHaveAttribute('data-meshes', '3');
  await expect(page.locator('canvas')).toBeVisible();
  await expect(page.locator('#status')).toHaveAttribute('data-drawn-triangles', '36');
  expect(await page.locator('#status').getAttribute('data-center-pixel')).not.toBe(await page.locator('#status').getAttribute('data-background-pixel'));
  const pixels = await page.locator('canvas').screenshot();
  expect(pixels.length).toBeGreaterThan(5000);
  expect(errors).toEqual([]);
});

test('proof server does not expose repository files', async ({ request }) => {
  for (const path of ['/AGENTS.md', '/.git/config', '/package.json', '/.build/pipeline-fixture.blend']) {
    expect((await request.get(path)).status()).toBe(404);
  }
});
