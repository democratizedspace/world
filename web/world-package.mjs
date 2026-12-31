// Public ESM entry. Importing evaluates only static modules; mount is the sole
// point at which a container, host subscription, assets or GPU are accessed.
import {createWorldLifetime} from './world-lifetime.mjs';
import {createProjectionSubscription,validSelection} from './world-projection.mjs';
import {createEmbedShell} from './world-embed-shell.mjs';
const mounted=new WeakMap();
const packageMetadata=new URL('../package.json',import.meta.url).href;
async function version(signal){
 const response=await fetch(packageMetadata,{cache:'no-store',signal,redirect:'error'});if(!response.ok)throw Error('World package metadata unavailable');
 const {name,version}=await response.json();return {name,version};
}
/**
 * @param {HTMLElement} container Host-owned element; mount adds only its own child.
 * @param {{subscribe:(notify:Function,selection:Readonly<object>)=>Function}} hostAdapter
 * @param {{mode:'quest-preview'|'immersive-preview',scene:{questId:string,itemId?:string},signal?:AbortSignal}} options
 * @returns {{ready:Promise<'active'|'fallback'>,setScene:Function,dispose:Function}}
 */
export function mountWorld(container,hostAdapter,options){
 if(!container?.ownerDocument?.defaultView||typeof container.append!=='function'||typeof hostAdapter?.subscribe!=='function'||!['quest-preview','immersive-preview'].includes(options?.mode))throw TypeError('Expected a World container, passive host and explicit mode');
 const initialSelection=validSelection(options.scene),mode=options.mode;
 if(mounted.has(container))throw Error('World already mounted in this container');
 const scope=createWorldLifetime(options.signal);let settle;const ready=new Promise(resolve=>settle=resolve);scope.own(()=>settle('fallback'));
 if(scope.disposed)return {ready,setScene:()=>{},dispose:scope.dispose};
 const wrapper=container.ownerDocument.createElement('div');wrapper.className='world-mount';
 const fallback=container.ownerDocument.createElement('p');fallback.setAttribute('role','status');fallback.textContent='Waiting for an authorized World preview…';
 wrapper.append(fallback);container.append(wrapper);mounted.set(container,scope);
 scope.own(()=>{wrapper.remove();if(mounted.get(container)===scope)mounted.delete(container);});
 let view=null;
 function drop(){if(!view)return;const old=view;view=null;old.scope.dispose();old.root.remove();}
 scope.own(drop);
 function showFallback(message){drop();fallback.hidden=false;fallback.textContent=message;settle('fallback');}
 function showProjection(projection,{sessionChanged}){
  if(scope.disposed)return;if(sessionChanged)drop();
  if(projection.status==='locked')return showFallback('World preview locked. Continue with the host quest.');
  const immersive=mode==='immersive-preview',item=projection.item;
  if(immersive&&!projection.scene)return showFallback('Homestead preview is not authorized for this quest.');
  if(!immersive&&!item)return showFallback(projection.unmapped?'No mapped World asset for the selected item.':'No authorized item to preview.');
  const key=immersive?'homestead':item.itemId;
  if(view?.key===key){view.projection=projection;if(immersive)view.runtime?.updateProjection(projection.scene);else view.label.textContent=label(item);return;}
  drop();fallback.hidden=true;
  const root=createEmbedShell(wrapper,mode),child=createWorldLifetime(scope.signal),instance={root,scope:child,key,runtime:null,label:null,projection};view=instance;
  if(!immersive){instance.label=root.querySelector('.world-preview-label');instance.label.textContent=label(item);}
  const failed=()=>{if(view===instance&&!child.disposed)showFallback('World rendering unavailable. Continue using the host’s text controls.');};
  // Import Three only once an authorized view needs a renderer. Three's own
  // browser registration must not be triggered merely by importing our entry.
  void (async()=>{
   try{
    if(immersive){
     const {mountExploreRuntime}=await import('./explore-runtime.mjs');if(view!==instance||child.disposed)return;
     instance.runtime=mountExploreRuntime(root,{pageInput:false,signal:child.signal,projection:instance.projection.scene,version,onFallback:failed});
    }else{
     const {mountQuestPreview}=await import('./quest-preview.mjs');if(view!==instance||child.disposed)return;
     instance.runtime=mountQuestPreview(root.querySelector('.world-preview-frame'),instance.projection.item,{signal:child.signal,onFallback:failed});
    }
    child.own(instance.runtime.dispose);
    const result=await instance.runtime.ready;
    if(view!==instance||child.disposed)return;if(result==='active')settle('active');else failed();
   }catch{failed();}
  })();
 }
 function label(item){return `${item.assetId} · ${item.count} authorized in host inventory · example asset; placement unresolved`;}
 const subscription=createProjectionSubscription(hostAdapter,showProjection,()=>showFallback('World projection unavailable. Continue using the host’s text controls.'),scope.signal);scope.own(subscription.dispose);
 function setScene(selection){if(scope.disposed)return;validSelection(selection);drop();fallback.hidden=false;fallback.textContent='Waiting for an authorized World preview…';subscription.select(selection);}
 setScene(initialSelection);
 return {ready,setScene,dispose:scope.dispose};
}
