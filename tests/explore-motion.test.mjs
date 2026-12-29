import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {collisionLayout} from '../web/explore-layout.mjs';import {makePlayer,clearAt,step,look,getForward,viewMix,radius,speed} from '../web/explore-motion.mjs';
const m=JSON.parse(readFileSync('assets/manifests/floating-homestead.json')),b=readFileSync(m.runtime);
const g=await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');const l=await collisionLayout(g,m);
const start=()=>makePlayer(m.anchors.spawn);const walk=(p,input,n=300)=>{for(let i=0;i<n;i++) {p=step(p,input,.05,l); assert.ok(clearAt(p.x,p.z,l));}return p;};
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,`${a} != ${b}`);
test('logical spawn, meter scale, exact physical floor and doorway bounds',()=>{
 assert.ok(clearAt(start().x,start().z,l));near(l.floorY,.125);near(l.door.right-l.door.left,m.doorClearWidth);near(l.step.topY,.22);assert.ok(l.minX> -3.2&&l.maxX<3.2);
});
test('bed and desk remain solid while crossing toward their actual proxy bounds',()=>{
 let p=walk({...start(),z:0},{right:-1,forward:0});assert.ok(p.x>l.blockers.find(b=>b.id==='bed').maxX);near(p.y,l.floorY);
 p=walk({...start(),z:0},{right:1,forward:0});assert.ok(p.x<l.blockers.find(b=>b.id==='desk').minX);near(p.y,l.floorY);
});
test('perimeter, rear wall and jambs stop movement; only real doorway fits, raised sill is supported',()=>{
 const p=walk(start(),{forward:1,right:0});assert.ok(p.z>l.door.back);near(p.y,l.floorY);
 const q=walk({...start(),x:1.71,z:-1.8},{forward:1,right:0});assert.ok(q.z<l.door.back&&q.z>=l.minZ+radius);near(q.y,l.step.topY);
 const r=walk(q,{forward:-1,right:0},20);near(r.y,l.floorY);
 const blocked=walk({...start(),x:1.1,z:-1.8},{forward:1,right:0});assert.ok(blocked.z>l.door.back);
 const front=walk(start(),{forward:-1,right:0});assert.ok(front.z<=l.maxZ-radius);
});
test('normalized diagonal, bounded elapsed time, yaw-relative movement and look limits',()=>{
 const p=step(start(),{right:1,forward:1},.1,l);near(Math.hypot(p.x,p.z-start().z),speed*.1);
 const q=step(start(),{right:1,forward:0},100,l);near(q.x,speed*.1);
 const r=step({...start(),yaw:-Math.PI/2},{right:0,forward:1},.1,l);near(r.x,speed*.1);
 assert.ok(look(start(),0,-10000).pitch<=1.25);near(getForward(start())[2],-1);
});
test('shared easing for view transition is exact at both ends and reversible',()=>{
 near(viewMix(0,1,0),0);near(viewMix(0,1,1),1);near(viewMix(0,1,.3),1-viewMix(1,0,.3));near(viewMix(.4,0,0),.4);near(viewMix(.4,0,1),0);
});

