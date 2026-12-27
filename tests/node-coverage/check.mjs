import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const metrics = { lines: ['LH', 'LF'], branches: ['BRH', 'BRF'], functions: ['FNH', 'FNF'] };
// The LFS standalone test driver is test harness code, not a production module.
const excluded = new Set(['scripts/test-lfs.mjs']);
const sourcePattern = /^(?:web|scripts|src)\/(?:[\w.-]+\/)*[\w.-]+\.(?:m?js)$/;

export function parseCoverage(lcov) {
  const records = new Map();
  let file, totals;
  for (const line of lcov.split(/\r?\n/)) {
    if (line.startsWith('SF:')) {
      assert.equal(file, undefined, 'Unterminated LCOV record');
      file = line.slice(3);
      assert.match(file, sourcePattern, 'Unexpected LCOV source');
      assert.ok(!excluded.has(file), 'Unexpected test harness in LCOV: ' + file);
      assert.ok(!records.has(file), 'Duplicate LCOV source: ' + file);
      totals = {};
    } else if (/^(?:LH|LF|BRH|BRF|FNH|FNF):/.test(line)) {
      assert.ok(file, 'LCOV count outside record');
      const [key, raw] = line.split(':');
      assert.match(raw, /^\d+$/, 'Invalid LCOV count');
      const count = Number(raw);
      assert.ok(Number.isSafeInteger(count) && !Object.hasOwn(totals, key), 'Invalid/duplicate LCOV count');
      totals[key] = count;
    } else if (line === 'end_of_record') {
      assert.ok(file, 'LCOV end outside record');
      const measured = {};
      for (const [metric, [h, t]] of Object.entries(metrics)) {
        assert.ok(Object.hasOwn(totals, h) && Object.hasOwn(totals, t) && totals[h] <= totals[t],
          'Missing/invalid LCOV metric: ' + file + ' ' + metric);
        measured[metric] = [totals[h], totals[t]];
      }
      records.set(file, measured);
      file = undefined;
    }
  }
  assert.equal(file, undefined, 'Unterminated LCOV record');
  assert.ok(records.size, 'Empty coverage report');
  return records;
}

export function authoredFiles(root) {
  const files = [];
  function walk(dir) {
    for (const entry of readdirSync(resolve(root, dir), { withFileTypes: true })) {
      const path = dir + '/' + entry.name;
      if (entry.isDirectory()) walk(path);
      else if (entry.isFile() && sourcePattern.test(path) && !excluded.has(path)) files.push(path);
    }
  }
  for (const dir of ['web', 'scripts', 'src']) {
    try { walk(dir); } catch (error) {
      if (dir !== 'src' || error.code !== 'ENOENT') throw error;
    }
  }
  return files.sort();
}

export function verifyCoverage(records, baseline, files, nodeVersion = process.version) {
  assert.equal(baseline.schemaVersion, 1, 'Unknown coverage baseline schema');
  assert.equal(nodeVersion, baseline.nodeVersion, 'Coverage requires exact pinned Node version');
  assert.deepEqual([...records.keys()].sort(), [...files].sort(),
    'Coverage must report every authored JS module and no external/generated/test modules');
  assert.ok(Object.keys(baseline.modules).length, 'Empty coverage baseline');
  for (const [file, minimum] of Object.entries(baseline.modules)) {
    const current = records.get(file);
    assert.ok(current, 'Baseline module missing: ' + file);
    for (const metric of Object.keys(metrics)) {
      const [hits, total] = current[metric];
      const pair = minimum[metric];
      assert.ok(Array.isArray(pair) && pair.length === 2 && pair.every(Number.isSafeInteger),
        'Invalid baseline metric: ' + file + ' ' + metric);
      const [baseHits, baseTotal] = pair;
      assert.ok(baseTotal > 0 && baseHits > 0 && baseHits <= baseTotal,
        'Invalid baseline metric: ' + file + ' ' + metric);
      assert.ok(total > 0 && BigInt(hits) * BigInt(baseTotal) >= BigInt(baseHits) * BigInt(total),
        'Measured coverage regressed: ' + file + ' ' + metric + ' ' + hits + '/' + total +
        ' < ' + baseHits + '/' + baseTotal);
    }
  }
}

export function formatCoverage(records, baseline) {
  const ratio = ([h, t]) => t ? h + '/' + t + ' (' + (100 * h / t).toFixed(2) + '%)' : 'N/A (no V8 denominator)';
  return [...records].sort(([a], [b]) => a.localeCompare(b)).map(([file, measured]) =>
    file + ' [' + (Object.hasOwn(baseline.modules, file) ? 'gated' : 'report-only') + '] ' +
    Object.entries(measured).map(([metric, pair]) => metric + '=' + ratio(pair)).join(' ')).join('\n');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const baseline = JSON.parse(readFileSync(new URL('baseline.json', import.meta.url), 'utf8'));
  const records = parseCoverage(readFileSync(process.argv[2], 'utf8'));
  console.log('Node V8 coverage; per-file only. Browser execution and Blender Python are not measured.');
  console.log(formatCoverage(records, baseline));
  verifyCoverage(records, baseline, authoredFiles(process.cwd()));
  console.log('WORLD_NODE_COVERAGE_BASELINE=PASS');
}
