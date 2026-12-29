import assert from 'node:assert/strict';
import { createServer, request } from 'node:http';
import test from 'node:test';
import { startProofServer, stopProofServer } from '../scripts/proof-server.mjs';
import { proofBrowserLaunchOptions, proofCaptureOutput } from '../scripts/proof-browser.mjs';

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
  try {
    await new Promise((resolve, reject) => {
      decoy.once('error', reject);
      decoy.listen(4173, '127.0.0.1', resolve);
    });
    t.after(() => new Promise(resolve => decoy.close(resolve)));
  } catch (error) {
    // A contributor's already-running preview is also a real occupied port.
    // Do not contact it or stop it; still prove our child uses a distinct port.
    if (error.code !== 'EADDRINUSE') throw error;
  }
  const proof = await startProofServer();
  t.after(() => stopProofServer(proof.child));
  assert.notEqual(new URL(proof.url).port, '4173');
  assert.equal((await fetch(proof.url)).status, 200);
  assert.equal((await fetch(new URL('web/crest-foam.mjs',proof.url))).status,200);
  assert.equal((await fetch(new URL('web/grounded-jump.mjs',proof.url))).status,200);
  assert.equal((await fetch(new URL('web/unapproved-module.mjs',proof.url))).status,404);
  assert.equal(decoyHits, 0);
});

test('malformed request target cannot terminate the proof server', async t => {
  const proof = await startProofServer();
  t.after(() => stopProofServer(proof.child));
  assert.equal(await rawGet(proof.url, '//'), 400);
  assert.equal(await rawGet(proof.url, '/'), 200);
  assert.equal(proof.child.exitCode, null);
});

test('capture and browser proof can share the explicit Chromium executable override', () => {
  const args = ['--enable-webgl', '--enable-unsafe-swiftshader'];
  assert.deepEqual(proofBrowserLaunchOptions({}), { args });
  assert.deepEqual(proofBrowserLaunchOptions({ CHROMIUM_BIN: '/test/chromium' }), {
    executablePath: '/test/chromium', args,
  });
});

test('capture output is an explicit new canonical screenshot path',()=>{
  assert.equal(proofCaptureOutput(['--output','docs/images/world-0.1.0.png']),'docs/images/world-0.1.0.png');
  for(const args of [[],['--output','../capture.png'],['--output','docs/images/../../capture.png'],['--output','docs/images/proof.jpg'],['--output','docs/images/_milestone.png'],['--output','docs/images/.milestone.png'],['--output','docs/images/proof.png\n']])assert.throws(()=>proofCaptureOutput(args));
});
