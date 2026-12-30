import {test} from 'node:test';
import assert from 'node:assert/strict';
import {catalog, contract, createStandaloneQuestHost} from '../web/standalone-host/host.mjs';
import {createMemoryQuestStore, createIndexedDbQuestStore} from '../web/standalone-host/store.mjs';
import {witnessCanonicalOptions} from './fixtures/standalone-host-witness.mjs';
const tutorial='welcome/howtodoquests',solar='energy/solar',controller='energy/charge-controller-setup',session='host-test';
const ids=Object.fromEntries(catalog.items.map(i=>[i.name,i.id]));
function journey({store=createMemoryQuestStore(),clock=0}={}) {
  let now=clock,seq=0,host=createStandaloneQuestHost({session,store,now:()=>now});
  const snapshot=()=>host.snapshot();
  const current=async id=>(await snapshot()).quests.find(q=>q.id===id);
  const count=async name=>(await snapshot()).inventory.find(i=>i.id===ids[name])?.count??0;
  const command=async(type,fields={},override={})=>({contract,session,requestId:`intent-${++seq}`,expectedRevision:(await snapshot()).revision,type,...fields,...override});
  const send=async(type,fields,override)=>host.dispatch(await command(type,fields,override));
  const ok=async(type,fields,override)=>{const result=await send(type,fields,override);assert.equal(result.receipt.accepted,true,JSON.stringify([type,fields,result.receipt]));return result;};
  const choose=async(id,index)=>ok('quest.choose',{questId:id,stepId:(await current(id)).stepId,optionIndex:index});
  const start=questId=>ok('quest.start',{questId});
  const process=async(q,index)=>{
    const step=await current(q),o=step.dialogue.options[index],fields={questId:q,stepId:step.stepId,optionIndex:index,processId:o.processId};
    const started=await ok('process.start',fields),run=started.snapshot.processes.find(p=>p.processId===o.processId),ref={processId:o.processId,runId:run.id};
    return {started,run,fields,ref,collect:async()=>{now+=run.durationMs;return ok('process.collect',ref);}};
  };
  return {store,snapshot,current,count,command,send,ok,choose,start,process,advance:delta=>{now+=delta;},clock:()=>now,reopen(){host=createStandaloneQuestHost({session,store,now:()=>now});return host;},host:()=>host};
}
async function tutorialToOutlet(j) {
  await j.start(tutorial);await j.choose(tutorial,0);await j.choose(tutorial,0);await j.choose(tutorial,0);await j.choose(tutorial,0);await j.choose(tutorial,0);await j.choose(tutorial,1);await j.choose(tutorial,0);
  assert.equal((await j.current(tutorial)).stepId,'processes');
}
async function completeTutorial(j,expert=false) {
  if(expert){await j.start(tutorial);await j.choose(tutorial,1);await j.choose(tutorial,0);await j.choose(tutorial,0);await j.choose(tutorial,1);await j.choose(tutorial,0);return;}
  await tutorialToOutlet(j);
  for(let i=0;i<3;i++) {const p=await j.process(tutorial,1);assert.equal(await j.count('dWatt'),i*1000);await p.collect();assert.equal(await j.count('dWatt'),(i+1)*1000);assert.equal((await j.current(tutorial)).dialogue.options[2].enabled,i===2);}
  await j.choose(tutorial,2);await j.choose(tutorial,0);
}
async function completeSolar(j) {
  await j.start(solar);await j.choose(solar,0);await j.choose(solar,0);await j.choose(solar,0);await j.choose(solar,1);await j.choose(solar,2);await j.choose(solar,0);await(await j.process(solar,0)).collect();await j.choose(solar,1);await j.choose(solar,2);await j.choose(solar,1);await(await j.process(solar,0)).collect();await j.choose(solar,1);await j.choose(solar,1);await j.choose(solar,0);await j.choose(solar,1);await j.choose(solar,0);await j.choose(solar,0);
}
test('source-pinned exact closure includes all 30 nodes, 57 options, six processes and fifteen canonical IDs',()=>{
  assert.equal(catalog.sourceRevision,'f8f458d70e5c156cd6b6c0d8418025067a4e6afd');assert.equal(catalog.sourceVerifiedAlsoAt,'a7f55f6d2aba65c101315ece08a0803945e8260b');
  assert.equal(catalog.quests.length,3);assert.equal(catalog.quests.reduce((n,q)=>n+q.dialogue.length,0),30);assert.equal(catalog.quests.flatMap(q=>q.dialogue).reduce((n,s)=>n+s.options.length,0),57);assert.equal(catalog.processes.length,6);assert.equal(catalog.items.length,15);assert.equal(Object.keys(catalog.sourceBlobs).length,6);
  const used=new Set(),processes=new Set(),all=new Set(catalog.items.map(i=>i.id)),take=list=>{for(const i of list??[]){assert.ok(all.has(i.id));assert.ok(i.count>0);used.add(i.id);}};
  for(const q of catalog.quests){assert.ok(q.dialogue.some(n=>n.id===q.start));take(q.rewards);for(const n of q.dialogue)for(const o of n.options){assert.ok(['goto','grantsItems','process','finish'].includes(o.type));assert.ok(Object.keys(o).every(k=>['type','text','goto','requiresItems','grantsItems','process'].includes(k)));take(o.requiresItems);take(o.grantsItems);if(o.type==='goto')assert.ok(q.dialogue.some(v=>v.id===o.goto));if(o.type==='process')processes.add(o.process);}}
  for(const p of catalog.processes){take(p.requireItems);take(p.consumeItems);take(p.createItems);assert.match(p.duration,/^\d+[smh]$/);}
  assert.deepEqual(used,all);assert.deepEqual(processes,new Set(catalog.processes.map(p=>p.id)));assert.equal(catalog.items.filter(i=>i.kind==='tangible').length,9);assert.equal(catalog.items.find(i=>i.name==='dChat').kind,'digital');assert.equal(catalog.items.find(i=>i.name==='charge controller profile set').kind,'digital');
});
test('ordinary tutorial needs three paid collected runs; flags/rewards and pending tangible identity exact',async()=>{
  const j=journey();assert.equal((await j.current(solar)).status,'locked');assert.equal((await j.send('quest.start',{questId:solar})).receipt.reason,'locked-quest');await completeTutorial(j);
  assert.equal(await j.count('smart plug'),1);assert.equal(await j.count('dUSD'),99.46);assert.equal(await j.count('dCarbon'),12.94);assert.equal(await j.count('dWatt'),3000);assert.equal(await j.count('dChat'),1);assert.equal((await j.current(solar)).status,'available');
  assert.deepEqual((await j.snapshot()).instances,[{id:'host-test-item-1',itemId:ids['smart plug'],placement:'pending'}]);assert.equal((await j.send('quest.choose',{questId:tutorial,stepId:'hangofthis',optionIndex:0})).receipt.reason,'quest-not-active');
});
test('expert branch and full solar/controller branches preserve cumulative gate and exact reward counts',async()=>{
  const j=journey();await completeTutorial(j,true);assert.equal(await j.count('dWatt'),0);assert.equal(await j.count('dUSD'),0);assert.equal(await j.count('dChat'),1);await completeSolar(j);
  assert.equal((await j.current(solar)).status,'completed');assert.equal(await j.count('Solarpunk Award'),1);assert.equal(await j.count('Solar setup (200 Wh)'),1);assert.equal(await j.count('dSolar'),200);assert.equal((await j.current(controller)).status,'available');
  await j.start(controller);await j.choose(controller,0);await j.choose(controller,0);await j.choose(controller,2);await j.choose(controller,1);await j.choose(controller,1);assert.equal((await j.current(controller)).stepId,'layout');
  assert.equal((await j.send('quest.choose',{questId:controller,stepId:'layout',optionIndex:0})).receipt.reason,'already-claimed');
  await j.choose(controller,1);await(await j.process(controller,0)).collect();await j.choose(controller,1);await(await j.process(controller,0)).collect();await j.choose(controller,3);await j.choose(controller,0);
  assert.equal((await j.current(controller)).stepId,'charge');assert.equal((await j.current(controller)).dialogue.options[1].enabled,true);
  await j.choose(controller,1);await j.choose(controller,2);await j.choose(controller,0);await j.choose(controller,0);await j.choose(controller,0);
  assert.equal((await j.current(controller)).status,'completed');assert.equal(await j.count('Solarpunk Award'),2);assert.equal(await j.count('portable solar kit (wired)'),1);assert.equal(await j.count('charge controller profile set'),1);assert.equal(await j.count('dSolar'),200);
  assert.equal((await j.snapshot()).instances.filter(i=>i.itemId===ids['Solarpunk Award']).length,2);assert.equal((await j.snapshot()).instances.some(i=>i.itemId===ids['dChat']),false);
});
test('finite timing, pause/resume, cancel/refund, explicit collection, stable replay after newer state and reload',async()=>{
  const j=journey();await tutorialToOutlet(j);const p=await j.process(tutorial,1),before=(await j.snapshot()).revision;assert.equal(await j.count('dUSD'),99.82);assert.equal(await j.count('dWatt'),0);
  assert.equal((await j.send('process.collect',p.ref)).receipt.reason,'process-not-ready');assert.equal((await j.snapshot()).revision,before);assert.equal((await j.send('process.start',p.fields)).receipt.reason,'process-already-started');
  j.advance(1000);await j.ok('process.pause',p.ref);j.advance(10000);j.reopen();assert.equal((await j.snapshot()).processes[0].elapsedMs,1000);assert.equal((await j.snapshot()).processes[0].status,'paused');assert.equal(await j.count('dWatt'),0);await j.ok('process.resume',p.ref);j.advance(3999);assert.equal((await j.snapshot()).processes[0].status,'running');j.advance(1);assert.equal((await j.snapshot()).processes[0].status,'ready');
  assert.equal((await j.send('process.cancel',p.ref)).receipt.reason,'collect-required');
  const collect=await j.command('process.collect',p.ref,{requestId:'collect-once'}),first=await j.host().dispatch(collect);assert.equal(first.receipt.accepted,true);assert.equal(await j.count('dWatt'),1000);
  const second=await j.process(tutorial,1);await j.ok('process.cancel',second.ref);assert.equal(await j.count('dUSD'),99.82);assert.equal((await j.send('process.collect',second.ref)).receipt.reason,'stale-run');
  j.reopen();const replay=await j.host().dispatch({...collect});assert.deepEqual(replay.receipt,first.receipt);assert.ok(replay.snapshot.revision>replay.receipt.revision);assert.equal(await j.count('dWatt'),1000);
  assert.equal((await j.host().dispatch({...collect,runId:'different'})).receipt.reason,'request-id-conflict');
});
test('concurrent same-revision requests and cross-session isolation, rejected receipt replay and clock rollback',async()=>{
  const j=journey(),other=createStandaloneQuestHost({session,store:j.store,now:j.clock});const a=await j.command('quest.start',{questId:tutorial},{requestId:'concurrent-a'}),b={...a,requestId:'concurrent-b'};
  const outcomes=await Promise.all([j.host().dispatch(a),other.dispatch(b)]);assert.equal(outcomes.filter(x=>x.receipt.accepted).length,1);assert.equal(outcomes.filter(x=>x.receipt.reason==='stale-revision').length,1);assert.equal((await j.snapshot()).revision,1);
  const rejected=outcomes.find(x=>!x.receipt.accepted),retry=await other.dispatch(rejected.receipt.requestId===a.requestId?a:b);assert.deepEqual(retry.receipt,rejected.receipt);
  const wrong=await other.dispatch({...a,session:'unrelated'});assert.equal(wrong.receipt.reason,'wrong-session');assert.equal(wrong.snapshot,null);
  const isolated=createStandaloneQuestHost({session:'other',store:j.store,now:j.clock});assert.equal((await isolated.snapshot()).revision,0);
  assert.equal((await j.send('quest.choose',{questId:tutorial,stepId:'wrong',optionIndex:0})).receipt.reason,'stale-dialogue');assert.equal((await j.send('quest.choose',{questId:tutorial,stepId:'start',optionIndex:99})).receipt.reason,'unknown-option');
  assert.equal((await j.host().dispatch({...a,unexpected:true})).receipt.reason,'invalid-intent');j.advance(10);await j.choose(tutorial,0);j.advance(-1);assert.equal((await j.send('quest.choose',{questId:tutorial,stepId:'garage',optionIndex:0})).receipt.reason,'clock-regression');
});
test('durable store checkpoint can reconstruct host plus receipts; corrupt data fails closed, transaction failure does not mutate',async()=>{
  const j=journey();const command=await j.command('quest.start',{questId:tutorial},{requestId:'start-durable'});const first=await j.host().dispatch(command);const checkpoint=await j.store.checkpoint(),restoredStore=createMemoryQuestStore(checkpoint),restored=createStandaloneQuestHost({session,store:restoredStore,now:j.clock});assert.deepEqual((await restored.dispatch(command)).receipt,first.receipt);
  const broken=structuredClone(checkpoint);broken.get(session).sourceRevision='unknown';const corrupt=createStandaloneQuestHost({session,store:createMemoryQuestStore(broken),now:j.clock});await assert.rejects(corrupt.snapshot(),/corrupt/);
  const failedStore={read:restoredStore.read,transact:async()=>{throw Error('disk unavailable');}};const failed=createStandaloneQuestHost({session,store:failedStore,now:j.clock});await assert.rejects(failed.dispatch({...command,requestId:'failed',expectedRevision:1,type:'quest.choose',questId:tutorial,stepId:'start',optionIndex:0}),/disk unavailable/);assert.equal((await restored.snapshot()).revision,1);
  assert.throws(()=>createIndexedDbQuestStore({indexedDB:null}),/unavailable/);assert.throws(()=>createIndexedDbQuestStore({indexedDB:{open(){}},database:'dspace'}),/namespace/);
});

