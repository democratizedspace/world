import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {createVisualOcean,nearSegments,compactNearSegments,outerSegments,oceanCoordinates,oceanTriangleBudget,sampleVisualHeight,noiseOctaves,foundationEnvelope,foundationResponse,foundationClearance,waveField,localPhaseSpeed} from '../web/visual-ocean.mjs';
const layout=JSON.parse(readFileSync('assets/manifests/homestead-layout.json'));
const roots=await Promise.all([layout.starter,...layout.modules].map(async mod=>{
 const model=await new GLTFLoader().parseAsync(Uint8Array.from(readFileSync(mod.runtime)).buffer,'');
 const root=model.scene;root.name=mod.id;root.position.fromArray(mod.origin);root.updateMatrixWorld(true);return root;
}));
test('adaptive desktop and mobile grids use one shared, continuous, bounded indexed surface to the horizon',()=>{
 const {nearSpan,horizonSpan,waterY}=layout.ocean;
 for(const compact of [false,true]){
  const {objects,material,foam,triangleCount,profile}=createVisualOcean(layout,{compact,roots}),[o]=objects,positions=o.geometry.attributes.position,indices=o.geometry.index;
  const inner=compact?compactNearSegments:nearSegments,n=inner+2*outerSegments+1;
  assert.equal(objects.length,1);assert.equal(profile,compact?'mobile':'desktop');assert.equal(o.name,'ocean-surface');assert.equal(o.position.y,waterY);assert.equal(positions.count,n*n);assert.equal(indices.count,triangleCount*3);
  assert.equal(triangleCount,oceanTriangleBudget[profile]);assert.equal(triangleCount,compact?56448:86528);
  const axis=oceanCoordinates(nearSpan,horizonSpan,inner);
  assert.equal(axis.length,n);assert.equal(axis[0],-horizonSpan/2);assert.equal(axis.at(-1),horizonSpan/2);
  assert.equal(axis[outerSegments],-nearSpan/2);assert.equal(axis[n-outerSegments-1],nearSpan/2);
  let last=nearSpan/inner;
  for(let i=n-outerSegments;i<n;i++){const step=axis[i]-axis[i-1];assert.ok(step>=last-1e-8);last=step;}
  assert.ok(last>nearSpan/inner*10,'far cells are adaptively coarse, not unlimited tessellation');
  for(let i=1;i<n;i++)assert.ok(axis[i]>axis[i-1]);
  for(let z=0;z<n;z++)for(let x=0;x<n;x++){const i=z*n+x;assert.ok(Math.abs(positions.getX(i)-axis[x])<.0001);assert.ok(Math.abs(positions.getZ(i)-axis[z])<.0001);assert.equal(positions.getY(i),0);}
  const edges=new Map(),push=(a,b)=>{const key=a<b?a+':'+b:b+':'+a;edges.set(key,(edges.get(key)||0)+1)};
  for(let i=0;i<indices.count;i+=3){const [a,b,c]=[indices.getX(i),indices.getX(i+1),indices.getX(i+2)];assert.ok(a!==b&&b!==c&&c!==a&&a<n*n&&b<n*n&&c<n*n);
   const dx1=positions.getX(b)-positions.getX(a),dz1=positions.getZ(b)-positions.getZ(a),dx2=positions.getX(c)-positions.getX(a),dz2=positions.getZ(c)-positions.getZ(a);assert.ok(dz1*dx2-dx1*dz2>0,'nondegenerate upward winding');
   push(a,b);push(b,c);push(c,a);
  }
  let boundary=0;for(const [key,count] of edges){assert.ok(count===1||count===2);if(count===1){boundary++;const [a,b]=key.split(':').map(Number),ax=a%n,bx=b%n,az=Math.floor(a/n),bz=Math.floor(b/n);assert.ok((ax===bx&&(ax===0||ax===n-1))||(az===bz&&(az===0||az===n-1)),'unshared edge inside grid / T junction')}}
  assert.equal(boundary,4*(n-1)); // every interior edge has exactly two incident triangles
  o.geometry.dispose();material.dispose();foam.dispose();
 }
 assert.throws(()=>oceanCoordinates(100,100,160),/dimensions/);assert.throws(()=>oceanCoordinates(100,1800,3),/dimensions/);assert.throws(()=>oceanCoordinates(100,110,160),/monotonic/);
 const expanded=oceanCoordinates(100,1e10,160);assert.equal(expanded.at(-1),5e9);assert.ok(expanded.every((x,i)=>!i||x>expanded[i-1]));
});
test('one shared world-space GPU/CPU field has bounded vertex motion, no square seam and exactly calm reduced surface',()=>{
 const {objects,material}=createVisualOcean(layout,{roots}),[o]=objects;const positions=o.geometry.attributes.position;
 assert.equal(noiseOctaves.length,3);assert.ok(Math.abs(noiseOctaves.reduce((sum,w)=>sum+w.weight,0)-1)<1e-9);assert.equal(new Set(noiseOctaves.map(w=>w.seed)).size,3);
 assert.match(material.fragmentShader,/float elevation=waveStrength>0\.0\?waveField\(wpos\.xz\):0\.0/);assert.match(material.vertexShader,/waterDamping=foundationResponse\(p\.xz\)/);assert.match(material.vertexShader,/p\.y\+=visualAmplitude\*base\*fade\*waterDamping/);assert.match(material.fragmentShader,/waveStrength=.*\*waterDamping/);
 assert.match(material.vertexShader,/smoothstep\(nearSpan\*\.32,nearSpan\*\.70,length\(p\)\)/);assert.doesNotMatch(material.vertexShader,/isNear/);
 for(const term of noiseOctaves)assert.ok(material.vertexShader.includes(`time*vec2(${term.vx},${term.vz})`));
 assert.match(material.fragmentShader,/cross\(dFdx\(surface\),dFdy\(surface\)\)/);assert.doesNotMatch(material.fragmentShader,/cross\(dFdx\(wpos\)/);
 let crest=-Infinity,trough=Infinity,changed=0,aroundDock=0;const amp=layout.ocean.maxVisualAmplitude,span=layout.ocean.nearSpan,envelope=material.userData.foundationEnvelope;
 for(let i=0;i<positions.count;i++){
  const x=positions.getX(i),z=positions.getZ(i),a=sampleVisualHeight(x,z,0,amp,span,envelope),b=sampleVisualHeight(x,z,1.4,amp,span,envelope);
  assert.ok(Math.abs(a)<=amp+1e-9&&Math.abs(b)<=amp+1e-9);assert.equal(Math.abs(sampleVisualHeight(x,z,1.4,0,span,envelope)),0);
  if(x>11&&x<27&&z>-14&&z<1&&foundationResponse(x,z,envelope)===1){crest=Math.max(crest,a,b);trough=Math.min(trough,a,b);aroundDock++;if(Math.abs(a-b)>.08)changed++;}
 }
 assert.ok(aroundDock>200&&changed/aroundDock>.35);assert.ok(crest>.18&&trough<-.18,JSON.stringify({crest,trough,changed,aroundDock}));assert.ok(layout.ocean.waterY+crest<-.65,'wave must stay below fixed deck');
 for(const x of [-span/2,span/2]){
  const left=sampleVisualHeight(x-.00001,0,1,amp,span,envelope),right=sampleVisualHeight(x+.00001,0,1,amp,span,envelope);assert.ok(Math.abs(left-right)<.00002,'same field across old square boundary');
  assert.notEqual(sampleVisualHeight(x,0,1,amp,span,envelope),0,'no flat former near-square seam');
 }
 for(const x of [-span*.70,span*.70,layout.ocean.horizonSpan/2])assert.equal(Math.abs(sampleVisualHeight(x,0,1,amp,span,envelope)),0,'smooth radial decay to stable horizon');
 o.geometry.dispose();material.dispose();
});

test('every actual water triangle overlapping any transformed module footprint has a phase-independent underside clearance',()=>{
 const {waterY,maxVisualAmplitude,nearSpan}=layout.ocean;
 assert.throws(()=>foundationEnvelope(layout,[],nearSegments),/Six actual/);
 const duplicate=[...roots.slice(0,-1),roots[0]];assert.throws(()=>foundationEnvelope(layout,duplicate,nearSegments),/Six actual/);
 const low=roots[0].clone(true);low.position.y=-.05;assert.throws(()=>foundationEnvelope(layout,[low,...roots.slice(1)],nearSegments),/clearance envelope/);
 const far=roots[0].clone(true);far.position.x=nearSpan;assert.throws(()=>foundationEnvelope(layout,[far,...roots.slice(1)],nearSegments),/clearance envelope/);
 for(const compact of [false,true]){
  const {objects,material}=createVisualOcean(layout,{compact,roots}),[mesh]=objects,{geometry}=mesh,envelope=material.userData.foundationEnvelope;
  assert.equal(envelope.rects.length,6);assert.ok(envelope.rects.every(r=>Math.abs(r.minY+.81)<1e-5));
  assert.deepEqual(material.uniforms.foundationScales.value,envelope.rects.map(r=>r.scale));
  assert.deepEqual(material.uniforms.foundationRects.value.map(r=>r.toArray()),envelope.rects.map(r=>[r.minX,r.minZ,r.maxX,r.maxZ]));
  assert.equal(material.uniforms.foundationGuard.value,envelope.guard);assert.equal(material.uniforms.foundationFade.value,envelope.fade);
  const p=geometry.attributes.position,index=geometry.index,counts=new Map(envelope.rects.map(r=>[r.id,0]));
  const bound=Array.from({length:p.count},(_,i)=>waterY+maxVisualAmplitude*foundationResponse(p.getX(i),p.getZ(i),envelope));
  for(let i=0;i<index.count;i+=3){
   const ids=[index.getX(i),index.getX(i+1),index.getX(i+2)],xs=ids.map(j=>p.getX(j)),zs=ids.map(j=>p.getZ(j));
   // Conservative triangle AABB intersection covers every actual projected
   // overlap. Linear GPU interpolation cannot exceed maximum vertex height.
   for(const r of envelope.rects){
    if(Math.max(...xs)<r.minX||Math.min(...xs)>r.maxX||Math.max(...zs)<r.minZ||Math.min(...zs)>r.maxZ)continue;
    counts.set(r.id,counts.get(r.id)+1);
    assert.ok(Math.max(...ids.map(j=>bound[j]))<=r.minY-foundationClearance+1e-8, r.id+' phase-independent clearance');
   }
  }
  assert.ok([...counts.values()].every(n=>n>50));assert.equal(foundationResponse(40,0,envelope),1);
  const r=envelope.rects[0],x=r.maxX+envelope.guard, z=(r.minZ+r.maxZ)/2;
  assert.ok(Math.abs(foundationResponse(x,z,envelope)-r.scale)<1e-8);
  assert.ok(foundationResponse(x+envelope.fade*.5,z,envelope)>r.scale);
  console.log('WORLD_WATER_CLEARANCE_ENVELOPE=PASS',compact?'mobile':'desktop',Object.fromEntries(counts));
  geometry.dispose();material.dispose();
 }
});

// No sustained repeating swell bands, at any of 36 headings or six lags.
test('advected noise does not phase-lock into repeating stripes across headings and times',()=>{
 for(const time of [0,1.4,3.77]){
  let maximum=0;
  for(let heading=0;heading<36;heading++)for(const lag of [6,8,10,12,14,16]){
   const theta=heading*Math.PI/18,dx=lag*Math.cos(theta),dz=lag*Math.sin(theta);
   let ab=0,aa=0,bb=0;
   for(let x=-24;x<24;x++)for(let z=-24;z<24;z++){
    const a=waveField(x,z,time),b=waveField(x+dx,z+dz,time);ab+=a*b;aa+=a*a;bb+=b*b;
   }
   maximum=Math.max(maximum,Math.abs(ab/Math.sqrt(aa*bb)));
  }
  assert.ok(maximum<.25,'directional long-lag correlation: '+maximum);
  console.log('WORLD_WATER_LONG_LAG_CORRELATION',time,maximum);
 }
 // First derivative is continuous through a known lattice boundary at x=z=t=0.
 const h=1e-4;
 for(const axis of [[1,0],[0,1]]){
  const center=waveField(0,0,0),left=waveField(-h*axis[0],-h*axis[1],0),right=waveField(h*axis[0],h*axis[1],0);
  assert.ok(Math.abs((center-left)/h-(right-center)/h)<.002);
 }
});


// Broader coherent swells must occupy physical surface area, not merely
// recolor or amplify uniform short-frequency crests. Retain the two smaller
// scales, then measure actual height correlation at short and long distances.
test('broad coherent swell patches coexist with metre and sub-metre ripples',()=>{
 const scales=noiseOctaves.map(o=>[1/Math.hypot(o.xx,o.xz),1/Math.hypot(o.zx,o.zz)]);
 assert.ok(scales[0].every(s=>s>=3.7&&s<=5));
 assert.ok(scales[1].every(s=>s>=.9&&s<=1.1));
 assert.ok(scales[2].every(s=>s>=.5&&s<=.7));
 assert.ok(noiseOctaves[1].weight+noiseOctaves[2].weight>=.30);
 for(const time of [0,1.4,3.77]){
  const correlation=lag=>{
   let mean=0;
   for(let heading=0;heading<12;heading++){
    const theta=heading*Math.PI/6,dx=lag*Math.cos(theta),dz=lag*Math.sin(theta);
    let ab=0,aa=0,bb=0;
    for(let x=-24;x<24;x+=.75)for(let z=-24;z<24;z+=.75){
     const a=waveField(x,z,time),b=waveField(x+dx,z+dz,time);ab+=a*b;aa+=a*a;bb+=b*b;
    }
    mean+=ab/Math.sqrt(aa*bb)/12;
   }
   return mean;
  };
  const broad=correlation(2),far=correlation(6);
  assert.ok(broad>.5&&broad<.75,'actual coherence across two metres: '+broad);
  assert.ok(Math.abs(far)<.15,'no repeated six-metre band: '+far);
  console.log('WORLD_WATER_SPATIAL_COHERENCE',time,broad,far);
 }
});

// Separate bands obey wavelength-dependent phase/group propagation, and a
// band itself varies in speed across a travelling packet rather than a
// uniform global time multiplier. Verify the shared CPU/GPU packet terms.
test('dispersive bands have distinct directions and spatially varying bounded phase speeds',()=>{
 const {foam,objects,material}=createVisualOcean(layout,{roots});
 assert.equal(new Set(noiseOctaves.map(o=>o.wavelength)).size,3);
 assert.equal(new Set(noiseOctaves.map(o=>o.phaseSpeed)).size,3);
 for(const [i,o] of noiseOctaves.entries()){
  assert.ok(Math.abs(Math.hypot(o.dx,o.dz)-1)<1e-12);
  assert.ok(Math.abs(o.phaseSpeed-Math.sqrt(9.81*o.wavelength/(2*Math.PI)))<1e-12);
  assert.equal(o.groupSpeed,o.phaseSpeed/2);
  for(const other of noiseOctaves.slice(i+1))assert.ok(o.phaseSpeed>other.phaseSpeed&&Math.abs(o.dx*other.dx+o.dz*other.dz)<.93);
  const warp=o.packetShift*o.packetK;assert.ok(warp>0&&warp<1,'nonfolding packet map');
  const lower=o.phaseSpeed*(1+warp/2)/(1+warp),upper=o.phaseSpeed*(1-warp/2)/(1-warp);
  let min=Infinity,max=-Infinity;
  for(const t of [0,1.4,3.77])for(let x=-18;x<=18;x++)for(let z=-18;z<=18;z++){
   const value=localPhaseSpeed(o,x,z,t);
   assert.ok(value>=lower-1e-12&&value<=upper+1e-12);
   min=Math.min(min,value);max=Math.max(max,value);
  }
  assert.ok(min<o.phaseSpeed*.90&&max>o.phaseSpeed*1.25&&min>0,JSON.stringify({wavelength:o.wavelength,min,max}));
  // Track a constant actual advected coordinate numerically under spatial
  // modulation; its speed is not merely the time derivative at a fixed point.
  const coordinate=(x,z,t)=>x*o.dx+z*o.dz-o.phaseSpeed*t-o.packetShift*Math.sin(o.gx*x+o.gz*z+o.gt*t+o.offset);
  for(const [x,z,t] of [[0,0,0],[4,-3,1.4],[-7,9,3.77]]){
   const dt=1e-5,target=coordinate(x,z,t);let lo=0,hi=upper*dt*1.01;
   for(let j=0;j<40;j++){const m=(lo+hi)/2;if(coordinate(x+o.dx*m,z+o.dz*m,t+dt)>target)hi=m;else lo=m;}
   assert.ok(Math.abs((lo+hi)/2/dt-localPhaseSpeed(o,x,z,t))<1e-3,'tracked crest coordinate derivative');
  }
  assert.ok(material.vertexShader.includes(`vec2(${o.px},${o.pz})*sin(dot(p,vec2(${o.gx},${o.gz}))+time*(${o.gt})+${o.offset})`));
  assert.ok(material.fragmentShader.includes(`vec2(${o.px},${o.pz})*sin(dot(p,vec2(${o.gx},${o.gz}))+time*(${o.gt})+${o.offset})`));
  console.log('WORLD_WAVE_PACKET_SPEED',o.wavelength,o.phaseSpeed,o.groupSpeed,min,max);
 }
 objects[0].geometry.dispose();material.dispose();foam.dispose();
});
