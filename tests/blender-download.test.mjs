import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

test('asset workflow keeps bounded official mirror fallback and pinned verification before extraction', () => {
  const workflow = readFileSync(new URL('../.github/workflows/assets.yml', import.meta.url), 'utf8');
  const step = workflow.split('name: Install pinned Blender')[1].split('- run: npm run build:fixture')[0];
  assert.match(step, /timeout 240 curl --fail --location --retry 1 --retry-max-time 180 --max-time 180/);
  assert.match(step, /--proto '=https' --proto-redir '=https'/);
  const mirror = 'https://mirror.blender.org/release/Blender4.3/blender-4.3.2-linux-x64.tar.xz';
  const archive = 'https://download.blender.org/release/Blender4.3/blender-4.3.2-linux-x64.tar.xz';
  assert.ok(step.includes(`if ! download ${mirror}; then`));
  assert.ok(step.includes(`download ${archive}`));
  const checksum = '4da1c956673c0485e63054e563ee69198cc8f80d8157dd7592dffc8a6a5592e6  $partial" | sha256sum --check';
  const verify = step.indexOf(checksum);
  const extract = step.indexOf('tar -xJf "$archive"');
  assert.ok(step.indexOf(archive) < verify && verify < extract);
  assert.ok(step.includes('mv "$partial" "$archive"'));
});
