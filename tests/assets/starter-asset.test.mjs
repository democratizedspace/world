import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
const manifest=JSON.parse(readFileSync('assets/manifests/floating-homestead.json'));
const bytes=readFileSync('.build/floating_homestead.glb');
const gltf=await new Promise((resolve,reject)=>new GLTFLoader().parse(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'',resolve,reject));
const entries=await Promise.all(gltf.parser.json.nodes.map(async(node,index)=>[node.name,await gltf.parser.getDependency('node',index)]));
const models=new Map(entries);
const bounds=name=>new THREE.Box3().setFromObject(models.get(name));
const near=(a,b)=>assert.ok(Math.abs(a-b)<.0001,String(a)+' != '+b);
const vector=(a,b)=>a.forEach((n,i)=>near(n,b[i]));
test('exact approved GLB, mesh/PBR counts and triangle count',()=>{
  assert.equal(createHash('sha256').update(bytes).digest('hex'),manifest.glbSha256);
  assert.deepEqual(bytes,readFileSync(manifest.runtime),'Tracked runtime GLB must match cold export byte-for-byte');
  assert.equal(entries.length,manifest.meshCount);
  assert.equal(gltf.parser.json.materials.length,manifest.materialCount);
  let triangles=0;
  for(const [name,o] of entries){assert.ok(o.isMesh,name);assert.ok(o.material.isMeshStandardMaterial,name);
    assert.ok(Number.isFinite(o.material.metalness)&&o.material.metalness>=0&&o.material.metalness<=1,name);
    assert.ok(Number.isFinite(o.material.roughness)&&o.material.roughness>=0&&o.material.roughness<=1,name);
    triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;}
  assert.equal(triangles,manifest.triangleCount);
  assert.equal(gltf.cameras.length,0);
  assert.ok(!entries.some(([n])=>n.includes('Ocean studio stage')));
});
test('actual deck, floor and door clearance match meters',()=>{
  const deck=bounds('Perimeter deck').getSize(new THREE.Vector3());
  vector([deck.x,deck.z],manifest.deckSize);
  const boards=entries.filter(([n])=>n.startsWith('Floor board'));
  assert.equal(boards.length,24);for(const [n] of boards)near(bounds(n).max.y,manifest.floorY);
  near(bounds('Door jamb 2.50').min.x-bounds('Door jamb 0.92').max.x,manifest.doorClearWidth);
});
test('conservative furniture proxies contain every matching authored part and leave approach anchors clear',()=>{
  const proxies=manifest.proxies.map(p=>{
    const matching=entries.filter(([n])=>p.prefixes.some(x=>n.startsWith(x)));
    assert.ok(matching.length>5,p.id);
    const box=new THREE.Box3();for(const [n] of matching)box.union(bounds(n));
    for(const [n] of matching)assert.ok(box.containsBox(bounds(n)),n);
    return box;
  });
  assert.equal(Object.keys(manifest.anchors).length,7);
  for(const key of ['spawn','bedApproach','deskApproach','doorApproach']){
    const [x,y,z]=manifest.anchors[key];near(y,manifest.floorY);
    assert.ok(Math.abs(x)<3.2&&Math.abs(z)<2.5,key);
    for(const box of proxies)assert.ok(x<box.min.x||x>box.max.x||z<box.min.z||z>box.max.z,key);
  }
});
test('desk placement readiness has real support and empty conservative volume',()=>{
  const [x,y,z]=manifest.anchors.deskPlacement,desk=bounds('Desk top');
  near(y,desk.max.y);
  const clearance=new THREE.Box3(new THREE.Vector3(x-.15,y+.0005,z-.15),new THREE.Vector3(x+.15,y+.3375,z+.15));
  assert.ok(clearance.min.x>=desk.min.x&&clearance.max.x<=desk.max.x&&clearance.min.z>=desk.min.z&&clearance.max.z<=desk.max.z);
  for(const [name] of entries)assert.ok(!bounds(name).intersectsBox(clearance),name);
});
