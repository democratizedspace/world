import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';

test('cold browser loads Blender GLB and renders the proof', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready');
  const {version}=JSON.parse(await readFile('package.json','utf8'));
  await expect(page.locator('#app-version')).toHaveText('World v'+version);
  await expect(page.locator('#status')).toHaveAttribute('data-meshes', '3');
  await expect(page.locator('canvas')).toBeVisible();
  await expect(page.locator('#status')).toHaveAttribute('data-drawn-triangles', '36');
  expect(await page.locator('#status').getAttribute('data-center-pixel')).not.toBe(await page.locator('#status').getAttribute('data-background-pixel'));
  const pixels = await page.locator('canvas').screenshot();
  expect(pixels.length).toBeGreaterThan(5000);
  expect(errors).toEqual([]);
});

test('proof server does not expose repository files', async ({ request }) => {
  for (const path of ['/AGENTS.md', '/.git/config', '/package.json', '/package-lock.json', '/.build/pipeline-fixture.blend']) {
    expect((await request.get(path)).status()).toBe(404);
  }
});

// Replace only the JSON chunk of the actual exported GLB. The geometry,
// transforms and BIN chunk remain untouched so material-only drift is tested.
function mutateGlb(bytes, mutate) {
  const jsonLength = bytes.readUInt32LE(12);
  expect(bytes.readUInt32LE(16)).toBe(0x4e4f534a);
  const document = JSON.parse(bytes.toString('utf8', 20, 20 + jsonLength));
  mutate(document);
  const json = Buffer.from(JSON.stringify(document));
  const padding = Buffer.alloc((4 - json.length % 4) % 4, 0x20);
  const chunk = Buffer.concat([json, padding]);
  const rest = bytes.subarray(20 + jsonLength);
  const header = Buffer.from(bytes.subarray(0, 20));
  header.writeUInt32LE(20 + chunk.length + rest.length, 8);
  header.writeUInt32LE(chunk.length, 12);
  return Buffer.concat([header, chunk, rest]);
}

for (const [name, mutate] of [
  ['swapped Deck and Frame assignment', document => {
    document.meshes[0].primitives[0].material = 1;
    document.meshes[1].primitives[0].material = 0;
  }],
  ['drifted metallic value', document => {
    document.materials[0].pbrMetallicRoughness.metallicFactor = 0.5;
  }],
  ['drifted roughness value', document => {
    document.materials[1].pbrMetallicRoughness.roughnessFactor = 0.6;
  }],
  ['drifted base color', document => {
    document.materials[0].pbrMetallicRoughness.baseColorFactor[0] = 0.5;
  }],
  ['renamed mesh', document => {
    document.nodes[0].name = 'UnexpectedPanel';
  }],
  ['drifted root pivot with compensating child translations', document => {
    const root = document.nodes.find(node => node.name === 'FixtureRoot');
    root.translation = [0, 1, 0];
    for (const index of root.children) {
      const translation = document.nodes[index].translation || [0, 0, 0];
      document.nodes[index].translation = [translation[0], translation[1] - 1, translation[2]];
    }
  }],
]) {
  test(`browser rejects an otherwise valid GLB with ${name}`, async ({ page }) => {
    await page.route('**/.build/pipeline-fixture.glb', async route => {
      const response = await route.fetch();
      await route.fulfill({
        response,
        body: mutateGlb(await response.body(), mutate),
      });
    });
    await page.goto('/');
    await expect(page.locator('#status')).toHaveAttribute('data-state', 'error');
  });
}

test('missing generated version metadata fails closed without claiming a version', async ({page}) => {
  await page.route('**/.build/world-version.json', route=>route.fulfill({status:404}));
  await page.goto('/');
  await expect(page.locator('#status')).toHaveAttribute('data-state','error');
  await expect(page.locator('#app-version')).toHaveText('Version unavailable');
});

for(const version of ['0.1.0-rc.01','0.1.0-a..b','0.1.0+build..1','0.1.0\n']){
  test('malformed metadata fails closed: '+JSON.stringify(version),async({page})=>{
    await page.route('**/.build/world-version.json',route=>route.fulfill({contentType:'application/json',body:JSON.stringify({name:'@democratizedspace/world',version})}));
    await page.goto('/');
    await expect(page.locator('#status')).toHaveAttribute('data-state','error');
    await expect(page.locator('#app-version')).toHaveText('Version unavailable');
  });
}
