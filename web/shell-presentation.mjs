// Presentation-only cutaway policy. Collision and the authoritative scene
// hierarchy/placed instances are never changed by this camera preference.
import {Box3,BufferAttribute,Vector3} from 'three';
export const shellModeKey='world.shellMode.v1';
export const normalizeShellMode=value=>value==='full'?'full':'cutaway';
export function readShellMode(storage){try{return normalizeShellMode(storage?.getItem(shellModeKey))}catch{return 'cutaway'}}
export function writeShellMode(storage,mode){try{storage?.setItem(shellModeKey,normalizeShellMode(mode))}catch{}}
export function shellModeStorage(){try{return globalThis.localStorage}catch{return null}}
export function labelShellMode(button,mode){button.setAttribute('aria-pressed',String(mode==='full'));button.textContent=mode==='full'?'Shell: Full':'Shell: Cutaway';}

// Sample actual interior bounds, not assumed module IDs or nominal dimensions.
// Floor/working-height targets catch both low sill and full wall obstruction.
export function protectedInteriorPoints(rooms,floorY){
 const points=[];
 for(const room of rooms){
  if(room.id==='dock')continue;
  const {minX,maxX,minZ,maxZ}=room.interior;
  for(const fx of [.14,.5,.86])for(const fz of [.14,.5,.86])for(const y of [.38,1.22,1.9]){
   points.push([minX+(maxX-minX)*fx,floorY+y,minZ+(maxZ-minZ)*fz]);
  }
 }
 return points;
}
// Segment / AABB slab test. For a plane, the thin axis is kept exactly;
// in-plane inset avoids grazing-edge chatter. Previously hidden panels use
// a smaller inset (hysteresis) before showing again.
export function segmentHitsPanel(origin,target,bounds,inset=.025){
 const delta=target.map((v,i)=>v-origin[i]),length=Math.hypot(...delta);
 if(length<.025)return false;
 let lo=.008/length,hi=1-.008/length;
 for(let i=0;i<3;i++){
  const min=bounds.min[i],max=bounds.max[i],margin=max-min>.10?Math.min(inset,(max-min)/4):0;
  const a=min+margin,b=max-margin;
  if(Math.abs(delta[i])<1e-10){if(origin[i]<a||origin[i]>b)return false;continue;}
  const x=(a-origin[i])/delta[i],y=(b-origin[i])/delta[i];
  lo=Math.max(lo,Math.min(x,y));hi=Math.min(hi,Math.max(x,y));
  if(hi<lo)return false;
 }
 return hi>=lo;
}
export function cutawayRays(points,{position,direction,orthographic=false}){
 return points.flatMap(target=>{
  const distance=target.reduce((n,v,i)=>n+(v-position[i])*direction[i],0);
  if(distance<.025)return [];
  const origin=orthographic?target.map((v,i)=>v-direction[i]*distance):position;
  return [{origin,target}];
 });
}
export function occludesInterior(bounds,rays,previouslyHidden=false){
 const margin=previouslyHidden ? .007 : .032;
 return rays.some(({origin,target})=>segmentHitsPanel(origin,target,bounds,margin));
}
// Only authored infill surface pieces. Door leaves, jambs, beams, posts,
// fixtures, furniture, collision/provenance and exterior reveal meshes are
// never candidates. Generated enclosing planes are collected from their
// existing canonical shell root, not inferred by a generic mesh-name search.
export function isAuthoredWall(roomId,name){
 if(roomId==='bedroom')return /^(Back wall (?:lower left|header|west pier|central pier|east pier)|West wall base|West bed privacy panel)$/.test(name);
 if(roomId==='dock')return false;
 return name.startsWith(roomId+'_')&&/_(?:north|south|east|west)_sill_\d+$/.test(name);
}
const visibleInHierarchy=mesh=>{for(let o=mesh;o;o=o.parent)if(!o.visible)return false;return true};
const coordinates=box=>({min:box.min.toArray(),max:box.max.toArray()});

// Technical inspection may eliminate mathematically zero-area indexed
// triangles, which rasterize no surface but still consume draw counters.
// Clone the visual hierarchy and any modified geometry; do not touch the
// loader's authoritative original, collision inputs, or authored GLB bytes.
// Do not use an epsilon: even extremely small nonzero triangles stay.
export function cloneTechnicalPresentation(original){
 const root=original.clone(true);let removed=0;
 root.traverse(mesh=>{
  if(!mesh.isMesh)return;
  const g=mesh.geometry,index=g.index,p=g.getAttribute('position');
  if(!index||!p||p.itemSize!==3||index.count%3||g.groups.length||Object.keys(g.morphAttributes).length||g.drawRange.start!==0||g.drawRange.count!==Infinity)return;
  const keep=[];for(let i=0;i<index.count;i+=3){
   const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2);
   const ux=p.getX(b)-p.getX(a),uy=p.getY(b)-p.getY(a),uz=p.getZ(b)-p.getZ(a);
   const vx=p.getX(c)-p.getX(a),vy=p.getY(c)-p.getY(a),vz=p.getZ(c)-p.getZ(a);
   if(uy*vz-uz*vy===0&&uz*vx-ux*vz===0&&ux*vy-uy*vx===0){removed++;continue;}
   keep.push(a,b,c);
  }
  if(keep.length!==index.count){const copy=g.clone();copy.setIndex(new BufferAttribute(new index.array.constructor(keep),1));mesh.geometry=copy;}
 });
 return {root,removed};
}

