import test from 'node:test';
import assert from 'node:assert/strict';
import {makeDoor,doorPose,doorBlocks,sweptDoorBlocks,toggleDoor,advanceDoor,doorTarget,nearbyDoorTarget,resetDoor,overviewFrame} from '../web/door-motion.mjs';
const r=.23;
const make=(x=0,z=0,exterior=true,normal=[1,0,0])=>makeDoor({id:'door'+x+','+z,a:'garage',b:exterior?'dock':'common',position:[x,.125,z],normal,width:.74-r,clearWidth:1.48},[{floorY:.166,headY:2.53},{floorY:.22,headY:null}]);
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);
test('one authored aperture determines exact moving leaf shape, open clearance and matching collider',()=>{
 const d=make(),closed=doorPose(d);
 near(d.width,1.468);near(d.height,2.286);near(closed.y,d.bottom+d.height/2);
 assert.ok(doorBlocks(d,0,0,r));assert.ok(!doorBlocks(d,d.depth/2+r+.001,0,r));
 toggleDoor(d);for(let i=0;i<5;i++)advanceDoor(d,.05,{x:-1,z:0},r);
 assert.ok(d.progress>0&&d.progress<1);const partial=doorPose(d);
 assert.ok(doorBlocks(d,partial.x,partial.z,r));
 assert.ok(!doorBlocks(d,partial.x+d.depth/2+r+.001,partial.z,r));
 for(let i=0;i<20;i++)advanceDoor(d,.05,{x:-1,z:0},r);
 near(d.progress,1);assert.ok(!doorBlocks(d,0,0,r));
 const open=doorPose(d),leading=open.slide-d.width/2;
 near(d.width/2-leading,.038);
 assert.ok(doorBlocks(d,0,-leading-r+.001,r),'solid exposed nose collides at matching edge');
 assert.ok(!doorBlocks(d,0,-leading+r+.001,r),'clear central passage respects nose and player radius');
 toggleDoor(d);for(let i=0;i<20;i++)advanceDoor(d,.05,{x:-1,z:0},r);
 near(d.progress,0);assert.ok(doorBlocks(d,0,0,r));
});
test('closing obstruction reopens without penetrating or teleporting the player, including reduced-motion sweep',()=>{
 for(const reduced of [false,true]){
  const d=make(),player={x:0,z:0};d.progress=d.target=1;toggleDoor(d);
  let blocked=false;
  for(let i=0;i<40;i++){advanceDoor(d,.05,player,r,{reduced});assert.ok(!doorBlocks(d,player.x,player.z,r));blocked||=d.obstructed;}
  assert.ok(blocked);near(d.progress,1);near(d.target,1);assert.deepEqual(player,{x:0,z:0});
 }
});
test('partial opening waits while a body occupies the swept path; resumes safely; reset preserves prior reveal defaults',()=>{
 const d=make(),player={x:0,z:-1.1};
 assert.ok(!doorBlocks(d,player.x,player.z,r));toggleDoor(d);
 advanceDoor(d,.5,player,r,{reduced:true});
 assert.ok(d.obstructed);assert.ok(d.progress<1);assert.ok(!doorBlocks(d,player.x,player.z,r));
 advanceDoor(d,.05,{x:-1,z:0},r,{reduced:true});near(d.progress,1);
 resetDoor(d);near(d.progress,0);const roomDoor=make(0,0,false);near(roomDoor.progress,1);toggleDoor(roomDoor);resetDoor(roomDoor);near(roomDoor.progress,1);
});
test('gaze targets nearest in-range aperture, honors occlusion and orientation; open door remains targetable',()=>{
 const a=make(1),b=make(1.8);const origin=[0,1.6,0];
 assert.equal(doorTarget([b,a],origin,[1,0,0]),a);
 assert.equal(doorTarget([b,a],origin,[1,0,0],()=>true),null);
 assert.equal(doorTarget([a],origin,[-1,0,0]),null);assert.equal(doorTarget([a],origin,[0,0,1]),null);
 assert.equal(doorTarget([a],[0,1.6,2],[1,0,0]),null);
 assert.equal(doorTarget([a],[0,4,0],[1,0,0]),null);
 assert.equal(doorTarget([make(3)],origin,[1,0,0]),null);
 a.progress=a.target=1;assert.equal(doorTarget([a],origin,[1,0,0]),a);
 assert.equal(doorTarget([make(0,1,false,[0,0,1])],origin,[0,0,1])?.exterior,false);
});

test('God overview uses all indoor room extents and excludes dock until reveal at wide and portrait aspect',()=>{
 const rooms=[{id:'bedroom',deck:{minX:-3,maxX:3,minZ:0,maxZ:6}},{id:'common',deck:{minX:-3,maxX:3,minZ:-6,maxZ:0}},
  {id:'garage',deck:{minX:3,maxX:9,minZ:-6,maxZ:0}},{id:'garden',deck:{minX:-9,maxX:-3,minZ:-6,maxZ:0}},
  {id:'maintenance',deck:{minX:-3,maxX:3,minZ:-12,maxZ:-6}},{id:'dock',deck:{minX:9,maxX:15,minZ:-6,maxZ:0}}];
 for(const aspect of [.55,1.4,2.4]){
  const a=overviewFrame(rooms,false,aspect,Math.PI/4,Math.asin(1/Math.sqrt(3))),b=overviewFrame(rooms,true,aspect,Math.PI/4,Math.asin(1/Math.sqrt(3)));
  near(a.x,0);near(a.z,-3);near(b.x,3);assert.ok(a.zoom>0&&b.zoom>0);
  assert.ok(a.zoom>b.zoom);
 }
});

test('continuous swept leaf detects a body between clear endpoint poses, rejects malformed aperture metadata',()=>{
 const d=make(),mid=doorPose(d,.5),x=d.position[0],z=mid.z;
 // A tiny circle just beyond both closed/open extents can intersect the
 // continuous path even if the individual sampled endpoint is clear.
 const narrow={...d,width:.04};
 assert.ok(!doorBlocks(narrow,x,z,.01,0));assert.ok(!doorBlocks(narrow,x,z,.01,1));
 assert.ok(sweptDoorBlocks(narrow,x,z,.01,0,1));
 const c={id:'bad',a:'a',b:'b',position:[0,0,0],normal:[1,0,0],clearWidth:1.48};
 assert.throws(()=>makeDoor(c,[{floorY:.2,headY:null}]),/dimensions/);
 assert.throws(()=>makeDoor({...c,normal:[.5,0,.5]},[{floorY:.2,headY:2.5}]),/normal/);
});

test('God door interaction targets nearest physical visible aperture, never distant or occluded candidates',()=>{
 const origin=[0,1.6,0],a=make(1),b=make(1.8),c=make(0,1.5,false,[0,0,1]);
 assert.equal(nearbyDoorTarget([b,a,c],origin),a);
 assert.equal(nearbyDoorTarget([b,a,c],origin,({door},ray)=>{near(Math.hypot(...ray),1);return door===a}),c);
 assert.equal(nearbyDoorTarget([b,a],origin,()=>true),null);
 assert.equal(nearbyDoorTarget([make(3),make(0)],origin),null);
 assert.equal(nearbyDoorTarget([c],[0,4,0]),null);
 a.progress=a.target=1;assert.equal(nearbyDoorTarget([a],origin),a);
 const tie=make(-1);assert.equal(nearbyDoorTarget([a,tie],origin),tie);
});
