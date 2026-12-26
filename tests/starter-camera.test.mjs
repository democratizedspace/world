import assert from 'node:assert/strict';import test from 'node:test';
import {defaults,setMode,orbit,zoom,quarterTurn,framePose,cameraFrame,godPitch} from '../web/starter-camera.mjs';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8);
test('God View is true isometric orientation and transition retains continuous projection',()=>{
  const start=defaults(),end=setMode(start,'god');
  near(end.pitch,godPitch);near(Math.sin(end.yaw),Math.cos(end.yaw));
  const a=framePose(start,end,0),mid=framePose(start,end,.5),b=framePose(start,end,1);
  near(a.projection,0);near(mid.projection,.5);near(b.projection,1);near(b.pitch,godPitch);
  const frame=cameraFrame(b,1);const v=frame.position.map((n,i)=>n-frame.target[i]);near(Math.abs(v[0]),Math.abs(v[1]));near(Math.abs(v[1]),Math.abs(v[2]));
});
test('zoom bounds, mobile framing, orbit and pan are physically distinct',()=>{
  const start=defaults();near(zoom(start,100).zoom,2.6);near(zoom(start,.001).zoom,.65);
  const god=setMode(start,'god');const panned=orbit(god,30,20);
  assert.notEqual(panned.x,god.x);near(panned.yaw,god.yaw);
  const rotated=orbit(start,30,20);assert.notEqual(rotated.yaw,start.yaw);near(rotated.x,0);
  near(quarterTurn(god,1).yaw-god.yaw,Math.PI/2);
  assert.ok(cameraFrame(start,.5).height>cameraFrame(start,2).height);
});

test('God View converts screen drag to world pan at every quarter-turn and zoom',()=>{
  const base=setMode(defaults(),'god');
  const scale=.018;
  function projected(state,next){
    const dx=next.x-state.x,dz=next.z-state.z,c=Math.cos(state.yaw),s=Math.sin(state.yaw);
    return [dx*c-dz*s,(-dx*s-dz*c)*Math.sin(state.pitch)];
  }
  for(let i=0;i<4;i++){
    const state={...base,yaw:base.yaw+i*Math.PI/2};
    const horizontal=projected(state,orbit(state,20,0,scale));
    near(horizontal[0],-20*scale);near(horizontal[1],0);
    const vertical=projected(state,orbit(state,0,20,scale));
    near(vertical[0],0);near(vertical[1],20*scale);
    const diagonal=projected(state,orbit(state,20,-10,scale));
    near(diagonal[0],-20*scale);near(diagonal[1],-10*scale);
  }
  near(Math.hypot(orbit({...base,zoom:2},10,0).x,orbit({...base,zoom:2},10,0).z),.045);
  assert.ok(Math.abs(orbit(base,1e6,1e6,scale).x)<=2.5);
});
