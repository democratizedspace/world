import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {parseVersion} from './semver.mjs';
import {createVisualOcean} from './visual-ocean.mjs';
import {inspectionNear} from './depth-camera.mjs';
import {connectedLayout} from './explore-layout.mjs';
import {radius} from './explore-motion.mjs';
import {createPlayerShell} from './explore-shell.mjs';
import {createShellPresentation,cloneTechnicalPresentation,labelShellMode,readShellMode,writeShellMode,shellModeStorage,reportShellPresentation} from './shell-presentation.mjs';

const viewport=document.querySelector('#viewport'), status=document.querySelector('#status');
const overviewButton=document.querySelector('#overview'),horizonButton=document.querySelector('#horizon'),
  motionButton=document.querySelector('#motion'),resetButton=document.querySelector('#reset'),shellButton=document.querySelector('#shell-mode');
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
  const starterGltf=await loader.loadAsync('/'+layout.starter.runtime);
  starterGltf.scene.name='bedroom';starterGltf.scene.position.fromArray(layout.starter.origin);
  const {root:starter,removed}=cloneTechnicalPresentation(starterGltf.scene);
  status.dataset.presentationZeroAreaTrianglesRemoved=String(removed);
  const starterManifestResponse=await fetch('/'+layout.starter.manifest,{cache:'no-store'});
  if(!starterManifestResponse.ok)throw Error('Missing starter manifest');
  const starterManifest=await starterManifestResponse.json(),loaded=new Map();
  starter.name='bedroom';starter.position.fromArray(layout.starter.origin);scene.add(starter);
  let starterMeshes=0;starter.traverse(o=>{if(o.isMesh)starterMeshes++;});
  if(starterMeshes!==188||!starter.getObjectByName('Desk_top'))throw new Error('Original bedroom contract mismatch');
  const modules=await Promise.all(layout.modules.map(async module=>{
    const gltf=await loader.loadAsync('/'+module.runtime),model=gltf.scene;
    if(!model.getObjectByName(module.root))throw new Error('Module root not found: '+module.id);
    let meshes=0;model.traverse(o=>{if(o.isMesh)meshes++;});
    if(meshes!==module.meshCount||!module.anchors.every(a=>model.getObjectByName(a.node)))throw new Error('Module geometry/anchors mismatch: '+module.id);
    model.name=module.id;model.position.fromArray(module.origin);scene.add(model);loaded.set(module.id,gltf);return model;
  }));
  const playLayout=await connectedLayout(layout,starterManifest,starterGltf,loaded,radius);
  const {shell}=createPlayerShell(playLayout,{includeDoors:false});scene.add(shell);
  const shellPresentation=createShellPresentation({shell,geometry:new Map([['bedroom',starter],...modules.map(model=>[model.name,model])]),rooms:playLayout.rooms,floorY:playLayout.floorY});
  const shellStorage=shellModeStorage();let shellMode=readShellMode(shellStorage);labelShellMode(shellButton,shellMode);
  const dryWorld=new THREE.Box3();for(const root of [starter,...modules,shell])dryWorld.union(new THREE.Box3().setFromObject(root,true));
  const {material,objects,foam,profile,triangleCount}=createVisualOcean(layout,{roots:[starter,...modules],compact:matchMedia('(max-width: 700px), (pointer: coarse)').matches});status.dataset.oceanProfile=profile;status.dataset.oceanTriangles=String(triangleCount);scene.add(...objects,foam.object);status.dataset.foamCap=String(foam.cap);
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
    reportShellPresentation(status,shellMode,shellPresentation.update({mode:shellMode,camera}));
    const foamFrame=foam.update(elapsed,material.uniforms.visualAmplitude.value,renderer.domElement.height);
    renderer.render(scene,camera);
    status.dataset.foamParticles=String(foamFrame.particles);status.dataset.foamEmitters=String(foamFrame.emitters);status.dataset.drawnFoamPoints=String(renderer.info.render.points);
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
    // Media changes can be observable by matchMedia before its change event is
    // delivered. Stop and redraw the actual calm geometry/foam immediately,
    // rather than leaving the last animated frame visible until another event.
    if(!running()){syncMotion();return;}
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
  shellButton.onclick=()=>{shellMode=shellMode==='cutaway'?'full':'cutaway';writeShellMode(shellStorage,shellMode);labelShellMode(shellButton,shellMode);draw()};
  new ResizeObserver(draw).observe(viewport);
  reduced.addEventListener('change',syncMotion);document.addEventListener('visibilitychange',syncMotion);
  setView('overview');syncMotion();
  if(new URLSearchParams(location.search).has('depthAudit'))await (await import('./depth-diagnostics.mjs')).installDepthDiagnostics(scene,()=>camera,renderer);
  status.dataset.modules=String(modules.length+1);status.dataset.connections=String(layout.connections.length);
  status.dataset.state='ready';status.textContent='Authored technical layout · 6 connected locations · visual Pacific horizon';
}catch(error){status.dataset.state='error';status.textContent='Homestead inspection unavailable';console.error(error);}