test('assembly reserves exact tangible IDs and cancels/restores once; all six processes have real output paths',async()=>{
  const j=journey();await completeTutorial(j,true);
  await j.start(solar);await j.choose(solar,0);await j.choose(solar,0);await j.choose(solar,0);await j.choose(solar,1);await j.choose(solar,2);await j.choose(solar,0);
  const initial=(await j.snapshot()).instances.filter(i=>[ids['portable solar panel'],ids['200 Wh battery pack'],ids['Solar charge controller'],ids['Small solar enclosure']].includes(i.itemId)).map(i=>i.id).sort();assert.equal(initial.length,4);
  const assembly=await j.process(solar,0);assert.deepEqual([...assembly.started.receipt.effects.reservedInstanceIds].sort(),initial);assert.equal((await j.snapshot()).instances.filter(i=>initial.includes(i.id)).length,0);
  const corruptReservation=await j.store.checkpoint(),reserved=corruptReservation.get(session).runs[assembly.ref.processId].reserved;
  [reserved[0].id,reserved[1].id]=[reserved[1].id,reserved[0].id];
  const corruptStore=createMemoryQuestStore(corruptReservation),corruptHost=createStandaloneQuestHost({session,store:corruptStore,now:j.clock});
  await assert.rejects(corruptHost.snapshot(),/corrupt/);await assert.rejects(corruptHost.dispatch(await j.command('process.cancel',assembly.ref)),/corrupt/);assert.deepEqual(await corruptStore.checkpoint(),corruptReservation);
  j.reopen();const cancel=await j.command('process.cancel',assembly.ref,{requestId:'assembly-cancel'}),first=await j.host().dispatch(cancel);assert.equal(first.receipt.accepted,true);assert.deepEqual([...first.receipt.effects.restoredInstanceIds].sort(),initial);assert.deepEqual((await j.host().dispatch(cancel)).receipt,first.receipt);assert.equal((await j.snapshot()).instances.filter(i=>initial.includes(i.id)).length,4);
  const redo=await j.process(solar,0),collected=await redo.collect();assert.deepEqual([...collected.receipt.effects.consumedInstanceIds].sort(),initial);assert.equal(collected.receipt.effects.createdInstanceIds.length,1);assert.equal((await j.snapshot()).instances.some(i=>initial.includes(i.id)),false);
  await j.choose(solar,1);await j.choose(solar,2);await j.choose(solar,1);await(await j.process(solar,0)).collect();await j.choose(solar,1);await j.choose(solar,1);await j.choose(solar,0);await j.choose(solar,1);await j.choose(solar,0);await j.choose(solar,0);
  await j.start(controller);await j.choose(controller,0);await j.choose(controller,0);await j.choose(controller,1);await(await j.process(controller,0)).collect();await j.choose(controller,1);await(await j.process(controller,0)).collect();await j.choose(controller,3);await j.choose(controller,0);
  const harvest=await j.process(controller,0);assert.equal(await j.count('dSolar'),200);await j.choose(controller,1); // prior 200 dSolar satisfies canonical cumulative gate while harvest remains active
  const stage=(await j.current(controller)).stepId;await harvest.collect();assert.equal((await j.current(controller)).stepId,stage);assert.equal(await j.count('dSolar'),400);assert.equal((await j.snapshot()).processes.length,0);
  assert.equal((await j.send('process.collect',harvest.ref)).receipt.reason,'stale-run');
});

