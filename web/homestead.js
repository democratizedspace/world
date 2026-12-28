import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {parseVersion} from './semver.mjs';
import {createVisualOcean} from './visual-ocean.mjs';
import {inspectionNear} from './depth-camera.mjs';

const viewport=document.querySelector('#viewport'), status=document.querySelector('#status');
const overviewButton=document.querySelector('#overview'),horizonButton=document.querySelector('#horizon'),
  motionButton=document.querySelector('#motion'),resetButton=document.querySelector('#reset');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');

try {
  const response=await fetch('/assets/manifests/homestead-layout.json',{cache:'no-store'});
  const metadata=await fetch('/.build/world-version.json',{cache:'no-store'});
  if(!response.ok||!metadata.ok)throw new Error('Expected exact layout and version metadata');
  const layout=await response.json(), version=await metadata.json();
  if(version?.name!=='@democratizedspace/world'||Object.keys(version).length!==2)throw new Error('Version metadata invalid');
  parseVersion(version.version);
  document.querySelector('#app-version').textContent='World v'+version.version;
  const scene=new THREE.Scene();scene.background=new THREE.Color('#86bdc9');
  scene.fog=new THREE.FogExp2('#a5c7cc',.0035);
  scene.add(new THREE.HemisphereLight(0xe4fbff,0x62716b,2.5));
  const sun=new THREE.DirectionalLight(0xffe2bb,3.3);sun.position.set(-15,30,18);scene.add(sun);
  const fill=new THREE.DirectionalLight(0xb7dfff,1.1);fill.position.set(10,7,-14);scene.add(fill);
  const renderer=new THREE.WebGLRenderer({antialias:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.13;
  viewport.append(renderer.domElement);
  const loader=new GLTFLoader();
  const starter=(await loader.loadAsync('/'+layout.starter.runtime)).scene;
  starter.name='bedroom';starter.position.fromArray(layout.starter.origin);scene.add(starter);
  let starterMeshes=0;starter.traverse(o=>{if(o.isMesh)starterMeshes++;});
  if(starterMeshes!==188||!starter.getObjectByName('Desk_top'))throw new Error('Original bedroom contract mismatch');
  const modules=await Promise.all(layout.modules.map(async module=>{
    const model=(await loader.loadAsync('/'+module.runtime)).scene;
    if(!model.getObjectByName(module.root))throw new Error('Module root not found: '+module.id);
    let meshes=0;model.traverse(o=>{if(o.isMesh)meshes++;});
    if(meshes!==module.meshCount||!module.anchors.every(a=>model.getObjectByName(a.node)))throw new Error('Module geometry/anchors mismatch: '+module.id);
    model.name=module.id;model.position.fromArray(module.origin);scene.add(model);return model;
  }));
  const dryWorld=new THREE.Box3();for(const root of [starter,...modules])dryWorld.union(new THREE.Box3().setFromObject(root,true));
  const {material,objects,profile,triangleCount}=createVisualOcean(layout,{roots:[starter,...modules],compact:matchMedia('(max-width: 700px), (pointer: coarse)').matches});status.dataset.oceanProfile=profile;status.dataset.oceanTriangles=String(triangleCount);scene.add(...objects);
  const camera=new THREE.PerspectiveCamera(48,1,.1,2200);
  const controls=new OrbitControls(camera,renderer.domElement);
  controls.enableDamping=false;controls.minDistance=2.5;controls.maxDistance=75;
  controls.maxPolarAngle=Math.PI*.495;controls.enablePan=true;
  controls.listenToKeyEvents(viewport);
  let mode='overview', motion=true, raf=null, elapsed=0, previousTime=null, sampled=false,lastWidth=0,lastHeight=0;
  function setView(kind){
    mode=kind;
    const aspect=viewport.clientWidth/Math.max(viewport.clientHeight,1);
    if(kind==='overview'){
      const scale=Math.max(1,1.34/aspect);
      camera.position.set(4.8+17*scale,20*scale,-5.1+20*scale);
      controls.target.set(4.8,.35,-5.1);
    }else{
      camera.position.set(14.0,2.45,-5.3);
      controls.target.set(24.8,.85,-6.12);
    }
    controls.update();
    overviewButton.setAttribute('aria-pressed',String(mode==='overview'));
    horizonButton.setAttribute('aria-pressed',String(mode==='horizon'));
    document.querySelector('#module-label').textContent=mode==='overview'?'Technical layout preview':'Dock horizon · technical inspection';
    status.dataset.view=mode;
    draw();
  }
  function draw(){
    const w=viewport.clientWidth,h=viewport.clientHeight;
    if(!w||!h)return;
    if(lastWidth!==w||lastHeight!==h){
      lastWidth=w;lastHeight=h;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();
    }
    const near=inspectionNear(camera,dryWorld,layout.ocean.waterY,mode==='overview');
    if(near!==camera.near){camera.near=near;camera.updateProjectionMatrix();}
    renderer.render(scene,camera);
    status.dataset.drawnTriangles=String(renderer.info.render.triangles);
    if(!sampled){
      const gl=renderer.getContext(),pixel=new Uint8Array(4);
      gl.readPixels(Math.floor(gl.drawingBufferWidth/2),Math.floor(gl.drawingBufferHeight/2),1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
      status.dataset.centerPixel=pixel.join(',');sampled=true;
    }
  }
  function running(){return motion&&!reduced.matches&&!document.hidden}
  function tick(now){
    raf=null;
    if(!running()){previousTime=null;return;}
    if(previousTime!==null)elapsed+=Math.min(.1,(now-previousTime)/1000);
    previousTime=now;
    material.uniforms.time.value=elapsed;
    status.dataset.waveTime=elapsed.toFixed(3);draw();raf=requestAnimationFrame(tick);
  }
  function syncMotion(){
    const active=running();
    if(raf!==null){cancelAnimationFrame(raf);raf=null;}
    previousTime=null;
    material.uniforms.visualAmplitude.value=active?layout.ocean.maxVisualAmplitude:0;
    status.dataset.waves=active?'animated':'static';
    motionButton.setAttribute('aria-pressed',String(active));
    motionButton.disabled=reduced.matches;
    draw();if(active)raf=requestAnimationFrame(tick);
  }
  controls.addEventListener('change',draw);
  overviewButton.onclick=()=>setView('overview');horizonButton.onclick=()=>setView('horizon');
  motionButton.onclick=()=>{motion=!motion;syncMotion()};
  resetButton.onclick=()=>setView(mode);
  new ResizeObserver(draw).observe(viewport);
  reduced.addEventListener('change',syncMotion);document.addEventListener('visibilitychange',syncMotion);
  setView('overview');syncMotion();
  if(new URLSearchParams(location.search).has('depthAudit'))await (await import('./depth-diagnostics.mjs')).installDepthDiagnostics(scene,()=>camera,renderer);
  status.dataset.modules=String(modules.length+1);status.dataset.connections=String(layout.connections.length);
  status.dataset.state='ready';status.textContent='Authored technical layout · 6 connected locations · visual Pacific horizon';
}catch(error){status.dataset.state='error';status.textContent='Homestead inspection unavailable';console.error(error);}
