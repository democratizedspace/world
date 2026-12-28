import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Box3, Vector3, Raycaster, DoubleSide} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {connectedLayout} from '../web/explore-layout.mjs';
import {radius} from '../web/explore-motion.mjs';
const manifest=JSON.parse(readFileSync('assets/manifests/homestead-layout.json','utf8'));
const starter=JSON.parse(readFileSync(manifest.starter.manifest,'utf8'));
async function load(path){const b=readFileSync(path);return new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');}
const bounds=o=>new Box3().setFromObject(o,true);
// Require a finite volume seated joint (not a coincident face or a point).
const seats=(a,b,min=.006)=>{const v=a.clone().intersect(b).getSize(new Vector3());return v.x>=min&&v.y>=min&&v.z>=min;};
function insideMesh(o,p){
 const side=o.material.side;o.material.side=DoubleSide;
 try{
  const hits=new Raycaster(p,new Vector3(.433,.711,.553).normalize()).intersectObject(o,false);
  const distances=[];
  for(const hit of hits)if(hit.distance>1e-6&&distances.every(d=>Math.abs(d-hit.distance)>1e-6))distances.push(hit.distance);
  return distances.length%2===1;
 }finally{o.material.side=side;}
}
function seatedMeshes(a,b){
 const aa=bounds(a),bb=bounds(b);if(!seats(aa,bb))return false;
 const center=aa.intersect(bb).getCenter(new Vector3());
 return insideMesh(a,center)&&insideMesh(b,center);
}
function assertMounts(root){
 root.updateMatrixWorld(true);const meshes=[];root.traverse(o=>{if(o.isMesh)meshes.push(o)});
 const find=stem=>meshes.filter(o=>o.name.startsWith(stem));
 const cabinet=find('maintenance_utility_cabinet').sort((a,b)=>a.position.x-b.position.x);
 const uprights=find('maintenance_cabinet_support_upright_');
 const rails=find('maintenance_cabinet_support_rail_');
 const gussets=find('maintenance_cabinet_support_gusset_');
 assert.equal(cabinet.length,3);assert.equal(uprights.length,4,'four physically anchored uprights required');
 assert.equal(rails.length,2);assert.equal(gussets.length,6);
 const northBeam=find('maintenance_north_beam_');
 const deck=find('maintenance_floor_board_');
 assert.equal(northBeam.length,1);assert.equal(deck.length,25);
 for(const upright of uprights){
  const a=bounds(upright);assert.ok(deck.some(d=>seatedMeshes(upright,d)),upright.name+' not seated in finished deck');
  assert.ok(northBeam.some(d=>seatedMeshes(upright,d)),upright.name+' not seated in structural header');
  assert.ok(a.max.z < -2.34 && a.min.z > -2.54,'upright must stay behind counter, clear of runtime infill');
 }
 for(const rail of rails)for(const upright of uprights)
  assert.ok(seatedMeshes(rail,upright),rail.name+' disconnected from '+upright.name);
 for(const [i,c] of cabinet.entries()){
  assert.ok(rails.every(r=>seatedMeshes(c,r)),c.name+' detached from mounting rail');
  const brackets=gussets.filter(g=>g.name.includes('gusset_'+i+'_'));
  assert.equal(brackets.length,2);
  for(const g of brackets){assert.ok(seatedMeshes(g,c),g.name+' missing cabinet base');assert.ok(rails.some(r=>seatedMeshes(g,r)),g.name+' detached from mounting rail');}
 }
}
test('three original maintenance cabinets have a real deck/header load path through two rails and six gussets',async()=>{
 const gltf=await load('assets/runtime/homestead-maintenance.glb');
 const root=gltf.scene.getObjectByName('maintenance_root');
 assertMounts(root);
 const support=root.children.filter(o=>o.name.startsWith('maintenance_cabinet_support_'));
 assert.equal(support.length,12);
 const triangles=o=>(o.geometry.index?.count??o.geometry.attributes.position.count)/3;
 assert.equal(support.reduce((sum,o)=>sum+triangles(o),0),248,'support geometry must fit the existing absolute viewport triangle budget');
 const original=root.children.filter(o=>o.isMesh&&!support.includes(o));
 assert.equal(original.length,66);assert.equal(original.reduce((sum,o)=>sum+triangles(o),0),7240);
 for(const o of support)o.removeFromParent();
 assert.throws(()=>assertMounts(root),/four physically anchored uprights required/);
});
test('support meshes contribute actual authoring-scale collision bounds and do not intrude into the central passage',async()=>{
 const starterGltf=await load(manifest.starter.runtime),loaded=new Map();
 for(const m of manifest.modules){const g=await load(m.runtime);g.scene.position.fromArray(m.origin);loaded.set(m.id,g);}
 const l=await connectedLayout(manifest,starter,starterGltf,loaded,radius);
 const support=l.blockers.filter(b=>b.id.startsWith('maintenance_cabinet_support_'));
 assert.equal(support.length,12);
 const room=l.rooms.find(r=>r.id==='maintenance'),[x,,z]=room.origin;
 for(const b of support){
  assert.ok(b.minX>=x-2.8-.001 && b.maxX<=x+2.8+.001 && b.maxZ<=z-1.9+.001);
  assert.ok(b.topY>b.minY);
 }
 assert.ok(l.connections.some(c=>c.a==='common'&&c.b==='maintenance'));
});