test('every one of 57 canonical dialogue options has a real reachable accepted witness',async()=>{
  const result=await witnessCanonicalOptions({catalog,contract,session,createHost:createStandaloneQuestHost,createStore:record=>createMemoryQuestStore(record?new Map([[session,record]]):new Map())});
  assert.equal(result.covered,57);assert.equal(result.expected,57);
});

test('atomic action+receipt commit: concurrent identical intent replays, failed transaction restores nothing, same ID retries safely',async()=>{
  const j=journey(),peer=createStandaloneQuestHost({session,store:j.store,now:j.clock});const start=await j.command('quest.start',{questId:tutorial},{requestId:'same-concurrent'});
  const [first,duplicate]=await Promise.all([j.host().dispatch(start),peer.dispatch(start)]);assert.equal(first.receipt.accepted,true);assert.deepEqual(first.receipt,duplicate.receipt);assert.equal((await j.snapshot()).revision,1);
  const choose=await j.command('quest.choose',{questId:tutorial,stepId:'start',optionIndex:0},{requestId:'atomic-retry'});
  const interruptedStore={read:j.store.read,transact:(key,mutate)=>j.store.transact(key,current=>{const candidate=mutate(current);assert.equal(candidate.result.receipt.accepted,true);assert.equal(candidate.record.revision,2);throw Error('synthetic storage commit interruption');})};
  const interrupted=createStandaloneQuestHost({session,store:interruptedStore,now:j.clock});await assert.rejects(interrupted.dispatch(choose),/interruption/);assert.equal((await j.snapshot()).revision,1);assert.equal((await j.current(tutorial)).stepId,'start');
  const retry=await j.host().dispatch(choose);assert.equal(retry.receipt.accepted,true);assert.equal(retry.receipt.revision,2);assert.equal((await j.current(tutorial)).stepId,'garage');
});
test('malformed receipt and save records are rejected without implicit reset; no privilege/skip intent exists',async()=>{
  const j=journey();await j.start(tutorial);const checkpoint=await j.store.checkpoint();
  for(const edit of [record=>{record.receipts[0].receipt.effects={unexpected:'x'};},record=>{record.receipts[0].receipt.revision=0;},record=>{record.receipts[0].intent.requestId='different';},record=>{record.inventory[ids['smart plug']]=1e6;},record=>{record.quests[tutorial].finished=true;},record=>{record.claims=['invented'];}]){
    const broken=structuredClone(checkpoint);edit(broken.get(session));const store=createMemoryQuestStore(broken),host=createStandaloneQuestHost({session,store,now:j.clock});await assert.rejects(host.snapshot(),/corrupt/);await assert.rejects(host.dispatch(await j.command('quest.choose',{questId:tutorial,stepId:'start',optionIndex:0})),/corrupt/);assert.deepEqual(await store.checkpoint(),broken);
  }
  const original=await j.snapshot();
  for(const input of [null,{type:Symbol('bad')},{contract,session,requestId:'bad',expectedRevision:1,type:'process.skip'},{contract,session,requestId:'bad',expectedRevision:1,type:'quest.finish',questId:tutorial},{contract,session,requestId:'bad',expectedRevision:1,type:'quest.choose',questId:tutorial,stepId:'start',optionIndex:0,privileged:true},{contract,session,requestId:{toString:()=>{throw Error('do not coerce input');}},expectedRevision:1,type:'quest.start',questId:solar}]) {
    const result=await j.host().dispatch(input);assert.equal(result.receipt.reason,'invalid-intent');assert.equal(result.snapshot,null);
  }
  assert.deepEqual(await j.snapshot(),original);
});

