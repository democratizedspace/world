// Explicit read-only browser QA mode. No hidden state changes or arbitrary
// camera teleportation: the test calls the same scene/camera used for render.
import {overlappingSurfaces,projectionDepthTolerance} from './depth-audit.mjs';
import {depthRange,drySceneBox} from './depth-camera.mjs';
import {sampleVisualHeight} from './visual-ocean.mjs';
export function actualOceanDeform(mesh,v){
 const mats=Array.isArray(mesh.material)?mesh.material:[mesh.material];
 if(mats.some(m=>m?.isShaderMaterial)&&!['ocean-surface'].includes(mesh.name))throw Error('Unknown shader deformation: '+mesh.name);
 if(mesh.name==='ocean-surface'){
  const u=mesh.material.uniforms;
  if(!mesh.material.userData.foundationEnvelope)throw Error('Missing actual ocean clearance envelope');
  v.y+=sampleVisualHeight(v.x,v.z,u.time.value,u.visualAmplitude.value,u.nearSpan.value,mesh.material.userData.foundationEnvelope);
 }
 return v;
}
export function actualSceneDepthReport(scene,camera,renderer){
 const dry=drySceneBox(scene);
 const distance=Math.max(camera.near,Math.min(camera.far,dry.isEmpty()?camera.near:depthRange(camera,dry).farthest));
 const bits=renderer.getContext().getParameter(renderer.getContext().DEPTH_BITS);
 if(![16,24,32].includes(bits))throw Error('Unsupported WebGL depth buffer '+bits);
 const tolerance=projectionDepthTolerance(camera,distance,bits);
 const r=overlappingSurfaces(scene,{planeTolerance:tolerance,deform:actualOceanDeform});
 return {...r,camera:{near:camera.near,far:camera.far,distance,depthBits:bits,orthographic:camera.isOrthographicCamera===true}};
}
export async function installDepthDiagnostics(scene,getCamera,renderer){
 if(typeof window==='undefined'||!new URLSearchParams(window.location.search).has('depthAudit'))return;
 const diagnostic=()=>actualSceneDepthReport(scene,getCamera(),renderer);
 window.worldDepthAudit=diagnostic;
 return ()=>{if(window.worldDepthAudit===diagnostic)delete window.worldDepthAudit};
}
