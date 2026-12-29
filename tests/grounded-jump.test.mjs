import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {connectedLayout,roomAt} from '../web/explore-layout.mjs';
import {createPlayerShell} from '../web/explore-shell.mjs';
import {clearAt,radius,step,speed,sprintMultiplier} from '../web/explore-motion.mjs';
import {advancePlayer,bodyHeight,ceilingAt,createGroundedPlayer,gravity,jumpLayout,jumpSpeed} from '../web/grounded-jump.mjs';
const h=JSON.parse(readFileSync('assets/manifests/homestead-layout.json')),m=JSON.parse(readFileSync('assets/manifests/floating-homestead.json'));
async function load(path){const b=readFileSync(path);return new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'')}
const starter=await load(m.runtime),loaded=new Map();for(const mod of h.modules){const g=await load(mod.runtime);g.scene.position.fromArray(mod.origin);g.scene.updateMatrixWorld(true);loaded.set(mod.id,g)}
const layout=await connectedLayout(h,m,starter,loaded,radius),{shell}=createPlayerShell(layout);
const roots=[starter.scene,...[...loaded.values()].map(g=>g.scene)],physical=jumpLayout(layout,roots,shell,h.ocean,m.anchors.spawn);
const neutral={right:0,forward:0},east={right:1,forward:0};const near=(a,b,t=1e-8)=>assert.ok(Math.abs(a-b)<t,`${a} != ${b}`);
const start=()=>createGroundedPlayer(m.anchors.spawn);
function jumpTrace(start,input,world=physical,dt=1/120,repeatAirborne=false){let p=start,trace=[];for(let i=0;i<360;i++){
 p=advancePlayer(p,{...input,jump:i===0||(repeatAirborne&&!p.grounded)},dt,world);trace.push(p);if(i>0&&p.grounded)return trace;
 }throw Error('Flight did not land/recover')}
