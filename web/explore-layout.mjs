import {Box3} from 'three';
import {makeDoor} from './door-motion.mjs';
// Derive actual furniture extents and opening from the exported source. Floor
// boards define the playable bedroom; a short, bounded portal landing follows
// the existing jambs. Beyond the provisional threshold belongs to a later slice.
export async function collisionLayout(gltf,manifest){
 const named=await Promise.all(gltf.parser.json.nodes.map(async(n,i)=>[n.name,await gltf.parser.getDependency('node',i)]));
 const boxOf=predicate=>{
  const box=new Box3();let count=0;
  for(const [name,obj] of named){if(predicate(name)){box.union(new Box3().setFromObject(obj,true));count++}}
  if(!count||box.isEmpty())throw Error('Missing collision geometry');return box;
 };
 const convert=(id,b)=>({id,minX:b.min.x,maxX:b.max.x,minZ:b.min.z,maxZ:b.max.z});
 const floor=boxOf(n=>n.startsWith('Floor board '));
 const west=boxOf(n=>n==='Door jamb 0.92'),east=boxOf(n=>n==='Door jamb 2.50');
 const westPost=boxOf(n=>n.startsWith('West structural upright')),eastPost=boxOf(n=>n.startsWith('East cutaway upright'));
 const backWall=boxOf(n=>n.startsWith('Back wall ')),sill=boxOf(n=>n==='Threshold'),lintel=boxOf(n=>n==='Door lintel');
 const left=west.max.x,right=east.min.x;
 if(Math.abs(right-left-manifest.doorClearWidth)>.001||Math.abs(floor.max.y-manifest.floorY)>.001)throw Error('Door/floor contract mismatch');
 const blockers=manifest.proxies.map(p=>convert(p.id,boxOf(n=>p.prefixes.some(prefix=>n.startsWith(prefix)))));
 // Back wall and two jambs prevent crossing except through the actual opening.
 const back=backWall.max.z,threshold=sill.min.z-.19;
 // Keep the player's entire radius inside the inner faces of the side posts.
 const minX=westPost.max.x,maxX=eastPost.min.x;
 blockers.push({id:'back-wall-west',minX,maxX:left,minZ:threshold,maxZ:back},
  {id:'back-wall-east',minX:right,maxX,minZ:threshold,maxZ:back},convert('west-jamb',west),convert('east-jamb',east));
 return {minX,maxX,minZ:threshold,maxZ:floor.max.z,floorY:manifest.floorY,blockers,
  step:{minX:sill.min.x,maxX:sill.max.x,minZ:sill.min.z,maxZ:sill.max.z,topY:sill.max.y},
  door:{left,right,threshold,back},doorFrame:{floorY:sill.max.y,headY:lintel.min.y},interior:{minX,maxX,minZ:floor.min.z,maxZ:floor.max.z}};
}

