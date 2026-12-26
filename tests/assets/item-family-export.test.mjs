/** Explicit Blender-dependent qualification. No real catalog assets used. */
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtempSync,mkdirSync,readFileSync,writeFileSync,copyFileSync,existsSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {validateItemFamilies} from '../../scripts/validate-item-family.mjs';
const hash=b=>createHash('sha256').update(b).digest('hex');
const src='assets/blender/qualification-fixture.blend',runtime='assets/runtime/qualification-fixture-default.glb',exporter='scripts/blender/export-item-family.py',manifest='assets/manifests/qualification-fixture.json',shot='docs/images/synthetic-test.png';
const rev='f'.repeat(40),id='11111111-1111-4111-8111-111111111111',itemPath='frontend/src/pages/inventory/json/items/synthetic.json',procPath='frontend/src/pages/processes/synthetic.json';
const ref=(kind,id,path)=>({kind,id,path,url:'https://github.com/democratizedspace/dspace/blob/'+rev+'/'+path});
const catalog={revision:rev,read:p=>{if(p===itemPath)return [{id,name:'synthetic test item'}];if(p===procPath)return [{id:'synthetic-process',requireItems:[{id}]}];throw Error('Synthetic test source missing '+p)}};
const digest=(root,p)=>hash(readFileSync(join(root,p)));
function blender(args,root){return spawnSync(process.env.BLENDER_BIN||'blender',['--background','--factory-startup','--disable-autoexec','--python-exit-code','1',...args],{encoding:'utf8',timeout:60000,env:{...process.env,BLENDER_USER_CONFIG:join(root,'private-blender-config')}});}
function good(r){assert.equal(r.status,0,r.stdout+r.stderr);}
function exportAsset(root,out,expr='pass',variant='default'){return blender([join(root,src),'--python-expr',expr,'--python',join(root,exporter),'--',join(root,manifest),variant,out],root);}
function fixture(root,style='scalar'){
 for(const d of ['assets/blender','assets/runtime','assets/manifests','scripts/blender','docs/images'])mkdirSync(join(root,d),{recursive:true});
 copyFileSync(resolve(exporter),join(root,exporter));copyFileSync(resolve('docs/images/pipeline-proof.png'),join(root,shot));
 const r=blender(['--python',resolve('tests/assets/create-item-family-fixture.py'),'--',join(root,src),style],root);good(r);
 const packed=r.stdout.match(/PACKED_TEXTURE_SHA=([a-f0-9]{64})/);
 const m={schemaVersion:1,assetId:'qualification-fixture',assetVersion:'0.2.1',
 mapping:{kind:'item',canonicalId:id,dspaceRevision:rev,definition:ref('item',id,itemPath),usage:[ref('process','synthetic-process',procPath)]},
 provenance:{authorOrTool:'Synthetic test fixture',rights:'Original fixture only',textureSources:packed?[{name:'Synthetic packed image',sha256:packed[1],license:'original synthetic fixture'}]:[]},
 source:{path:src,sha256:digest(root,src),authoringBlenderVersion:'5.2.2'},
 export:{blenderVersion:'5.2.2',exporter:{path:exporter,sha256:digest(root,exporter)},runtimeCollection:'Runtime',anchorCollection:'Anchors',root:'qualification-fixture-root'},
 geometry:{units:'meter',coordinateSystem:'glTF Y-up',variants:[{id:'default',runtime:{path:runtime,sha256:'0'.repeat(64)},dimensions:[.2,.1,.12],bounds:{min:[-.1,0,-.06],max:[.1,.1,.06]},pivot:{kind:'floor-contact',anchor:'floor-contact'},anchors:[{name:'floor-contact',position:[0,0,0],purpose:'synthetic floor contact'},{name:'hinge-anchor',position:[0,0,0],purpose:'synthetic pose marker'}],proxy:{name:'Synthetic proxy excluded',body:'dynamic',shape:'box',min:[-.101,-.001,-.061],max:[.101,.101,.061]},counts:{meshes:1,materials:1,triangles:12,bytes:1}}]},
 evidence:{limitations:'Synthetic fixture only. Reused PNG solely to test byte validation, not art evidence.',screenshots:[{path:shot,sha256:digest(root,shot),caption:'Synthetic test of PNG receipt only.'}]}};
 return m;
}
function writeManifest(root,m){writeFileSync(join(root,manifest),JSON.stringify(m))}
function detail(root,m){const b=readFileSync(join(root,runtime));m.geometry.variants[0].runtime.sha256=hash(b);m.geometry.variants[0].counts.bytes=b.length;writeManifest(root,m);const n=b.readUInt32LE(12);return JSON.parse(b.toString('utf8',20,20+n));}
const hasUV=j=>j.meshes.some(m=>m.primitives.some(p=>Object.keys(p.attributes).some(k=>k.startsWith('TEXCOORD_'))));
test('actual cold scalar fixture validates and retained UV is default; negative manifest cases fail closed',async()=>{
 const root=mkdtempSync(join(tmpdir(),'world-item-fixture-'));
 try{
  const m=fixture(root);writeManifest(root,m);
  good(exportAsset(root,join(root,runtime)));const j=detail(root,m);assert.ok(hasUV(j));assert.equal(j.images?.length??0,0);
  // Actual 5.2.2 UV float instability is material/asset dependent; do not
  // demand generic retention be byte stable for arbitrary beveled assets.
  // This fixture has plain cube geometry, and cold equality is checked.
  const second=join(root,'retained-cold.glb');good(exportAsset(root,second));assert.deepEqual(readFileSync(second),readFileSync(join(root,runtime)));
  assert.deepEqual(await validateItemFamilies([m],{root,catalog}),{families:1});
  const bad=[
   [x=>x.mapping.canonicalId='22222222-2222-4222-8222-222222222222',/canonical item mapping mismatch/],
   [x=>x.mapping.usage[0].id='not-actual-process',/missing\/ambiguous usage/],
   [x=>x.mapping.definition.url='https://example.invalid/x',/source link/],
   [x=>x.mapping.dspaceRevision='0'.repeat(40),/catalog revision/],
   [x=>x.mapping.kind='implied-fixture',/null item ID/],
   [x=>x.hostInventoryState={count:1},/unknown keys/],
   [x=>x.source.sha256='0'.repeat(64),/digest mismatch/],
   [x=>x.source.path='../qualification-fixture.blend',/source identity/],
   [x=>x.geometry.variants[0].runtime.sha256='0'.repeat(64),/digest mismatch/],
   [x=>x.geometry.variants[0].proxy.max[0]=.09,/proxy does not contain/],
   [x=>x.geometry.variants[0].anchors.push({name:'not-present',position:[0,0,0],purpose:'synthetic'}),/missing exported anchor/],
   [x=>x.geometry.variants[0].dimensions[0]=.3,/dimensions mismatch/],
   [x=>x.geometry.variants[0].counts.triangles=11,/counts mismatch/],
   [x=>x.export.uvPolicy='omit-unused',/untextured opt-in exported UV/],
   [x=>x.evidence.screenshots[0].sha256='0'.repeat(64),/digest mismatch/],
   [x=>x.geometry.variants.push(structuredClone(x.geometry.variants[0])),/duplicate identities/],
  ];
  for(const [mutate,re] of bad){const x=structuredClone(m);mutate(x);await assert.rejects(validateItemFamilies([x],{root,catalog}),re);}
  await assert.rejects(validateItemFamilies([m,m],{root,catalog}),/duplicate/);
  const other=structuredClone(m);other.assetId='other-fixture';await assert.rejects(validateItemFamilies([m,other],{root,catalog}),/canonical mappings duplicate/);
  const implied=structuredClone(m);implied.mapping={kind:'implied-fixture',canonicalId:null,dspaceRevision:rev,definition:ref('process','synthetic-process',procPath),usage:[ref('process','synthetic-process',procPath)]};implied.geometry.variants[0].proxy.body='static';
  assert.equal((await validateItemFamilies([implied],{root,catalog})).families,1);
  implied.geometry.variants[0].proxy.body='dynamic';await assert.rejects(validateItemFamilies([implied],{root,catalog}),/must be static/);
  const turned=structuredClone(m.geometry.variants[0]);turned.id='turned';turned.runtime={path:'assets/runtime/qualification-fixture-turned.glb',sha256:'0'.repeat(64)};turned.sourcePose=[{anchor:'hinge-anchor',quaternionWxyz:[Math.SQRT1_2,0,0,Math.SQRT1_2]}];turned.dimensions=[.12,.10,.20];turned.bounds={min:[-.06,0,-.1],max:[.06,.1,.1]};turned.proxy.min=[-.061,-.001,-.101];turned.proxy.max=[.061,.101,.101];m.geometry.variants.push(turned);writeManifest(root,m);good(exportAsset(root,join(root,turned.runtime.path),'pass','turned'));const turnedBytes=readFileSync(join(root,turned.runtime.path));turned.runtime.sha256=hash(turnedBytes);turned.counts.bytes=turnedBytes.length;writeManifest(root,m);assert.equal((await validateItemFamilies([m],{root,catalog})).families,1);
  const badPose=structuredClone(m);badPose.geometry.variants[1].sourcePose[0].quaternionWxyz=[2,0,0,0];writeManifest(root,badPose);const rejected=join(root,'bad-pose.glb');const badResult=exportAsset(root,rejected,'pass','turned');assert.notEqual(badResult.status,0);assert.match(badResult.stdout+badResult.stderr,/Invalid or duplicate pose quaternion/);assert.ok(!existsSync(rejected));await assert.rejects(validateItemFamilies([badPose],{root,catalog}),/unit pose quaternion/);
  assert.equal(digest(root,src),m.source.sha256);
 }finally{rmSync(root,{recursive:true,force:true})}
});
test('explicit unused-UV opt-in is reproducible and rejects texture/unknown graph without output',async()=>{
 const root=mkdtempSync(join(tmpdir(),'world-item-omit-'));
 try{
  const m=fixture(root);m.export.uvPolicy='omit-unused';writeManifest(root,m);good(exportAsset(root,join(root,runtime)));const j=detail(root,m);assert.ok(!hasUV(j));assert.equal(j.images?.length??0,0);
  for(let n=0;n<2;n++){const out=join(root,'omit-cold-'+n+'.glb');good(exportAsset(root,out));assert.deepEqual(readFileSync(out),readFileSync(join(root,runtime)));}
  assert.equal((await validateItemFamilies([m],{root,catalog})).families,1);
  const out=join(root,'rejected.glb');const r=exportAsset(root,out,"import bpy; bpy.data.materials['Synthetic scalar PBR'].node_tree.nodes.new('ShaderNodeUVMap')");assert.notEqual(r.status,0,r.stdout+r.stderr);assert.match(r.stdout+r.stderr,/UV omission unsafe/);assert.ok(!existsSync(out));
  // A valid scalar mesh slot is overridden at object scope by an unsafe
  // graph whose unused UV node would not create a texture in the GLB.
  const override="import bpy; o=bpy.data.objects['Synthetic box']; m=bpy.data.materials.new('Object-linked unsafe'); m.use_nodes=True; m.node_tree.nodes.new('ShaderNodeUVMap'); o.material_slots[0].link='OBJECT'; o.material_slots[0].material=m; assert o.data.materials[0].name=='Synthetic scalar PBR'";
  const objectResult=exportAsset(root,out,override);assert.notEqual(objectResult.status,0);assert.match(objectResult.stdout+objectResult.stderr,/UV omission unsafe: Object-linked unsafe/);assert.ok(!existsSync(out));
  assert.equal(digest(root,src),m.source.sha256);
 }finally{rmSync(root,{recursive:true,force:true})}
});
test('actual packed textured fixture retains image and UV; declared-texture omission and provenance mismatches rejected',async()=>{
 const root=mkdtempSync(join(tmpdir(),'world-item-texture-'));
 try{
  const m=fixture(root,'packed');assert.equal(m.provenance.textureSources.length,1);writeManifest(root,m);good(exportAsset(root,join(root,runtime)));const j=detail(root,m);assert.ok(hasUV(j));assert.equal(j.images.length,1);assert.equal(j.textures.length,1);assert.ok(j.materials[0].pbrMetallicRoughness.baseColorTexture);assert.equal((await validateItemFamilies([m],{root,catalog})).families,1);
  const second=join(root,'textured-cold.glb');good(exportAsset(root,second));assert.deepEqual(readFileSync(second),readFileSync(join(root,runtime)));
  m.export.uvPolicy='omit-unused';writeManifest(root,m);let out=join(root,'rejected.glb');let r=exportAsset(root,out);assert.notEqual(r.status,0);assert.match(r.stdout+r.stderr,/Declared textures require UV retention/);assert.ok(!existsSync(out));
  m.provenance.textureSources=[];writeManifest(root,m);r=exportAsset(root,out);assert.notEqual(r.status,0);assert.match(r.stdout+r.stderr,/UV omission unsafe/);assert.ok(!existsSync(out));
  delete m.export.uvPolicy;writeManifest(root,m);r=exportAsset(root,out);assert.notEqual(r.status,0);assert.match(r.stdout+r.stderr,/Packed texture provenance mismatch/);assert.ok(!existsSync(out));
  assert.equal(digest(root,src),m.source.sha256);
 }finally{rmSync(root,{recursive:true,force:true})}
});
