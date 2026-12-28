import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Scene,Group,Mesh,PlaneGeometry,BoxGeometry,MeshStandardMaterial,DoubleSide,Matrix4,InstancedMesh,PerspectiveCamera,Box3,Vector3,Raycaster,BufferGeometry,Float32BufferAttribute} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {overlappingSurfaces,assertNoDepthConflicts,depthTolerance,projectionDepthTolerance,minimumPlaneGap,minimumArea,extractVisibleSurfaces} from '../web/depth-audit.mjs';
import {depthRange,inspectionNear,drySceneBox} from '../web/depth-camera.mjs';
import {actualOceanDeform} from '../web/depth-diagnostics.mjs';
import {createVisualOcean} from '../web/visual-ocean.mjs';
import {createPlayerShell,syncDoorVisuals,exteriorMeshesFor,setPlayRevealVisibility} from '../web/explore-shell.mjs';
import {doorPose} from '../web/door-motion.mjs';
import {connectedLayout} from '../web/explore-layout.mjs';
import {radius} from '../web/explore-motion.mjs';
import {itemVariants} from '../web/item-catalog.mjs';
import {alignSmartPlugOutlet} from '../web/smart-plug-fit.mjs';

const mat=()=>new MeshStandardMaterial({color:0x123456,side:DoubleSide});
function plane(name,x,y,z,w=1,h=1){const p=new Mesh(new PlaneGeometry(w,h),mat());p.name=name;p.position.set(x,y,z);return p;}
function box(name,x=0,y=0,z=0,w=1,h=1,d=1){const p=new Mesh(new BoxGeometry(w,h,d),mat());p.name=name;p.position.set(x,y,z);return p;}
function scene(...nodes){const s=new Scene();s.add(...nodes);return s;}
test('depth audit fails duplicate and near planes including identical materials, names and world coordinates',()=>{
 const a=plane('authored jamb',2,1,3),b=plane('generated shell',2.25,1,3);
 const root=scene(a,b),r=overlappingSurfaces(root);
 assert.equal(r.results.length,1);assert.ok(Math.abs(r.results[0].area-.75)<1e-9);
 assert.throws(()=>assertNoDepthConflicts('door fixture',r),/Z-FIGHT AUDIT FAILED.*door fixture[\s\S]*authored jamb.*generated shell[\s\S]*m².*world \[/);
 b.position.z+=minimumPlaneGap*.8;assert.equal(overlappingSurfaces(root).results.length,1);
 b.position.z+=minimumPlaneGap;assert.equal(overlappingSurfaces(root).results.length,0);
 b.position.z=3;b.position.x=3;assert.equal(overlappingSurfaces(root).results.length,0,'edge contact has zero area');
 b.position.x=3.01;assert.equal(overlappingSurfaces(root).results.length,0,'separate coplanar geometry');
 b.position.x=2; b.visible=false;assert.equal(overlappingSurfaces(root).results.length,0,'hidden object excluded');
 b.visible=true;let parent=new Group();parent.visible=false;root.remove(b);parent.add(b);root.add(parent);assert.equal(overlappingSurfaces(root).meshCount,1,'ancestor visibility');
});
test('partly near, rotated, non-indexed and instanced geometry is checked; opposing open planes fail',()=>{
 const a=plane('A',0,0,0,4,1),b=plane('B',0,0,.0004,4,1);
 b.rotation.y=.001;
 assert.equal(overlappingSurfaces(scene(a,b)).results.length,1,'shallow overlap on part of large triangle is not lost');
 b.rotation.y=Math.PI/2;assert.equal(overlappingSurfaces(scene(a,b)).results.length,0,'ordinary perpendicular joint is not z-fighting');
 b.rotation.y=Math.PI;b.position.z=0;assert.equal(overlappingSurfaces(scene(a,b)).results.length,1,'opposite open surfaces are not hidden solid contacts');
 const group=new Group();group.position.set(3,1,2);group.rotation.z=.31;group.scale.set(2,1.4,1);
 const child=plane('transformed',0,0,0);child.geometry=child.geometry.toNonIndexed();group.add(child);
 const two=new InstancedMesh(new PlaneGeometry(1,1),mat(),2);two.name='instances';two.setMatrixAt(0,new Matrix4());two.setMatrixAt(1,new Matrix4().makeTranslation(0,0,.0001));group.add(two);
 const r=overlappingSurfaces(scene(group));assert.equal(r.results.length,3);
 assert.ok(r.results.every(x=>Math.abs(x.point[2]-2)<.0002));
 const doubled=new BufferGeometry();doubled.setAttribute('position',new Float32BufferAttribute([0,0,0,1,0,0,0,1,0,0,0,0,1,0,0,0,1,0],3));
 assert.equal(overlappingSurfaces(scene(new Mesh(doubled,mat()))).results.length,1,'self overlap');
});
test('closed solid opposing contacts and genuinely enclosed faces are separate geometric proof classes',()=>{
 const a=box('bottom',0,0,0),b=box('top',0,1,0);let r=overlappingSurfaces(scene(a,b));
 assert.equal(r.results.length,0);assert.equal(r.contacts.length,1);
 a.material.alphaTest=.5;assert.equal(overlappingSurfaces(scene(a,b)).contacts.length,0,'alpha-tested solid cannot certify opaque opposing contact');
 a.material.alphaTest=0;
 const cover=box('opaque enclosure',0,0,0,4,4,4);
 const p=plane('inside1',0,0,0),q=plane('inside2',0,0,0);
 r=overlappingSurfaces(scene(cover,p,q));assert.equal(r.results.length,0);assert.equal(r.hidden.length,1);assert.match(r.hidden[0].occluder,/opaque enclosure/);
 // Move the pair past the solid boundary: no blanket name exemption.
 p.position.x=2;q.position.x=2;r=overlappingSurfaces(scene(cover,p,q));assert.ok(r.results.length>=1);
 p.position.x=0;q.position.x=0;cover.material.transparent=true;cover.material.opacity=.6;
 assert.ok(overlappingSurfaces(scene(cover,p,q)).results.length>=1,'translucency cannot establish opaque cover');
 const open=plane('opposing',0,0,0);open.rotation.y=Math.PI;
 assert.equal(overlappingSurfaces(scene(plane('other',0,0,0),open)).contacts.length,0);
 assert.throws(()=>overlappingSurfaces(scene(p,q),{planeTolerance:.00001}),/threshold/);
 assert.throws(()=>overlappingSurfaces(scene(p,q),{minArea:minimumArea*10}),/threshold/);
});
test('perspective and orthographic depth precision, world bounds and safe inspection near plane',()=>{
 assert.equal(depthTolerance({near:.001,far:100,orthographic:true}),minimumPlaneGap);
 assert.ok(depthTolerance({near:.05,far:2200,distance:32})>.0024);
 assert.ok(depthTolerance({near:.1,far:2200,distance:75})>depthTolerance({near:1.5,far:2200,distance:75}));
 assert.throws(()=>depthTolerance({near:0,far:100}),/depth precision/);
 const model=box('model'),s=scene(model),b=drySceneBox(s);
 const camera=new PerspectiveCamera(45,1,.1,2200);camera.position.set(0,15,75);camera.lookAt(0,0,0);
 assert.ok(depthRange(camera,b).nearest>70);assert.ok(Math.abs(projectionDepthTolerance(camera,75)-depthTolerance({near:.1,far:2200,distance:75}))<1e-9);assert.equal(inspectionNear(camera,b,-.88,true),1.5);
 assert.equal(inspectionNear(camera,b,-.88,false),.1);
 camera.position.set(0,0,0);camera.lookAt(0,0,-1);assert.equal(inspectionNear(camera,b,-.88,true),.1);
 const ocean=plane('ocean-surface',0,-100,0);s.add(ocean);assert.deepEqual(drySceneBox(s).min.toArray(),[-.5,-.5,-.5]);assert.throws(()=>actualOceanDeform(ocean,new Vector3()),/Missing actual ocean clearance envelope/);
});
const load=async path=>new GLTFLoader().parseAsync(Uint8Array.from(readFileSync(path)).buffer,'');
const layoutManifest=JSON.parse(readFileSync('assets/manifests/homestead-layout.json'));
const starterManifest=JSON.parse(readFileSync(layoutManifest.starter.manifest));
function pass(label,root,tolerance=minimumPlaneGap,deform=undefined){
 const r=assertNoDepthConflicts(label,overlappingSurfaces(root,{planeTolerance:tolerance,deform}));
 console.log('WORLD_DEPTH_AUDIT=PASS',label,r.meshCount+' meshes',r.triangleCount+' triangles',r.contacts.length+' closed contacts',r.hidden.length+' strictly covered',tolerance+' m');
 return r;
}
test('actual authored six-module assembly, play infill and every visibility mode have no exposed depth conflict',async()=>{
 const s=new Scene(),starter=await load(layoutManifest.starter.runtime),loaded=new Map();
 starter.scene.name='bedroom';s.add(starter.scene);
 for(const mod of layoutManifest.modules){const v=await load(mod.runtime);v.scene.name=mod.id;v.scene.position.fromArray(mod.origin);s.add(v.scene);loaded.set(mod.id,v);}
 const layout=await connectedLayout(layoutManifest,starterManifest,starter,loaded,radius);
 const modelRoots=[starter.scene,...Array.from(loaded.values(),g=>g.scene)];
 const tolerance=depthTolerance({near:.05,far:2200,distance:32});
 const inspection=pass('all six authored modules',s,tolerance);assert.equal(inspection.meshCount,622);assert.ok(inspection.hidden.length>=1);
 const shell=createPlayerShell(layout);s.add(shell.shell,...[...shell.doorGroups.values()].map(g=>g.root));
 for(const progress of [0,.5,1]){for(const d of layout.doors)d.progress=progress;syncDoorVisuals(shell.doorGroups,layout.doors);const r=pass('actual moving door progress '+progress,s,tolerance);assert.ok(r.meshCount>inspection.meshCount);for(const d of layout.doors){const p=doorPose(d),leaf=shell.doorGroups.get(d.id).leaf,b=new Box3().setFromObject(leaf),size=b.getSize(new Vector3()),center=b.getCenter(new Vector3());assert.ok(center.distanceTo(new Vector3(p.x,p.y,p.z))<1e-6);assert.ok(Math.abs(size.y-p.height)<1e-6);assert.ok(Math.abs(size.x-(d.normal[0]?p.depth:p.width))<1e-6);assert.ok(Math.abs(size.z-(d.normal[0]?p.width:p.depth))<1e-6);if(progress===1){
  const pocket=leaf.parent.getObjectByName('pocket-panel-1'),leading=leaf.position.x-d.width/2,pocketStart=pocket.position.x-pocket.geometry.parameters.width/2;
  assert.ok(pocketStart-leading>.10&&pocketStart-leading<.15,'physical leading leaf edge remains beyond pocket');
  assert.ok(Math.abs(d.width/2-leading-.038)<1e-8,'open leaf leaves only a 44mm nose in the authored aperture');
  const selected=leading+.015,target=new Vector3(d.position[0]+d.tangent[0]*selected,1.6,d.position[2]+d.tangent[1]*selected);
  for(const side of [-1,1]){
   const origin=new Vector3(d.position[0]+d.normal[0]*side,1.6,d.position[2]+d.normal[1]*side);
   const hit=new Raycaster(origin,target.clone().sub(origin).normalize()).intersectObjects(s.children,true)[0];
   assert.equal(hit?.object,leaf,d.id+' open solid leaf visibly raycast from '+side);
  }
 }}}
 const sea=createVisualOcean(layoutManifest,{roots:modelRoots});s.add(...sea.objects);
 for(const o of sea.objects)o.visible=true;
 pass('revealed first-person, actual calm ocean',s,tolerance,actualOceanDeform);
 shell.shell.visible=false;sea.material.uniforms.time.value=1.4;sea.material.uniforms.visualAmplitude.value=layoutManifest.ocean.maxVisualAmplitude;
 pass('revealed God View, actual sampled animated ocean',s,tolerance,actualOceanDeform);
 // Real deterministic positive control: the previously unattenuated shared
 // grid at 3.77s exposes a near-coplanar triangle against the garage underside.
 // The regression uses the actual geometry and the unchanged 0.25mm floor.
 const failingPhase=3.77;
 // Historical 0.8.0 sine field, fixed as an independent regression fixture.
 function legacyHeight(x,z,time){
  const a=Math.sin(x*.119+z*.083+time*.27),b=Math.sin(x*(-.076)+z*.102+time*(-.19)),c=Math.sin(x*.156+z*(-.091)+time*.21);
  const px=x+.84*a+.31*b,pz=z+.72*b+.25*c;
  const h=(.93+.07*Math.sin(.17*x-.11*z+.25*time+.63*b))*(.4*Math.sin(.89*px+.56*pz-1.42*time+.72)+.25*Math.sin(.23*px-1.17*pz+1.03*time+2.17)+.21*Math.sin(-1.41*px+.79*pz-1.86*time+4.31)+.14*Math.sin(2.31*px+1.53*pz-2.35*time+1.37));
  const {maxVisualAmplitude,nearSpan}=layoutManifest.ocean,t=Math.min(1,Math.max(0,(Math.hypot(x,z)-nearSpan*.32)/(nearSpan*.38)));
  return maxVisualAmplitude*(1-t*t*(3-2*t))*h;
 }
 const legacyOcean=overlappingSurfaces(s,{planeTolerance:minimumPlaneGap,deform:(mesh,v)=>{
  if(mesh.name==='ocean-surface')v.y+=legacyHeight(v.x,v.z,failingPhase);
  return v;
 }});
 const reproduced=legacyOcean.results.find(r=>r.a.includes('ocean-surface')&&r.b.includes('garage_visual_base'));
 assert.ok(reproduced&&reproduced.area>.05,'actual legacy ocean/garage underside overlap must reproduce');
 console.log('WORLD_WATER_LEGACY_OVERLAP=REPRODUCED',failingPhase,reproduced.area,reproduced.point);
 for(const phase of [.37,failingPhase,6.3]){
  sea.material.uniforms.time.value=phase;
  pass('revealed adaptive ocean phase '+phase,s,phase===failingPhase?minimumPlaneGap:tolerance,actualOceanDeform);
 }
 // Compact adaptive surface is a distinct tessellation; verify actual full
 // assembled scene at the known failure phase and an independent phase.
 const compactSea=createVisualOcean(layoutManifest,{roots:modelRoots,compact:true});
 for(const o of sea.objects)o.visible=false;
 s.add(...compactSea.objects);compactSea.material.uniforms.visualAmplitude.value=layoutManifest.ocean.maxVisualAmplitude;
 for(const phase of [failingPhase,5.12]){compactSea.material.uniforms.time.value=phase;pass('revealed compact ocean phase '+phase,s,tolerance,actualOceanDeform);}
 for(const o of compactSea.objects){s.remove(o);o.geometry.dispose();o.material.dispose();}

 for(const o of sea.objects)o.visible=false;
 const geometry=new Map(modelRoots.map(root=>[root.name,root]));const exteriors=exteriorMeshesFor(geometry);assert.equal(exteriors.length,10);setPlayRevealVisibility(geometry,exteriors,false);
 const concealed=pass('concealed all-interior God View',s,tolerance);assert.ok(concealed.meshCount>188);assert.ok(!geometry.get('dock').visible);assert.ok(exteriors.every(o=>!o.visible));
 // Known positive reproduces original 0.10m corridor box aligned with
 // authored jamb at x2.45/2.55. Both actual transformed assets are used.
 shell.shell.visible=true;const old=new Mesh(new BoxGeometry(.1,2.85,1.0),mat());old.name='regression-original-jamb-overlap';old.position.set(2.5,1.55,-2.80);s.add(old);
 assert.throws(()=>assertNoDepthConflicts('original room overlap',overlappingSurfaces(s,{planeTolerance:tolerance})),/regression-original-jamb-overlap/);
});
test('all current item variants including actual mounted outlet composition have no exposed depth conflict',async()=>{
 assert.equal(itemVariants.length,9);
 for(const item of itemVariants){
  const g=await load(item.runtime),s=scene(g.scene);g.scene.name=item.key;
  if(item.key==='smart-plug-mounted'){const context=await load('assets/runtime/wall-outlet-default.glb');context.scene.name='outlet-context';alignSmartPlugOutlet(g.scene,context.scene);s.add(context.scene);}
  const r=pass(item.key,s,depthTolerance({near:.001,far:100,orthographic:true}));
  const manifest=JSON.parse(readFileSync(item.manifest)),variant=manifest.geometry.variants.find(x=>x.id===item.id);
  assert.equal(r.meshCount,variant.counts.meshes+(item.key==='smart-plug-mounted'?11:0));assert.ok(r.triangleCount>100);
 }
});