function reveal(open){return {...physical,doors:physical.doors.map(d=>d.exterior?{...d,progress:open?1:0,target:open?1:0}:d)}}
test('authored overheads, generated ceiling planes and actual rail tops derive from real module geometry',()=>{
 assert.ok(physical.overheads.length>=50);assert.equal(physical.rails.length,9);assert.ok(physical.rails.every(b=>b.id.startsWith('dock_')&&b.topY>.85&&b.topY<.94));
 near(ceilingAt(0,1.25,physical),3-bodyHeight-.002);near(ceilingAt(1.71,-2.45,physical),physical.rooms[0].doorFrames['rear-door'].headY-bodyHeight-.002);
 assert.equal(ceilingAt(17,-6.12,physical),Infinity);near(physical.recoveryY,h.ocean.waterY+h.ocean.maxVisualAmplitude);
 assert.throws(()=>jumpLayout({...layout,rooms:[]},roots,shell,h.ocean,m.anchors.spawn),/Invalid authored jump geometry/);
 assert.throws(()=>jumpLayout(layout,[],{updateMatrixWorld(){},traverse(){}},h.ocean,m.anchors.spawn),/Invalid authored jump geometry/);
 assert.throws(()=>jumpLayout({...layout,blockers:layout.blockers.filter(b=>!b.id.startsWith('dock_'))},roots,shell,h.ocean,m.anchors.spawn),/Missing authored dock guard rails/);
});
test('ballistic standing jump has measured gravity, one impulse, exact floor landing and no extra airborne impulse',()=>{
 const p=start(),trace=jumpTrace(p,neutral,physical,1/120,true),top=Math.max(...trace.map(q=>q.y));
 near(top-p.y,jumpSpeed*jumpSpeed/(2*gravity),.0001);assert.ok(trace.some(q=>q.verticalVelocity<0));assert.ok(trace.every(q=>q.jumpCount===1));
 const land=trace.at(-1);assert.equal(land.grounded,true);near(land.y,p.y);near(land.verticalVelocity,0);assert.deepEqual(land.checkpoint,p.checkpoint);near(land.x,p.x);near(land.z,p.z);
 const zero=advancePlayer(p,{...neutral,jump:true},0,physical);assert.equal(zero.grounded,false);near(zero.y,p.y);near(zero.verticalVelocity,jumpSpeed);
 const slow=jumpTrace(p,neutral,physical,.1),apex=Math.max(...slow.map(q=>q.y));assert.ok(apex-p.y>.86);near(slow.at(-1).y,p.y);
 assert.equal(advancePlayer(p,neutral,.1,physical),p);assert.equal(advancePlayer(p,east,0,physical),p);assert.throws(()=>advancePlayer(p,{right:NaN,forward:0},.05,physical),/Invalid jump sample/);assert.throws(()=>advancePlayer(p,neutral,.05,physical,NaN),/Invalid jump sample/);
 near(advancePlayer(p,east,100,physical).x,step(p,east,.1,physical).x);
});
test('existing grounded movement and sprint remain byte-exact in XYZ and speed, including the actual raised sill',()=>{
 const p=start();for(const input of [east,{...east,sprint:true},{right:1,forward:1},{right:0,forward:1,sprint:true}]){
  const before=step(p,input,.1,physical,Math.PI/4),after=advancePlayer(p,input,.1,physical,Math.PI/4);assert.deepEqual([after.x,after.y,after.z,after.yaw,after.pitch],[before.x,before.y,before.z,before.yaw,before.pitch]);assert.deepEqual(after.checkpoint,[after.x,after.y,after.z]);
 }
 const a=advancePlayer(p,east,.1,physical),b=advancePlayer(p,{...east,sprint:true},.1,physical);near(a.x-p.x,speed*.1);near(b.x-p.x,speed*sprintMultiplier*.1);
 let q=createGroundedPlayer([1.71,physical.floorY,-1.8]);for(let i=0;i<12;i++)q=advancePlayer(q,{right:0,forward:1},.05,physical);assert.ok(q.z<-2.46);assert.ok(q.y>=physical.floorY);assert.deepEqual(q.checkpoint,[q.x,q.y,q.z]);
});
test('authored door lintel clamps headroom, raised sill lands at its actual support and lateral motion cannot enter low overhead',()=>{
 const p=createGroundedPlayer([1.71,.22,-2.45]),trace=jumpTrace(p,neutral),top=Math.max(...trace.map(q=>q.y));near(top,ceilingAt(p.x,p.z,physical));assert.ok(trace.every(q=>q.y<=ceilingAt(q.x,q.z,physical)+1e-8));near(trace.at(-1).y,physical.steps[0].topY);
 const a=createGroundedPlayer([1.71,physical.floorY,-1.9]);const moved=jumpTrace(a,{right:0,forward:1,sprint:true},physical,1/120);assert.ok(moved.some(q=>q.z<-2.0));assert.ok(moved.every(q=>q.y<=ceilingAt(q.x,q.z,physical)+1e-8));
 // An actual low beam is not a fake invisible ceiling: compare its derived
 // minY with the conservative body top across every sampled airborne pose.
 assert.ok(physical.overheads.some(b=>Math.abs(b.minY-physical.rooms[0].doorFrames['rear-door'].headY)<1e-6));
});
test('airborne sprint cannot bypass any closed exterior leaf, solid furniture or unmatched interior edge',()=>{
 const p=createGroundedPlayer([11.65,.125,-6.12]),trace=jumpTrace(p,{...east,sprint:true},reveal(false));assert.ok(trace.every(q=>q.x<12.69&&roomAt(physical,q.x,q.z)!=='dock'));assert.equal(trace.at(-1).recoveryCount,0);
 const q=createGroundedPlayer([0,.125,0]),bed=jumpTrace(q,{right:-1,forward:0,sprint:true});assert.ok(bed.every(x=>clearAt(x.x,x.z,physical)));assert.equal(bed.at(-1).recoveryCount,0);
 const a=createGroundedPlayer([11.65,.125,-6.12]),opened=jumpTrace(a,{...east,sprint:true},reveal(true));assert.equal(roomAt(physical,opened.at(-1).x,opened.at(-1).z),'dock');assert.ok(opened.every(q=>q.y<=ceilingAt(q.x,q.z,physical)+1e-8));
});
test('actual dock rails remain solid while walking; jumped overboard falls to water and returns to exact dry takeoff, never swims',()=>{
 const world=reveal(true),p=createGroundedPlayer([18,.125,-6.12]);let walk=p;for(let i=0;i<100;i++)walk=advancePlayer(walk,{...east,sprint:true},.05,world);assert.ok(walk.x<19.6);assert.equal(walk.recoveryCount,0);
 const trace=jumpTrace(p,{...east,sprint:true},world),last=trace.at(-1);assert.ok(trace.some(q=>q.x>world.dock.deck.maxX));assert.ok(trace.some(q=>q.y<world.floorY));assert.ok(trace.every(q=>q.x<=world.dock.deck.maxX+3));assert.equal(last.recoveryCount,1);assert.equal(last.recoveryReason,'overboard');assert.deepEqual([last.x,last.y,last.z],p.checkpoint);assert.equal(last.grounded,true);near(last.verticalVelocity,0);assert.equal(last.dockAir,false);assert.ok(clearAt(last.x,last.z,world));
 assert.equal(last.jumpCount,1);assert.ok(trace.slice(0,-1).every(q=>q.jumpCount===1));
 const nearRail=createGroundedPlayer([17.4,.125,-6.12]),edge=jumpTrace(nearRail,{...east,sprint:true},world).at(-1);assert.equal(edge.recoveryReason,'unsafe-edge');assert.deepEqual([edge.x,edge.y,edge.z],nearRail.checkpoint);
 // Recovery still fails closed if a saved checkpoint becomes obstructed.
 const invalid={...p,checkpoint:[99,.125,99]},fall=jumpTrace(invalid,{...east,sprint:true},world).at(-1);assert.deepEqual([fall.x,fall.y,fall.z],world.spawn);
});
