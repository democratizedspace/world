import * as THREE from 'three';
// The phase constants drive both GPU vertex displacement and the CPU sample
// used to qualify the geometry envelope on the actual tessellated mesh.
export const visualWaveTerms=Object.freeze([
 {x:.89,z:.56,time:-1.42,weight:.40,phase:.72},
 {x:.23,z:-1.17,time:1.03,weight:.25,phase:2.17},
 {x:-1.41,z:.79,time:-1.86,weight:.21,phase:4.31},
 {x:2.31,z:1.53,time:-2.35,weight:.14,phase:1.37}
].map(Object.freeze));
export const nearSegments=160,compactNearSegments=120,outerSegments=24;
export const oceanTriangleBudget=Object.freeze({desktop:86528,mobile:56448});
const smooth=t=>{t=Math.min(1,Math.max(0,t));return t*t*(3-2*t)};
// Coherent, deterministic, slow varying domain warp. The envelope is always
// between .86 and 1; phases do not jump from frame to frame.
const warpTerms=Object.freeze([{x:.119,z:.083,time:.27},{x:-.076,z:.102,time:-.19},{x:.156,z:-.091,time:.21}].map(Object.freeze));
function waveField(x,z,time){
 const [a,b,c]=warpTerms.map(w=>Math.sin(x*w.x+z*w.z+time*w.time));
 const px=x+.84*a+.31*b,pz=z+.72*b+.25*c;
 const envelope=.93+.07*Math.sin(.17*x-.11*z+.25*time+.63*b);
 return envelope*visualWaveTerms.reduce((height,w)=>height+Math.sin(px*w.x+pz*w.z+time*w.time+w.phase)*w.weight,0);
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
const phase=(term,x,z)=>`${x}*(${literal(term.x)})+${z}*(${literal(term.z)})+time*(${literal(term.time)})`+(term.phase===undefined?'':`+${literal(term.phase)}`);
// Both GPU vertex heights and fragment shading use the exact same field.
const fieldGLSL=`
 float waveField(vec2 p){
   float a=sin(${phase(warpTerms[0],'p.x','p.y')});
   float b=sin(${phase(warpTerms[1],'p.x','p.y')});
   float c=sin(${phase(warpTerms[2],'p.x','p.y')});
   vec2 warped=p+vec2(.84*a+.31*b,.72*b+.25*c);
   float envelope=.93+.07*sin(.17*p.x-.11*p.y+.25*time+.63*b);
   return envelope*(${visualWaveTerms.map(w=>`sin(${phase(w,'warped.x','warped.y')})*${literal(w.weight)}`).join('+')});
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
        float base=waveField(p.xz);
        waterDamping=foundationResponse(p.xz);
        p.y+=visualAmplitude*base*edgeFade(p.xz)*waterDamping;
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
        float elevation=waveField(wpos.xz);
        float waveStrength=clamp(visualAmplitude/.22,0.0,1.0)*fade*waterDamping;
        // Actual displaced triangle normals reveal geometric wave faces and
        // small wind-chop facets, rather than a regular bright-dot mask.
        vec3 meshNormal=normalize(cross(dFdx(wpos),dFdy(wpos)));
        if(meshNormal.y<0.0)meshNormal=-meshNormal;
        vec3 n=waveStrength>0.0?meshNormal:vec3(0.0,1.0,0.0);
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
 return {material,objects:[mesh],profile,triangleCount};
}
