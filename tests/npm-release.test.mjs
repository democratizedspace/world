import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';

test('public archive qualification: actual repeated packs and synthetic fail-closed cases',{timeout:150000},()=>{
 const output=execFileSync('python3',['-B','tests/fixtures/npm_release_contract.py'],{encoding:'utf8',stdio:['ignore','pipe','pipe'],timeout:140000});
 assert.equal(output,'');
});

test('publishing workflow is manual and stage-only; no release on ordinary design CI',()=>{
 const workflow=readFileSync('.github/workflows/npm-stage.yml','utf8');
 const design=readFileSync('.github/workflows/design.yml','utf8');
 assert.match(workflow,/^on:\n  workflow_dispatch:/m);
 assert.doesNotMatch(workflow,/^  (?:pull_request|pull_request_target|push|schedule|workflow_run|workflow_call):/m);
 assert.equal((workflow.match(/id-token: write/g)||[]).length,1);
 assert.match(workflow,/^  stage:\n[\s\S]*?environment: world-npm-stage\n[\s\S]*?id-token: write/m);
 assert.match(workflow,/github\.repository == 'democratizedspace\/world'/);
 assert.equal((workflow.match(/github\.repository_id == '1511045917'/g)||[]).length,2);
 assert.equal((workflow.match(/github\.repository_owner_id == '111105866'/g)||[]).length,2);
 assert.match(workflow,/github\.ref == 'refs\/heads\/main'/);
 assert.match(workflow,/github\.run_attempt == '1'/);
 assert.match(workflow,/github\.actor == 'futuroptimist'/);
 assert.equal((workflow.match(/github\.actor_id == '80668851'/g)||[]).length,2);
 assert.match(workflow,/github\.triggering_actor == 'futuroptimist'/);
 assert.match(workflow,/\[\[ "\$actual_sha" == "\$EXPECTED_SHA256" \]\]/);
 assert.match(workflow,/npm stage publish "\$tarball" --access public --ignore-scripts --registry https:\/\/registry\.npmjs\.org\//);
 assert.match(workflow,/--prefix "\$RUNNER_TEMP\/world-stage-run" --provenance --fetch-retries=0/);
 assert.match(workflow,/python3 -I -B - "\$RUNNER_TEMP\/world-stage-input\/release-receipt\.json" "\$tarball"/);
 assert.match(execFileSync('git',['check-ignore','-v','.build/npm-release-regression/pack.tgz'],{encoding:'utf8'}),/\.gitignore:\d+:\/\.build\//);
 assert.equal((workflow.match(/npm stage publish/g)||[]).length,1);
 assert.doesNotMatch(workflow,/npm (?:publish|dist-tag|stage (?:approve|reject))/);
 assert.doesNotMatch(design,/id-token: write|npm (?:publish|stage publish|dist-tag)/);
});
