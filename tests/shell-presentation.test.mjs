import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {readFileSync} from 'node:fs';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {createPlayerShell,createGodMarker} from '../web/explore-shell.mjs';
import {createShellPresentation,cloneTechnicalPresentation,cutawayRays,isAuthoredWall,normalizeShellMode,occludesInterior,protectedInteriorPoints,readShellMode,segmentHitsPanel,writeShellMode,shellModeKey,labelShellMode,reportShellPresentation,shellModeStorage} from '../web/shell-presentation.mjs';
const room=(id='bedroom',offset=0)=>({id,origin:[0,0,offset],interior:{minX:-2,maxX:2,minZ:offset-2,maxZ:offset+2},anchors:[]});
const layout=(rooms=[room()])=>({rooms,connections:[],doors:[]});
function look(position,target=[0,1,0],orthographic=false){
 const camera=orthographic?new T.OrthographicCamera(-5,5,5,-5):new T.PerspectiveCamera(45,1,.1,100);
 camera.position.fromArray(position);camera.lookAt(...target);camera.updateMatrixWorld(true);return camera;
}
function setup(rooms=[room()],geometry=new Map()){
 const {shell}=createPlayerShell(layout(rooms),{includeDoors:false});
 const controller=createShellPresentation({shell,geometry,rooms,floorY:.125});return {shell,controller};
}
test('cutaway near wall rotates with actual perspective camera while the far wall remains',()=>{
 const {controller}=setup();
 const south=controller.update({mode:'cutaway',camera:look([0,2,7])});
 assert.ok(south.hidden.includes('bedroom:south-0'));assert.ok(south.visible.includes('bedroom:north-0'));
 const north=controller.update({mode:'cutaway',camera:look([0,2,-7])});
 assert.ok(north.hidden.includes('bedroom:north-0'));assert.ok(north.visible.includes('bedroom:south-0'));
 assert.notDeepEqual(south.hidden,north.hidden);
 const repeat=controller.update({mode:'cutaway',camera:look([0,2,-7])});assert.deepEqual(repeat,north);
});
test('orthographic top-down ceiling obstructs interior, vertical walls stay; full shell restores all',()=>{
 const {controller}=setup();
 const top=look([0,10,.0001],[0,1,0],true);
 const r=controller.update({mode:'cutaway',camera:top});
 assert.deepEqual(r.hidden,['bedroom:ceiling']);assert.equal(r.generatedVisible,4);
 const full=controller.update({mode:'full',camera:top});
 assert.equal(full.generatedVisible,5);assert.deepEqual(full.hidden,[]);
 const restored=controller.update({mode:'cutaway',camera:top});assert.deepEqual(restored.hidden,r.hidden);
});
test('otherwise far wall is cut away if it hides another actual room interior',()=>{
 const rooms=[room('common',4.5),room('maintenance',0)];
 const {controller}=setup(rooms);
 const r=controller.update({mode:'cutaway',camera:look([0,2,11],[0,1,2])});
 assert.ok(r.hidden.includes('common:north-0'),'nearer room back wall obscures farther room');
 assert.ok(r.visible.includes('maintenance:north-0'),'furthest non-obstructing back wall retained');
});
test('authored infill fades only in God transition; structural and reveal visibility unchanged, all walls restore first person',()=>{
 const material=new T.MeshStandardMaterial({color:0xeeeeee});
 const bedroom=new T.Group(),dock=new T.Group();dock.visible=false;
 const wall=new T.Mesh(new T.BoxGeometry(2,2,.15),material);wall.name='Back wall lower left';wall.position.set(0,1.2,1.9);
 const desk=new T.Mesh(new T.BoxGeometry(.4,.4,.4),material);desk.name='Desk_top';desk.position.set(0,1,0);
 const exterior=new T.Mesh(new T.BoxGeometry(1,1,1),material);exterior.name='buoyant_base_visual';exterior.visible=false;
 bedroom.add(wall,desk,exterior);
 const {controller}=setup([room()],new Map([['bedroom',bedroom],['dock',dock]]));
 const camera=look([0,2,7]);
 const mid=controller.update({mode:'cutaway',camera,blend:.5});
 assert.equal(wall.visible,true);assert.notEqual(wall.material,material);assert.equal(wall.material.opacity,.5);
 assert.equal(material.opacity,1);assert.equal(desk.material,material);assert.equal(exterior.visible,false);assert.equal(dock.visible,false);
 const end=controller.update({mode:'cutaway',camera,blend:1});
 assert.ok(end.hidden.includes('bedroom:Back wall lower left'));assert.equal(end.authoredHidden,1);assert.equal(wall.visible,false);assert.equal(controller.isPhysicalVisible(wall),true);assert.equal(controller.isPhysicalVisible(desk),true);assert.equal(controller.isPhysicalVisible(exterior),false);assert.equal(controller.isPhysicalVisible(dock),false);
 const fp=controller.update({mode:'cutaway',camera,blend:0});
 assert.equal(fp.mode,'full');assert.equal(wall.visible,true);assert.equal(wall.material,material);
 assert.equal(exterior.visible,false);assert.equal(dock.visible,false);assert.equal(desk.visible,true);
 controller.dispose();
});
test('only explicit architectural infill pieces qualify, never lamps, doors, posts or furnishings',()=>{
 assert.equal(isAuthoredWall('bedroom','West bed privacy panel'),true);
 assert.equal(isAuthoredWall('bedroom','Wall wash strip.001'),false);
 assert.equal(isAuthoredWall('bedroom','West wall upper beam'),false);
 assert.equal(isAuthoredWall('common','common_west_sill_1'),true);
 for(const stem of ['maintenance_cabinet_support_upright_0','maintenance_cabinet_support_rail_lower','maintenance_cabinet_support_gusset_0_0','maintenance_utility_cabinet_0'])assert.equal(isAuthoredWall('maintenance',stem),false);
 for(const n of ['common_west_post_0_0','common_sofa_base','common_west_open_door_header','dock_west_sill_0','garage_parked_open_door_panel'])assert.equal(isAuthoredWall(n.startsWith('dock')?'dock':'common',n),false);
});
test('ray/plane edge hysteresis and behind-camera segments remain bounded',()=>{
 const box={min:[0,0,1],max:[2,2,1]};
 assert.equal(segmentHitsPanel([1,1,2],[1,1,0],box),true);
 assert.equal(segmentHitsPanel([1,1,0],[1,1,-1],box),false);
 assert.equal(segmentHitsPanel([.015,1,2],[.015,1,0],box,.032),false);
 const rays=[{origin:[.015,1,2],target:[.015,1,0]}];assert.equal(occludesInterior(box,rays,false),false);assert.equal(occludesInterior(box,rays,true),true);
 assert.equal(cutawayRays([[0,0,2]],{position:[0,0,0],direction:[0,0,-1]}).length,0);
 assert.equal(protectedInteriorPoints([room(),room('dock',6)],.125).length,27);
});
test('preference defaults cutaway, persists only normalized choice, tolerates storage denial',()=>{
 const values=new Map(),storage={getItem:key=>values.get(key),setItem:(key,v)=>values.set(key,v)};
 assert.equal(readShellMode(storage),'cutaway');writeShellMode(storage,'full');assert.equal(values.get(shellModeKey),'full');assert.equal(readShellMode(storage),'full');
 writeShellMode(storage,'unexpected');assert.equal(readShellMode(storage),'cutaway');assert.equal(normalizeShellMode(null),'cutaway');
 const denied={getItem(){throw Error()},setItem(){throw Error()}};assert.equal(readShellMode(denied),'cutaway');assert.doesNotThrow(()=>writeShellMode(denied,'full'));
});

