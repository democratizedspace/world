// Instance-local lifetime. Importing creates no DOM, listeners, timers or GPU.
export function createWorldLifetime(signal){
 const controller=new AbortController(),cleanups=[];let disposed=false;
 const own=cleanup=>{if(typeof cleanup!=='function')throw TypeError('Expected cleanup function');if(disposed){cleanup();return cleanup;}cleanups.push(cleanup);return cleanup;};
 const dispose=()=>{if(disposed)return;disposed=true;controller.abort();for(const fn of cleanups.splice(0).reverse())try{fn();}catch{/* continue releasing other owned resources */}};
 const check=()=>{if(disposed)throw new DOMException('World mount disposed','AbortError');};
 const listen=(target,type,fn,options)=>{check();target.addEventListener(type,fn,options);own(()=>target.removeEventListener(type,fn,options));return fn;};
 if(signal){if(signal.aborted)dispose();else {signal.addEventListener('abort',dispose,{once:true});own(()=>signal.removeEventListener('abort',dispose));}}
 return {get disposed(){return disposed;},signal:controller.signal,own,listen,check,dispose};
}
// One owner per independently decoded/mounted scene. Shared GPU objects are
// deliberately not cached across renderers. Track material/texture/geometry
// identities across roots, including partial success and late GLTF callbacks.
export function createWorldResources(){
 const disposed=new WeakSet();
 function release(resource){if(!resource||typeof resource!=='object'||disposed.has(resource))return;disposed.add(resource);try{resource.dispose?.();}catch{/* another resource still needs disposal */}}
 function texture(value){if(!value?.isTexture)return;const image=value.source?.data;release(value);if(image&&typeof image.close==='function'&&!disposed.has(image)){disposed.add(image);try{image.close();}catch{/* another resource still needs disposal */}}}
 function material(m){if(!m||disposed.has(m))return;for(const value of Object.values(m))texture(value);for(const u of Object.values(m.uniforms??{})){if(Array.isArray(u?.value))u.value.forEach(texture);else texture(u?.value);}release(m);}
 function object(root){if(!root)return;root.traverse?.(o=>{if(o.geometry)release(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])material(m);});root.removeFromParent?.();}
 return {release,object};
}
