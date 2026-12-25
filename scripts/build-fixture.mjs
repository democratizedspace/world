import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { versionIdentity } from './release-version.mjs';

const blender = process.env.BLENDER_BIN || 'blender';
const dir = resolve('.build');
mkdirSync(dir, { recursive: true });
const source = resolve(dir, 'pipeline-fixture.blend');
const glb = resolve(dir, 'pipeline-fixture.glb');
const metadata = resolve(dir, 'world-version.json');
for (const path of [source, glb, metadata]) rmSync(path, { force: true });
const version = versionIdentity(JSON.parse(readFileSync('package.json')), JSON.parse(readFileSync('package-lock.json')));

function run(args) {
  const result = spawnSync(blender, ['--background', '--factory-startup', '--disable-autoexec', '--python-exit-code', '1', ...args], {
    stdio: 'inherit',
    env: { ...process.env, BLENDER_USER_CONFIG: resolve(dir, 'blender-config') },
  });
  if (result.error || result.status !== 0) throw new Error('Blender invocation failed', { cause: result.error });
}
run(['--python', 'scripts/blender/create-fixture.py', '--', source]);
// Cold-open the saved .blend, rather than exporting the live generator scene.
run([source, '--python', 'scripts/blender/export-glb.py', '--', glb]);
const binary = readFileSync(glb);
if (binary.toString('ascii', 0, 4) !== 'glTF' || binary.readUInt32LE(4) !== 2 || binary.readUInt32LE(8) !== binary.length) {
  throw new Error('Invalid GLB 2.0 output');
}
writeFileSync(metadata, JSON.stringify(version, null, 2) + '\n');
console.log('WORLD_VERSION='+version.version);
console.log('BLENDER_GLB_ROUND_TRIP=PASS');
