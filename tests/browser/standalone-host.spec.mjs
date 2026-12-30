import {test,expect} from '@playwright/test';
import {chromium} from 'playwright';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {proofBrowserLaunchOptions} from '../../scripts/proof-browser.mjs';

// Real Chromium, real origin-scoped IndexedDB, test-only route fixtures. No
// new production route, live DSPACE state, network authority or runtime UI.
const path='/__fixture/standalone-host/';
const sources=new Map([
 ['host.mjs',['../../web/standalone-host/host.mjs','text/javascript']],
 ['store.mjs',['../../web/standalone-host/store.mjs','text/javascript']],
 ['catalog.json',['../../web/standalone-host/catalog.json','application/json']],
 ['witness.mjs',['../fixtures/standalone-host-witness.mjs','text/javascript']]
]);
async function fixture(context){
 await context.route('**'+path+'**',async route=>{
  const request=route.request(),name=new URL(request.url()).pathname.slice(path.length);
  if(request.method()!=='GET')return route.fulfill({status:405});
  if(name==='index.html')return route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><title>Standalone host fixture</title><p>IndexedDB host proof only</p>'});
  const entry=sources.get(name);if(!entry)return route.fulfill({status:404});
  return route.fulfill({contentType:entry[1],body:await readFile(new URL(entry[0],import.meta.url)),headers:{'cache-control':'no-store'}});
 });
}
async function open(page,{session='browser-test',database='world-standalone-host-v1-browser-proof',clock=0}={}){
 await page.goto(path+'index.html');
 await page.evaluate(async ({session,database,clock})=>{
  const {createStandaloneQuestHost,contract,catalog}=await import('/__fixture/standalone-host/host.mjs');
  const {createIndexedDbQuestStore}=await import('/__fixture/standalone-host/store.mjs');
  const store=createIndexedDbQuestStore({database});
  let now=clock,serial=0;const host=createStandaloneQuestHost({session,store,now:()=>now});
  async function command(type,fields={},overrides={}){return {contract,session,requestId:`${crypto.randomUUID()}-${++serial}`,expectedRevision:(await host.snapshot()).revision,type,...fields,...overrides};}
  async function send(type,fields={},overrides={}){return host.dispatch(await command(type,fields,overrides));}
  async function ok(type,fields={},overrides={}){const result=await send(type,fields,overrides);if(!result.receipt.accepted)throw Error(JSON.stringify(result.receipt));return result;}
  async function choose(q,index){const snapshot=await host.snapshot(),quest=snapshot.quests.find(x=>x.id===q);return ok('quest.choose',{questId:q,stepId:quest.stepId,optionIndex:index});}
  window.hostProof={store,host,command,send,ok,choose,advance:n=>{now+=n;},clock:()=>now,contract,catalog,createHost:createStandaloneQuestHost,createStore:createIndexedDbQuestStore};
 },{session,database,clock});
}
const tutorial='welcome/howtodoquests';
async function outlet(page){return page.evaluate(async q=>{
 const p=hostProof;await p.ok('quest.start',{questId:q});for(const i of [0,0,0,0,0,1,0])await p.choose(q,i);
 const snapshot=await p.host.snapshot(),quest=snapshot.quests.find(x=>x.id===q),processId=quest.dialogue.options[1].processId;
 const started=await p.ok('process.start',{questId:q,stepId:quest.stepId,optionIndex:1,processId});const run=started.snapshot.processes[0];
 return {ref:{processId,runId:run.id},started};
},tutorial);}

test('real IndexedDB survives page reload and complete Chromium profile restart, preserves paused time and immutable receipt',async({baseURL})=>{
 test.setTimeout(90000);const profile=await mkdtemp(join(tmpdir(),'world-host-browser-'));let context;
 try{
  const launch=()=>chromium.launchPersistentContext(profile,{baseURL,headless:true,...proofBrowserLaunchOptions()});
  context=await launch();await fixture(context);let page=context.pages()[0]??await context.newPage();await open(page);const {ref}=await outlet(page);
  await page.evaluate(async ref=>{hostProof.advance(1000);await hostProof.ok('process.pause',ref);},ref);
  await page.reload();await open(page,{clock:11000});
  let snapshot=await page.evaluate(()=>hostProof.host.snapshot());expect(snapshot.processes[0]).toMatchObject({id:ref.runId,status:'paused',elapsedMs:1000});expect(snapshot.inventory.find(i=>i.name==='dWatt')).toBeUndefined();
  const collected=await page.evaluate(async ref=>{const p=hostProof;await p.ok('process.resume',ref);p.advance(4000);const command=await p.command('process.collect',ref,{requestId:'persistent-collect'}),result=await p.host.dispatch(command);return {command,result,clock:p.clock()};},ref);
  expect(collected.result.receipt.accepted).toBe(true);expect(collected.result.snapshot.inventory.find(i=>i.name==='dWatt').count).toBe(1000);
  // Close the entire Chromium process, not just the page. Reopen disk profile.
  await context.close();context=null;context=await launch();await fixture(context);page=context.pages()[0]??await context.newPage();await open(page,{clock:collected.clock});
  const replay=await page.evaluate(command=>hostProof.host.dispatch(command),collected.command);expect(replay.receipt).toEqual(collected.result.receipt);expect(replay.snapshot.revision).toBe(collected.result.snapshot.revision);expect(replay.snapshot.inventory.find(i=>i.name==='dWatt').count).toBe(1000);expect(replay.snapshot.processes).toEqual([]);
  expect(await page.evaluate(()=>({localStorage:localStorage.length,sessionStorage:sessionStorage.length}))).toEqual({localStorage:0,sessionStorage:0});
 }finally{await context?.close();await rm(profile,{recursive:true,force:true});}
});

