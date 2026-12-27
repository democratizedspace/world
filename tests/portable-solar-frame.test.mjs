import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';

test('deployed portable solar panel keeps original collector angle and connected-frame visual parts',()=>{
 const manifest=JSON.parse(readFileSync('assets/manifests/portable-solar-panel.json','utf8'));
 assert.equal(manifest.mapping.canonicalId,'02b32152-a7b2-458e-9643-7b754c722165');
 const variant=manifest.geometry.variants.find(v=>v.id==='deployed');
 const bytes=readFileSync(variant.runtime.path);
 const json=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)));
 const byName=new Map(json.nodes.map(n=>[n.name,n]));
 for(const name of ['Foldable leaf backing','Foldable leaf backing.001','left photovoltaic cell array','right photovoltaic cell array','Solar laminate','Solar laminate.001']){
   const quat=byName.get(name).rotation;
   assert.ok(Math.abs(2*Math.atan2(quat[0],quat[3])*180/Math.PI-58)<1e-4,name);
   assert.ok(Math.abs(quat[1])<1e-6&&Math.abs(quat[2])<1e-6,name);
 }
 const frameNames=['Front transverse base rail','Rear transverse base rail','Rear transverse tie','Rear lateral diagonal brace'];
 for(const side of ['Left','Right'])for(const part of ['longitudinal base rail','inclined panel chord','rear diagonal compression brace','lower pivot bracket','upper pivot bracket','rear base bracket','front rubber deck shoe','rear rubber deck shoe'])frameNames.push(side+' '+part);
 for(const name of frameNames)assert.ok(Number.isInteger(byName.get(name)?.mesh),name);
 assert.ok(!byName.has('Rear folding support'));
 assert.equal(variant.bounds.min[1],0);
 assert.equal(variant.proxy.min[1],0);
 for(let axis=0;axis<3;axis++){
  assert.ok(variant.proxy.min[axis]<=variant.bounds.min[axis]);
  assert.ok(variant.proxy.max[axis]>=variant.bounds.max[axis]);
 }
});
