import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';

test('trusted LFS uploader policy and real local Git LFS round trip',()=> {
  const result=spawnSync('python3',['-B','tests/lfs-uploader/test_uploader.py','-v'],
    {encoding:'utf8',timeout:120_000});
  assert.equal(result.error,undefined,result.error?.message);
  assert.equal(result.status,0,result.stdout+'\n'+result.stderr);
});

test('LFS upload workflow grants only the intended default-branch job access',()=> {
  const source=readFileSync('.github/workflows/lfs-object-uploader.yml','utf8');
  assert.match(source,/^on:\n  issue_comment:\n    types: \[created\]$/m);
  assert.match(source,/^permissions: \{\}$/m);
  assert.match(source,/^    permissions:\n      contents: write$/m);
  assert.doesNotMatch(source,/pull_request_target:|workflow_dispatch:|actions\/cache|secrets\./);
  assert.match(source,/github\.repository_id == '1511045917'/);
  assert.match(source,/github\.actor_id == '80668851'/);
  assert.match(source,/!github\.event\.issue\.pull_request/);
  assert.match(source,/uses: actions\/checkout@[0-9a-f]{40}/);
  assert.match(source,/ref: \$\{\{ github\.sha \}\}/);
  assert.match(source,/persist-credentials: false/);
  assert.match(source,/lfs: false/);
  assert.match(source,/WORLD_LFS_TOKEN: \$\{\{ github\.token \}\}/);
  assert.doesNotMatch(source,/run:[^\n]*\$\{\{\s*github\.event/);
});
