// Presentation-only room shell. Actual layout/collision geometry is authoritative.
// Use single planar infill faces rather than intersecting solid decorative boxes.
// Corridor extents meet room wall/ceiling spans at their shared boundary and the
// side planes are recessed slightly behind authored jamb edges.
import * as THREE from 'three';
export const jambReveal=.012;
const wallY=1.55,wallHeight=2.85,ceilingY=3;
const offset=(room,side)=>room.id==='bedroom'&&side==='north'?.234:.04;
const boundary=(room,side)=>{const q=room.interior;
 switch(side){case'west':return q.minX-offset(room,side);case'east':return q.maxX+offset(room,side);case'north':return q.minZ-offset(room,side);case'south':return q.maxZ+offset(room,side);default:throw Error('Unknown boundary '+side);}
};
export function createPlayerShell(layout){
 const shell=new THREE.Group();shell.name='player-infill';
 const roomShells=new Map(),corridorShells=[],shellMaterial=new THREE.MeshStandardMaterial({color:0xc6d2c9,roughness:.8,transparent:true,side:THREE.DoubleSide});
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
 const door=new THREE.Group();door.name='exterior-door';const gateMaterial=new THREE.MeshStandardMaterial({color:0x5b8989,roughness:.57});
 const [doorX,,doorZ]=layout.door.position;
 const gate=new THREE.Mesh(new THREE.BoxGeometry(.12,2.85,2*(layout.door.width+.23+.08)),gateMaterial);gate.name='gate-panel';gate.position.set(doorX,wallY,doorZ);door.add(gate);
 return {shell,roomShells,corridorShells,shellMaterial,door,doorX,doorZ};
}