test('mode label and status change only presentation state',()=>{
 const attrs=new Map(),button={setAttribute:(k,v)=>attrs.set(k,v)};labelShellMode(button,'full');assert.equal(attrs.get('aria-pressed'),'true');assert.equal(button.textContent,'Shell: Full');
 labelShellMode(button,'cutaway');assert.equal(attrs.get('aria-pressed'),'false');assert.equal(button.textContent,'Shell: Cutaway');
 const status={dataset:{}},report={mode:'cutaway',total:5,generatedTotal:4,generatedVisible:2,authoredHidden:1,visible:['west'],hidden:['east']};
 reportShellPresentation(status,'cutaway',report);assert.equal(status.dataset.shellGeneratedVisible,'2');assert.equal(status.dataset.shellHidden,'["east"]');reportShellPresentation(status,'cutaway',report);
 assert.ok(shellModeStorage()==null);
});

test('opaque DoubleSide canonical shell draws both visible sides once and only transition clones fade',()=>{
 const {shell,shellMaterial}=createPlayerShell(layout(),{includeDoors:false});
 assert.equal(shellMaterial.side,T.DoubleSide);assert.equal(shellMaterial.transparent,false);
 assert.equal(shellMaterial.opacity,1);assert.equal(shellMaterial.depthWrite,true);
 const controller=createShellPresentation({shell,geometry:new Map(),rooms:[room()],floorY:.125});
 const plane=shell.getObjectByName('south-0'),camera=look([0,2,7]);
 controller.update({mode:'cutaway',camera,blend:.5});
 assert.notEqual(plane.material,shellMaterial);assert.equal(plane.material.side,T.DoubleSide);
 assert.equal(plane.material.transparent,true);assert.equal(plane.material.depthWrite,false);
 assert.equal(plane.material.opacity,.5);assert.equal(shellMaterial.opacity,1);
 controller.update({mode:'full',camera});assert.equal(plane.material,shellMaterial);assert.equal(plane.visible,true);
 controller.dispose();
});
test('technical clone removes exact zero-area indices only; tiny real triangles and unsupported formats are unchanged',()=>{
 const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute([0,0,0,1,0,0,2,0,0,0,1,0,1e-7,0,0,0,1e-7,0],3));geometry.setIndex([0,1,2,0,1,3,0,4,5]);
 const material=new T.MeshBasicMaterial(),root=new T.Group(),expected=[0,1,3,0,4,5];
 const add=(name,g)=>{const m=new T.Mesh(g,material);m.name=name;root.add(m);return m;};
 const input=add('indexed',geometry);const grouped=geometry.clone();grouped.addGroup(0,9,0);add('grouped',grouped);
 const morph=geometry.clone();morph.morphAttributes.position=[geometry.attributes.position.clone()];add('morph',morph);
 const range=geometry.clone();range.setDrawRange(0,3);add('range',range);const start=geometry.clone();start.setDrawRange(3,Infinity);add('start',start);
 const unindexed=geometry.toNonIndexed();add('unindexed',unindexed);const malformed=geometry.clone();malformed.setIndex([0,1,2,0]);add('malformed',malformed);
 const invalid=geometry.clone();invalid.setAttribute('position',new T.Float32BufferAttribute([0,0,1,1],2));add('invalid',invalid);
 const missing=geometry.clone();missing.deleteAttribute('position');add('missing',missing);
 const cloned=cloneTechnicalPresentation(root);assert.equal(cloned.removed,1);
 const output=cloned.root.getObjectByName('indexed');assert.notEqual(output,input);assert.notEqual(output.geometry,geometry);
 assert.deepEqual([...output.geometry.index.array],expected);assert.deepEqual([...geometry.index.array],[0,1,2,0,1,3,0,4,5]);
 assert.deepEqual(output.geometry.attributes.position.array,geometry.attributes.position.array);assert.equal(output.material,material);
 for(const n of ['grouped','morph','range','start','unindexed','malformed','invalid','missing'])assert.equal(cloned.root.getObjectByName(n).geometry,root.getObjectByName(n).geometry);
});
test('actual starter technical clone drops precisely 128 zero-area soil triangles and preserves authored mesh data',async()=>{
 const bytes=readFileSync('assets/runtime/floating_homestead.glb');const gltf=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
 const original=gltf.scene,cloned=cloneTechnicalPresentation(original);assert.equal(cloned.removed,128);
 const changed=[];original.traverse(mesh=>{if(!mesh.isMesh)return;const copy=cloned.root.getObjectByName(mesh.name);assert.notEqual(copy,mesh);assert.equal(copy.material,mesh.material);if(mesh.geometry===copy.geometry)return;
  changed.push(mesh.name);const g=mesh.geometry,p=g.attributes.position,index=g.index,expected=[];let removed=0;
  for(let i=0;i<index.count;i+=3){const a=new T.Vector3().fromBufferAttribute(p,index.getX(i)),b=new T.Vector3().fromBufferAttribute(p,index.getX(i+1)),c=new T.Vector3().fromBufferAttribute(p,index.getX(i+2));if(b.sub(a).cross(c.sub(a)).lengthSq()===0)removed++;else expected.push(index.getX(i),index.getX(i+1),index.getX(i+2));}
  assert.equal(removed,64);assert.equal(index.count,1140);assert.deepEqual([...copy.geometry.index.array],expected);assert.equal(copy.geometry.index.count,948);
  for(const key of Object.keys(g.attributes))assert.deepEqual(copy.geometry.attributes[key].array,g.attributes[key].array);
 });assert.deepEqual(changed.sort(),['Desk_planter_soil','Floor_planter_soil']);
});

