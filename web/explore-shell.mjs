// Presentation-only room shell. Actual layout/collision geometry is authoritative.
// Use single planar infill faces rather than intersecting solid decorative boxes.
// Corridor extents meet room wall/ceiling spans at their shared boundary and the
// side planes are recessed slightly behind authored jamb edges.
import * as THREE from 'three';
import {doorPose} from './door-motion.mjs';
export const jambReveal=.012;
const wallY=1.55,wallHeight=2.85,ceilingY=3;
const offset=(room,side)=>room.id==='bedroom'&&side==='north'?.234:.04;
const boundary=(room,side)=>{const q=room.interior;
 switch(side){case'west':return q.minX-offset(room,side);case'east':return q.maxX+offset(room,side);case'north':return q.minZ-offset(room,side);case'south':return q.maxZ+offset(room,side);default:throw Error('Unknown boundary '+side);}
};
export function createPlayerShell(layout,{includeDoors=true}={}){
 const shell=new THREE.Group();shell.name='player-infill';
 const roomShells=new Map(),corridorShells=[],shellMaterial=new THREE.MeshStandardMaterial({color:0xc6d2c9,roughness:.8,side:THREE.DoubleSide});
 const plane=(group,name,x,y,z,w,h,axis)=>{
  if(w<=.02||h<=.02)return;
  const o=new THREE.Mesh(new THREE.PlaneGeometry(w,h),shellMaterial);
  o.name=name;o.position.set(x,y,z);
  if(axis==='x')o.rotation.y=Math.PI/2;else if(axis==='y')o.rotation.x=-Math.PI/2;
  group.add(o);
 };
 for(const r of layout.rooms){if(r.id==='dock')continue;
  const group=new THREE.Group();group.name=r.id;roomShells.set(r.id,group);shell.add(group);
  const x0=boundary(r,'west'),x1=boundary(r,'east'),z0=boundary(r,'north'),z1=boundary(r,'south');
  const edges=[['west','x',x0,z0,z1],['east','x',x1,z0,z1],['north','z',z0,x0,x1],['south','z',z1,x0,x1]];
  for(const [side,axis,pos,min,max] of edges){
   const port=r.anchors.find(a=>a.id===side||(r.id==='bedroom'&&side==='north'&&a.id==='rear-door'));
   const center=port?port.position[axis==='x'?2:0]+r.origin[axis==='x'?2:0]:0;
   const half=port?port.clearWidth/2+jambReveal:0;
   const spans=port?[[min,center-half],[center+half,max]]:[[min,max]];
   for(const [i,[a,b]] of spans.entries())if(b>a){
    axis==='x'?plane(group,side+'-'+i,pos,wallY,(a+b)/2,b-a,wallHeight,'x'):plane(group,side+'-'+i,(a+b)/2,wallY,pos,b-a,wallHeight,'z');
   }
  }
  plane(group,'ceiling',(x0+x1)/2,ceilingY,(z0+z1)/2,x1-x0,z1-z0,'y');
 }
 for(const c of layout.connections){
  const a=layout.rooms.find(r=>r.id===c.a),b=layout.rooms.find(r=>r.id===c.b),axis=c.normal[0]?'x':'z';
  const side=axis==='x'?(c.normal[0]>0?'east':'west'):(c.normal[2]>0?'south':'north');
  const opposite={east:'west',west:'east',south:'north',north:'south'}[side];
  // At the open dock stop at the actual deck boundary, not a fictitious room.
  const end=(r,s)=>r.id==='dock'?(axis==='x'?r.deck[s==='west'?'minX':'maxX']:r.deck[s==='north'?'minZ':'maxZ']):boundary(r,s);
  const ends=[end(a,side),end(b,opposite)].sort((x,y)=>x-y),lo=ends[0],hi=ends[1];
  const half=c.width+.23+jambReveal,center=c.position[axis==='x'?2:0],mid=(lo+hi)/2;
  const group=new THREE.Group();group.name=c.id;corridorShells.push(group);shell.add(group);
  if(axis==='x'){
   plane(group,'left',mid,wallY,center-half,hi-lo,wallHeight,'z');
   plane(group,'right',mid,wallY,center+half,hi-lo,wallHeight,'z');
   plane(group,'ceiling',mid,ceilingY,center,hi-lo,2*half,'y');
  }else{
   plane(group,'left',center-half,wallY,mid,hi-lo,wallHeight,'x');
   plane(group,'right',center+half,wallY,mid,hi-lo,wallHeight,'x');
   plane(group,'ceiling',center,ceilingY,mid,2*half,hi-lo,'y');
  }
 }
 return {shell,roomShells,corridorShells,shellMaterial,doorGroups:includeDoors?createDoorVisuals(layout.doors):new Map()};
}