test('real IndexedDB serializes two tabs, replays matching requests, isolates sessions, and aborts failed state+receipt commits',async({context,page})=>{
 test.setTimeout(60000);await fixture(context);await open(page);const peer=await context.newPage();await open(peer);
 const command=await page.evaluate(q=>hostProof.command('quest.start',{questId:q},{requestId:'tab-start'}),tutorial);
 const [a,b]=await Promise.all([page.evaluate(arg=>hostProof.host.dispatch(arg),command),peer.evaluate(arg=>hostProof.host.dispatch(arg),command)]);expect(a.receipt.accepted).toBe(true);expect(b.receipt).toEqual(a.receipt);expect(a.snapshot.revision).toBe(1);expect(b.snapshot.revision).toBe(1);
 const choose=await page.evaluate(q=>hostProof.command('quest.choose',{questId:q,stepId:'start',optionIndex:0},{requestId:'tab-a'}),tutorial),other={...choose,requestId:'tab-b'};
 const both=await Promise.all([page.evaluate(arg=>hostProof.host.dispatch(arg),choose),peer.evaluate(arg=>hostProof.host.dispatch(arg),other)]);expect(both.filter(x=>x.receipt.accepted)).toHaveLength(1);expect(both.filter(x=>x.receipt.reason==='stale-revision')).toHaveLength(1);
 let snapshot=await peer.evaluate(()=>hostProof.host.snapshot());expect(snapshot.revision).toBe(2);expect(snapshot.quests.find(q=>q.id===tutorial).stepId).toBe('garage');
 const next=await page.evaluate(q=>hostProof.command('quest.choose',{questId:q,stepId:'garage',optionIndex:0},{requestId:'aborted-put'}),tutorial);
 // Force a real IndexedDB DataCloneError during put, after the host has built
 // a tentative accepted state+receipt. The store must abort and never commit it.
 const aborted=await page.evaluate(async command=>{const p=hostProof,broken={read:p.store.read,transact:(key,mutate)=>p.store.transact(key,current=>{const candidate=mutate(current);candidate.record.uncloneable=()=>{};return candidate;})};const host=p.createHost({session:command.session,store:broken,now:p.clock});try{await host.dispatch(command);return 'unexpected-success';}catch(error){return error.name;}},next);
 expect(aborted).toBe('DataCloneError');expect((await peer.evaluate(()=>hostProof.host.snapshot())).revision).toBe(2);
 const retry=await peer.evaluate(command=>hostProof.host.dispatch(command),next);expect(retry.receipt.accepted).toBe(true);expect(retry.snapshot.revision).toBe(3);
 const wrong=await page.evaluate(command=>hostProof.host.dispatch({...command,session:'unrelated'}),next);expect(wrong.receipt.reason).toBe('wrong-session');expect(wrong.snapshot).toBeNull();
 await peer.close();await open(page,{session:'different'});expect((await page.evaluate(()=>hostProof.host.snapshot())).revision).toBe(0);
});

