import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';

const blender = process.env.BLENDER_BIN || 'blender';
const dir = resolve('.build');
mkdirSync(dir, { recursive: true });
const source = resolve(dir, 'pipeline-fixture.blend');
const glb = resolve(dir, 'pipeline-fixture.glb');
for (const path of [source, glb]) rmSync(path, { force: true });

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
console.log('BLENDER_GLB_ROUND_TRIP=PASS');
