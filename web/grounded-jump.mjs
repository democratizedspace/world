import {Box3} from 'three';
import {clearAt,makePlayer,radius,speed,sprintMultiplier,step} from './explore-motion.mjs';
import {doorBlocks} from './door-motion.mjs';

// Metre/second logical body. No avatar, swimming, damage or gameplay state.
// A short approximately 0.90 m ballistic hop; actual overheads can shorten it.
export const gravity=9.81,jumpSpeed=4.2,bodyHeight=1.74;
const edgeClearance=.015,skin=.002,maxStep=1/120,maxAirExtension=3;
const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
const overlaps=(x,z,b)=>x>b.minX-radius&&x<b.maxX+radius&&z>b.minZ-radius&&z<b.maxZ+radius;
const inside=(x,z,b,inset=0)=>x>=b.minX+inset&&x<=b.maxX-inset&&z>=b.minZ+inset&&z<=b.maxZ-inset;
const dockRail=b=>/^dock_(?:east|north|south)_(?:rail|post)_/.test(b.id);
const boxData=(o,box)=>({id:o.name,minX:box.min.x,maxX:box.max.x,minZ:box.min.z,maxZ:box.max.z,minY:box.min.y,topY:box.max.y});

// The exact existing horizontal layout remains the authority. Derive only
// overhead extents from actual authored meshes and the shared infill ceiling
// planes, independently of whether the camera has cut away their presentation.
export function jumpLayout(layout,roots,shell,ocean,spawn){
 const overheads=[];const add=(o,onlyCeiling=false)=>{
  if(!o.isMesh||(onlyCeiling&&o.name!=='ceiling'))return;
  const box=new Box3().setFromObject(o,true);
  if(!box.isEmpty()&&box.min.y>=layout.floorY+1.775)overheads.push(boxData(o,box));
 };
 for(const root of roots){root.updateMatrixWorld(true);root.traverse(o=>add(o));}
 shell.updateMatrixWorld(true);shell.traverse(o=>add(o,true));
 const dock=layout.rooms.find(r=>r.id==='dock');
 if(!dock||!overheads.length||!Number.isFinite(ocean.waterY)||!Number.isFinite(ocean.maxVisualAmplitude)||!clearAt(spawn[0],spawn[2],layout))throw Error('Invalid authored jump geometry');
 const rails=layout.blockers.filter(dockRail);
 if(!rails.length||rails.some(r=>!Number.isFinite(r.topY)))throw Error('Missing authored dock guard rails');
 return {...layout,overheads,dock,rails,spawn:[...spawn],recoveryY:ocean.waterY+ocean.maxVisualAmplitude};
}
export function createGroundedPlayer(anchor){
 return {...makePlayer(anchor),grounded:true,verticalVelocity:0,jumpCount:0,recoveryCount:0,recoveryReason:'',checkpoint:[...anchor],dockAir:false};
}
export function ceilingAt(x,z,layout){
 return layout.overheads.reduce((bottom,b)=>overlaps(x,z,b)?Math.min(bottom,b.minY-bodyHeight-skin):bottom,Infinity);
}
function floorAt(x,z,layout,dockAir){
 const dry=clearAt(x,z,layout);
 if(!dry&&!(dockAir&&inside(x,z,layout.dock.deck,radius)))return null;
 return (layout.steps??(layout.step?[layout.step]:[])).reduce((y,b)=>x+radius>=b.minX&&x-radius<=b.maxX&&z+radius>=b.minZ&&z-radius<=b.maxZ?Math.max(y,b.topY):y,layout.floorY);
}
function dockDeparture(x,z,layout){
 const d=layout.dock.deck;
 // Only from a jump begun on the actual dock, never through its west portal,
 // an interior wall or onto another module. Keep the brief fall bounded.
 return x>=d.minX+radius&&x<=d.maxX+maxAirExtension&&z>=d.minZ-maxAirExtension&&z<=d.maxZ+maxAirExtension;
}
function airClear(x,z,lowFoot,highFoot,layout,dockAir){
 if(highFoot>ceilingAt(x,z,layout)+1e-8)return false;
 if(clearAt(x,z,layout))return true;
 // All ordinary furniture, walls and doors remain solid at every height.
 // The only exceptional path is physically clearing a dock guard rail while
 // airborne, by its actual topY and the lower foot height of the swept step.
 if(!dockAir||!dockDeparture(x,z,layout)||layout.doors.some(d=>doorBlocks(d,x,z,radius)))return false;
 return !layout.blockers.some(b=>overlaps(x,z,b)&&!(dockRail(b)&&lowFoot>=b.topY+edgeClearance));
}
function dryWalk(player,input,dt,layout,yaw){
 const p=step(player,input,dt,layout,yaw);
 return {...p,checkpoint:[p.x,p.y,p.z]};
}
function recover(p,layout,reason){
 let [x,,z]=p.checkpoint;
 if(!clearAt(x,z,layout)){[x,,z]=layout.spawn;}
 const y=floorAt(x,z,layout,false);
 if(y===null)throw Error('No dry recovery checkpoint');
 return {...p,x,y,z,grounded:true,verticalVelocity:0,dockAir:false,checkpoint:[x,y,z],recoveryCount:p.recoveryCount+1,recoveryReason:reason};
}
export function advancePlayer(player,input,dt,layout,movementYaw=player.yaw){
 const seconds=clamp(dt,0,.1),length=Math.hypot(input.forward,input.right);
 if(!Number.isFinite(seconds)||!Number.isFinite(length)||!Number.isFinite(movementYaw))throw Error('Invalid jump sample');
 let p=player;
 if(p.grounded){
  if(input.jump!==true)return length&&seconds?dryWalk(p,input,seconds,layout,movementYaw):p;
  p={...p,grounded:false,verticalVelocity:jumpSpeed,jumpCount:p.jumpCount+1,recoveryReason:'',dockAir:inside(p.x,p.z,layout.dock.interior,radius)};
 }
 if(seconds===0)return p;
 const n=Math.max(1,Math.ceil(seconds/maxStep)),h=seconds/n;
 const scale=speed*(input.sprint===true?sprintMultiplier:1)*h/Math.max(1,length),c=Math.cos(movementYaw),s=Math.sin(movementYaw);
 const dx=(input.right*c-input.forward*s)*scale,dz=(-input.right*s-input.forward*c)*scale;
 for(let i=0;i<n;i++){
  if(p.grounded){p=length?dryWalk(p,input,h,layout,movementYaw):p;continue;}
  let y=p.y+p.verticalVelocity*h-.5*gravity*h*h,velocity=p.verticalVelocity-gravity*h;
  const ceiling=ceilingAt(p.x,p.z,layout);
  if(p.verticalVelocity>0&&y>ceiling){y=ceiling;velocity=0;}
  const low=Math.min(p.y,y),high=Math.max(p.y,y);let x=p.x,z=p.z;
  if(dx&&airClear(x+dx,z,low,high,layout,p.dockAir))x+=dx;
  if(dz&&airClear(x,z+dz,low,high,layout,p.dockAir))z+=dz;
  // A narrow guard rail/outer ledge is not a safe standing surface. Recover
  // rather than intersecting it or leaving the player balanced above water.
  if(p.dockAir&&velocity<=0&&layout.rails.some(b=>overlaps(x,z,b)&&y<=b.topY+edgeClearance))return recover({...p,x,y,z,verticalVelocity:velocity},layout,'unsafe-edge');
  const floor=floorAt(x,z,layout,p.dockAir);
  if(floor!==null&&y<=floor){
   if(velocity<=0){
    if(!clearAt(x,z,layout))return recover({...p,x,y,z,verticalVelocity:velocity},layout,'unsafe-edge');
    p={...p,x,y:floor,z,grounded:true,verticalVelocity:0,dockAir:false,checkpoint:[x,floor,z]};continue;
   }
   // The existing authored low sill is a step, not a hole in the floor.
   y=floor;
  }
  if(floor===null&&y<=layout.recoveryY)return recover({...p,x,y,z,verticalVelocity:velocity},layout,'overboard');
  p={...p,x,y,z,verticalVelocity:velocity};
 }
 return p;
}
