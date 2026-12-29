import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { parseCoverage, verifyCoverage, formatCoverage, authoredFiles } from './node-coverage/check.mjs';

const path = 'web/synthetic.mjs';
const baseline = { schemaVersion: 1, nodeVersion: process.version, modules: {
  [path]: { lines: [8,10], branches: [2,3], functions: [3,4] },
} };
const record = (p, l=[8,10], b=[2,3], f=[3,4]) =>
  `TN:\nSF:${p}\nLH:${l[0]}\nLF:${l[1]}\nBRH:${b[0]}\nBRF:${b[1]}\nFNH:${f[0]}\nFNF:${f[1]}\nend_of_record\n`;

test('exact measured ratios pass; new and unexecuted files remain visible, never fake full coverage', () => {
  const extra = 'web/new.mjs';
  const data = parseCoverage(record(path) + record(extra,[0,7],[0,0],[0,0]));
  verifyCoverage(data, baseline, [extra,path]);
  const summary = formatCoverage(data, baseline);
  assert.match(summary,/web\/new\.mjs \[report-only\] lines=0\/7 \(0\.00%\).*branches=N\/A.*functions=N\/A/);
  assert.match(summary,/web\/synthetic\.mjs \[gated\]/);
});
test('coverage gate rejects each measured regression and a lost denominator', () => {
  for (const [l,b,f] of [
    [[7,10],[2,3],[3,4]], [[8,10],[1,3],[3,4]], [[8,10],[2,3],[2,4]],
    [[8,10],[0,0],[3,4]], [[8,11],[2,3],[3,4]],
  ]) assert.throws(()=>verifyCoverage(parseCoverage(record(path,l,b,f)),baseline,[path]),/regressed/);
  verifyCoverage(parseCoverage(record(path,[9,11],[3,4],[4,5])),baseline,[path]);
});
test('coverage rejects empty, missing, duplicate, foreign, malformed or incomplete evidence and wrong Node', () => {
  for (const input of ['',record(path)+record(path),record('node_modules/foo.mjs'),
    record(path).replace('LF:10','LF:2'),record(path).replace('FNF:4\n',''),
    record(path).replace('end_of_record\n','')])
    assert.throws(()=>parseCoverage(input));
  const data = parseCoverage(record(path));
  assert.throws(()=>verifyCoverage(data,baseline,[path,'web/missing.mjs']),/every authored/);
  assert.throws(()=>verifyCoverage(data,baseline,[path],'v0'),/exact pinned Node/);
  assert.throws(()=>verifyCoverage(parseCoverage(record('web/other.mjs')),baseline,['web/other.mjs']),/module missing/);
});
test('coverage runner uses current npm test stages once and inventories authored modules only', () => {
  const pkg=JSON.parse(readFileSync('package.json','utf8'));
  assert.equal(pkg.scripts.test,'npm run validate:design && npm run validate:release && node --test tests/*.test.mjs');
  const script=readFileSync('tests/node-coverage/run.sh','utf8');
  assert.equal((script.match(/node --test /g)||[]).length,1);
  assert.match(script,/--test-coverage-include-all/);
  assert.match(script,/tests\/\*\.test\.mjs/);
  const files=authoredFiles(process.cwd());
  assert.ok(files.includes('scripts/release-version.mjs'));
  assert.ok(files.includes('web/starter.js'));
  assert.ok(!files.includes('scripts/test-lfs.mjs'));
  assert.ok(files.every(p=>/^(web|scripts|src)\//.test(p)));
});
test('CI evidence uses exact pinned action, scoped paths, fail-preserving shell and bounded retention', () => {
  const design=readFileSync('.github/workflows/design.yml','utf8');
  const assets=readFileSync('.github/workflows/assets.yml','utf8');
  for(const workflow of [design,assets]){
    assert.match(workflow,/shell: bash/);
    assert.match(workflow,/uses: actions\/upload-artifact@ea165f8d65b6e75b540449e92b4886f43607fa02/);
    assert.match(workflow,/retention-days: 7/);
    assert.match(workflow,/if: \$\{\{ !cancelled\(\) \}\}/);
    assert.match(workflow,/git rev-parse HEAD\^\{tree\}/);
    const upload=workflow.split('uses: actions/upload-artifact@')[1];
    assert.doesNotMatch(upload,/\.build\/(?:\*|$)|node_modules|\.git\/|\.env|browser-profile/);
  }
  assert.match(design,/bash tests\/node-coverage\/run.sh/);
  assert.doesNotMatch(design,/run: npm test/);
  assert.match(assets,/timeout-minutes: 20/);
  assert.match(assets,/npm run test:browser 2>&1 \| tee/);
  assert.match(assets,/test-results\/\*\*\/trace.zip/);
  assert.match(assets,/test-results\/\*\*\/\*.png/);
  const config=readFileSync('playwright.config.mjs','utf8');
  assert.match(config,/screenshot: 'only-on-failure'/);
  assert.match(config,/trace: 'retain-on-failure'/);
  assert.match(config,/outputFile: 'test-results\/junit.xml'/);
});