test('real persisted malformed record/receipt fails closed without reset or privilege escape',async({context,page})=>{
 await fixture(context);await open(page);await page.evaluate(q=>hostProof.ok('quest.start',{questId:q}),tutorial);
 const error=await page.evaluate(async()=>{const p=hostProof;await p.store.transact('browser-test',record=>{record.receipts[0].receipt.effects={forged:'invalid'};return {record,result:null};});try{await p.host.snapshot();return 'unexpected-success';}catch(e){return e.message;}});expect(error).toMatch(/corrupt/);
 await page.reload();await open(page);const result=await page.evaluate(async q=>{const p=hostProof;let rejected=false;try{await p.host.dispatch({contract:p.contract,session:'browser-test',requestId:'no-reset',expectedRevision:1,type:'quest.choose',questId:q,stepId:'start',optionIndex:0});}catch(e){rejected=/corrupt/.test(e.message);}const persisted=await p.store.read('browser-test');const denied=await p.host.dispatch({contract:p.contract,session:'browser-test',requestId:'skip',expectedRevision:1,type:'process.skip'});return {rejected,recordRevision:persisted.revision,forged:persisted.receipts[0].receipt.effects.forged,denied:denied.receipt.reason};},tutorial);
 expect(result).toEqual({rejected:true,recordRevision:1,forged:'invalid',denied:'invalid-intent'});
});

test('all 57 canonical options have real accepted witnesses through IndexedDB transactions in Chromium',async({context,page})=>{
 test.setTimeout(120000);await fixture(context);await open(page,{session:'browser-witness',database:'world-standalone-host-v1-browser-witness'});
 const result=await page.evaluate(async()=>{
  const {witnessCanonicalOptions}=await import('/__fixture/standalone-host/witness.mjs'),p=hostProof,session='browser-witness';let branch=0;
  // Each fork uses a distinct test-only storage key with an exact record from
  // an accepted predecessor; no arbitrary inventory seed or production state.
  const createStore=async record=>{const key=`witness-branch-${++branch}`;if(record)await p.store.transact(key,()=>({record,result:null}));return {read:()=>p.store.read(key),transact:(_,fn)=>p.store.transact(key,fn)};};
  return witnessCanonicalOptions({catalog:p.catalog,contract:p.contract,createHost:p.createHost,createStore,session});
 });
 expect(result.expected).toBe(57);expect(result.covered).toBe(57);expect(result.expanded).toBeGreaterThan(30);expect(result.acceptedActions).toBeGreaterThan(57);
 console.log('Canonical IndexedDB accepted witnesses:',JSON.stringify(result));
});

test('retained IndexedDB accepted grant receipt without its claim cannot grant twice after reload',async({context,page})=>{
 await fixture(context);await open(page);
 const initial=await page.evaluate(async q=>{
  const p=hostProof;await p.ok('quest.start',{questId:q});for(const i of [0,0,0,0,0])await p.choose(q,i);
  const snapshot=await p.host.snapshot(),command=await p.command('quest.choose',{questId:q,stepId:'items',optionIndex:0},{requestId:'duplicate-after-corrupt-claim'});
  const original=await p.store.read('browser-test');await p.store.transact('browser-test',record=>{record.claims=[];return {record,result:null};});
  return {command,revision:original.revision,claims:original.claims,cash:snapshot.inventory.find(i=>i.name==='dUSD').count,carbon:snapshot.inventory.find(i=>i.name==='dCarbon').count};
 },tutorial);
 expect(initial.claims).toHaveLength(1);expect(initial.cash).toBe(100);expect(initial.carbon).toBe(10);
 await page.reload();await open(page);
 const result=await page.evaluate(async command=>{
  const p=hostProof,errors=[];
  for(const op of [()=>p.host.snapshot(),()=>p.host.dispatch(command)])try{await op();errors.push('unexpected-success');}catch(e){errors.push(e.message);}
  const record=await p.store.read('browser-test');return {errors,revision:record.revision,claims:record.claims,receipts:record.receipts.length};
 },initial.command);
 expect(result.errors).toHaveLength(2);for(const error of result.errors)expect(error).toMatch(/corrupt/);
 expect(result.revision).toBe(initial.revision);expect(result.claims).toEqual([]);expect(result.receipts).toBe(initial.revision);
});

