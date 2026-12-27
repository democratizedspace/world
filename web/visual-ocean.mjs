import * as THREE from 'three';
// The phase constants drive both GPU vertex displacement and the CPU sample
// used to qualify the geometry envelope on the actual tessellated mesh.
export const visualWaveTerms=Object.freeze([
 {x:.89,z:.56,time:-1.42,weight:.40,phase:.72},
 {x:.23,z:-1.17,time:1.03,weight:.25,phase:2.17},
 {x:-1.41,z:.79,time:-1.86,weight:.21,phase:4.31},
 {x:2.31,z:1.53,time:-2.35,weight:.14,phase:1.37}
].map(Object.freeze));
export const nearSegments=160;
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
export function sampleVisualHeight(x,z,time,amplitude,span){
 const fade=1-smooth((Math.max(Math.abs(x),Math.abs(z))-span*.37)/(span*.12));
 return amplitude*fade*waveField(x,z,time);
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
function waterMaterial(near,span) {
  return new THREE.ShaderMaterial({
    uniforms:{time:{value:0},visualAmplitude:{value:0},nearSpan:{value:span},isNear:{value:near?1:0}},
    vertexShader:`
      uniform float time;
      uniform float visualAmplitude;
      uniform float nearSpan;
      uniform float isNear;
      varying vec3 wpos;
      ${fieldGLSL}
      float edgeFade(vec2 p){return 1.0-smoothstep(nearSpan*.37,nearSpan*.49,max(abs(p.x),abs(p.y)));}
      void main(){
        vec4 p=modelMatrix*vec4(position,1.0);
        float base=waveField(p.xz);
        p.y+=visualAmplitude*base*edgeFade(p.xz)*isNear;
        wpos=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;
      }
    `,
    fragmentShader:`
      uniform float time;
      uniform float visualAmplitude;
      uniform float nearSpan;
      varying vec3 wpos;
      ${fieldGLSL}
      void main(){
        float fade=1.0-smoothstep(nearSpan*.37,nearSpan*.49,max(abs(wpos.x),abs(wpos.z)));
        float elevation=waveField(wpos.xz);
        float waveStrength=clamp(visualAmplitude/.22,0.0,1.0)*fade;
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
}
export function createVisualOcean(layout){
  const nearMaterial=waterMaterial(true,layout.ocean.nearSpan);
  const horizonMaterial=waterMaterial(false,layout.ocean.nearSpan);
  // The outer ring shares the same shader and avoids coplanar overlap with the near patch.
  const half=layout.ocean.nearSpan/2, outer=layout.ocean.horizonSpan/2;
  const ring=new THREE.Shape();ring.moveTo(-outer,-outer);ring.lineTo(outer,-outer);ring.lineTo(outer,outer);ring.lineTo(-outer,outer);ring.closePath();
  const hole=new THREE.Path();hole.moveTo(-half,-half);hole.lineTo(-half,half);hole.lineTo(half,half);hole.lineTo(half,-half);hole.closePath();ring.holes.push(hole);
  const objects=[new THREE.Mesh(new THREE.PlaneGeometry(layout.ocean.nearSpan,layout.ocean.nearSpan,nearSegments,nearSegments),nearMaterial),new THREE.Mesh(new THREE.ShapeGeometry(ring),horizonMaterial)];
  objects[0].name='ocean-near';objects[1].name='ocean-horizon';
  for(const o of objects){o.rotation.x=-Math.PI/2;o.position.y=layout.ocean.waterY;}
  return {nearMaterial,horizonMaterial,objects};
}