export function createShellPresentation({shell,geometry,rooms,floorY}){
 const panels=[],hidden=new Set(),ghosts=new Map(),physicalVisibility=new Map();
 const points=protectedInteriorPoints(rooms,floorY);
 const collect=(mesh,kind,id)=>{
  const box=new Box3().setFromObject(mesh,true);
  if(box.isEmpty())throw Error('Empty shell panel '+id);
  panels.push({mesh,kind,id,bounds:coordinates(box),material:mesh.material,visible:mesh.visible});physicalVisibility.set(mesh,mesh.visible);
 };
 shell.updateWorldMatrix(true,true);
 shell.traverse(o=>{if(o.isMesh)collect(o,'generated',o.parent.name+':'+o.name)});
 for(const [id,root] of geometry){root.updateWorldMatrix(true,true);root.traverse(o=>{
  if(o.isMesh&&isAuthoredWall(id,o.name))collect(o,'authored',id+':'+o.name);
 })}
 const direction=new Vector3(),position=new Vector3();let cameraKey='';
 function faded(material,blend){
  if(Array.isArray(material))return material.map(m=>faded(m,blend));
  let copy=ghosts.get(material);
  if(!copy){copy=material.clone();copy.transparent=true;copy.depthWrite=false;ghosts.set(material,copy);}
  copy.opacity=material.opacity*(1-blend);return copy;
 }
 function classify(camera){
  camera.updateWorldMatrix(true,false);camera.getWorldDirection(direction);camera.getWorldPosition(position);
  const view={position:position.toArray(),direction:direction.toArray(),orthographic:camera.isOrthographicCamera===true};
  const key=JSON.stringify(view);
  if(key===cameraKey)return;
  cameraKey=key;const rays=cutawayRays(points,view);
  for(const panel of panels){
   if(occludesInterior(panel.bounds,rays,hidden.has(panel.id)))hidden.add(panel.id);else hidden.delete(panel.id);
  }
 }
 function update({mode,camera,blend=1}){
  const cut=normalizeShellMode(mode)==='cutaway'&&blend>0;
  if(cut)classify(camera);
  for(const p of panels){
   const hide=cut&&hidden.has(p.id);
   p.mesh.visible=p.visible&&!(hide&&blend>=1);
   p.mesh.material=hide&&blend<1?faded(p.material,blend):p.material;
  }
  // Counts reflect actual ancestor visibility (notably the concealed dock
  // corridor); retained source meshes can be audited at full or cutaway.
  const visible=panels.filter(p=>visibleInHierarchy(p.mesh));
  return {mode:cut?'cutaway':'full',total:panels.length,generatedTotal:panels.filter(p=>p.kind==='generated').length,
   generatedVisible:visible.filter(p=>p.kind==='generated').length,
   authoredHidden:panels.filter(p=>p.kind==='authored'&&p.visible&&!p.mesh.visible).length,
   visible:visible.map(p=>p.id),hidden:panels.filter(p=>!p.mesh.visible).map(p=>p.id)};
 }
 // Preserve physical ray occlusion independent of a camera-hidden panel.
 function isPhysicalVisible(mesh){for(let o=mesh;o;o=o.parent)if(!(physicalVisibility.get(o)??o.visible))return false;return true;}
 return {update,isPhysicalVisible,dispose(){
  for(const p of panels){p.mesh.material=p.material;p.mesh.visible=p.visible;}
  for(const ghost of ghosts.values())ghost.dispose();ghosts.clear();
 }};
}
export function reportShellPresentation(status,preference,report){
 const values={shellMode:preference,shellEffective:report.mode,shellTotal:String(report.total),shellGeneratedTotal:String(report.generatedTotal),shellGeneratedVisible:String(report.generatedVisible),shellAuthoredHidden:String(report.authoredHidden),shellVisible:JSON.stringify(report.visible),shellHidden:JSON.stringify(report.hidden)};
 for(const [key,value] of Object.entries(values))if(status.dataset[key]!==value)status.dataset[key]=value;
}
