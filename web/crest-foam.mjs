import * as THREE from 'three';
// Visual-only, deterministic, localized crest foam. One bounded point draw;
// no added ocean triangles, textures, physics objects or gameplay state.
export const foamProfiles=Object.freeze({
 desktop:Object.freeze({cells:14,cap:168,pixelCap:18}),
 mobile:Object.freeze({cells:10,cap:84,pixelCap:12})
});
export const foamBirthStep=.24,foamMaxLifetime=1.65,foamSurfaceLift=.014;
const smooth=t=>{t=Math.min(1,Math.max(0,t));return t*t*(3-2*t)};
function random(bucket,index,channel){
 let n=Math.imul(bucket+1,0x85ebca6b)^Math.imul(index+1,0xc2b2ae35)^Math.imul(channel+1,0x27d4eb2d);
 n=Math.imul(n^(n>>>16),0x7feb352d);n=Math.imul(n^(n>>>15),0x846ca68b);
 return ((n^(n>>>16))>>>0)/4294967296;
}
// All-phase exclusion uses the actual transformed module footprints. The
// extra extent includes the full sprite diameter and the longest possible
// drift, so a sprite cannot cross the dock or hull even between updates.
export function foamPointClear(x,z,envelope,extent=0){
 return envelope.rects.every(r=>Math.hypot(Math.max(r.minX-x,0,x-r.maxX),Math.max(r.minZ-z,0,z-r.maxZ))>envelope.guard+envelope.fade+extent);
}
// A high local crest must actually be above both nearby samples and have a
// measurable steep face. This is a bounded visual breaking-like criterion,
// not a uniform particle population or a real ocean breaking-wave simulation.
export function crestCandidate(field,octaves,x,z,time,amplitude){
 const center=field(x,z,time);if(center<.50||!(amplitude>0))return null;
 const distance=.48;let best=null;
 for(let index=0;index<Math.min(2,octaves.length);index++){
  const band=octaves[index],back=field(x-band.dx*distance,z-band.dz*distance,time),front=field(x+band.dx*distance,z+band.dz*distance,time);
  const curvature=center-(back+front)*.5,steepness=amplitude*Math.max(center-back,center-front)/distance;
  if(center<back||center<front||curvature<.045||steepness<.047)continue;
  if(!best||steepness>best.steepness)best={band,center,curvature,steepness};
 }
 return best;
}
function locate(axis,n){
 let lo=0,hi=axis.length-1;while(hi-lo>1){const mid=(hi+lo)>>>1;if(axis[mid]>n)hi=mid;else lo=mid}
 return lo;
}
// Same two actual indexed triangles (a,c,b and b,c,d), not a continuous
// height approximation between vertices. Particles sit just above the
// displaced rendered surface rather than floating through or under its cells.
export function waterTriangleHeight(axis,x,z,height){
 const ix=locate(axis,x),iz=locate(axis,z),a=axis[ix],b=axis[ix+1],c=axis[iz],d=axis[iz+1];
 const u=(x-a)/(b-a),v=(z-c)/(d-c),hb=height(b,c),hc=height(a,d);
 return u+v<=1?height(a,c)*(1-u-v)+hb*u+hc*v:hb*(1-v)+hc*(1-u)+height(b,d)*(u+v-1);
}
function createBirths({field,octaves,envelope,span,settings,bucket,amplitude}){
 const time=bucket*foamBirthStep,half=span*.34,extent=half*2,results=[];
 for(let row=0;row<settings.cells;row++)for(let column=0;column<settings.cells;column++){
  const i=row*settings.cells+column,x=-half+(column+random(bucket,i,0))*extent/settings.cells,z=-half+(row+random(bucket,i,1))*extent/settings.cells;
  if(Math.hypot(x,z)>half||!foamPointClear(x,z,envelope,1.65))continue;
  const crest=crestCandidate(field,octaves,x,z,time,amplitude);if(!crest)continue;
  const {band}=crest,tx=-band.dz,tz=band.dx,emitter=bucket+':'+i;
  // Tiny correlated clusters straddle the crest, not independent white noise.
  for(let j=0;j<3;j++){
   const r=k=>random(bucket,i*3+j,k+2),along=(r(0)-.5)*.12,cross=(r(1)-.5)*.66;
   const px=x+band.dx*along+tx*cross,pz=z+band.dz*along+tz*cross;
   const lifetime=.85+.75*r(2),size=.16+.19*r(3),drift=band.groupSpeed*(.33+.15*r(4)),across=(r(5)-.5)*.22;
   const vx=band.dx*drift+tx*across,vz=band.dz*drift+tz*across;
   if(!foamPointClear(px,pz,envelope,size+Math.hypot(vx,vz)*lifetime))continue;
   results.push({emitter,x:px,z:pz,vx,vz,time,lifetime,size,opacity:.28+.22*r(6),rotation:r(7)*Math.PI*2,
    crestX:x,crestZ:z,crestHeight:crest.center,crestCurvature:crest.curvature,crestSteepness:crest.steepness});
  }
 }
 return results;
}
// Pure deterministic frame sampler: fixed birth buckets, time-derived drift
// and fade, cache only immutable birth lists. Seeking/resetting or drawing at
// different frame rates generates exactly the same particles at a given time.
export function createFoamSampler({field,octaves,envelope,axis,span,waterY,sampleHeight,profile}){
 const settings=foamProfiles[profile];if(!settings)throw Error('Unknown foam profile');
 const cache=new Map();let lastAmplitude=null,lastTime=null,lastFrame=null;
 function frame(time,amplitude){
  if(!Number.isFinite(time)||time<0||!Number.isFinite(amplitude)||amplitude<0)throw Error('Invalid foam time/amplitude');
  if(amplitude!==lastAmplitude){cache.clear();lastAmplitude=amplitude;lastTime=null}
  if(time===lastTime&&lastFrame)return lastFrame;
  lastTime=time;
  if(amplitude===0){lastFrame={particles:[],emitters:0};return lastFrame}
  const newest=Math.floor(time/foamBirthStep),oldest=Math.max(0,Math.ceil((time-foamMaxLifetime)/foamBirthStep));
  for(const bucket of cache.keys())if(bucket<oldest||bucket>newest)cache.delete(bucket);
  const particles=[],emitters=new Set(),heightCache=new Map();
  // Flecks in a cluster often occupy the same actual triangle. Reuse each
  // deterministic sampled mesh vertex within this frame; never retain old
  // heights between distinct times or share state between renderer instances.
  function height(x,z){
   let row=heightCache.get(x);if(!row){row=new Map();heightCache.set(x,row)}
   const old=row.get(z);if(old!==undefined)return old;
   const value=sampleHeight(x,z,time,amplitude,span,envelope);row.set(z,value);return value;
  }
  for(let bucket=newest;bucket>=oldest;bucket--){
   if(!cache.has(bucket))cache.set(bucket,createBirths({field,octaves,envelope,span,settings,bucket,amplitude}));
   for(const b of cache.get(bucket)){
    const age=time-b.time;if(age<0||age>=b.lifetime)continue;
    const opacity=b.opacity*smooth(age/.15)*(1-smooth((age-b.lifetime*.25)/(b.lifetime*.75)));if(opacity<.005)continue;
    const x=b.x+b.vx*age,z=b.z+b.vz*age;
    if(Math.hypot(x,z)>span*.36||!foamPointClear(x,z,envelope,b.size))continue;
    const y=waterY+waterTriangleHeight(axis,x,z,height)+foamSurfaceLift;
    particles.push({...b,spawnX:b.x,spawnZ:b.z,x,y,z,age,opacity});emitters.add(b.emitter);
    if(particles.length===settings.cap){lastFrame={particles,emitters:emitters.size};return lastFrame}
   }
  }
  lastFrame={particles,emitters:emitters.size};return lastFrame;
 }
 return {frame,cap:settings.cap};
}
export function createCrestFoam({field,octaves,envelope,axis,span,waterY,sampleHeight,profile}){
 const settings=foamProfiles[profile],sampler=createFoamSampler({field,octaves,envelope,axis,span,waterY,sampleHeight,profile});
 const geometry=new THREE.BufferGeometry(),positions=new Float32Array(settings.cap*3),sizes=new Float32Array(settings.cap),alphas=new Float32Array(settings.cap),angles=new Float32Array(settings.cap);
 for(const [name,values,itemSize] of [['position',positions,3],['size',sizes,1],['alpha',alphas,1],['angle',angles,1]])geometry.setAttribute(name,new THREE.BufferAttribute(values,itemSize).setUsage(THREE.DynamicDrawUsage));
 geometry.setDrawRange(0,0);
 const material=new THREE.ShaderMaterial({transparent:true,depthTest:true,depthWrite:false,uniforms:{pixelHeight:{value:1},pixelCap:{value:settings.pixelCap}},
  vertexShader:`
   attribute float size;attribute float alpha;attribute float angle;uniform float pixelHeight;uniform float pixelCap;varying float opacity;varying float rotation;
   void main(){vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.0);gl_Position=p;opacity=alpha;rotation=angle;
    gl_PointSize=clamp(size*abs(projectionMatrix[1][1])*pixelHeight*.5/max(abs(p.w),.2),1.0,pixelCap);}
  `,fragmentShader:`
   varying float opacity;varying float rotation;
   void main(){vec2 p=gl_PointCoord*2.0-1.0;float s=sin(rotation),c=cos(rotation);vec2 q=mat2(c,-s,s,c)*p;
    float edge=dot(q*vec2(.92,1.8),q*vec2(.92,1.8));float soft=1.0-smoothstep(.16,1.0,edge);
    if(soft<.02)discard;gl_FragColor=vec4(.77,.90,.88,soft*opacity);
    #include <colorspace_fragment>
   }
  `});
 const object=new THREE.Points(geometry,material);object.name='ocean-crest-foam';object.visible=false;object.frustumCulled=false;
 let lastFrame=null,disposed=false;
 function update(time,amplitude,pixelHeight){
  if(disposed)return {particles:0,emitters:0};
  material.uniforms.pixelHeight.value=Math.max(1,pixelHeight);const next=sampler.frame(time,amplitude);
  if(next!==lastFrame){const {particles}=next;for(let i=0;i<particles.length;i++){
   const p=particles[i];positions[i*3]=p.x;positions[i*3+1]=p.y;positions[i*3+2]=p.z;sizes[i]=p.size;alphas[i]=p.opacity;angles[i]=p.rotation;
  }
  for(const name of ['position','size','alpha','angle'])geometry.attributes[name].needsUpdate=true;
  geometry.setDrawRange(0,particles.length);lastFrame=next;}
  object.visible=next.particles.length>0;
  return {particles:next.particles.length,emitters:next.emitters};
 }
 return {object,update,cap:settings.cap,dispose(){if(disposed)return;disposed=true;object.visible=false;geometry.setDrawRange(0,0);geometry.dispose();material.dispose();}};
}
