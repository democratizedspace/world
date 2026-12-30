import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {createWorldLifetime,createWorldResources} from './world-lifetime.mjs';
import {loadWorldGltf} from './world-assets.mjs';

/** Passive orthographic item example: no input or animation loop. */
export function mountQuestPreview(frame,item,{signal,onFallback}={}){
 const doc=frame.ownerDocument,win=doc.defaultView,lifetime=createWorldLifetime(signal),resources=createWorldResources();
 let settle;const ready=new Promise(resolve=>settle=resolve);lifetime.own(()=>settle('fallback'));
 let started=false,renderer=null;
 async function start(){
  if(started||lifetime.disposed)return;started=true;
  try{
   renderer=new THREE.WebGLRenderer({canvas:doc.createElement('canvas'),antialias:true,alpha:false});
   lifetime.own(()=>{renderer.domElement.remove();renderer.dispose();renderer.forceContextLoss?.()});
   renderer.setPixelRatio(Math.min(win.devicePixelRatio||1,1));renderer.setClearColor(0x173945);
   renderer.toneMapping=THREE.ACESFilmicToneMapping;
   lifetime.listen(renderer.domElement,'webglcontextlost',event=>{event.preventDefault();fallback()});
   const gltf=await loadWorldGltf(item.runtime,item.sha256,{lifetime,resources,loader:new GLTFLoader()});lifetime.check();
   const scene=new THREE.Scene();lifetime.own(()=>resources.object(scene));scene.add(gltf.scene);
   scene.add(new THREE.HemisphereLight(0xe4fbff,0x62716b,2.5));const light=new THREE.DirectionalLight(0xffe2bb,3.0);light.position.set(4,6,4);scene.add(light);
   const box=new THREE.Box3().setFromObject(gltf.scene),center=box.getCenter(new THREE.Vector3()),size=box.getSize(new THREE.Vector3()),radius=size.length()/2;
   if(!Number.isFinite(radius)||radius<=0)throw Error('Empty preview bounds');
   const camera=new THREE.OrthographicCamera(-1,1,1,-1,.01,Math.max(100,radius*10));
   camera.position.copy(center).add(new THREE.Vector3(1,.8,1).normalize().multiplyScalar(radius*3));camera.lookAt(center);
   function draw(){if(lifetime.disposed)return;try{const w=frame.clientWidth,h=frame.clientHeight;if(!w||!h)return;const aspect=w/h,half=radius*1.3;
    camera.left=-half*Math.max(1,aspect);camera.right=-camera.left;camera.top=half*Math.max(1,1/aspect);camera.bottom=-camera.top;camera.updateProjectionMatrix();renderer.setSize(w,h,false);renderer.render(scene,camera);
   }catch{fallback();}}
   frame.append(renderer.domElement);const resize=new win.ResizeObserver(draw);resize.observe(frame);lifetime.own(()=>resize.disconnect());draw();if(!lifetime.disposed)settle('active');
  }catch{if(!lifetime.disposed)fallback();}
 }
 function fallback(){lifetime.dispose();onFallback?.();}
 if(!lifetime.disposed){if(typeof win.IntersectionObserver==='function'){
  const observer=new win.IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){observer.disconnect();void start();}});observer.observe(frame);lifetime.own(()=>observer.disconnect());
 }else void start();}
 return {ready,dispose:lifetime.dispose};
}
