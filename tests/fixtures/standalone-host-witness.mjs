// Traverse actual accepted host states, never fabricated starting inventory.
// Only the search signature caps quantities at every canonical gate; the host
// records and receipts passed between branches retain their exact values.
export async function witnessCanonicalOptions({catalog,contract,createHost,createStore,session}) {
 const ensure=(value,message)=>{if(!value)throw Error(message)};
 const caps=new Map();const take=items=>{for(const {id,count} of items??[])caps.set(id,Math.max(caps.get(id)??0,Math.round(count*1e6)));};
 for(const q of catalog.quests)for(const n of q.dialogue)for(const o of n.options)take(o.requiresItems);
 for(const p of catalog.processes){take(p.requireItems);take(p.consumeItems);}
 const key=(q,step,index)=>JSON.stringify([q,step,index]);
 const expected=new Set(catalog.quests.flatMap(q=>q.dialogue.flatMap(n=>n.options.map((_,index)=>key(q.id,n.id,index))))),covered=new Set();
 const signature=record=>record?JSON.stringify([Object.entries(record.quests).sort(),record.claims.slice().sort(),Object.entries(record.inventory).filter(([id])=>caps.has(id)).map(([id,count])=>[id,Math.min(count,caps.get(id))]).sort()]):'fresh';
 const queue=[{record:null,clock:0}],seen=new Set(['fresh']);let serial=0,expanded=0;
 while(queue.length&&covered.size<expected.size){
  const current=queue.shift();expanded++;ensure(expanded<1500,'bounded canonical witness exploration');
  const baseStore=await createStore(current.record),baseHost=createHost({session,store:baseStore,now:()=>current.clock}),snapshot=await baseHost.snapshot();
  for(const quest of snapshot.quests){
   const options=quest.status==='available'?[{type:'quest.start'}]:quest.status==='active'?quest.dialogue.options.filter(o=>o.type==='process'?o.canStart:o.enabled):[];
   for(const o of options){
    const store=await createStore(current.record);let clock=current.clock;const host=createHost({session,store,now:()=>clock});
    const send=async(type,fields)=>host.dispatch({contract,session,requestId:`witness-${++serial}`,expectedRevision:(await host.snapshot()).revision,type,...fields});
    let receipt;
    if(o.type==='quest.start')receipt=await send('quest.start',{questId:quest.id});
    else{
     const fields={questId:quest.id,stepId:quest.stepId,optionIndex:o.index};
     receipt=await send(o.type==='process'?'process.start':'quest.choose',o.type==='process'?{...fields,processId:o.processId}:fields);
     ensure(receipt.receipt.accepted,JSON.stringify([quest.id,quest.stepId,o.index,receipt.receipt.reason]));
     if(o.type==='process'){const run=receipt.snapshot.processes.find(r=>r.processId===o.processId);clock+=run.durationMs;receipt=await send('process.collect',{processId:o.processId,runId:run.id});ensure(receipt.receipt.accepted,'canonical collection rejected');}
     covered.add(key(quest.id,quest.stepId,o.index));
    }
    ensure(receipt.receipt.accepted,'canonical transition rejected');const record=await store.read(session),sig=signature(record);
    if(!seen.has(sig)){seen.add(sig);queue.push({record,clock});}
   }
  }
 }
 const missing=[...expected].filter(k=>!covered.has(k));ensure(missing.length===0,`Missing canonical witnesses: ${missing.join(',')}`);
 return {expected:expected.size,covered:covered.size,expanded,acceptedActions:serial};
}