test('real IndexedDB present null and undefined keys fail closed instead of creating a fresh session',async({context,page})=>{
 await fixture(context);await open(page);
 const result=await page.evaluate(async q=>{
  const p=hostProof;await p.host.snapshot();const req=indexedDB.open('world-standalone-host-v1-browser-proof',1);
  const db=await new Promise((resolve,reject)=>{req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
  const transact=(mode,op)=>new Promise((resolve,reject)=>{const tx=db.transaction('sessions',mode),store=tx.objectStore('sessions'),read=op(store);tx.oncomplete=()=>resolve(read());tx.onabort=()=>reject(tx.error);});
  const observations=[];
  try{
   for(const [session,value] of [['null-record',null],['undefined-record',undefined]]){
    await transact('readwrite',store=>{store.put(value,session);return ()=>null;});
    const host=p.createHost({session,store:p.store,now:()=>0}),command={contract:p.contract,session,requestId:'no-null-reset',expectedRevision:0,type:'quest.start',questId:q},errors=[];
    for(const op of [()=>host.snapshot(),()=>host.dispatch(command)])try{await op();errors.push('unexpected-success');}catch(e){errors.push(e.message);}
    const retained=await transact('readonly',store=>{const key=store.getKey(session),record=store.get(session);return ()=>({key:key.result,sameValue:record.result===value});});
    observations.push({session,errors,retained});
   }
   const fresh=p.createHost({session:'truly-absent',store:p.store,now:()=>0});
   return {observations,fresh:(await fresh.snapshot()).revision,accepted:(await fresh.dispatch({contract:p.contract,session:'truly-absent',requestId:'valid-start',expectedRevision:0,type:'quest.start',questId:q})).receipt.accepted};
  }finally{db.close();}
 },tutorial);
 expect(result.observations).toHaveLength(2);
 for(const {session,errors,retained} of result.observations){
  expect(errors).toHaveLength(2);for(const error of errors)expect(error).toMatch(/corrupt/);
  expect(retained).toEqual({key:session,sameValue:true});
 }
 expect(result.fresh).toBe(0);expect(result.accepted).toBe(true);
});

test('real IndexedDB retained finish receipt prevents repeat quest reward after a corrupt flag',async({context,page})=>{
 await fixture(context);await open(page);
 const initial=await page.evaluate(async q=>{
  const p=hostProof;await p.ok('quest.start',{questId:q});for(const i of [1,0,0,1,0])await p.choose(q,i);
  const snapshot=await p.host.snapshot(),command=await p.command('quest.choose',{questId:q,stepId:'shortcircuit',optionIndex:0},{requestId:'repeat-corrupt-finish'});
  const record=await p.store.read('browser-test');await p.store.transact('browser-test',value=>{value.quests[q].finished=false;return {record:value,result:null};});
  return {command,revision:record.revision,dChat:snapshot.inventory.find(i=>i.name==='dChat').count};
 },tutorial);
 expect(initial.dChat).toBe(1);await page.reload();await open(page);
 const result=await page.evaluate(async ({command,q})=>{
  const p=hostProof,errors=[];for(const op of [()=>p.host.snapshot(),()=>p.host.dispatch(command)])try{await op();errors.push('unexpected-success');}catch(e){errors.push(e.message);}
  const saved=await p.store.read('browser-test');return {errors,revision:saved.revision,finished:saved.quests[q].finished,receipts:saved.receipts.length};
 },{command:initial.command,q:tutorial});
 for(const error of result.errors)expect(error).toMatch(/corrupt/);expect(result.errors).toHaveLength(2);expect(result.revision).toBe(initial.revision);expect(result.finished).toBe(false);expect(result.receipts).toBe(initial.revision);
});

test('real IndexedDB restored collected process or fabricated inventory cannot bypass receipt ledger',async({context,page})=>{
 test.setTimeout(60000);await fixture(context);await open(page);const {ref}=await outlet(page);
 const result=await page.evaluate(async ref=>{
  const p=hostProof,key='browser-test',active=await p.store.read(key),oldRun=active.runs[ref.processId];
  p.advance(5000);const collected=await p.ok('process.collect',ref),valid=await p.store.read(key),dWatt=p.catalog.items.find(i=>i.name==='dWatt').id;
  const edits=[record=>{record.runs[ref.processId]=structuredClone(oldRun);},record=>{record.inventory[dWatt]+=3000e6;}],observations=[];
  for(const edit of edits){
   const corrupt=structuredClone(valid);edit(corrupt);await p.store.transact(key,()=>({record:corrupt,result:null}));
   const command={contract:p.contract,session:key,requestId:'re-collect-corrupt-'+observations.length,expectedRevision:valid.revision,type:'process.collect',...ref},errors=[];
   for(const op of [()=>p.host.snapshot(),()=>p.host.dispatch(command)])try{await op();errors.push('unexpected-success');}catch(e){errors.push(e.message);}
   const retained=await p.store.read(key);observations.push({errors,untouched:JSON.stringify(retained)===JSON.stringify(corrupt)});
  }
  await p.store.transact(key,()=>({record:valid,result:null}));return {observations,count:collected.snapshot.inventory.find(i=>i.name==='dWatt').count,restored:(await p.host.snapshot()).revision,revision:valid.revision};
 },ref);
 for(const o of result.observations){expect(o.errors).toHaveLength(2);for(const error of o.errors)expect(error).toMatch(/corrupt/);expect(o.untouched).toBe(true);}
 expect(result.count).toBe(1000);expect(result.restored).toBe(result.revision);
});
