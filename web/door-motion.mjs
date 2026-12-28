// Five reversible sliding leaves at paired, authored portal connections.
// The same metre-scale pose drives rendering, obstruction and body collision.
const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
const smooth=t=>t*t*(3-2*t);
export const doorRange=2.1,doorSeconds=.65,doorThickness=.10;
export function makeDoor(connection,frames){
 const clearWidth=connection.clearWidth;
 const bottom=Math.max(...frames.map(f=>f.floorY)),top=Math.min(...frames.filter(f=>Number.isFinite(f.headY)).map(f=>f.headY));
 if(![clearWidth,top,bottom].every(Number.isFinite)||!(clearWidth>0&&top>bottom+1.9))throw Error('Invalid authored doorway dimensions');
 // Leave a 44 mm solid sliding nose in the aperture at full opening.
 // The same pose drives collision; the authored central passage stays clear.
 const exterior=[connection.a,connection.b].includes('dock');
 const [nx,,nz]=connection.normal;
 if(Math.abs(nx)+Math.abs(nz)!==1||(![0,1,-1].includes(nx))||(![0,1,-1].includes(nz)))throw Error('Invalid cardinal portal normal');
 return {id:connection.id,a:connection.a,b:connection.b,exterior,position:[...connection.position],
   normal:[nx,nz],tangent:[nz,-nx],width:clearWidth-.012,height:top-bottom-.024,
   bottom:bottom+.012,depth:doorThickness,travel:clearWidth-.05,progress:exterior?0:1,target:exterior?0:1,obstructed:false};
}
export function doorPose(d,progress=d.progress){
 const slide=smooth(clamp(progress,0,1))*d.travel;
 return {x:d.position[0]+d.tangent[0]*slide,z:d.position[2]+d.tangent[1]*slide,
   y:d.bottom+d.height/2,slide,width:d.width,height:d.height,depth:d.depth};
}
export function doorBlocks(d,x,z,r,progress=d.progress){
 return sweptDoorBlocks(d,x,z,r,progress,progress);
}
export function sweptDoorBlocks(d,x,z,r,from,to){
 // A translation along the leaf's tangent sweeps exactly the union rectangle
 // of its two endpoint poses; the nearest rectangle point to the player circle
 // is the continuous collision test, including between animation substeps.
 const dx=x-d.position[0],dz=z-d.position[2],u=dx*d.tangent[0]+dz*d.tangent[1],v=dx*d.normal[0]+dz*d.normal[1];
 const a=doorPose(d,from).slide,b=doorPose(d,to).slide;
 const along=Math.max(0,Math.min(a,b)-d.width/2-u,u-Math.max(a,b)-d.width/2),normal=Math.max(0,Math.abs(v)-d.depth/2);
 return along*along+normal*normal<r*r;
}
export function toggleDoor(d){
 d.target=d.target===1?0:1;d.obstructed=false;
 return d.target;
}
export function resetDoor(d){
 d.progress=d.target=d.exterior?0:1;d.obstructed=false;
}
export function advanceDoor(d,dt,player,r,{reduced=false}={}){
 const old=d.progress;
 const step=reduced?1:clamp(dt,0,.1)/doorSeconds;
 const desired=d.progress+clamp(d.target-d.progress,-step,step);
 if(desired===d.progress)return false;
 // Sweep in bounded increments even when reduced motion snaps. A fast frame,
 // close reversal or accessibility snap may never move a leaf through a body.
 const n=Math.max(1,Math.ceil(Math.abs(desired-d.progress)*d.travel*1.5/.018));
 for(let i=1;i<=n;i++){
   const next=old+(desired-old)*i/n;
   if(sweptDoorBlocks(d,player.x,player.z,r,d.progress,next)){
     d.obstructed=true;
     if(d.target===0)d.target=1; // safe reopen on a closing obstruction
     return d.progress!==old;
   }
   d.progress=next;
 }
 d.obstructed=false;
 return d.progress!==old;
}
export function doorTarget(doors,origin,direction,isOccluded=()=>false,range=doorRange){
 const hits=[];
 for(const door of doors){
  const [nx,nz]=door.normal,den=direction[0]*nx+direction[2]*nz;
  if(Math.abs(den)<1e-7)continue;
  const dist=((door.position[0]-origin[0])*nx+(door.position[2]-origin[2])*nz)/den;
  if(dist<=.01||dist>range)continue;
  const x=origin[0]+direction[0]*dist,z=origin[2]+direction[2]*dist,y=origin[1]+direction[1]*dist;
  const local=(x-door.position[0])*door.tangent[0]+(z-door.position[2])*door.tangent[1];
  // The portal aperture remains targetable when its leaf is in the pocket.
  if(Math.abs(local)>door.width/2+.055||y<door.bottom-.02||y>door.bottom+door.height+.06)continue;
  hits.push({door,distance:dist});
 }
 hits.sort((a,b)=>a.distance-b.distance);
 // An occluded nearest candidate must not allow selecting a farther door.
 const hit=hits[0];return hit&&!isOccluded(hit)?hit.door:null;
}
// God View is a spatial overview, not a remote control. Find the nearest
// reachable portal along a real eye-height ray from the shared player body.
// The caller tests actual physical occluders, including cutaway-hidden panels.
export function nearbyDoorTarget(doors,origin,isOccluded=()=>false,range=doorRange){
 const candidates=doors.map(door=>({door,dx:door.position[0]-origin[0],dz:door.position[2]-origin[2]}))
  .map(c=>({...c,distance:Math.hypot(c.dx,c.dz)}))
  .filter(c=>c.distance>.01&&c.distance<=range).sort((a,b)=>a.distance-b.distance||a.door.id.localeCompare(b.door.id));
 for(const c of candidates){
  const direction=[c.dx/c.distance,0,c.dz/c.distance];
  const found=doorTarget(doors,origin,direction,hit=>isOccluded(hit,direction),range);
  if(found===c.door)return found;
 }
 return null;
}
// Frame connected interior room footprints together; no room-fog mechanic.
// Use projected actual bounds at the isometric yaw/pitch for portrait and wide viewports.
export function overviewFrame(rooms,revealed,aspect,yaw,pitch){
 const visible=rooms.filter(r=>revealed||r.id!=='dock');
 const minX=Math.min(...visible.map(r=>r.deck.minX)),maxX=Math.max(...visible.map(r=>r.deck.maxX)),
  minZ=Math.min(...visible.map(r=>r.deck.minZ)),maxZ=Math.max(...visible.map(r=>r.deck.maxZ));
 const x=(minX+maxX)/2,z=(minZ+maxZ)/2;
 let halfWidth=0,halfHeight=0;
 for(const {deck:d} of visible)for(const px of [d.minX,d.maxX])for(const pz of [d.minZ,d.maxZ])for(const py of [0,3]){
  const dx=px-x,dz=pz-z;
  halfWidth=Math.max(halfWidth,Math.abs(dx*Math.cos(yaw)-dz*Math.sin(yaw)));
  halfHeight=Math.max(halfHeight,Math.abs((py-.65)*Math.cos(pitch)-(dx*Math.sin(yaw)+dz*Math.cos(yaw))*Math.sin(pitch)));
 }
 const desired=Math.max(2*halfWidth/aspect,2*halfHeight)*(revealed?1.28:1.10)+.25;
 return {x,z,zoom:Math.max(10.8,11.2/aspect)/desired};
}
