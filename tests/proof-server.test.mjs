import assert from 'node:assert/strict';
import { createServer, request } from 'node:http';
import test from 'node:test';
import { startProofServer, stopProofServer } from '../scripts/proof-server.mjs';

function rawGet(url, path) {
  const { hostname, port } = new URL(url);
  return new Promise((resolve, reject) => {
    const req = request({ hostname, port, path, method: 'GET' }, res => {
      res.resume();
      res.on('end', () => resolve(res.statusCode));
    });
    req.on('error', reject);
    req.end();
  });
}

test('capture startup waits for its own child rather than a preview on port 4173', async t => {
  let decoyHits = 0;
  const decoy = createServer((req, res) => {
    decoyHits++;
    res.end('<div id="status" data-state="ready">unrelated preview</div>');
  });
  await new Promise((resolve, reject) => {
    decoy.once('error', reject);
    decoy.listen(4173, '127.0.0.1', resolve);
  });
  t.after(() => new Promise(resolve => decoy.close(resolve)));
  const proof = await startProofServer();
  t.after(() => stopProofServer(proof.child));
  assert.notEqual(new URL(proof.url).port, '4173');
  assert.equal((await fetch(proof.url)).status, 200);
  assert.equal(decoyHits, 0);
});

test('malformed request target cannot terminate the proof server', async t => {
  const proof = await startProofServer();
  t.after(() => stopProofServer(proof.child));
  assert.equal(await rawGet(proof.url, '//'), 400);
  assert.equal(await rawGet(proof.url, '/'), 200);
  assert.equal(proof.child.exitCode, null);
});
