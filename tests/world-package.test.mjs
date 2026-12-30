import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createWorldLifetime,createWorldResources} from '../web/world-lifetime.mjs';
import {worldAssetPaths,worldAssetURL,worldPreviewItems,previewItem,loadWorldGltf,verifyWorldBytes,worldAssetBytes,worldAssetJson} from '../web/world-assets.mjs';
import {createProjectionSubscription,normalizeProjection,validSelection,doorIds} from '../web/world-projection.mjs';
import {mountWorld} from '../web/world-package.mjs';
import {preparePackedWorld} from './fixtures/packed-world.mjs';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {installDepthDiagnostics} from '../web/depth-diagnostics.mjs';
const selection={questId:'welcome/howtodoquests'},itemId='a5395e29-1862-4eb7-8517-5d161635e032';
const item={itemId,assetId:'smart-plug',count:1,placement:'unresolved'};
const snapshot=(overrides={})=>({schemaVersion:1,sessionId:'opaque-session-a',revision:1,questId:selection.questId,status:'available',items:[item],...overrides});
const bytes=path=>Uint8Array.from(readFileSync(path)).buffer;
const sha=b=>createHash('sha256').update(new Uint8Array(b)).digest('hex');
const mockFile=async url=>({ok:true,arrayBuffer:async()=>bytes(new URL(url))});