test('accepted grant receipts require exactly their persisted one-time claim set',async()=>{
 const j=journey();await j.start(tutorial);for(const i of [0,0,0,0,0])await j.choose(tutorial,i);
 assert.equal((await j.current(tutorial)).stepId,'items');assert.equal(await j.count('dUSD'),100);assert.equal(await j.count('dCarbon'),10);
 const good=await j.store.checkpoint(),command=await j.command('quest.choose',{questId:tutorial,stepId:'items',optionIndex:0},{requestId:'duplicate-after-corrupt-claim'});
 const unchanged=createMemoryQuestStore(good),valid=createStandaloneQuestHost({session,store:unchanged,now:j.clock});
 assert.equal((await valid.dispatch(command)).receipt.reason,'already-claimed');
 const phantom=JSON.stringify([tutorial,'processes',0]);
 for(const edit of [
   record=>{record.claims=[];},
   record=>{record.claims.push(phantom);},
   record=>{record.claims=[phantom];},
   record=>{const copy=structuredClone(record.receipts.at(-1));copy.intent.requestId=copy.receipt.requestId='duplicate-grant-history';copy.intent.expectedRevision=record.revision;copy.receipt.revision=++record.revision;record.receipts.push(copy);}
 ]){
   const broken=structuredClone(good);edit(broken.get(session));const store=createMemoryQuestStore(broken),host=createStandaloneQuestHost({session,store,now:j.clock});
   await assert.rejects(host.snapshot(),/corrupt/);await assert.rejects(host.dispatch({...command,expectedRevision:broken.get(session).revision}),/corrupt/);
   assert.deepEqual(await store.checkpoint(),broken);
 }
});

