import {createWorldLifetime} from './world-lifetime.mjs';
import {previewItem} from './world-assets.mjs';
export const supportedQuestIds=Object.freeze(['welcome/howtodoquests','energy/solar','energy/charge-controller-setup']);
const questAssets=Object.freeze({
 'welcome/howtodoquests':Object.freeze(['smart-plug']),
 'energy/solar':Object.freeze(['battery-pack-200wh','portable-solar-panel','solar-charge-controller','small-solar-enclosure']),
 'energy/charge-controller-setup':Object.freeze(['battery-pack-200wh','portable-solar-panel','solar-charge-controller','fused-cable-kit']),
});
export const doorIds=Object.freeze(['bedroom:rear-door~common:south','common:east~garage:west','common:west~garden:east','common:north~maintenance:south','garage:east~dock:west']);
const record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const id=v=>typeof v==='string'&&v.length>0&&v.length<=128;
function validSelection(selection){
 if(!record(selection)||!supportedQuestIds.includes(selection.questId)||(selection.itemId!==undefined&&!id(selection.itemId)))throw TypeError('Unsupported World selection');
 return Object.freeze({questId:selection.questId,...(selection.itemId===undefined?{}:{itemId:selection.itemId})});
}
export {validSelection};
export function normalizeProjection(raw,selection){
 if(!record(raw)||raw.schemaVersion!==1||!id(raw.sessionId)||!Number.isSafeInteger(raw.revision)||raw.revision<1||raw.questId!==selection.questId||!['locked','available','active','completed'].includes(raw.status)||!Array.isArray(raw.items)||raw.items.length>100)throw Error('Invalid World host projection');
 // A locked quest never forwards counts, assets or narrative disclosure.
 if(raw.status==='locked')return Object.freeze({status:'locked',item:null,scene:null});
 const seen=new Set();let selected=null,unmapped=false;
 for(const entry of raw.items){
  if(!record(entry)||!id(entry.itemId)||!id(entry.assetId)||!Number.isFinite(entry.count)||entry.count<=0||entry.placement!=='unresolved'||seen.has(entry.itemId))throw Error('Invalid World item projection');
  seen.add(entry.itemId);if(selection.itemId&&entry.itemId!==selection.itemId)continue;
  const item=previewItem(entry.itemId,entry.assetId);
  if(!item||!questAssets[selection.questId].includes(item.assetId)){unmapped=true;continue;}
  if(!selected)selected=Object.freeze({itemId:entry.itemId,count:entry.count,...item});
 }
 let scene=null;
 if(raw.scene!==undefined&&raw.scene!==null){
  const s=raw.scene;
  if(!record(s)||typeof s.homesteadAllowed!=='boolean'||typeof s.revealOcean!=='boolean'||!Array.isArray(s.openDoors)||s.openDoors.length>doorIds.length||s.openDoors.some(d=>!doorIds.includes(d))||new Set(s.openDoors).size!==s.openDoors.length)throw Error('Invalid World scene projection');
  if(s.homesteadAllowed)scene=Object.freeze({revealOcean:s.revealOcean,openDoors:Object.freeze(s.openDoors.filter(d=>s.revealOcean||d!=='garage:east~dock:west'))});
 }
 return Object.freeze({status:raw.status,item:selected,unmapped,scene});
}
/** Synchronous initial full snapshot. No command seam or ambient source.
 * A malformed message closes this generation rather than reviving stale data.
 * A host session ID may rotate; old retired session IDs never re-enter. */
export function createProjectionSubscription(host,onProjection,onFallback,signal){
 const outer=createWorldLifetime(signal);let current=null;
 function select(input){
  const selection=validSelection(input);if(outer.disposed)return;
  current?.dispose();const scope=createWorldLifetime(outer.signal);current=scope;
  let session=null,revision=0,received=false;const retired=new Set();
  const fail=()=>{if(scope.disposed)return;scope.dispose();onFallback();};
  try{
   const unsubscribe=host.subscribe(raw=>{
    if(scope.disposed)return;
    received=true;
    try{
     if(!record(raw)||!id(raw.sessionId)||!Number.isSafeInteger(raw.revision)||raw.revision<1)throw Error('Invalid World envelope');
     if(retired.has(raw.sessionId))return;
     if(raw.sessionId===session&&raw.revision<=revision)return;
     const normalized=normalizeProjection(raw,selection);
     const sessionChanged=raw.sessionId!==session;
     if(sessionChanged&&session!==null){if(retired.size>=64)throw Error('Too many World sessions');retired.add(session);}
     session=raw.sessionId;revision=raw.revision;
     onProjection(normalized,{sessionChanged});
    }catch{fail();}
   },selection);
   if(typeof unsubscribe!=='function')throw Error('World host must supply unsubscribe');
   scope.own(unsubscribe);if(!received)throw Error('World host must synchronously project initial state');
  }catch{fail();}
 }
 outer.own(()=>current?.dispose());
 return {select,dispose:outer.dispose,get disposed(){return outer.disposed;}};
}
