import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const scratch = mkdtempSync(join(tmpdir(), 'world-lfs-'));
const input = resolve('.build/pipeline-fixture.blend');
const attributes = resolve('.gitattributes');
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const bytes = readFileSync(input);
const oid = digest(bytes);
function git(cwd, ...args) {
  const result = spawnSync('git', args, { cwd, encoding: 'utf8', env: {
    ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: '/dev/null', GIT_LFS_SKIP_SMUDGE: '1',
  } });
  assert.equal(result.status, 0, result.stderr + result.stdout);
  return result.stdout;
}
try {
  const writer = join(scratch, 'writer');
  const remote = join(scratch, 'remote.git');
  const reader = join(scratch, 'reader');
  mkdirSync(writer);
  git(scratch, 'init', '--bare', remote);
  git(writer, 'init', '-b', 'main');
  git(writer, 'lfs', 'install', '--local');
  copyFileSync(attributes, join(writer, '.gitattributes'));
  copyFileSync(input, join(writer, 'fixture.blend'));
  git(writer, 'add', '.gitattributes', 'fixture.blend');
  const pointer = git(writer, 'show', ':fixture.blend');
  assert.equal(pointer, `version https://git-lfs.github.com/spec/v1\noid sha256:${oid}\nsize ${bytes.length}\n`);
  git(writer, '-c', 'user.name=World Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-m', 'Synthetic LFS fixture');
  git(writer, 'remote', 'add', 'origin', pathToFileURL(remote).href);
  git(writer, 'push', 'origin', 'main');
  git(scratch, 'clone', '-b', 'main', pathToFileURL(remote).href, reader);
  assert.equal(readFileSync(join(reader, 'fixture.blend'), 'utf8'), pointer);
  git(reader, 'lfs', 'install', '--local');
  git(reader, 'lfs', 'pull');
  assert.equal(digest(readFileSync(join(reader, 'fixture.blend'))), oid);
  const hydratedGlb = join(scratch, 'hydrated.glb');
  const reopened = spawnSync(process.env.BLENDER_BIN || 'blender', [
    '--background', '--factory-startup', '--disable-autoexec', '--python-exit-code', '1',
    join(reader, 'fixture.blend'), '--python', resolve('scripts/blender/export-glb.py'),
    '--', hydratedGlb,
  ], { encoding: 'utf8' });
  assert.equal(reopened.status, 0, reopened.stderr + reopened.stdout);
  assert.equal(digest(readFileSync(hydratedGlb)), digest(readFileSync(resolve('.build/pipeline-fixture.glb'))));
  console.log('LFS_LOCAL_COLD_CLONE=PASS (not a GitHub upload)');
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
