import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

test('asset workflow keeps bounded official mirror fallback and pinned verification before extraction', () => {
  const workflow = readFileSync(new URL('../.github/workflows/assets.yml', import.meta.url), 'utf8');
  const step = workflow.split('name: Install pinned Blender')[1].split('- run: npm run build:fixture')[0];
  assert.match(step, /timeout 240 curl --fail --location --retry 1 --retry-max-time 180 --max-time 180/);
  assert.match(step, /--proto '=https' --proto-redir '=https'/);
  const mirror = 'https://mirror.blender.org/release/Blender5.2/blender-5.2.2-linux-x64.tar.xz';
  const archive = 'https://download.blender.org/release/Blender5.2/blender-5.2.2-linux-x64.tar.xz';
  assert.ok(step.includes(`if ! download ${mirror}; then`));
  assert.ok(step.includes(`download ${archive}`));
  const checksum = '84098912789dc450e95697c4184fb8a90acbe5111c2ba4aede3fecb57806a168  $partial" | sha256sum --check';
  const verify = step.indexOf(checksum);
  const extract = step.indexOf('tar -xJf "$archive"');
  assert.ok(step.indexOf(archive) < verify && verify < extract);
  assert.ok(step.includes('mv "$partial" "$archive"'));
});
