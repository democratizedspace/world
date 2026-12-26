const clamp=(x,l,h)=>Math.min(h,Math.max(l,x));
const mix=(a,b,t)=>a+(b-a)*t;
const delta=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
export const defaults=()=>({mode:'orbit',yaw:Math.PI/5,pitch:.85,zoom:1,x:0,z:0});
export const godPitch=Math.asin(1/Math.sqrt(3));
export function setMode(state,mode){
  if(!['orbit','god'].includes(mode))throw new Error('Unknown view');
  return {...state,mode,yaw:mode==='god'?Math.round((state.yaw-Math.PI/4)/(Math.PI/2))*Math.PI/2+Math.PI/4:state.yaw,
    pitch:mode==='god'?godPitch:clamp(state.pitch,.22,1.2)};
}
export function orbit(state,dx,dy,metersPerPixel=.009/state.zoom){
  if(state.mode==='god'){
    // A drag moves the scene with the pointer. Transform screen right
    // and projected ground-up into world X/Z before applying pan bounds.
    // Ground motion along screen vertical is foreshortened by sin(pitch).
    const right=dx*metersPerPixel,away=dy*metersPerPixel/Math.sin(state.pitch);
    const c=Math.cos(state.yaw),s=Math.sin(state.yaw);
    return {...state,x:clamp(state.x-right*c-away*s,-2.5,2.5),
      z:clamp(state.z+right*s-away*c,-2.5,2.5)};
  }
  return {...state,yaw:state.yaw-dx*.008,pitch:clamp(state.pitch+dy*.008,.22,1.2)};
}
export function zoom(state,factor){
  return {...state,zoom:clamp(state.zoom*factor,.65,2.6)};
}
export function quarterTurn(state,direction){
  return {...state,yaw:state.yaw+direction*Math.PI/2};
}
export function framePose(a,b,t){
  t=clamp(t,0,1);const e=t*t*(3-2*t);
  return {yaw:a.yaw+delta(a.yaw,b.yaw)*e,pitch:mix(a.pitch,b.pitch,e),
    zoom:mix(a.zoom,b.zoom,e),x:mix(a.x,b.x,e),z:mix(a.z,b.z,e),
    projection:mix(a.projection??Number(a.mode==='god'),b.projection??Number(b.mode==='god'),e)};
}
export function cameraFrame(pose,aspect){
  const height=Math.max(10.8,11.2/aspect)/pose.zoom;
  const distance=height/(2*Math.tan(Math.PI/8)),horizontal=distance*Math.cos(pose.pitch);
  const target=[pose.x,.65,pose.z];
  return {target,height,distance,position:[target[0]+Math.sin(pose.yaw)*horizontal,
    target[1]+distance*Math.sin(pose.pitch),target[2]+Math.cos(pose.yaw)*horizontal]};
}