test('actual runtime-only pack installs and imports inertly in fresh pinned offline consumer', {timeout:150000},t=>{
 const proof=preparePackedWorld();t.after(proof.cleanup);assert.ok(proof.receipt.entryCount>40);assert.ok(proof.receipt.size>100000);
});
test('lifetime removes listeners reverse order, continues after failure and releases late ownership',()=>{
 const signal=new AbortController(),scope=createWorldLifetime(signal.signal),target=new EventTarget(),events=[];
 scope.own(()=>events.push('first'));
 scope.listen(target,'change',()=>events.push('event'));
 scope.own(()=>{events.push('second');throw Error('cleanup fault')});
 target.dispatchEvent(new Event('change'));signal.abort();scope.dispose();target.dispatchEvent(new Event('change'));scope.own(()=>events.push('late'));
 assert.deepEqual(events,['event','second','first','late']);assert.ok(scope.disposed&&scope.signal.aborted);
 assert.throws(()=>scope.check(),{name:'AbortError'});assert.throws(()=>scope.listen(target,'change',()=>{}),{name:'AbortError'});
 assert.throws(()=>scope.own(null),TypeError);assert.ok(createWorldLifetime(AbortSignal.abort()).disposed);
});
test('independent resource owners release exact shared object identities and textures only once',()=>{
 const calls=[],resource=name=>({dispose(){calls.push(name)}}),image={close(){calls.push('image')}},texture={...resource('texture'),isTexture:true,source:{data:image}},geometry=resource('geometry'),material={...resource('material'),map:texture,uniforms:{nested:{value:[texture]}}};
 const root={traverse(f){f({geometry,material:[material,material]});f({geometry,material});},removeFromParent(){calls.push('detach')}};
 const owner=createWorldResources(),other=createWorldResources();owner.object(root);owner.object(root);
 assert.deepEqual(calls,['geometry','texture','image','material','detach','detach']);
 other.object({traverse:f=>f({geometry:resource('other-geometry'),material:resource('other-material')})});assert.deepEqual(calls.slice(-2),['other-geometry','other-material']);owner.release(null);
});
test('asset allowlist and canonical preview mapping bind exact runtime manifest and embedded bytes',async()=>{
 assert.equal(worldAssetPaths.length,24);for(const path of worldAssetPaths){assert.ok(worldAssetURL(path).endsWith('/'+path));assert.ok(readFileSync(path).length);}
 for(const path of ['../credentials','assets/runtime/no.glb','https://example.com','__proto__',null])assert.throws(()=>worldAssetURL(path));
 for(const [id,asset] of Object.entries(worldPreviewItems)){assert.equal(previewItem(id,asset.assetId),asset);assert.equal(previewItem(id,'wrong'),null);assert.equal(sha(bytes(asset.runtime)),asset.sha256);}
 assert.equal(previewItem('__proto__','wrong'),null);
 const asset=worldPreviewItems[itemId],json=await worldAssetJson(asset.manifest,{fetcher:mockFile});assert.equal(typeof json,'object');
 await verifyWorldBytes(bytes(asset.runtime),asset.sha256);await assert.rejects(verifyWorldBytes(bytes(asset.runtime),'0'.repeat(64)),/mismatch/);await assert.rejects(verifyWorldBytes(bytes(asset.runtime),null),/hash/);
 await assert.rejects(worldAssetBytes(asset.runtime,{fetcher:async()=>({ok:false})}),/unavailable/);
});
test('late GLTF completion, abort and malformed external-reference GLB cannot revive disposed lifetime',async()=>{
 const asset=worldPreviewItems[itemId],life=createWorldLifetime(),resources=createWorldResources();let resolve,begin;
 const pending=new Promise(r=>begin=r);const loaded=loadWorldGltf(asset.runtime,asset.sha256,{lifetime:life,resources,loader:{parseAsync(){begin();return new Promise(r=>resolve=r)}},fetcher:mockFile});
 await pending;life.dispose();let disposed=0;
 resolve({scene:{traverse(f){f({geometry:{dispose(){disposed++}}})}}});await assert.rejects(loaded,{name:'AbortError'});assert.equal(disposed,1);
 let parsed=0;const makeGlb=descriptor=>{const json=Buffer.from(JSON.stringify(descriptor));const n=(json.length+3)&~3;const b=new Uint8Array(20+n);b.fill(32,20);b.set(json,20);const v=new DataView(b.buffer);v.setUint32(0,0x46546c67,true);v.setUint32(4,2,true);v.setUint32(8,b.length,true);v.setUint32(12,n,true);v.setUint32(16,0x4e4f534a,true);return b.buffer;};
 for(const body of [new ArrayBuffer(4),makeGlb({buffers:[{uri:'https://example.com/no.bin'}]}),makeGlb({images:[{uri:'external.png'}]})]){
  await assert.rejects(loadWorldGltf(asset.runtime,sha(body),{lifetime:createWorldLifetime(),resources,loader:{parseAsync(){parsed++}},fetcher:async()=>({ok:true,arrayBuffer:async()=>body})}));
 }
 assert.equal(parsed,0);
 const active=createWorldLifetime();const scene={traverse(){}};assert.equal((await loadWorldGltf(asset.runtime,asset.sha256,{lifetime:active,resources,loader:{parseAsync:async()=>({scene})},fetcher:mockFile})).scene,scene);active.dispose();
});
test('exact packed-source GLB loader parses actual item and homestead assets, then owns every decoded scene',async()=>{
 const asset=worldPreviewItems[itemId],manifest=JSON.parse(readFileSync('assets/manifests/floating-homestead.json')),layout=JSON.parse(readFileSync('assets/manifests/homestead-layout.json'));
 const records=[asset,{runtime:manifest.runtime,sha256:manifest.glbSha256},...layout.modules];
 const scope=createWorldLifetime(),resources=createWorldResources(),loader=new GLTFLoader(),seen=new Set();
 for(const record of records){
  const result=await loadWorldGltf(record.runtime,record.sha256,{lifetime:scope,resources,loader,fetcher:mockFile});
  assert.equal(result.scenes.length,1);let meshes=0;result.scene.traverse(o=>{if(o.isMesh){meshes++;seen.add(o.geometry);}});assert.ok(meshes>0);
 }
 let released=0;for(const geometry of seen)geometry.addEventListener('dispose',()=>released++);
 scope.dispose();assert.equal(released,seen.size);scope.dispose();assert.equal(released,seen.size);
});
test('projection is a narrow immutable example, not inventory or placement authority',()=>{
 const raw=snapshot({scene:{homesteadAllowed:true,revealOcean:false,openDoors:[doorIds[0],doorIds[4]]}});
 const p=normalizeProjection(raw,selection);assert.equal(p.item.assetId,'smart-plug');assert.equal(p.item.count,1);assert.deepEqual(p.scene.openDoors,[doorIds[0]]);
 assert.ok(Object.isFrozen(p)&&Object.isFrozen(p.item)&&Object.isFrozen(p.scene)&&Object.isFrozen(p.scene.openDoors));assert.equal(p.item.placement,undefined);assert.equal(p.scene.homesteadAllowed,undefined);
 assert.deepEqual(normalizeProjection(snapshot({status:'locked',items:[{private:'must not inspect'}],scene:{untrusted:'hidden'}}),selection),{status:'locked',item:null,scene:null});
 assert.equal(normalizeProjection(snapshot({items:[]}),selection).item,null);
 assert.equal(normalizeProjection(snapshot({items:[{...item,assetId:'unknown'}]}),selection).unmapped,true);
 assert.equal(normalizeProjection(snapshot(),{...selection,itemId:'other'}).item,null);
 assert.equal(normalizeProjection(snapshot({scene:{homesteadAllowed:false,revealOcean:true,openDoors:[]}}),selection).scene,null);
 for(const raw of [null,snapshot({schemaVersion:2}),snapshot({questId:'other'}),snapshot({status:'unknown'}),snapshot({items:[item,item]}),snapshot({items:[{...item,count:0}]}),snapshot({items:[{...item,placement:'invented'}]}),snapshot({scene:{homesteadAllowed:true,revealOcean:false,openDoors:['invented']}})])assert.throws(()=>normalizeProjection(raw,selection));
 assert.throws(()=>validSelection({questId:'other'}));assert.equal(validSelection({...selection,itemId}).itemId,itemId);
});
test('door projection bounds malformed cardinality before reading any element',()=>{
 const scene={homesteadAllowed:true,revealOcean:true,openDoors:[...doorIds]};
 assert.deepEqual(normalizeProjection(snapshot({scene}),selection).scene.openDoors,doorIds);
 for(const bad of [[doorIds[0],doorIds[0]],['not-a-door']]){
  assert.throws(()=>normalizeProjection(snapshot({scene:{...scene,openDoors:bad}}),selection),/Invalid World scene projection/);
 }
 let indexedReads=0;
 const oversized=new Proxy(Array(10000).fill(doorIds[0]),{get(target,key,receiver){if(/^\d+$/.test(String(key)))indexedReads++;return Reflect.get(target,key,receiver);}});
 assert.throws(()=>normalizeProjection(snapshot({scene:{...scene,openDoors:oversized}}),selection),/Invalid World scene projection/);
 assert.equal(indexedReads,0,'oversized input must be rejected before scanning elements');
});
test('ordered full snapshots isolate subscriptions, reject stale sessions and close malformed generation',()=>{
 let emitted,unsubscribe=0,dispatches=0;const observed=[],fallback=[];
 const host={subscribe(cb,selected){assert.equal(selected.questId,selection.questId);emitted=cb;cb(snapshot());return()=>unsubscribe++;},dispatch(){dispatches++}};
 const ctrl=createProjectionSubscription(host,(p,m)=>observed.push([p.item?.count??0,m.sessionChanged]),()=>fallback.push('unavailable'));
 ctrl.select(selection);const stale=emitted;
 emitted(snapshot({revision:3,items:[{...item,count:3}]}));emitted(snapshot({revision:2,items:[{...item,count:2}]}));
 emitted(snapshot({sessionId:'opaque-b',revision:1,items:[]}));emitted(snapshot({revision:4}));
 assert.deepEqual(observed,[[1,true],[3,false],[0,true]]);assert.equal(unsubscribe,0);
 ctrl.select(selection);assert.equal(unsubscribe,1);stale(snapshot({revision:10}));assert.equal(observed.length,4);
 emitted(snapshot({revision:2,schemaVersion:7}));emitted(snapshot({revision:3}));assert.deepEqual(fallback,['unavailable']);assert.equal(unsubscribe,2);
 ctrl.dispose();ctrl.dispose();assert.equal(dispatches,0);
});
test('invalid or asynchronous initial adapter fails closed and already-aborted mount is inert',()=>{
 let stale,disposed=0,fall=0,seen=0;
 const ctrl=createProjectionSubscription({subscribe(cb){stale=cb;return()=>disposed++;}},()=>seen++,()=>fall++);
 ctrl.select(selection);stale(snapshot());assert.equal(seen,0);assert.equal(disposed,1);assert.equal(fall,1);ctrl.dispose();
 const noCleanup=createProjectionSubscription({subscribe(cb){cb(snapshot());}},()=>{},()=>fall++);noCleanup.select(selection);assert.equal(fall,2);noCleanup.dispose();
 assert.throws(()=>mountWorld({},null,{}),TypeError);
 const fake={ownerDocument:{defaultView:{}},append(){throw Error('must not mount')}};
 const handle=mountWorld(fake,{subscribe(){throw Error('must not subscribe')}},{mode:'quest-preview',scene:selection,signal:AbortSignal.abort()});
 return handle.ready.then(result=>{assert.equal(result,'fallback');handle.dispose();handle.setScene(selection);});
});

