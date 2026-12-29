import * as THREE from 'three';
import {createCrestFoam} from './crest-foam.mjs';
// Three non-periodic wave bands; wavelengths and directions are visual
// representatives, not marine engineering measurements. Deep-water dispersion
// c=sqrt(g/k), group speed c/2. A bounded longer travelling packet modulates
// each band in world space: adjacent crests need not advance at the same speed.
const gravity=9.81,tau=2*Math.PI;
function dispersiveOctave({xx,xz,zx,zz,wavelength,heading,weight,seed}){
 const dx=Math.cos(heading),dz=Math.sin(heading),phaseSpeed=Math.sqrt(gravity*wavelength/tau),groupSpeed=phaseSpeed/2;
 const packetLength=wavelength*3.4,packetK=tau/packetLength,packetShift=wavelength*.22;
 const qx=xx*dx+xz*dz,qz=zx*dx+zz*dz;
 return Object.freeze({xx,xz,zx,zz,wavelength,dx,dz,phaseSpeed,groupSpeed,packetLength,packetK,packetShift,
  vx:-qx*phaseSpeed,vz:-qz*phaseSpeed,px:-qx*packetShift,pz:-qz*packetShift,
  gx:packetK*(dx-.33*dz),gz:packetK*(dz+.33*dx),gt:-packetK*groupSpeed,offset:seed*.73,weight,seed});
}
export const noiseOctaves=Object.freeze([
 {xx:.24,xz:.10,zx:-.11,zz:.185,wavelength:4.2,heading:3.02,weight:.66,seed:3},
 {xx:.63,xz:-.79,zx:.79,zz:.63,wavelength:1.0,heading:-1.23,weight:.24,seed:7},
 {xx:1.29,xz:1.11,zx:-1.11,zz:1.29,wavelength:.60,heading:-2.13,weight:.10,seed:11}
].map(dispersiveOctave));
// Local longitudinal speed of a constant advected noise coordinate. For
// s - c*t - shift*sin(k*s - k*cGroup*t + crossPhase) = constant, implicit
// differentiation includes the spatial warp as well as its time derivative.
// packetK*packetShift < 1 keeps the map smooth and strictly invertible.
export function localPhaseSpeed(octave,x,z,time){
 const phase=octave.gx*x+octave.gz*z+octave.gt*time+octave.offset,cos=Math.cos(phase);
 return (octave.phaseSpeed+octave.packetShift*octave.gt*cos)/(1-octave.packetShift*octave.packetK*cos);
}
export const nearSegments=160,compactNearSegments=120,outerSegments=24;
export const oceanTriangleBudget=Object.freeze({desktop:86528,mobile:56448});
const smooth=t=>{t=Math.min(1,Math.max(0,t));return t*t*(3-2*t)};
const quintic=t=>t*t*t*(t*(t*6-15)+10);
const mix=(a,b,t)=>a+(b-a)*t;
const mod=(x,n)=>x-n*Math.floor(x/n);
// Exact small-integer arithmetic in both JS and highp GLSL, no sine hash
// precision differences. The noise lattice period lies beyond active waves.
function lattice(x,z,seed){
 x=mod(x+seed*17,251);z=mod(z+seed*29,251);
 const n=mod(x*73+z*149,251);
 return mod(n*n+x*31+z*47+19,251)*.008-1;
}
function valueNoise(x,z,seed){
 const a=Math.floor(x),b=Math.floor(z),u=quintic(x-a),v=quintic(z-b);
 return mix(mix(lattice(a,b,seed),lattice(a+1,b,seed),u),mix(lattice(a,b+1,seed),lattice(a+1,b+1,seed),u),v);
}
// Quintic interpolation is C2 across cell boundaries. A smooth bounded
// remapping restores broad crests/troughs without hard clipping.
export function waveField(x,z,time){
 const h=noiseOctaves.reduce((sum,w)=>{
  const packet=Math.sin(w.gx*x+w.gz*z+w.gt*time+w.offset);
  return sum+w.weight*valueNoise(x*w.xx+z*w.xz+w.vx*time+w.px*packet,x*w.zx+z*w.zz+w.vz*time+w.pz*packet,w.seed);
 },0);
 return Math.sin(h*Math.PI/2);
}
export function foundationResponse(x,z,envelope){
 if(!envelope)return 1;
 let response=1;for(const r of envelope.rects){
  const distance=Math.hypot(Math.max(r.minX-x,0,x-r.maxX),Math.max(r.minZ-z,0,z-r.maxZ));
  response=Math.min(response,r.scale+(1-r.scale)*smooth((distance-envelope.guard)/envelope.fade));
 }return response;
}
export function sampleVisualHeight(x,z,time,amplitude,span,envelope){
 const fade=1-smooth((Math.hypot(x,z)-span*.32)/(span*.38));
 return amplitude*fade*waveField(x,z,time)*foundationResponse(x,z,envelope);
}
const literal=n=>Number.isInteger(n)?n.toFixed(1):String(n);
// Same lattice hash, quintic interpolation and advected octaves as CPU.
const fieldGLSL=`
 float valueNoise(vec2 p,float seed){
   vec2 i=floor(p),f=fract(p);
   vec2 u=f*f*f*(f*(f*6.0-15.0)+10.0);
   // Evaluate the four exact lattice corners together; no texture or extra draw.
   vec4 x=mod(i.x+vec4(0.0,1.0,0.0,1.0)+seed*17.0,251.0);
   vec4 z=mod(i.y+vec4(0.0,0.0,1.0,1.0)+seed*29.0,251.0);
   vec4 n=mod(x*73.0+z*149.0,251.0);
   vec4 h=mod(n*n+x*31.0+z*47.0+19.0,251.0)*.008-1.0;
   return mix(mix(h.x,h.y,u.x),mix(h.z,h.w,u.x),u.y);
 }
 float waveField(vec2 p){
   float h=${noiseOctaves.map(w=>`valueNoise(vec2(p.x*(${literal(w.xx)})+p.y*(${literal(w.xz)}),p.x*(${literal(w.zx)})+p.y*(${literal(w.zz)}))+time*vec2(${literal(w.vx)},${literal(w.vz)})+vec2(${literal(w.px)},${literal(w.pz)})*sin(dot(p,vec2(${literal(w.gx)},${literal(w.gz)}))+time*(${literal(w.gt)})+${literal(w.offset)}),${literal(w.seed)})*${literal(w.weight)}`).join('+')};
   return sin(h*1.5707963267948966);
 }
`;
// Render-only damping uses the six actual transformed module bounds, not a
// hardcoded hull shape or a material/name-based audit exemption. Any triangle
// touching the projected module has all vertices within one central-cell
// diagonal of it, so its interpolated height is bounded for *every* wave phase.
export const foundationClearance=.02,foundationFade=1.0;
export function foundationEnvelope(layout,roots,segments){
 const {nearSpan,waterY,maxVisualAmplitude}=layout.ocean,expected=[layout.starter.id,...layout.modules.map(m=>m.id)];
 if(!Array.isArray(roots)||roots.length!==6||expected.length!==6||new Set(roots.map(r=>r.name)).size!==6||expected.some(id=>!roots.some(r=>r.name===id)))throw Error('Six actual transformed module roots required for ocean clearance');
 const guard=Math.SQRT2*nearSpan/segments+.01,rects=expected.map(id=>{
  const root=roots.find(r=>r.name===id);root.updateMatrixWorld(true);const b=new THREE.Box3().setFromObject(root,true);
  const available=b.min.y-waterY-foundationClearance;
  if(b.isEmpty()||!(available>0)||!Number.isFinite(available)||Math.max(Math.abs(b.min.x),Math.abs(b.max.x),Math.abs(b.min.z),Math.abs(b.max.z))+guard>nearSpan/2)throw Error('Module outside proven ocean clearance envelope: '+id);
  return Object.freeze({id,minX:b.min.x,minZ:b.min.z,maxX:b.max.x,maxZ:b.max.z,minY:b.min.y,scale:Math.min(1,available/maxVisualAmplitude)});
 });
 return Object.freeze({guard,fade:foundationFade,rects:Object.freeze(rects)});
}
const foundationGLSL=`
 uniform vec4 foundationRects[6];
 uniform float foundationScales[6];
 uniform float foundationGuard;
 uniform float foundationFade;
 float foundationResponse(vec2 p){
   float response=1.0;
   for(int i=0;i<6;i++){
     vec4 r=foundationRects[i];
     vec2 outside=max(max(r.xy-p,p-r.zw),vec2(0.0));
     float blend=smoothstep(foundationGuard,foundationGuard+foundationFade,length(outside));
     response=min(response,mix(foundationScales[i],1.0,blend));
   }return response;
 }
`;
function waterMaterial(span,envelope) {
  const material=new THREE.ShaderMaterial({
    uniforms:{time:{value:0},visualAmplitude:{value:0},nearSpan:{value:span},foundationRects:{value:envelope.rects.map(r=>new THREE.Vector4(r.minX,r.minZ,r.maxX,r.maxZ))},foundationScales:{value:envelope.rects.map(r=>r.scale)},foundationGuard:{value:envelope.guard},foundationFade:{value:envelope.fade}},
    vertexShader:`
      uniform float time;
      uniform float visualAmplitude;
      uniform float nearSpan;
      varying vec3 wpos;
      varying float waterDamping;
      ${fieldGLSL}
      ${foundationGLSL}
      float edgeFade(vec2 p){return 1.0-smoothstep(nearSpan*.32,nearSpan*.70,length(p));}
      void main(){
        vec4 p=modelMatrix*vec4(position,1.0);
        float fade=edgeFade(p.xz);
        float base=visualAmplitude*fade>0.0?waveField(p.xz):0.0;
        waterDamping=foundationResponse(p.xz);
        p.y+=visualAmplitude*base*fade*waterDamping;
        wpos=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;
      }
    `,
    fragmentShader:`
      uniform float time;
      uniform float visualAmplitude;
      uniform float nearSpan;
      varying vec3 wpos;
      varying float waterDamping;
      ${fieldGLSL}
      void main(){
        float fade=1.0-smoothstep(nearSpan*.32,nearSpan*.70,length(wpos.xz));
        float waveStrength=clamp(visualAmplitude/.22,0.0,1.0)*fade*waterDamping;
        float elevation=waveStrength>0.0?waveField(wpos.xz):0.0;
        // Shade the smooth continuous field rather than triangle-plane normals,
        // which were exposing the regular tessellation in overhead views.
        vec3 surface=vec3(wpos.x,visualAmplitude*elevation*fade*waterDamping,wpos.z);
        vec3 fieldNormal=normalize(cross(dFdx(surface),dFdy(surface)));
        if(fieldNormal.y<0.0)fieldNormal=-fieldNormal;
        vec3 n=waveStrength>0.0?fieldNormal:vec3(0.0,1.0,0.0);
        vec3 view=normalize(cameraPosition-wpos);
        float horizon=pow(1.0-clamp(dot(view,n),0.0,1.0),2.4);
        float dist=length(cameraPosition-wpos);
        vec3 color=mix(vec3(.025,.21,.28),vec3(.29,.57,.63),horizon*.86);
        // More contrast on actual faces: deep blue-green troughs, turquoise
        // rising water, restrained light-facing crests. No repetitive dot mask.
        float ridge=smoothstep(-.24,.74,elevation)*waveStrength;
        float trough=(1.0-smoothstep(-.75,.04,elevation))*waveStrength;
        vec3 light=normalize(vec3(-.8,.68,.36));
        float face=clamp((dot(n,light)-.37)*1.7,0.0,1.0)*waveStrength;
        color=mix(color,vec3(.012,.105,.17),trough*.58);
        color=mix(color,vec3(.095,.43,.50),ridge*.72);
        color=mix(color,vec3(.25,.60,.63),face*.36);
        float crest=smoothstep(.27,.88,elevation)*smoothstep(.02,.26,length(n.xz))*face;
        color+=vec3(.13,.18,.18)*crest;
        float glow=pow(max(dot(n,normalize(view+light)),0.0),24.0);
        color+=vec3(.07,.09,.09)*glow*waveStrength;
        color=mix(color,vec3(.42,.65,.70),smoothstep(47.0,500.0,dist));
        gl_FragColor=vec4(color,1.0);
        #include <colorspace_fragment>
      }
    `
  });
  material.userData.foundationEnvelope=envelope;return material;
}
// The central metre-scale cells extend into monotonically coarsened cells
// all the way to the horizon. A single Cartesian index grid means every seam
// is an ordinary shared edge, including corners: no independently sampled
// ring, duplicate vertices, skirts, overlap or T junctions.
export function oceanCoordinates(nearSpan,horizonSpan,segments){
 if(![nearSpan,horizonSpan].every(Number.isFinite)||!(nearSpan>0&&horizonSpan>nearSpan)||!Number.isInteger(segments)||segments<2||segments%2!==0)throw Error('Invalid adaptive ocean dimensions');
 const half=nearSpan/2,outer=horizonSpan/2,step=nearSpan/segments,remaining=outer-half;
 // Solve a geometric series whose first outer cell grows from the central
 // spacing. The final coordinate is assigned exactly, not accumulated.
 if(remaining<outerSegments*step)throw Error('Horizon too close for monotonic adaptive cells');
 const total=ratio=>{let sum=0,d=step;for(let i=0;i<outerSegments;i++){d*=ratio;sum+=d}return sum};
 let lo=1,hi=2;while(total(hi)<remaining)hi*=2;
 for(let i=0;i<56;i++){const mid=(lo+hi)/2;if(total(mid)>remaining)hi=mid;else lo=mid}
 const ratio=(lo+hi)/2,outward=[];let x=half,d=step;
 for(let i=0;i<outerSegments;i++){d*=ratio;x+=d;outward.push(i===outerSegments-1?outer:x)}
 const inner=Array.from({length:segments+1},(_,i)=>i===segments?half:-half+i*step);
 return [...outward.slice().reverse().map(v=>-v),...inner,...outward];
}
export function createVisualOcean(layout,{compact=false,roots}={}){
 const {nearSpan,horizonSpan,waterY}=layout.ocean,profile=compact?'mobile':'desktop',segments=compact?compactNearSegments:nearSegments,axis=oceanCoordinates(nearSpan,horizonSpan,segments),n=axis.length;
 const envelope=foundationEnvelope(layout,roots,segments);
 const positions=new Float32Array(n*n*3),indices=new Uint32Array(6*(n-1)**2);
 let p=0;for(const z of axis)for(const x of axis){positions[p++]=x;positions[p++]=0;positions[p++]=z}
 let i=0;for(let z=0;z<n-1;z++)for(let x=0;x<n-1;x++){
  const a=z*n+x,b=a+1,c=a+n,d=c+1;
  indices[i++]=a;indices[i++]=c;indices[i++]=b;indices[i++]=b;indices[i++]=c;indices[i++]=d;
 }
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));geometry.setIndex(new THREE.BufferAttribute(indices,1));geometry.computeBoundingBox();geometry.computeBoundingSphere();
 const material=waterMaterial(nearSpan,envelope),mesh=new THREE.Mesh(geometry,material);mesh.name='ocean-surface';mesh.position.y=waterY;
 // Bound hardware geometry on both profiles, independent of rendering rate.
 const triangleCount=indices.length/3;if(triangleCount!==oceanTriangleBudget[profile])throw Error('Adaptive ocean budget mismatch');
 const foam=createCrestFoam({field:waveField,octaves:noiseOctaves,envelope,axis:axis.map(Math.fround),span:nearSpan,waterY,sampleHeight:sampleVisualHeight,profile});
 return {material,objects:[mesh],foam,profile,triangleCount};
}
