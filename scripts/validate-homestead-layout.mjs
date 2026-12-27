import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {Box3,Vector3} from 'three';

export const layoutPath='assets/manifests/homestead-layout.json';
const near=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<.0001;
const vector=(a,b)=>Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((x,i)=>near(x,b[i]));
const plus=(a,b)=>a.map((v,i)=>v+b[i]);
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const readJson=path=>JSON.parse(readFileSync(path,'utf8'));
const expectedIds=['bedroom','common','garage','garden','maintenance','dock'];
const anchorKey=(module,anchor)=>module.id+':'+anchor.id;

export function validateTopology(m){
  assert.equal(m.schemaVersion,1);assert.equal(m.unit,'meter');assert.equal(m.coordinateSystem,'glTF Y-up');
  assert.equal(m.floorY,.125);
  const modules=[m.starter,...m.modules];
  assert.deepEqual(modules.map(x=>x.id),expectedIds);
  assert.deepEqual(m.starter.origin,[0,0,0]);
  const byPort=new Map();
  for(const module of modules){
    assert.deepEqual(module.deckSize,[7.32,6.12]);
    assert.ok(module.origin.length===3&&module.origin.every(Number.isFinite)&&near(module.origin[1],0));
    assert.ok(module.anchors.length>0);
    for(const a of module.anchors){
      assert.ok(a.position.length===3&&a.position.every(Number.isFinite)&&near(a.position[1],m.floorY));
      assert.ok(a.normal.length===3&&a.normal[1]===0&&Math.abs(a.normal[0])+Math.abs(a.normal[2])===1);
      const axis=a.normal[0]!==0?0:2, tangent=axis===0?2:0, half=axis===0?module.deckSize[0]/2:module.deckSize[1]/2;
      assert.ok(near(a.position[axis],a.normal[axis]*half),'Port must be located on declared deck edge');
      assert.ok(near(a.clearWidth,1.48)&&Math.abs(a.position[tangent])+a.clearWidth/2<module.deckSize[tangent===0?0:1]/2,'Port clear width must fit deck');
      const key=anchorKey(module,a);assert.ok(!byPort.has(key),'Duplicate port');byPort.set(key,{module,anchor:a});
    }
  }
  for(let i=0;i<modules.length;i++)for(let j=i+1;j<modules.length;j++){
    const a=modules[i],b=modules[j];
    assert.ok(Math.abs(a.origin[0]-b.origin[0])>=(a.deckSize[0]+b.deckSize[0])/2-.0001||
      Math.abs(a.origin[2]-b.origin[2])>=(a.deckSize[1]+b.deckSize[1])/2-.0001,'Overlapping nominal decks');
  }
  assert.equal(m.connections.length,5);
  const used=new Set(),neighbors=new Map(modules.map(x=>[x.id,new Set()]));
  for(const edge of m.connections){
    assert.equal(edge.length,2);const [ka,kb]=edge;
    const a=byPort.get(ka),b=byPort.get(kb);
    assert.ok(a&&b&&a.module!==b.module&&!used.has(ka)&&!used.has(kb),'Missing, reused or self-connected port');
    assert.ok(vector(plus(a.module.origin,a.anchor.position),plus(b.module.origin,b.anchor.position)),'Connector centers do not match');
    assert.ok(vector(a.anchor.normal,b.anchor.normal.map(v=>-v)),'Port normals must oppose');
    assert.ok(near(a.anchor.clearWidth,b.anchor.clearWidth));
    used.add(ka);used.add(kb);neighbors.get(a.module.id).add(b.module.id);neighbors.get(b.module.id).add(a.module.id);
  }
  assert.equal(used.size,byPort.size,'Unconnected declared port');
  const seen=new Set(['bedroom']),queue=['bedroom'];
  while(queue.length){for(const id of neighbors.get(queue.shift()))if(!seen.has(id)){seen.add(id);queue.push(id);}}
  assert.equal(seen.size,modules.length,'Disconnected room');
  assert.ok(near(m.ocean.waterY,-.88)&&m.ocean.maxVisualAmplitude>0&&m.ocean.maxVisualAmplitude<=.22&&m.ocean.waterY+m.ocean.maxVisualAmplitude<=-.66+.0001);
  assert.ok(m.ocean.nearSpan===100&&m.ocean.horizonSpan===1800,'Ocean inspection dimensions drifted');
  return modules;
}