test('standalone diagnostic cleanup never deletes another instance diagnostic or installs without opt-in',async()=>{
 assert.equal(await installDepthDiagnostics(null,null,null),undefined);
 const old=globalThis.window;
 try{
  globalThis.window={location:{search:''}};assert.equal(await installDepthDiagnostics(null,null,null),undefined);assert.equal(window.worldDepthAudit,undefined);
  window.location.search='?depthAudit';const first=await installDepthDiagnostics(null,null,null),original=window.worldDepthAudit;
  const second=await installDepthDiagnostics(null,null,null);assert.notEqual(window.worldDepthAudit,original);
  first();assert.equal(typeof window.worldDepthAudit,'function');second();assert.equal(window.worldDepthAudit,undefined);
 }finally{if(old===undefined)delete globalThis.window;else globalThis.window=old;}
});

test('real exported lifecycle owns only its wrapper and subscription through selection, abort and remount (DOM-only model)',async()=>{
 // No WebGL is emulated: this exercises the package's locked/unknown text
 // path and ownership without making a rendering claim.
 class Element {
  constructor(doc){this.ownerDocument=doc;this.children=[];this.hidden=false;this.textContent='';}
  append(...nodes){for(const node of nodes){node.parent=this;this.children.push(node);}}
  setAttribute(){}
  remove(){if(this.parent){this.parent.children=this.parent.children.filter(n=>n!==this);this.parent=null;}}
 }
 const doc={defaultView:{},createElement:()=>new Element(doc)},container=new Element(doc),unrelated=new Element(doc);container.append(unrelated);
 const abort=new AbortController();let current,unsubscribe=0,dispatch=0;
 const host={subscribe(callback){current=callback;callback(snapshot({status:'locked'}));return()=>unsubscribe++;},dispatch(){dispatch++;}};
 const handle=mountWorld(container,host,{mode:'quest-preview',scene:selection,signal:abort.signal});
 assert.equal(await handle.ready,'fallback');assert.equal(container.children.length,2);assert.match(container.children[1].children[0].textContent,/locked/);
 assert.throws(()=>mountWorld(container,host,{mode:'quest-preview',scene:selection}),/already mounted/);
 const stale=current;handle.setScene({...selection,itemId:'different'});assert.equal(unsubscribe,1);current(snapshot({revision:2,items:[]}));
 assert.match(container.children[1].children[0].textContent,/No authorized item/);
 stale(snapshot({revision:99,status:'locked'}));assert.match(container.children[1].children[0].textContent,/No authorized item/);
 abort.abort();handle.dispose();assert.deepEqual(container.children,[unrelated]);assert.equal(unsubscribe,2);assert.equal(dispatch,0);
 const remount=mountWorld(container,host,{mode:'quest-preview',scene:selection});assert.equal(await remount.ready,'fallback');remount.dispose();assert.deepEqual(container.children,[unrelated]);assert.equal(unsubscribe,3);
});
