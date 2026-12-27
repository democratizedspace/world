import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fork} from 'node:child_process';
import {once} from 'node:events';
import test from 'node:test';
const icons=[['world-favicon-16.png','image/png','16x16',16],['world-favicon-32.png','image/png','32x32',32],['world-favicon.svg','image/svg+xml','any',null]];
const prefix='/assets/branding/';
test('World owns exact distinct SVG and native raster favicon files',()=>{
 for(const [file,type,sizes,px] of icons){const raw=readFileSync('assets/branding/'+file);assert.ok(raw.length>100);if(px){assert.equal(raw.subarray(0,8).toString('hex'),'89504e470d0a1a0a');assert.equal(raw.readUInt32BE(16),px);assert.equal(raw.readUInt32BE(20),px);assert.equal(raw[25],6,'RGBA favicon must preserve transparent canvas');}else{const svg=raw.toString();assert.match(svg,/<title id="title">DSPACE World<\/title>/);assert.match(svg,/floating deck above blue ocean waves/);assert.doesNotMatch(svg,/<rect\b/,'framed badge must not return');assert.match(svg,/translate\(32 32\) scale\(1\.1\) translate\(-32 -32\)/);assert.doesNotMatch(svg,/<script\b|\son\w+=|<foreignObject\b|(?:href|src)\s*=/i);}}
});
test('every current World route advertises and serves the three exact favicon variants',async(t)=>{
 const child=fork('scripts/serve-proof.mjs',['--ephemeral'],{silent:true});t.after(()=>child.kill());
 const [msg]=await once(child,'message',{signal:AbortSignal.timeout(8000)});assert.equal(msg.type,'proof-listening');const origin='http://127.0.0.1:'+msg.port;
 for(const route of ['/','/starter','/starter/','/items','/items/','/homestead','/homestead/','/explore','/explore/','/about','/about/']){const response=await fetch(origin+route);assert.equal(response.status,200);const html=await response.text();const declared=[...html.matchAll(/<link rel="icon" type="([^"]+)" sizes="([^"]+)" href="([^"]+)">/g)].map(([,type,size,href])=>[type,size,href]);assert.deepEqual(declared,icons.map(([file,type,size])=>[type,size,prefix+file]));assert.doesNotMatch(html,/dspace-favicon/);}
 for(const [file,type] of icons){const response=await fetch(origin+prefix+file);assert.equal(response.status,200);assert.equal(response.headers.get('content-type'),type);assert.deepEqual(Buffer.from(await response.arrayBuffer()),readFileSync('assets/branding/'+file));}
 assert.equal((await fetch(origin+prefix+'unknown.svg')).status,404);
});