const rect=(minX,maxX,minZ,maxZ)=>({minX,maxX,minZ,maxZ});
const localToWorld=(v,o)=>v.map((n,i)=>n+o[i]);
const oppositePort=(a,b)=>a.normal.every((n,i)=>n===-b.normal[i]);
const centerInside=(x,z,r)=>x>=r.minX&&x<=r.maxX&&z>=r.minZ&&z<=r.maxZ;
export const roomAt=(layout,x,z)=>layout.rooms.find(r=>centerInside(x,z,r.deck))?.id??null;
const isFloor=n=>/(?:_visual_base|_perimeter_deck|_subfloor|_floor_board_|_landing_|_threshold$|_accent_rug$|_marked_work_mat$|_front_landing_mark)/.test(n);
function boxData(name,box){return {id:name,minX:box.min.x,maxX:box.max.x,minZ:box.min.z,maxZ:box.max.z,minY:box.min.y,topY:box.max.y}}
// Logical walkable center regions are eroded by the conservative body radius.
// Connector regions overlap those interiors and use only source-cited paired
// port apertures. No path exists across an unmatched module edge.
export async function connectedLayout(homestead,manifest,starterGltf,loaded,radius){
 const bedroom=await collisionLayout(starterGltf,manifest);
 const blockers=bedroom.blockers.filter(b=>!b.id.startsWith('back-wall-'));
 const steps=[bedroom.step];
 const rooms=[{id:'bedroom',label:homestead.starter.label,origin:homestead.starter.origin,deck:rect(-3.66,3.66,-3.06,3.06),interior:rect(bedroom.minX,bedroom.maxX,bedroom.door.back,bedroom.maxZ),anchors:homestead.starter.anchors,doorFrames:{'rear-door':bedroom.doorFrame}}];
 for(const module of homestead.modules){
  const source=loaded.get(module.id);if(!source)throw Error('Missing authored module '+module.id);
  source.scene.updateMatrixWorld(true);
  const [x,,z]=module.origin;
  const names=await Promise.all(source.parser.json.nodes.map(async(n,i)=>[n.name,await source.parser.getDependency('node',i)]));
  const deck=names.find(([n])=>n===module.id+'_perimeter_deck')?.[1];if(!deck)throw Error('Missing module deck');
  const db=new Box3().setFromObject(deck,true);
  const near=(a,b)=>Math.abs(a-b)<.001;
  if(!near(db.min.x,x-3.66)||!near(db.max.x,x+3.66)||!near(db.min.z,z-3.06)||!near(db.max.z,z+3.06))throw Error('Actual module origin/deck mismatch');
  // Derive the innermost physical side posts from the authored meshes, not
  // just nominal deck extents; all rooms use the same boundary frame family.
  const inner=(side,coord,which)=>{const matching=names.filter(([n])=>n.startsWith(module.id+'_'+side+'_post_'));if(!matching.length)throw Error('Missing module edge post');return (which==='max'?Math.max:Math.min)(...matching.map(([,o])=>new Box3().setFromObject(o,true)[which][coord]));};
  const interior=rect(inner('west','x','max'),inner('east','x','min'),inner('north','z','max'),inner('south','z','min'));
  if(!(interior.minX<interior.maxX&&interior.minZ<interior.maxZ))throw Error('Invalid room bounds');
  const doorFrames={};
  for(const port of module.anchors){
   const sill=names.find(([n])=>n===module.id+'_'+port.id+'_threshold')?.[1];
   const head=names.find(([n])=>n===module.id+'_'+port.id+'_open_door_header')?.[1];
   if(!sill)throw Error('Missing authored portal threshold '+module.id+':'+port.id);
   if(!head&&!['dock','garden'].includes(module.id))throw Error('Missing authored portal header '+module.id+':'+port.id);
   doorFrames[port.id]={floorY:new Box3().setFromObject(sill,true).max.y,headY:head?new Box3().setFromObject(head,true).min.y:null};
  }
  rooms.push({id:module.id,label:module.label,origin:module.origin,deck:rect(db.min.x,db.max.x,db.min.z,db.max.z),interior,anchors:module.anchors,doorFrames});
  for(const [name,obj] of names){if(!obj.isMesh)continue;const box=new Box3().setFromObject(obj,true),b=boxData(name,box);
   if(name.endsWith('_threshold')){steps.push(b);continue}
   if(isFloor(name)||b.topY<=homestead.floorY+.04||b.minY>=homestead.floorY+1.9)continue;
   blockers.push(b);
  }
 }
 const areas=rooms.map(r=>({...rect(r.interior.minX+radius,r.interior.maxX-radius,r.interior.minZ+radius,r.interior.maxZ-radius),id:r.id}));
 const connections=[];
 for(const [aName,bName] of homestead.connections){
  const parse=v=>{const [id,key]=v.split(':');const room=rooms.find(r=>r.id===id),port=room?.anchors.find(p=>p.id===key);if(!room||!port)throw Error('Unknown connection port');return {room,port,position:localToWorld(port.position,room.origin)}};
  const a=parse(aName),b=parse(bName),pos=a.position;
  if(!oppositePort(a.port,b.port)||pos.some((n,i)=>Math.abs(n-b.position[i])>.001))throw Error('Mismatched connection');
  const clearWidth=Math.min(a.port.clearWidth,b.port.clearWidth),half=clearWidth/2-radius;if(half<=0)throw Error('No player clearance');
  const inside=(r,axis,sign)=>r.interior[axis==='x'?(sign>0?'maxX':'minX'):(sign>0?'maxZ':'minZ')]-sign*radius;
  let region;
  if(a.port.normal[0]){const v=inside(a.room,'x',a.port.normal[0]),w=inside(b.room,'x',b.port.normal[0]);region=rect(Math.min(v,w)-.025,Math.max(v,w)+.025,pos[2]-half,pos[2]+half)}
  else{const v=inside(a.room,'z',a.port.normal[2]),w=inside(b.room,'z',b.port.normal[2]);region=rect(pos[0]-half,pos[0]+half,Math.min(v,w)-.025,Math.max(v,w)+.025)}
  const id=aName+'~'+bName;areas.push({...region,id});connections.push({id,a:a.room.id,b:b.room.id,position:pos,normal:a.port.normal,width:half,clearWidth,region,frames:[a.room.doorFrames[a.port.id],b.room.doorFrames[b.port.id]]});
 }
 const exterior=connections.find(c=>[c.a,c.b].includes('dock'));if(!exterior)throw Error('Missing deliberate dock doorway');
 const doors=connections.map(c=>makeDoor(c,c.frames));
 return {rooms,areas,blockers,steps,floorY:manifest.floorY,connections,doors,door:doors.find(d=>d.exterior)};
}
