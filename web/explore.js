import {mountExploreRuntime} from './explore-runtime.mjs';
const root=document.querySelector('main');
let storage=null;try{storage=window.localStorage}catch{}
const runtime=mountExploreRuntime(root,{pageInput:true,storage,
 async version(signal){const r=await fetch('/.build/world-version.json',{cache:'no-store',signal});if(!r.ok)throw Error('Missing prototype metadata');return r.json()},
 diagnostics:new URLSearchParams(location.search).has('depthAudit')?async(scene,getCamera,renderer,signal)=>{const module=await import('./depth-diagnostics.mjs');if(!signal.aborted)return module.installDepthDiagnostics(scene,getCamera,renderer)}:null,
 onError:error=>console.error(error)
});
// BFCache pagehide preserves the active route; a genuine navigation owns
// teardown, rather than accumulating a hidden renderer after leaving.
function teardown(event){if(event.persisted)return;window.removeEventListener('pagehide',teardown);runtime.dispose()}
window.addEventListener('pagehide',teardown);
