import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {parseVersion} from './semver.mjs';

const viewport=document.querySelector('#viewport'), status=document.querySelector('#status');
const overviewButton=document.querySelector('#overview'),horizonButton=document.querySelector('#horizon'),
  motionButton=document.querySelector('#motion'),resetButton=document.querySelector('#reset');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
function waterMaterial(near,span) {
  return new THREE.ShaderMaterial({
    uniforms:{time:{value:0},visualAmplitude:{value:0},nearSpan:{value:span},isNear:{value:near?1:0}},
    vertexShader:`
      uniform float time;
      uniform float visualAmplitude;
      uniform float nearSpan;
      uniform float isNear;
      varying vec3 wpos;
      float edgeFade(vec2 p){return 1.0-smoothstep(nearSpan*.37,nearSpan*.49,max(abs(p.x),abs(p.y)));}
      void main(){
        vec4 p=modelMatrix*vec4(position,1.0);
        float base=sin(p.x*.92+p.z*.66-time*.76)*.60+sin(p.x*.35-p.z*1.33+time*.43)*.40;
        p.y+=visualAmplitude*base*edgeFade(p.xz)*isNear;
        wpos=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;
      }
    `,
    fragmentShader:`
      uniform float time;
      uniform float visualAmplitude;
      uniform float nearSpan;
      varying vec3 wpos;
      void main(){
        float fade=1.0-smoothstep(nearSpan*.37,nearSpan*.49,max(abs(wpos.x),abs(wpos.z)));
        float waveA=sin(wpos.x*.92+wpos.z*.66-time*.76);
        float waveB=sin(wpos.x*.35-wpos.z*1.33+time*.43);
        float ripple=.5*sin(wpos.x*2.72+wpos.z*1.97-time*.9+sin(wpos.z*.21))+.5*sin(wpos.x*1.38-wpos.z*2.81+time*.7+sin(wpos.x*.35));
        vec3 n=normalize(vec3(-(waveA*.055+waveB*.025+ripple*.014)*fade,1.0,-(waveA*.036-waveB*.055)*fade));
        vec3 view=normalize(cameraPosition-wpos);
        float horizon=pow(1.0-clamp(dot(view,n),0.0,1.0),2.4);
        float dist=length(cameraPosition-wpos);
        vec3 color=mix(vec3(.025,.21,.28),vec3(.29,.57,.63),horizon*.86);
        float glow=pow(max(dot(n,normalize(view+normalize(vec3(-.8,.68,.36)))),0.0),28.0);
        color+=vec3(.036,.043,.038)*glow*fade+vec3(.006,.010,.012)*ripple*fade;
        color=mix(color,vec3(.42,.65,.70),smoothstep(47.0,500.0,dist));
        gl_FragColor=vec4(color,1.0);
        #include <colorspace_fragment>
      }
    `
  });
}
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
  starter.position.fromArray(layout.starter.origin);scene.add(starter);
  let starterMeshes=0;starter.traverse(o=>{if(o.isMesh)starterMeshes++;});
  if(starterMeshes!==188||!starter.getObjectByName('Desk_top'))throw new Error('Original bedroom contract mismatch');
  const modules=await Promise.all(layout.modules.map(async module=>{
    const model=(await loader.loadAsync('/'+module.runtime)).scene;
    if(!model.getObjectByName(module.root))throw new Error('Module root not found: '+module.id);
    let meshes=0;model.traverse(o=>{if(o.isMesh)meshes++;});
    if(meshes!==module.meshCount||!module.anchors.every(a=>model.getObjectByName(a.node)))throw new Error('Module geometry/anchors mismatch: '+module.id);
    model.position.fromArray(module.origin);scene.add(model);return model;
  }));
  const nearMaterial=waterMaterial(true,layout.ocean.nearSpan);
  const horizonMaterial=waterMaterial(false,layout.ocean.nearSpan);
  // The outer ring shares the same shader and avoids coplanar overlap with the near patch.
  const half=layout.ocean.nearSpan/2, outer=layout.ocean.horizonSpan/2;
  const ring=new THREE.Shape();ring.moveTo(-outer,-outer);ring.lineTo(outer,-outer);ring.lineTo(outer,outer);ring.lineTo(-outer,outer);ring.closePath();
  const hole=new THREE.Path();hole.moveTo(-half,-half);hole.lineTo(-half,half);hole.lineTo(half,half);hole.lineTo(half,-half);hole.closePath();ring.holes.push(hole);
  const ocean=[new THREE.Mesh(new THREE.PlaneGeometry(layout.ocean.nearSpan,layout.ocean.nearSpan,128,128),nearMaterial),new THREE.Mesh(new THREE.ShapeGeometry(ring),horizonMaterial)];
  for(const o of ocean){o.rotation.x=-Math.PI/2;o.position.y=layout.ocean.waterY;scene.add(o);}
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
    nearMaterial.uniforms.time.value=elapsed;horizonMaterial.uniforms.time.value=elapsed;
    status.dataset.waveTime=elapsed.toFixed(3);draw();raf=requestAnimationFrame(tick);
  }
  function syncMotion(){
    const active=running();
    if(raf!==null){cancelAnimationFrame(raf);raf=null;}
    previousTime=null;
    nearMaterial.uniforms.visualAmplitude.value=active?layout.ocean.maxVisualAmplitude:0;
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
  status.dataset.modules=String(modules.length+1);status.dataset.connections=String(layout.connections.length);
  status.dataset.state='ready';status.textContent='Authored technical layout · 6 connected locations · visual Pacific horizon';
}catch(error){status.dataset.state='error';status.textContent='Homestead inspection unavailable';console.error(error);}