test('physical occlusion retains actual cutaway-hidden generated panels but not hidden ancestors',()=>{
 const {shell,controller}=setup(),panel=shell.getObjectByName('south-0'),camera=look([0,2,7]);
 controller.update({mode:'cutaway',camera});assert.equal(panel.visible,false);assert.equal(controller.isPhysicalVisible(panel),true);
 panel.parent.visible=false;assert.equal(controller.isPhysicalVisible(panel),false);panel.parent.visible=true;
 controller.update({mode:'full',camera});assert.equal(controller.isPhysicalVisible(panel),true);controller.dispose();
});
test('God sphere and radial halo share real player position, remain bounded and have no physical depth or scene-light contribution',()=>{
 const marker=createGodMarker(),[core,halo]=marker.root.children;assert.equal(marker.root.visible,false);assert.equal(marker.root.userData.nonPhysical,true);
 assert.ok(core.isMesh&&halo.isSprite);assert.equal(core.geometry.parameters.radius,.22);assert.ok(core.geometry.index.count/3<=192);
 for(const o of [core,halo]){assert.equal(o.material.depthTest,false);assert.equal(o.material.depthWrite,false);assert.equal(o.castShadow,false);assert.equal(o.material.toneMapped,false);}
 const image=halo.material.map.image;assert.equal(image.width,32);assert.equal(image.height,32);assert.equal(image.data[3],0);assert.ok(image.data[(16*32+16)*4+3]>100);
 const player={x:1.5,y:.22,z:-3,yaw:1,pitch:.3};marker.update(player,true);assert.equal(marker.root.visible,true);assert.deepEqual(marker.root.position.toArray(),[1.5,.54,-3]);assert.deepEqual(player,{x:1.5,y:.22,z:-3,yaw:1,pitch:.3});
 marker.update({...player,x:-4},false);assert.equal(marker.root.visible,false);assert.equal(marker.root.position.x,-4);marker.dispose();
});
