import {doorBlocks} from './door-motion.mjs';
// Pure, metre-scale logical player controller. No avatar or gameplay state.
const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
export const radius=.23,eyeHeight=1.62,speed=2.15,sprintMultiplier=1.7;
export const makePlayer=anchor=>({x:anchor[0],y:anchor[1],z:anchor[2],yaw:0,pitch:0});
export const ease=t=>{t=clamp(t,0,1);return t*t*(3-2*t)};
export const viewMix=(from,to,progress)=>from+(to-from)*ease(progress);
export function look(player,dx,dy){
 return {...player,yaw:Math.atan2(Math.sin(player.yaw-dx*.004),Math.cos(player.yaw-dx*.004)),pitch:clamp(player.pitch-dy*.004,-1.25,1.25)};
}
// All horizontal boxes are conservative proxy bounds in GLTF metres. A rounded
// conceptual capsule is conservatively bounded by square-expanded proxies.
export function clearAt(x,z,layout){
 const inside=layout.areas?layout.areas.some(b=>x>=b.minX&&x<=b.maxX&&z>=b.minZ&&z<=b.maxZ):x>=layout.minX+radius&&x<=layout.maxX-radius&&z>=layout.minZ+radius&&z<=layout.maxZ-radius;
 const blockedGate=layout.doors?.some(door=>doorBlocks(door,x,z,radius));
 return inside&&!blockedGate&&!layout.blockers.some(b=>x>b.minX-radius&&x<b.maxX+radius&&z>b.minZ-radius&&z<b.maxZ+radius);
}
// Sprint belongs only to its explicitly held keyboard or touch movement.
// Mixed movement sources retain walking speed; gamepad movement never sprints.
export function movementInput(keys,god,shiftHeld,touchSprintHeld,touchX=0,touchY=0,padX=0,padY=0){
 const keyboardRight=Number(keys.has('KeyD')||(god&&keys.has('ArrowRight')))-Number(keys.has('KeyA')||(god&&keys.has('ArrowLeft')));
 const keyboardForward=Number(keys.has('KeyW')||(god&&keys.has('ArrowUp')))-Number(keys.has('KeyS')||(god&&keys.has('ArrowDown')));
 const keyboardMoving=!!(keyboardRight||keyboardForward),touchMoving=!!(touchX||touchY);
 const sprint=!!(!padX&&!padY&&((shiftHeld&&keyboardMoving&&!touchMoving)||(touchSprintHeld&&touchMoving&&!keyboardMoving)));
 return {right:keyboardRight+touchX+padX,forward:keyboardForward-touchY-padY,sprint};
}
export function step(player,input,dt,layout,movementYaw=player.yaw){
 // Clamp suspended/background gaps and normalize diagonal motion.
 const seconds=clamp(dt,0,.1),length=Math.hypot(input.forward,input.right);
 if(!Number.isFinite(length)||!Number.isFinite(seconds)||!Number.isFinite(movementYaw))throw Error('Invalid movement sample');
 if(length===0||seconds===0)return {...player};
 const scale=speed*(input.sprint===true?sprintMultiplier:1)*seconds/Math.max(1,length),c=Math.cos(movementYaw),s=Math.sin(movementYaw);
 const dx=(input.right*c-input.forward*s)*scale,dz=(-input.right*s-input.forward*c)*scale;
 // Axial sliding in small swept steps prevents crossing a narrow obstacle on
 // fast frames; this is a static room proxy controller, not a rigid-body solver.
 const n=Math.max(1,Math.ceil(Math.max(Math.abs(dx),Math.abs(dz))/.04));let x=player.x,z=player.z;
 for(let i=0;i<n;i++){
  if(clearAt(x+dx/n,z,layout))x+=dx/n;
  if(clearAt(x,z+dz/n,layout))z+=dz/n;
 }
 // The authored raised doorway sill is a small intentional step. Use the
 // actual support height when the logical footprint reaches it, not an
 // invisible flat floor that would intersect the threshold.
 const supports=layout.steps??(layout.step?[layout.step]:[]);
 const y=supports.reduce((surface,b)=>x+radius>=b.minX&&x-radius<=b.maxX&&z-radius<=b.maxZ&&z+radius>=b.minZ?Math.max(surface,b.topY):surface,layout.floorY);
 return {...player,x,y,z};
}
export const getForward=({yaw,pitch})=>[-Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch)];
// Standard analog axes; component signs match WASD and mouse look. Radial
// deadzone rejects resting-stick drift and scales the remaining range smoothly.
export function analog(x=0,y=0,deadzone=.18){
 if(!Number.isFinite(x)||!Number.isFinite(y))return [0,0];const n=Math.hypot(x,y);if(n<=deadzone)return [0,0];
 const mag=Math.min(1,(n-deadzone)/(1-deadzone));return [x/n*mag,y/n*mag];
}
