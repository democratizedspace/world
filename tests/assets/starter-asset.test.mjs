import {existsSync,mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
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
test('front facade header aligns with both upright centerlines and outer footprint',()=>{
  const header=bounds('Open facade header'), west=bounds('West structural upright -2.45'), east=bounds('East cutaway upright -2.45');
  near(header.getCenter(new THREE.Vector3()).z,west.getCenter(new THREE.Vector3()).z);
  near(header.getCenter(new THREE.Vector3()).z,east.getCenter(new THREE.Vector3()).z);
  near(header.min.x,west.min.x);near(header.max.x,east.max.x);
  near(header.min.z,west.min.z);near(header.max.z,west.max.z);
  assert.ok(header.min.y<west.max.y&&header.min.y<east.max.y,'header overlaps both supports');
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


// The 5.2.2 workaround is deliberately local to the scalar-PBR starter.
// Generic exported texture coordinates remain available for actual textured art.
function glbDocument(file){
  const binary=readFileSync(file);
  assert.equal(binary.subarray(0,4).toString('ascii'),'glTF');
  assert.equal(binary.readUInt32LE(8),binary.length);
  assert.equal(binary.readUInt32LE(16),0x4e4f534a);
  return JSON.parse(binary.subarray(20,20+binary.readUInt32LE(12)).toString('utf8'));
}
const usesUV=doc=>doc.meshes.some(mesh=>mesh.primitives.some(
  primitive=>Object.keys(primitive.attributes).some(name=>name.startsWith('TEXCOORD_'))));
test('only the untextured starter omits UVs; normal fixture export retains them',()=>{
  const starter=glbDocument('.build/floating_homestead.glb');
  assert.equal(manifest.blenderVersion,'5.2.2');
  assert.equal(manifest.sourceAuthoringBlenderVersion,'5.2.2');
  assert.equal(manifest.exportTexcoords,false);
  assert.equal(usesUV(starter),false);
  assert.equal(starter.images?.length??0,0);
  assert.equal(starter.textures?.length??0,0);
  assert.equal(usesUV(glbDocument('.build/pipeline-fixture.glb')),true);
});
function exportMutation(source,expression,script,output,config) {
  return spawnSync(process.env.BLENDER_BIN||'blender',[
    '--background','--factory-startup','--disable-autoexec','--python-exit-code','1',
    resolve(source),'--python-expr',expression,'--python',resolve(script),'--',output,
  ], {encoding:'utf8',timeout:60000,env:{...process.env,BLENDER_USER_CONFIG:config}});
}
const textureMutation=name=>[
  'import bpy',
  `m=bpy.data.materials[${JSON.stringify(name)}]`,
  "n=m.node_tree.nodes.new('ShaderNodeTexImage')",
  "n.image=bpy.data.images.new('Synthetic fixture image',width=1,height=1)",
  "n.image.pixels[:]=[0.2,0.4,0.6,1.0]",
  'n.image.pack()',
  "m.node_tree.links.new(n.outputs['Color'],m.node_tree.nodes.get('Principled BSDF').inputs['Base Color'])",
].join('; ');
test('starter texture, UV node and object-linked material override fail closed without output; source is unchanged',()=>{
  const scratch=mkdtempSync(join(tmpdir(),'world-starter-uv-'));
  const source=resolve(process.env.WORLD_STARTER_BLEND||manifest.source);
  const digest=()=>createHash('sha256').update(readFileSync(source)).digest('hex');
  assert.equal(digest(),manifest.sourceSha256);
  try{
    const objectOverride=[
      'import bpy',
      "obj=bpy.data.objects['Back wall east pier']",
      'm=obj.material_slots[0].material.copy()',
      "m.name='Object-linked UV override'",
      "m.node_tree.nodes.new('ShaderNodeUVMap')",
      "obj.material_slots[0].link='OBJECT'",
      'obj.material_slots[0].material=m',
      "assert obj.data.materials[0].name=='Warm ceramic composite'",
      "assert obj.evaluated_get(bpy.context.evaluated_depsgraph_get()).material_slots[0].material.name=='Object-linked UV override'",
    ].join('; ');
    const mutations=[
      [textureMutation('Warm ceramic composite'),/UV omission unsafe: Warm ceramic composite/],
      ["import bpy; bpy.data.materials['Warm ceramic composite'].node_tree.nodes.new('ShaderNodeUVMap')",/UV omission unsafe: Warm ceramic composite/],
      [objectOverride,/UV omission unsafe: Object-linked UV override/],
    ];
    mutations.forEach(([expression,expectedError],index)=>{
      const output=join(scratch,`rejected-${index}.glb`);
      const result=exportMutation(source,expression,'scripts/blender/export-starter.py',output,join(scratch,`config-${index}`));
      assert.notEqual(result.status,0,result.stdout+result.stderr);
      assert.match(result.stdout+result.stderr,expectedError);
      assert.equal(existsSync(output),false,'Rejected export must not leave a runtime file');
    });
    assert.equal(digest(),manifest.sourceSha256);
  }finally{rmSync(scratch,{recursive:true,force:true});}
});
test('generic texture export keeps image, texture and UV attributes',()=>{
  const scratch=mkdtempSync(join(tmpdir(),'world-textured-fixture-'));
  try{
    const output=join(scratch,'textured-fixture.glb');
    const result=exportMutation('.build/pipeline-fixture.blend',textureMutation('Deck'),
      'scripts/blender/export-glb.py',output,join(scratch,'config'));
    assert.equal(result.status,0,result.stdout+result.stderr);
    const doc=glbDocument(output);
    assert.equal(usesUV(doc),true);
    assert.equal(doc.images.length,1);
    assert.equal(doc.textures.length,1);
    const deck=doc.materials.find(material=>material.name==='Deck');
    assert.ok(deck.pbrMetallicRoughness.baseColorTexture);
  }finally{rmSync(scratch,{recursive:true,force:true});}
});

test('independent cold starter export reproduces exact approved bytes',()=>{
  const scratch=mkdtempSync(join(tmpdir(),'world-starter-export-repeat-'));
  try{
    const source=resolve(process.env.WORLD_STARTER_BLEND||manifest.source);
    const output=join(scratch,'repeat.glb');
    const result=exportMutation(source,'pass','scripts/blender/export-starter.py',
      output,join(scratch,'config'));
    assert.equal(result.status,0,result.stdout+result.stderr);
    assert.deepEqual(readFileSync(output),bytes);
    assert.equal(createHash('sha256').update(readFileSync(source)).digest('hex'),manifest.sourceSha256);
  }finally{rmSync(scratch,{recursive:true,force:true});}
});