import {connectedLayout,roomAt} from '../web/explore-layout.mjs';import {analog} from '../web/explore-motion.mjs';
const h=JSON.parse(readFileSync('assets/manifests/homestead-layout.json'));const loaded=new Map();
for(const mod of h.modules){const bytes=readFileSync(mod.runtime);const model=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');model.scene.position.fromArray(mod.origin);model.scene.updateMatrixWorld(true);loaded.set(mod.id,model)}
const connected=await connectedLayout(h,m,g,loaded,radius);
function reachable(layout){const seen=new Set(),rooms=new Set(),q=[[0,0]];while(q.length){const [i,j]=q.pop(),k=i+','+j;if(seen.has(k))continue;seen.add(k);const x=i*.15,z=1.25+j*.15;if(!clearAt(x,z,layout))continue;rooms.add(roomAt(layout,x,z));for(const [di,dj] of [[1,0],[-1,0],[0,1],[0,-1]])q.push([i+di,j+dj]);}return rooms}
test('actual module origin and real collider graph allow all five interior rooms, dock only after deliberate opening',()=>{assert.equal(connected.connections.length,5);assert.equal(connected.doors.length,5);for(const d of connected.doors){const c=connected.connections.find(x=>x.id===d.id);near(d.width,c.clearWidth-.012);near(d.bottom,Math.max(...c.frames.map(f=>f.floorY))+.012);near(d.height,Math.min(...c.frames.filter(f=>Number.isFinite(f.headY)).map(f=>f.headY))-Math.max(...c.frames.map(f=>f.floorY))-.024);}assert.ok(clearAt(0,1.25,connected));assert.deepEqual([...reachable(connected)].sort(),['bedroom','common','garage','garden','maintenance']);const open={...connected,doors:connected.doors.map(d=>d.exterior?{...d,progress:1,target:1}:d)};assert.deepEqual([...reachable(open)].sort(),['bedroom','common','dock','garage','garden','maintenance']);assert.ok(!clearAt(20.03,-6.12,open));assert.ok(!clearAt(0,-16,open));});
test('standard analog deadzone, direction and normalized diagonals',()=>{assert.deepEqual(analog(.1,.08),[0,0]);assert.deepEqual(analog(NaN,0),[0,0]);near(analog(1,0)[0],1);near(Math.hypot(...analog(1,1)),1);assert.ok(analog(-.5,.3)[0]<0&&analog(-.5,.3)[1]>0);});
test('missing real portal threshold or required lintel fails closed rather than inventing door dimensions',async()=>{
 const original=loaded.get('common');
 for(const [name,message] of [['common_south_threshold',/Missing authored portal threshold/],['common_south_open_door_header',/Missing authored portal header/]]){
  // Preserve actual geometry/dependency objects, change only the node name
  // in an independent parser fixture. The source model is not mutated.
  const parser={json:{...original.parser.json,nodes:original.parser.json.nodes.map(n=>n.name===name?{...n,name:'missing-'+name}:n)},
   getDependency:original.parser.getDependency.bind(original.parser)};
  const altered=new Map(loaded);altered.set('common',{...original,parser});
  await assert.rejects(()=>connectedLayout(h,m,g,altered,radius),message);
 }
});
test('invalid and neutral movement samples cannot bypass exact door collision or teleport the player',()=>{
 const p=start();assert.throws(()=>step(p,{right:NaN,forward:0},.05,connected),/Invalid movement/);
 assert.deepEqual(step(p,{right:0,forward:0},.05,connected),p);
 assert.deepEqual(step(p,{right:1,forward:0},0,connected),p);
});

test('God movement uses screen heading independent of preserved first-person yaw and pitch, with real collision',()=>{
 const p={...start(),yaw:-.91,pitch:.47},heading=Math.PI/4;
 const up=step(p,{right:0,forward:1},.1,connected,heading);
 near(up.x-p.x,-speed*.1/Math.sqrt(2));near(up.z-p.z,-speed*.1/Math.sqrt(2));near(up.yaw,p.yaw);near(up.pitch,p.pitch);
 const right=step(p,{right:1,forward:0},.1,connected,heading);near(right.x-p.x,speed*.1/Math.sqrt(2));near(right.z-p.z,-speed*.1/Math.sqrt(2));
 const east={right:1,forward:-1};let q={...p,x:11.6,z:-6.12};
 for(let i=0;i<150;i++){q=step(q,east,.1,connected,heading);assert.ok(clearAt(q.x,q.z,connected));}
 assert.ok(q.x<12.69);near(q.yaw,p.yaw);near(q.pitch,p.pitch);
 const opened={...connected,doors:connected.doors.map(d=>d.exterior?{...d,progress:1,target:1}:d)};
 for(let i=0;i<15;i++){q=step(q,east,.1,opened,heading);assert.ok(clearAt(q.x,q.z,opened));}
 assert.equal(roomAt(opened,q.x,q.z),'dock');assert.throws(()=>step(p,east,.05,connected,NaN),/Invalid movement/);
});

import {movementInput,sprintMultiplier} from '../web/explore-motion.mjs';
test('keyboard and touch sprint require their own active movement; gamepad and mixed sources stay walking',()=>{
 const sample=(codes,god,shift,touchHeld,...axes)=>movementInput(new Set(codes),god,shift,touchHeld,...axes);
 const neutral={right:0,forward:0,sprint:false};
 assert.deepEqual(sample([],false,true,false),neutral);
 assert.deepEqual(sample(['ArrowUp'],false,true,false),neutral);
 assert.deepEqual(sample(['KeyW','KeyS'],false,true,false),neutral);
 assert.deepEqual(sample(['KeyW','KeyD'],false,true,false),{right:1,forward:1,sprint:true});
 assert.deepEqual(sample(['ArrowUp','ArrowLeft'],true,true,false),{right:-1,forward:1,sprint:true});
 assert.deepEqual(sample(['KeyW'],false,false,false),{right:0,forward:1,sprint:false});
 assert.deepEqual(sample(['KeyA','ArrowRight'],true,true,false),neutral);
 assert.deepEqual(sample([],false,false,true,.6,-.4),{right:.6,forward:.4,sprint:true});
 assert.deepEqual(sample([],true,false,true,-.6,.4),{right:-.6,forward:-.4,sprint:true});
 assert.deepEqual(sample([],true,false,true),neutral);
 assert.deepEqual(sample([],false,true,false,0,-.5),{right:0,forward:.5,sprint:false});
 assert.deepEqual(sample([],false,true,true,0,0,0,-1),{right:0,forward:1,sprint:false});
 for(const axes of [[.2,0,0,0],[0,.2,0,0],[0,0,.2,0],[0,0,0,.2]]){
  assert.equal(sample(['KeyW'],false,true,true,...axes).sprint,false);
 }
 assert.equal(sample([],true,false,true,.6,0,0,-.3).sprint,false);
 assert.equal(sample([],true,false,true,.6,0,-.6,0).sprint,false);
});
test('sprint scales normalized distance 1.7× with unchanged bounded timestep, yaw and neutral movement',()=>{
 const p=start(),walked=step(p,{right:1,forward:0},.1,connected);
 const sprinted=step(p,{right:1,forward:0,sprint:true},.1,connected);
 near(sprinted.x-p.x,(walked.x-p.x)*sprintMultiplier);near(sprintMultiplier,1.7);
 const diagonal=step(p,{right:1,forward:1,sprint:true},.1,connected);
 near(Math.hypot(diagonal.x-p.x,diagonal.z-p.z),speed*sprintMultiplier*.1);
 assert.deepEqual(step(p,{right:1,forward:0,sprint:true},30,connected),sprinted);
 assert.deepEqual(step(p,{right:0,forward:0,sprint:true},.1,connected),p);
 assert.deepEqual(step(p,{right:1,forward:0,sprint:'true'},.1,connected),walked);
 const heading=Math.PI/4,rotated={...p,yaw:-.91,pitch:.47};
 const god=step(rotated,{right:0,forward:1,sprint:true},.1,connected,heading);
 near(god.x-p.x,-speed*sprintMultiplier*.1/Math.sqrt(2));near(god.z-p.z,-speed*sprintMultiplier*.1/Math.sqrt(2));
 near(god.yaw,rotated.yaw);near(god.pitch,rotated.pitch);
 const blocker=walk({...p,z:0},{right:-1,forward:0,sprint:true});assert.ok(blocker.x>l.blockers.find(b=>b.id==='bed').maxX);
});
test('sprint cannot tunnel through real closed dock door, open traversal still requires a physically opened gate',()=>{
 const east={right:1,forward:-1,sprint:true},heading=Math.PI/4;let q={...start(),x:11.6,z:-6.12,yaw:-.91,pitch:.47};
 for(let i=0;i<150;i++){q=step(q,east,100,connected,heading);assert.ok(clearAt(q.x,q.z,connected));}
 assert.ok(q.x<12.69);assert.notEqual(roomAt(connected,q.x,q.z),'dock');
 assert.equal(connected.doors.find(d=>d.exterior).progress,0);
 const opened={...connected,doors:connected.doors.map(d=>d.exterior?{...d,progress:1,target:1}:d)};
 for(let i=0;i<10;i++){q=step(q,east,.1,opened,heading);assert.ok(clearAt(q.x,q.z,opened));}
 assert.equal(roomAt(opened,q.x,q.z),'dock');near(q.yaw,-.91);near(q.pitch,.47);
});