test('present nullish memory records cannot be mistaken for fresh absent sessions',async()=>{
 const command={contract,session,requestId:'no-null-reset',expectedRevision:0,type:'quest.start',questId:tutorial};
 for(const value of [null,undefined]){
   const seed=new Map([[session,value]]),store=createMemoryQuestStore(seed),host=createStandaloneQuestHost({session,store,now:()=>0});
   await assert.rejects(host.snapshot(),/corrupt/);await assert.rejects(host.dispatch(command),/corrupt/);
   assert.deepEqual(await store.checkpoint(),seed);
 }
 const store=createMemoryQuestStore(),host=createStandaloneQuestHost({session,store,now:()=>0});
 assert.equal((await host.snapshot()).revision,0);assert.equal((await host.dispatch(command)).receipt.accepted,true);
});

test('accepted quest history reconciles current step, prerequisite starts and one-time finish receipts',async()=>{
 const j=journey();await completeTutorial(j,true);assert.equal(await j.count('dChat'),1);
 const complete=await j.store.checkpoint(),command=await j.command('quest.choose',{questId:tutorial,stepId:'shortcircuit',optionIndex:0},{requestId:'repeat-corrupt-finish'});
 const corruptions=[
  record=>{record.quests[tutorial].finished=false;},
  record=>{record.quests[tutorial].stepId='hangofthis';},
  record=>{record.quests[solar]={stepId:catalog.quests.find(q=>q.id===solar).start,finished:false};},
  record=>{const copy=structuredClone(record.receipts.at(-1));copy.intent.requestId=copy.receipt.requestId='duplicate-finish-history';copy.intent.expectedRevision=record.revision;copy.receipt.revision=++record.revision;record.receipts.push(copy);},
  record=>{const copy=structuredClone(record.receipts[0]);copy.intent.requestId=copy.receipt.requestId='duplicate-start-history';copy.intent.expectedRevision=record.revision;copy.receipt.revision=++record.revision;record.receipts.push(copy);}
 ];
 for(const edit of corruptions){
  const broken=structuredClone(complete);edit(broken.get(session));const store=createMemoryQuestStore(broken),host=createStandaloneQuestHost({session,store,now:j.clock});
  await assert.rejects(host.snapshot(),/corrupt/);await assert.rejects(host.dispatch({...command,expectedRevision:broken.get(session).revision}),/corrupt/);assert.deepEqual(await store.checkpoint(),broken);
 }
 await j.start(solar);const wrongOrder=await j.store.checkpoint(),record=wrongOrder.get(session),solarStart=record.receipts.pop();record.receipts.splice(1,0,solarStart);
 record.receipts.forEach((entry,index)=>{entry.intent.expectedRevision=index;entry.receipt.revision=index+1;});
 const store=createMemoryQuestStore(wrongOrder),host=createStandaloneQuestHost({session,store,now:j.clock});await assert.rejects(host.snapshot(),/corrupt/);await assert.deepEqual(await store.checkpoint(),wrongOrder);
 const valid=createStandaloneQuestHost({session,store:createMemoryQuestStore(await j.store.checkpoint()),now:j.clock});assert.equal((await valid.snapshot()).quests.find(q=>q.id===solar).status,'active');
});