export async function validateGeometry(m){
  validateTopology(m);
  const starter=readJson('assets/manifests/floating-homestead.json');
  assert.equal(m.starter.runtime,starter.runtime);assert.equal(m.starter.manifest,'assets/manifests/floating-homestead.json');
  assert.equal(sha(readFileSync(starter.runtime)),starter.glbSha256);
  assert.ok(vector(m.starter.deckSize,starter.deckSize));
  assert.ok(near(m.starter.anchors[0].position[0],starter.anchors.doorApproach[0]));
  assert.ok(near(m.starter.anchors[0].clearWidth,starter.doorClearWidth));
  for(const module of m.modules){
    assert.equal(module.runtime,'assets/runtime/homestead-'+module.id+'.glb');
    assert.equal(module.root,module.id+'_root');assert.equal(module.kind,'authored-scenery');
    const bytes=readFileSync(module.runtime);assert.equal(sha(bytes),module.sha256);
    const gltf=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
    const root=gltf.scene.getObjectByName(module.root);assert.ok(root&&vector(root.position.toArray(),[0,0,0]),'Expected local root');
    assert.equal(gltf.scene.children.length,1);
    const doc=gltf.parser.json;
    assert.equal(doc.images?.length??0,0);assert.equal(doc.textures?.length??0,0);
    assert.equal(gltf.cameras.length,0);
    let meshes=0,triangles=0,boards=0;
    root.traverse(o=>{
      if(!o.isMesh)return;
      meshes++;triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;
      assert.ok(!o.geometry.getAttribute('uv'),'Scalar-only runtime should not contain UV');
      assert.ok(o.material.isMeshStandardMaterial);
      if(o.name.startsWith(module.id+'_floor_board_')){boards++;assert.ok(near(new Box3().setFromObject(o,true).max.y,m.floorY));}
    });
    assert.equal(meshes,module.meshCount);assert.equal(triangles,module.triangleCount);assert.equal(boards,25);
    assert.ok(meshes>0&&triangles>0);
    const deck=root.getObjectByName(module.id+'_perimeter_deck');assert.ok(deck);
    const size=new Box3().setFromObject(deck,true).getSize(new Vector3());
    assert.ok(vector([size.x,size.z],module.deckSize),'Authored deck does not match nominal dimensions');
    for(const anchor of module.anchors){
      assert.equal(anchor.node,module.id+'_port_'+anchor.id);
      const marker=root.getObjectByName(anchor.node);assert.ok(marker&&!marker.isMesh&&marker.parent===root);
      assert.ok(vector(marker.position.toArray(),anchor.position),'Actual GLB port coordinate does not match manifest');
      const landing=root.getObjectByName(module.id+'_landing_'+anchor.id);assert.ok(landing);
      const b=new Box3().setFromObject(landing,true);
      assert.ok(near(b.max.y,m.floorY),'Landing must match floor surface');
      const axis=anchor.normal[0]===0?'z':'x',tangent=axis==='x'?'z':'x',center=anchor.position[axis==='x'?0:2];
      assert.ok(near(b.max[tangent]-b.min[tangent],anchor.clearWidth),'Landing width mismatch');
      assert.ok(b.min[axis]-.0001<=center&&b.max[axis]+.0001>=center,'Landing fails to reach deck edge');
    }
  }
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const m=readJson(layoutPath);await validateGeometry(m);
  console.log('WORLD_LAYOUT_GEOMETRY=PASS '+m.modules.length+' new modules, '+m.connections.length+' matching connections');
}
