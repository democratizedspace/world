import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {itemVariants} from './item-catalog.mjs';
import {parseVersion} from './semver.mjs';

const select=document.querySelector('#asset'), status=document.querySelector('#status'), viewport=document.querySelector('#viewport');
const reset=document.querySelector('#reset');
const entries=new Map(itemVariants.map(v=>[v.key,v]));
for(const v of itemVariants){const option=document.createElement('option');option.value=v.key;option.textContent=v.label;select.append(option);}
const renderer=new T.WebGLRenderer({antialias:true});renderer.setPixelRatio(1);renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;viewport.append(renderer.domElement);
const scene=new T.Scene();scene.background=new T.Color(0x173742);scene.add(new T.HemisphereLight(0xe1f7ff,0x405653,2));
for(const [color,power,position] of [[0xffe7c2,2.4,[3,4,5]],[0xbcdcff,1.8,[-4,3,-2]]]){const light=new T.DirectionalLight(color,power);light.position.set(...position);scene.add(light);}
const camera=new T.OrthographicCamera(-1,1,1,-1,.001,100), controls=new OrbitControls(camera,renderer.domElement);
controls.enableDamping=false;controls.enablePan=false;controls.minZoom=.4;controls.maxZoom=5;
let current=null, currentSize=1, currentCenter=new T.Vector3(), selected=null, request=0;
function render(){if(current)renderer.render(scene,camera);}
controls.addEventListener('change',render);
function resize(){const w=viewport.clientWidth,h=viewport.clientHeight;if(w<1||h<1)return;renderer.setSize(w,h,false);const aspect=w/h,half=currentSize*.8/Math.min(aspect,1);Object.assign(camera,{left:-half*aspect,right:half*aspect,top:half,bottom:-half});camera.updateProjectionMatrix();render();}
new ResizeObserver(resize).observe(viewport);
function resetCamera(){if(!current)return;camera.zoom=1;const eye=selected.family==='wall-outlet'?new T.Vector3(.6,.32,2):new T.Vector3(1.15,.9,1.8);camera.position.copy(currentCenter).add(eye.multiplyScalar(currentSize*3));controls.target.copy(currentCenter);controls.update();resize();}
reset.addEventListener('click',resetCamera);
function dispose(g){g.traverse(o=>{if(!o.isMesh)return;o.geometry.dispose();for(const m of Array.isArray(o.material)?o.material:[o.material])m.dispose();});}
function pixelProof(){const gl=renderer.getContext(),w=gl.drawingBufferWidth,h=gl.drawingBufferHeight,buffer=new Uint8Array(w*h*4);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,buffer);let changed=0;for(let i=0;i<buffer.length;i+=4){if(Math.abs(buffer[i]-buffer[0])+Math.abs(buffer[i+1]-buffer[1])+Math.abs(buffer[i+2]-buffer[2])>12)changed++;}return changed;}
async function load(key){const id=++request;status.dataset.state='loading';status.textContent='Loading original GLB…';reset.disabled=true;const entry=entries.get(key);if(!entry)throw Error('Unknown asset variant');let model;
try{const reply=await fetch('/'+entry.manifest);if(!reply.ok)throw Error('Manifest unavailable');const manifest=await reply.json();const variant=manifest.geometry.variants.find(v=>v.id===entry.id);if(manifest.assetId!==entry.family||variant?.runtime.path!==entry.runtime)throw Error('Asset identity mismatch');model=(await new GLTFLoader().loadAsync('/'+entry.runtime)).scene;if(id!==request){dispose(model);return;}
const box=new T.Box3().setFromObject(model,true), dimensions=box.getSize(new T.Vector3());if(dimensions.toArray().some((x,i)=>Math.abs(x-variant.dimensions[i])>1e-4))throw Error('Asset dimension mismatch');if(current){scene.remove(current);dispose(current);}scene.add(model);current=model;selected=entry;currentSize=Math.max(...dimensions.toArray());currentCenter=box.getCenter(new T.Vector3());resetCamera();renderer.render(scene,camera);const drawn=renderer.info.render.triangles,visible=pixelProof();if(drawn!==variant.counts.triangles||visible<100)throw Error('Asset render proof failed');
status.textContent=`${manifest.mapping.kind==='item'?'Canonical item':'Implied fixed fixture'} · ${dimensions.toArray().map(x=>x.toFixed(3)).join(' × ')} m · ${drawn.toLocaleString()} triangles`;Object.assign(status.dataset,{state:'ready',asset:key,triangles:String(drawn),visiblePixels:String(visible),mapping:manifest.mapping.kind});reset.disabled=false;
}catch(error){if(model&&model!==current)dispose(model);if(id===request){status.dataset.state='error';status.textContent='Unable to inspect this asset: '+error.message;}}
}
select.addEventListener('change',()=>load(select.value));
const initial=new URLSearchParams(location.search).get('asset');select.value=entries.has(initial)?initial:itemVariants[0].key;load(select.value);
try{const response=await fetch('/.build/world-version.json');if(!response.ok)throw Error('Version unavailable');const {version}=await response.json();parseVersion(version);document.querySelector('#app-version').textContent='World v'+version;}catch{document.querySelector('#app-version').textContent='World version unavailable';}
