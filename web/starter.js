import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { parseVersion } from './semver.mjs';
import { defaults,setMode,orbit,zoom,quarterTurn,framePose,cameraFrame } from './starter-camera.mjs';
const viewport=document.querySelector('#viewport'),status=document.querySelector('#status');
try {
  const metadata=await fetch('/.build/world-version.json',{cache:'no-store'});
  if(!metadata.ok)throw new Error('Version metadata unavailable');
  const version=await metadata.json();
  if(version?.name!=='@democratizedspace/world'||Object.keys(version).length!==2)throw new Error('Version metadata invalid');
  parseVersion(version.version);
  document.querySelector('#app-version').textContent='World v'+version.version;
  const scene=new THREE.Scene();scene.background=new THREE.Color('#123442');
  scene.add(new THREE.HemisphereLight(0xe4fbff,0x62716b,2.4));
  const sun=new THREE.DirectionalLight(0xffe2bb,3.1);sun.position.set(4,9,6);scene.add(sun);
  const fill=new THREE.DirectionalLight(0x99ccff,1.4);fill.position.set(-5,4,-3);scene.add(fill);
  const renderer=new THREE.WebGLRenderer({antialias:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.75));renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.2;viewport.append(renderer.domElement);
  const asset=(await new GLTFLoader().loadAsync('/.build/floating_homestead.glb')).scene;scene.add(asset);
  let meshes=0;asset.traverse(o=>{if(o.isMesh)meshes++;});
  if(meshes!==188||!asset.getObjectByName('Desk_top'))throw new Error('Starter geometry contract mismatch');
  const perspective=new THREE.PerspectiveCamera(45,1,.1,120);
  const orthographic=new THREE.OrthographicCamera(-1,1,1,-1,.1,120);
  const blended=new THREE.PerspectiveCamera(45,1,.1,120);
  let savedOrbit=defaults(),destination=defaults(),pose=framePose(destination,destination,1),animation=null,raf=null;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let sampledInitialFrame=false;
  const draw=()=>{
    const w=viewport.clientWidth,h=viewport.clientHeight;
    if(!w||!h)return;
    renderer.setSize(w,h,false);
    const frame=cameraFrame(pose,w/h),half=frame.height/2;
    perspective.aspect=w/h;perspective.updateProjectionMatrix();
    Object.assign(orthographic,{left:-half*w/h,right:half*w/h,top:half,bottom:-half});orthographic.updateProjectionMatrix();
    const camera=pose.projection===0?perspective:pose.projection===1?orthographic:blended;
    if(camera===blended){
      for(let i=0;i<16;i++)camera.projectionMatrix.elements[i]=perspective.projectionMatrix.elements[i]+(orthographic.projectionMatrix.elements[i]-perspective.projectionMatrix.elements[i])*pose.projection;
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    }
    camera.position.set(...frame.position);camera.lookAt(...frame.target);renderer.render(scene,camera);
    status.dataset.drawnTriangles=String(renderer.info.render.triangles);
    // Initial browser proof only: synchronous readPixels stalls the GPU.
    // Retain the first-render evidence but never sample interactive frames.
    if(!sampledInitialFrame){
      const gl=renderer.getContext(),pixels=new Uint8Array(4);
      gl.readPixels(Math.floor(gl.drawingBufferWidth/2),Math.floor(gl.drawingBufferHeight/2),1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      status.dataset.centerPixel=pixels.join(',');
      gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixels);status.dataset.backgroundPixel=pixels.join(',');
      sampledInitialFrame=true;
    }
    status.dataset.projection=camera===blended?'transition':camera===orthographic?'orthographic':'perspective';
    status.dataset.zoom=pose.zoom.toFixed(3);status.dataset.yaw=pose.yaw.toFixed(4);
    status.dataset.pan=pose.x.toFixed(3)+','+pose.z.toFixed(3);
  };
  const tick=now=>{
    raf=null;if(animation){
      const t=Math.min(1,(now-animation.start)/animation.duration);pose=framePose(animation.from,animation.to,t);
      if(t===1)animation=null;
    }
    draw();if(animation)raf=requestAnimationFrame(tick);
  };
  function apply(next,duration=0){
    destination=next;
    document.querySelector('#orbit').setAttribute('aria-pressed',String(next.mode==='orbit'));
    document.querySelector('#god').setAttribute('aria-pressed',String(next.mode==='god'));
    if(raf!==null)cancelAnimationFrame(raf);raf=null;
    if(duration&&!reduced){animation={from:pose,to:next,start:performance.now(),duration};raf=requestAnimationFrame(tick);}
    else{animation=null;pose=framePose(next,next,1);draw();}
  }
  const switchMode=mode=>{
    if(mode===destination.mode)return;
    if(mode==='god'){savedOrbit={...destination};apply(setMode(destination,mode),650);}
    else apply(savedOrbit,650);
  };
  const reset=()=>{savedOrbit=defaults();apply(defaults(),500);};
  document.querySelector('#orbit').onclick=()=>switchMode('orbit');
  document.querySelector('#god').onclick=()=>switchMode('god');
  document.querySelector('#turn').onclick=()=>apply(quarterTurn(destination,1),420);
  document.querySelector('#in').onclick=()=>apply(zoom(destination,1.15));
  document.querySelector('#out').onclick=()=>apply(zoom(destination,1/1.15));
  document.querySelector('#reset').onclick=reset;
  const drag=(dx,dy)=>{
    const w=viewport.clientWidth,h=viewport.clientHeight;
    const scale= w&&h ? cameraFrame(destination,w/h).height/h : undefined;
    apply(orbit(destination,dx,dy,scale));
  };
  const pointers=new Map();
  const distance=()=>{const [a,b]=pointers.values();return a&&b?Math.hypot(a.x-b.x,a.y-b.y):0;};
  viewport.addEventListener('pointerdown',e=>{viewport.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});});
  viewport.addEventListener('pointermove',e=>{
    if(!pointers.has(e.pointerId))return;
    const previous=pointers.get(e.pointerId),d=distance();pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(pointers.size===1)drag(e.clientX-previous.x,e.clientY-previous.y);
    else if(pointers.size===2&&d>2)apply(zoom(destination,distance()/d));
  });
  for(const type of ['pointerup','pointercancel','lostpointercapture'])viewport.addEventListener(type,e=>pointers.delete(e.pointerId));
  viewport.addEventListener('wheel',e=>{e.preventDefault();apply(zoom(destination,Math.exp(-e.deltaY*.001)));},{passive:false});
  viewport.addEventListener('keydown',e=>{
    const actions={ArrowLeft:()=>drag(-15,0),ArrowRight:()=>drag(15,0),
      ArrowUp:()=>drag(0,-15),ArrowDown:()=>drag(0,15),
      '+':()=>apply(zoom(destination,1.15)),'=':()=>apply(zoom(destination,1.15)),'-':()=>apply(zoom(destination,1/1.15)),
      v:()=>switchMode(destination.mode==='god'?'orbit':'god'),r:reset};
    if(actions[e.key]){e.preventDefault();actions[e.key]();}
  });
  new ResizeObserver(draw).observe(viewport);
  draw();status.dataset.meshes=String(meshes);if(new URLSearchParams(location.search).has('depthAudit'))await (await import('./depth-diagnostics.mjs')).installDepthDiagnostics(scene,()=>pose.projection===0?perspective:pose.projection===1?orthographic:blended,renderer);status.dataset.state='ready';
  status.textContent='Authored room · 7.32 m × 6.12 m deck · 188 meshes';
}catch(error){status.dataset.state='error';status.textContent='Starter inspection unavailable';console.error(error);}
