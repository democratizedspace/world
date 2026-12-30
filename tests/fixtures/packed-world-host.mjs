// This test-only synthetic host never touches real DSPACE state.
const questId='welcome/howtodoquests',itemId='a5395e29-1862-4eb7-8517-5d161635e032';
const item={itemId,assetId:'smart-plug',count:1,placement:'unresolved'};
const calls={subscribe:0,unsubscribe:0,dispatch:0},instances=new Map(),hosts=new Map(),retired=[];let api;
function projection(overrides={}){return {schemaVersion:1,sessionId:'session-a',revision:1,questId,status:'available',items:[item],...overrides};}
window.fixture={
 calls,projection,
 async load(){api=await import('@democratizedspace/world');return Object.keys(api)},
 mount(id,mode,initial){
  const host={current:initial,callbacks:new Set(),subscribe(callback){calls.subscribe++;this.callbacks.add(callback);callback(this.current);return()=>{calls.unsubscribe++;retired.push(callback);this.callbacks.delete(callback);}},dispatch(){calls.dispatch++;}};
  hosts.set(id,host);const handle=api.mountWorld(document.getElementById(id),host,{mode,scene:{questId}});instances.set(id,handle);return true;
 },
 emit(id,overrides){const host=hosts.get(id);host.current=projection(overrides);for(const callback of host.callbacks)callback(host.current);},
 stale(overrides){for(const callback of retired)callback(projection(overrides));},
 select(id,itemId){instances.get(id).setScene({questId,itemId});},
 dispose(id){instances.get(id).dispose();},
 ready(id){return instances.get(id).ready;},
};