test('receipt materialization rejects missing or revived runs, forged inventory and tangible identities without rewrite',async()=>{
 const j=journey();await tutorialToOutlet(j);
 assert.equal((await j.send('quest.choose',{questId:tutorial,stepId:'processes',optionIndex:1})).receipt.reason,'explicit-process-intent-required');
 const process=await j.process(tutorial,1),active=await j.store.checkpoint(),run=structuredClone(active.get(session).runs[process.ref.processId]);
 const check=async(checkpoint,edits)=>{
  for(const edit of edits){
   const broken=structuredClone(checkpoint);edit(broken.get(session));const store=createMemoryQuestStore(broken),host=createStandaloneQuestHost({session,store,now:j.clock});
   const command={contract,session,requestId:'no-replayed-corruption',expectedRevision:broken.get(session).revision,type:'process.collect',...process.ref};
   await assert.rejects(host.snapshot(),/corrupt/);await assert.rejects(host.dispatch(command),/corrupt/);assert.deepEqual(await store.checkpoint(),broken);
  }
 };
 await check(active,[
   record=>{delete record.runs[process.ref.processId];},
   record=>{record.runSerial++;},
   record=>{record.runs[process.ref.processId].segmentStartedAt=null;},
   record=>{record.inventory[ids.dWatt]=3000e6;},
   record=>{record.instanceSerial++;record.instances[0].id=session+'-item-'+record.instanceSerial;}
 ]);
 await process.collect();assert.equal(await j.count('dWatt'),1000);const collected=await j.store.checkpoint();
 await check(collected,[
  record=>{record.runs[process.ref.processId]=structuredClone(run);},
  record=>{record.inventory[ids.dWatt]+=3000e6;},
  record=>{record.inventory[ids.dUSD]+=100e6;},
  record=>{const copy=structuredClone(record.receipts.at(-1));copy.intent.requestId=copy.receipt.requestId='duplicate-collect-history';copy.intent.expectedRevision=record.revision;copy.receipt.revision=++record.revision;record.receipts.push(copy);}
 ]);
 const stale=await j.send('process.collect',process.ref,{expectedRevision:0,requestId:'retained-stale'});assert.equal(stale.receipt.reason,'stale-revision');const valid=await j.store.checkpoint();
 await check(valid,[record=>{record.receipts.at(-1).receipt.revision=0;}]);
 const restored=createStandaloneQuestHost({session,store:createMemoryQuestStore(valid),now:j.clock});assert.deepEqual((await restored.dispatch({contract,session,requestId:'retained-stale',expectedRevision:0,type:'process.collect',...process.ref})).receipt,stale.receipt);assert.equal((await restored.snapshot()).inventory.find(i=>i.name==='dWatt').count,1000);
});