// One exact solid surface per face. The recessed-looking grip is a flush
// color patch tessellated into the leaf itself, never a second overlay plane.
function leafGeometry(d){
 const positions=[],colors=[],base=new THREE.Color(0x4d7779),grip=new THREE.Color(0x233f43);
 const w=d.width/2,h=d.height/2,t=d.depth/2,gx=-w+.18,gy=.13,gw=.0275;
 const xxx=[-w,gx-gw,gx+gw,w],yyy=[-h,-gy,gy,h];
 const quad=(a,b,c,e,color)=>{for(const point of [a,b,c,a,c,e]){positions.push(...point);colors.push(color.r,color.g,color.b)}};
 for(const sign of [-1,1])for(let i=0;i<3;i++)for(let j=0;j<3;j++){
  const [x0,x1]=xxx.slice(i,i+2),[y0,y1]=yyy.slice(j,j+2),z=sign*t;
  const q=[[x0,y0,z],[x1,y0,z],[x1,y1,z],[x0,y1,z]];
  if(sign<0)q.reverse();
  quad(...q,i===1&&j===1?grip:base);
 }
 // Match edge subdivisions with the painted faces: closed opaque solid.
 for(let j=0;j<3;j++){const [y0,y1]=yyy.slice(j,j+2);
  quad([-w,y0,-t],[-w,y0,t],[-w,y1,t],[-w,y1,-t],base);
  quad([ w,y0, t],[ w,y0,-t],[ w,y1,-t],[ w,y1,t],base);
 }
 for(let i=0;i<3;i++){const [x0,x1]=xxx.slice(i,i+2);
  quad([x0,h,t],[x1,h,t],[x1,h,-t],[x0,h,-t],base);
  quad([x0,-h,-t],[x1,-h,-t],[x1,-h,t],[x0,-h,t],base);
 }
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geometry.computeVertexNormals();return geometry;
}
export function createDoorVisuals(doors){
 const groups=new Map(),leafMaterial=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.62}),
  frameMaterial=new THREE.MeshStandardMaterial({color:0x233f43,roughness:.72});
 const box=(group,name,x,y,z,w,h,d)=>{const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),frameMaterial);mesh.name=name;mesh.position.set(x,y,z);group.add(mesh)};
 for(const d of doors){
  const root=new THREE.Group(),leaf=new THREE.Mesh(leafGeometry(d),leafMaterial);
  root.name='interactive-door:'+d.id;leaf.name='sliding-leaf';root.position.set(d.position[0],0,d.position[2]);
  root.rotation.y=Math.atan2(-d.tangent[1],d.tangent[0]);root.add(leaf);
  const p=doorPose(d),pocketWidth=d.travel+.005,pocketX=d.width/2+.085+pocketWidth/2,offset=d.depth/2+.032;
  for(const sign of [-1,1])box(root,'pocket-panel-'+sign,pocketX,p.y,sign*offset,pocketWidth,d.height+.025,.025);
  // Nonoverlapping ends and trim; no same-facing planar overlap at joints.
  box(root,'pocket-end',pocketX+pocketWidth/2+.019,p.y,0,.036,d.height+.025,2*offset+.025);
  box(root,'frame-jamb',-d.width/2-.038,p.y,0,.056,d.height,.18);
  box(root,'frame-header',0,d.bottom+d.height+.036,0,d.width+.08,.048,.18);
  groups.set(d.id,{root,leaf});
 }
 syncDoorVisuals(groups,doors);return groups;
}
export function syncDoorVisuals(groups,doors){
 for(const d of doors){const {leaf}=groups.get(d.id),p=doorPose(d);leaf.position.set(p.slide,p.y,0)}
}
export function exteriorMeshesFor(geometry){
 const exterior=[];
 for(const [id,g] of geometry)if(id!=='dock')g.traverse(o=>{
  const n=o.name.toLowerCase().replaceAll(' ','_');
  if(o.isMesh&&(/^(?:buoyant_base_visual|perimeter_deck)$/.test(n)||/_(?:visual_base|perimeter_deck)$/.test(n)))exterior.push(o);
 });return exterior;
}
export function setPlayRevealVisibility(geometry,exteriors,revealed){
 for(const [id,g] of geometry)g.visible=revealed||id!=='dock';
 for(const o of exteriors)o.visible=revealed;
}

// Nonphysical God View location marker. It intentionally stays legible above
// the full shell as a map marker; neither core nor glow writes depth, casts
// shadows, participates in collision or illuminates the authored scene.
export function createGodMarker(){
 const root=new THREE.Group();root.name='god-player-marker';root.visible=false;root.userData.nonPhysical=true;
 const core=new THREE.Mesh(new THREE.SphereGeometry(.22,12,8),new THREE.MeshBasicMaterial({color:0x8affd9,toneMapped:false,depthTest:false,depthWrite:false}));core.name='god-player-nonphysical-sphere';core.renderOrder=100;
 const size=32,data=new Uint8Array(size*size*4);for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const d=Math.hypot((x+.5-size/2)/(size/2),(y+.5-size/2)/(size/2)),i=(y*size+x)*4;
  data[i]=data[i+1]=data[i+2]=255;data[i+3]=Math.round(128*Math.max(0,1-d)**2);
 }
 const tex=new THREE.DataTexture(data,size,size,THREE.RGBAFormat);tex.needsUpdate=true;tex.magFilter=THREE.LinearFilter;
 const glow=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,color:0x49ffc5,transparent:true,depthTest:false,depthWrite:false,toneMapped:false,blending:THREE.AdditiveBlending}));glow.name='god-player-marker-halo';glow.scale.set(1.15,1.15,1);glow.renderOrder=101;
 root.add(core,glow);
 return {root,update(player,visible){root.position.set(player.x,player.y+.32,player.z);root.visible=visible;},dispose(){core.geometry.dispose();core.material.dispose();glow.material.dispose();tex.dispose();}};
}
