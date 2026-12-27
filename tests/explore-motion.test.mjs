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
test('actual module origin and real collider graph allow all five interior rooms, dock only after deliberate opening',()=>{assert.equal(connected.connections.length,5);assert.ok(clearAt(0,1.25,connected));assert.deepEqual([...reachable(connected)].sort(),['bedroom','common','garage','garden','maintenance']);const open={...connected,door:{...connected.door,gateOpen:true}};assert.deepEqual([...reachable(open)].sort(),['bedroom','common','dock','garage','garden','maintenance']);assert.ok(!clearAt(20.03,-6.12,open));assert.ok(!clearAt(0,-16,open));});
test('standard analog deadzone, direction and normalized diagonals',()=>{assert.deepEqual(analog(.1,.08),[0,0]);assert.deepEqual(analog(NaN,0),[0,0]);near(analog(1,0)[0],1);near(Math.hypot(...analog(1,1)),1);assert.ok(analog(-.5,.3)[0]<0&&analog(-.5,.3)[1]>0);});
