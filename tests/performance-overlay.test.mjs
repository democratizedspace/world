import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fork} from 'node:child_process';
import {once} from 'node:events';
import test from 'node:test';
test('FPS monitor is exact local MIT stats.js dependency with bundled notices',async t=>{
 const pkg=JSON.parse(readFileSync('package.json','utf8')),lock=JSON.parse(readFileSync('package-lock.json','utf8'));
 assert.equal(pkg.dependencies['stats.js'],'0.17.0');const pin=lock.packages['node_modules/stats.js'];
 assert.equal(pin.version,'0.17.0');assert.equal(pin.license,'MIT');
 assert.equal(pin.resolved,'https://registry.npmjs.org/stats.js/-/stats.js-0.17.0.tgz');
 assert.equal(pin.integrity,'sha512-hNKz8phvYLPEcRkeG1rsGmV5ChMjKDAWU7/OJJdDErPBNChQXxCo3WZurGpnWc6gZhAzEPFad1aVgyOANH1sMw==');
 assert.deepEqual(readFileSync('docs/licenses/stats.js.txt'),readFileSync('node_modules/stats.js/LICENSE'));
 const child=fork('scripts/serve-proof.mjs',['--ephemeral'],{silent:true});t.after(()=>child.kill());const [msg]=await once(child,'message',{signal:AbortSignal.timeout(8000)});const origin='http://127.0.0.1:'+msg.port;
 for(const [route,path,mime] of [['/node_modules/stats.js/src/Stats.js','node_modules/stats.js/src/Stats.js','text/javascript'],['/licenses/stats.js.txt','docs/licenses/stats.js.txt','text/plain']]){
  const response=await fetch(origin+route);assert.equal(response.status,200);assert.equal(response.headers.get('content-type'),mime);assert.deepEqual(Buffer.from(await response.arrayBuffer()),readFileSync(path));
 }
 assert.equal((await fetch(origin+'/node_modules/stats.js/package.json')).status,404);
});
