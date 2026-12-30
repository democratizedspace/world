import rawCatalog from './catalog.json' with { type: 'json' };

// This host is a bounded synthetic standalone authority, NOT a DSPACE save or
// production adapter. Its renderer receives projections and submits intents only.
export const contract = 'world-standalone-quest-v1';
const freeze = value => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const entry of Object.values(value)) freeze(entry);
    Object.freeze(value);
  }
  return value;
};
export const catalog = freeze(rawCatalog);
const Q = new Map(catalog.quests.map(q => [q.id, q]));
const P = new Map(catalog.processes.map(p => [p.id, p]));
const I = new Map(catalog.items.map(i => [i.id, i]));
const UNIT = 1e6;
const RECEIPT_LIMIT = 4096; // Never evict replay protection or silently reset a session.
const keyPattern = /^[-_a-zA-Z0-9]{1,128}$/;
const sessionPattern = /^[-_a-zA-Z0-9]{1,64}$/;
const clone = value => structuredClone(value);
const integer = n => Number.isSafeInteger(n) && n >= 0;
const object = x => x && typeof x === 'object' && !Array.isArray(x);
const unique = values => new Set(values).size === values.length;
const own = (obj, key) => Object.hasOwn(obj, key) ? obj[key] : undefined;
const fieldsEqual = (value, keys) => object(value) && Object.keys(value).length === keys.length && keys.every(k => Object.hasOwn(value, k));
function amount(n) {
  const value = Math.round(n * UNIT);
  if (!Number.isSafeInteger(value) || value <= 0 || Math.abs(value / UNIT - n) > 1e-9) throw Error('Invalid canonical quantity');
  return value;
}
function durationMs(text) {
  const match = /^([1-9]\d*)([smh])$/.exec(text);
  if (!match) throw Error('Invalid canonical duration');
  return Number(match[1]) * { s:1000, m:60000, h:3600000 }[match[2]];
}
const has = (inventory, list = []) => list.every(i => (own(inventory,i.id) ?? 0) >= amount(i.count));
const claimKey = (q, step, option) => JSON.stringify([q,step,option]);
const nodeFor = (quest, step) => Q.get(quest)?.dialogue.find(n => n.id === step);
const optionFor = (quest, step, index) => nodeFor(quest,step)?.options[index];
const claimKeys = new Set(catalog.quests.flatMap(q => q.dialogue.flatMap(n => n.options.flatMap((o,index) => o.type === 'grantsItems' ? [claimKey(q.id,n.id,index)] : []))));
const schema = {
  'quest.start':['questId'],
  'quest.choose':['questId','stepId','optionIndex'],
  'process.start':['questId','stepId','optionIndex','processId'],
  'process.collect':['processId','runId'],
  'process.cancel':['processId','runId'],
  'process.pause':['processId','runId'],
  'process.resume':['processId','runId']
};
const common = ['contract','session','requestId','expectedRevision','type'];
function normalizeIntent(value) {
  if (!object(value) || typeof value.type!=='string' || !Object.hasOwn(schema,value.type)) return null;
  const keys = [...common,...schema[value.type]];
  if (!fieldsEqual(value,keys) || value.contract !== contract || typeof value.session !== 'string' || !sessionPattern.test(value.session) || typeof value.requestId !== 'string' || !keyPattern.test(value.requestId) || !integer(value.expectedRevision)) return null;
  for (const key of schema[value.type]) {
    if (key === 'optionIndex' ? !integer(value[key]) : typeof value[key] !== 'string' || !value[key] || value[key].length > 160) return null;
  }
  return Object.fromEntries(keys.map(k => [k,value[k]]));
}
function fresh(session, clock) {
  return { contract, sourceRevision:catalog.sourceRevision, session, revision:0, clockFloor:clock, instanceSerial:0, runSerial:0,
    inventory:{}, quests:{}, claims:[], instances:[], runs:{}, receipts:[] };
}
function readClock(now) { const clock = now(); if (!integer(clock)) throw Error('Invalid host clock'); return clock; }
function idSerial(id, prefix, upper) {
  return typeof id === 'string' && id.startsWith(prefix) && /^[1-9]\d*$/.test(id.slice(prefix.length)) && Number.isSafeInteger(Number(id.slice(prefix.length))) && Number(id.slice(prefix.length)) <= upper;
}
function verifyRecord(record, session) {
  const invalid = () => { throw Error('Incompatible or corrupt standalone host record; no reset performed'); };
  if (!fieldsEqual(record,['contract','sourceRevision','session','revision','clockFloor','instanceSerial','runSerial','inventory','quests','claims','instances','runs','receipts']) || record.contract !== contract || record.sourceRevision !== catalog.sourceRevision || record.session !== session ||
      ![record.revision,record.clockFloor,record.instanceSerial,record.runSerial].every(integer) || !object(record.inventory) || !object(record.quests) || !object(record.runs) || !Array.isArray(record.claims) || !Array.isArray(record.instances) || !Array.isArray(record.receipts) || record.receipts.length>RECEIPT_LIMIT) invalid();
  for (const [id,count] of Object.entries(record.inventory)) if (!I.has(id) || !Number.isSafeInteger(count) || count <= 0 || I.get(id).kind === 'tangible' && count % UNIT !== 0) invalid();
  for (const [id,q] of Object.entries(record.quests)) if (!Q.has(id) || !fieldsEqual(q,['stepId','finished']) || !nodeFor(id,q.stepId) || typeof q.finished !== 'boolean' || q.finished && !nodeFor(id,q.stepId).options.some(o=>o.type==='finish') || !Q.get(id).requiresQuests.every(req => own(record.quests,req)?.finished === true)) invalid();
  if (!unique(record.claims) || record.claims.some(key => !claimKeys.has(key)||!own(record.quests,JSON.parse(key)[0]))) invalid();
  const seen = new Set();
  const validateInstances = (instances) => {
    const counts = new Map();
    for (const instance of instances) {
      if (!fieldsEqual(instance,['id','itemId','placement']) || I.get(instance.itemId)?.kind !== 'tangible' || instance.placement !== 'pending' || !idSerial(instance.id,`${session}-item-`,record.instanceSerial) || seen.has(instance.id)) invalid();
      seen.add(instance.id);
      counts.set(instance.itemId,(counts.get(instance.itemId)??0)+1);
    }
    return counts;
  };
  const owned = validateInstances(record.instances);
  for (const item of catalog.items.filter(i=>i.kind==='tangible')) if ((owned.get(item.id)??0)*UNIT !== (own(record.inventory,item.id)??0)) invalid();
  const runIds = new Set();
  for (const [processId,run] of Object.entries(record.runs)) {
    const p=P.get(processId);
    if (!p || !fieldsEqual(run,['id','origin','startedAt','segmentStartedAt','elapsedMs','reserved']) || !idSerial(run.id,`${session}-run-`,record.runSerial) || runIds.has(run.id) || !fieldsEqual(run.origin,['questId','stepId','optionIndex']) || optionFor(run.origin.questId,run.origin.stepId,run.origin.optionIndex)?.process !== processId || !own(record.quests,run.origin.questId) || !integer(run.startedAt) || run.startedAt>record.clockFloor || !(run.segmentStartedAt===null || integer(run.segmentStartedAt)&&run.segmentStartedAt>=run.startedAt&&run.segmentStartedAt<=record.clockFloor) || !integer(run.elapsedMs) || run.elapsedMs>=durationMs(p.duration) || !Array.isArray(run.reserved)) invalid();
    runIds.add(run.id);
    const reserved=validateInstances(run.reserved);
    for (const item of catalog.items.filter(i=>i.kind==='tangible')) if ((reserved.get(item.id)??0) !== p.consumeItems.filter(i=>i.id===item.id).reduce((n,i)=>n+i.count,0)) invalid();
  }
  const requests=new Set(), grantedClaims=new Set(); let acceptedRevision=0;
  for (const entry of record.receipts) {
    if (!fieldsEqual(entry,['intent','receipt'])) invalid();
    const intent=normalizeIntent(entry.intent), receipt=entry.receipt;
    if (!intent || intent.session!==session || requests.has(intent.requestId) || !fieldsEqual(receipt,['contract','session','requestId','accepted','reason','revision','effects']) || receipt.contract!==contract || receipt.session!==session || receipt.requestId!==intent.requestId || typeof receipt.accepted!=='boolean' || typeof receipt.reason!=='string' || !integer(receipt.revision) || receipt.revision>record.revision || !object(receipt.effects)) invalid();
    requests.add(intent.requestId);
    if (receipt.accepted) {
      if(receipt.reason!=='accepted' || receipt.revision!==++acceptedRevision || intent.expectedRevision!==receipt.revision-1) invalid();
      const q=Q.get(intent.questId), option=optionFor(intent.questId,intent.stepId,intent.optionIndex), p=P.get(intent.processId);
      const tangibleCount=items=>items.filter(i=>I.get(i.id).kind==='tangible').reduce((n,i)=>n+i.count,0);
      let expected;
      if(intent.type==='quest.start')expected=q?{questId:q.id}:null;
      else if(intent.type==='quest.choose')expected=option?.type==='goto'?{questId:q.id,stepId:option.goto}:option?.type==='grantsItems'?{questId:q.id,createdInstanceIds:tangibleCount(option.grantsItems)}:option?.type==='finish'?{questId:q.id,createdInstanceIds:tangibleCount(q.rewards)}:null;
      else if(intent.type==='process.start')expected=p&&option?.type==='process'&&option.process===p.id?{runId:receipt.effects.runId,reservedInstanceIds:tangibleCount(p.consumeItems)}:null;
      else if(intent.type==='process.collect')expected=p?{runId:intent.runId,consumedInstanceIds:tangibleCount(p.consumeItems),createdInstanceIds:tangibleCount(p.createItems)}:null;
      else if(intent.type==='process.cancel')expected=p?{runId:intent.runId,restoredInstanceIds:tangibleCount(p.consumeItems)}:null;
      else expected=p?{runId:intent.runId}:null;
      if(!expected||!fieldsEqual(receipt.effects,Object.keys(expected))||Object.entries(expected).some(([key,value])=>typeof value==='number'?receipt.effects[key]?.length!==value:receipt.effects[key]!==value)) invalid();
      if(intent.type==='quest.choose'&&option?.type==='grantsItems') {
        const key=claimKey(intent.questId,intent.stepId,intent.optionIndex);if(grantedClaims.has(key))invalid();grantedClaims.add(key);
      }
      const instanceEffects=['createdInstanceIds','reservedInstanceIds','restoredInstanceIds','consumedInstanceIds'];
      for(const [key,value] of Object.entries(receipt.effects)) {
        if(instanceEffects.includes(key)) {if(!Array.isArray(value)||!unique(value)||value.some(id=>!idSerial(id,`${session}-item-`,record.instanceSerial))) invalid();}
        else if(key==='questId') {if(!Q.has(value)||value!==intent.questId) invalid();}
        else if(key==='stepId') {if(!nodeFor(intent.questId,value)) invalid();}
        else if(key==='runId') {if(!idSerial(value,`${session}-run-`,record.runSerial)) invalid();}
        else invalid();
      }
    }
    else if (receipt.reason==='accepted' || Object.keys(receipt.effects).length) invalid();
  }
  if (acceptedRevision!==record.revision || grantedClaims.size!==record.claims.length || record.claims.some(key=>!grantedClaims.has(key))) invalid();
  return record;
}
function questStatus(record,q) {
  const progress=own(record.quests,q.id);
  return progress?.finished?'completed':progress?'active':q.requiresQuests.every(id=>own(record.quests,id)?.finished===true)?'available':'locked';
}
function timing(run,p,clock) {
  const duration=durationMs(p.duration), elapsed=Math.min(duration,run.elapsedMs+(run.segmentStartedAt===null?0:Math.max(0,clock-run.segmentStartedAt)));
  return { durationMs:duration, elapsedMs:elapsed, status:elapsed>=duration?'ready':run.segmentStartedAt===null?'paused':'running' };
}
const named = (items=[]) => items.map(i=>({...i,name:I.get(i.id).name}));
function projection(record, now) {
  const clock=Math.max(now,record.clockFloor);
  const runs=Object.entries(record.runs).map(([id,run])=>({processId:id,id:run.id,origin:clone(run.origin),startedAt:run.startedAt,...timing(run,P.get(id),clock)}));
  return {contract,session:record.session,sourceRevision:catalog.sourceRevision,revision:record.revision,clock,fixture:true,
    quests:catalog.quests.map(q=>{
      const status=questStatus(record,q), stepId=status==='active'?record.quests[q.id].stepId:null;
      const node=stepId?nodeFor(q.id,stepId):null;
      return {id:q.id,title:q.title,status,requiresQuests:clone(q.requiresQuests),stepId,rewards:named(q.rewards),dialogue:node?{text:node.text,options:node.options.map((o,index)=>{
        const common={index,type:o.type,text:o.text,requiresItems:named(o.requiresItems)}, unmet=!has(record.inventory,o.requiresItems);
        if(o.type==='grantsItems') {const claimed=record.claims.includes(claimKey(q.id,stepId,index)); return {...common,grantsItems:named(o.grantsItems),enabled:!unmet&&!claimed,reason:unmet?'missing-items':claimed?'already-claimed':''};}
        if(o.type==='process') {const p=P.get(o.process),run=runs.find(r=>r.processId===p.id)??null,sufficient=has(record.inventory,p.requireItems)&&has(record.inventory,p.consumeItems);return {...common,processId:p.id,processTitle:p.title,requireItems:named(p.requireItems),consumeItems:named(p.consumeItems),createItems:named(p.createItems),durationMs:durationMs(p.duration),run:clone(run),canStart:!run&&!unmet&&sufficient,canCollect:run?.status==='ready',canCancel:['running','paused'].includes(run?.status),canPause:run?.status==='running',canResume:run?.status==='paused',reason:!run&&!sufficient?'missing-items':''};}
        return {...common,enabled:!unmet,reason:unmet?'missing-items':'',...(o.type==='goto'?{goto:o.goto}:{rewards:named(q.rewards)})};
      })}:null};
    }),inventory:catalog.items.filter(i=>own(record.inventory,i.id)>0).map(i=>({...i,count:record.inventory[i.id]/UNIT,placement:i.kind==='tangible'?'pending':null})),instances:clone(record.instances),processes:runs};
}
function changeItems(record,list,sign,restored=[]) {
  const changed=[];
  for(const {id,count} of list) {
    const next=(own(record.inventory,id)??0)+sign*amount(count);
    if(!Number.isSafeInteger(next)||next<0)throw Error('Host quantity overflow');
    if(next)record.inventory[id]=next;else delete record.inventory[id];
    if(I.get(id).kind!=='tangible')continue;
    if(sign<0){
      const picked=record.instances.filter(i=>i.itemId===id).sort((a,b)=>Number(a.id.slice(a.id.lastIndexOf('-')+1))-Number(b.id.slice(b.id.lastIndexOf('-')+1))).slice(0,count);
      if(picked.length!==count)throw Error('Physical instance/count mismatch');
      const ids=new Set(picked.map(i=>i.id));record.instances=record.instances.filter(i=>!ids.has(i.id));changed.push(...picked);
    }else{
      const prior=restored.filter(i=>i.itemId===id);
      if(restored.length && prior.length!==count)throw Error('Refund identity mismatch');
      for(let i=0;i<count;i++) {const instance=prior[i]??{id:`${record.session}-item-${++record.instanceSerial}`,itemId:id,placement:'pending'};record.instances.push(instance);changed.push(instance);}
    }
  }
  return changed;
}
function apply(record,intent,clock) {
  const effects={};
  const q=Q.get(intent.questId);
  if(intent.type==='quest.start'){
    if(!q)return 'unknown-quest';
    const status=questStatus(record,q);if(status!=='available')return status==='locked'?'locked-quest':'quest-not-available';
    record.quests[q.id]={stepId:q.start,finished:false};effects.questId=q.id;
  }else if(intent.type==='quest.choose'||intent.type==='process.start'){
    if(!q)return 'unknown-quest';if(questStatus(record,q)!=='active')return 'quest-not-active';
    if(record.quests[q.id].stepId!==intent.stepId)return 'stale-dialogue';
    const o=optionFor(q.id,intent.stepId,intent.optionIndex);if(!o)return 'unknown-option';if(!has(record.inventory,o.requiresItems))return 'missing-items';
    if(intent.type==='quest.choose'){
      effects.questId=q.id;
      if(o.type==='goto'){record.quests[q.id].stepId=o.goto;effects.stepId=o.goto;}
      else if(o.type==='grantsItems'){const key=claimKey(q.id,intent.stepId,intent.optionIndex);if(record.claims.includes(key))return 'already-claimed';effects.createdInstanceIds=changeItems(record,o.grantsItems,1).map(i=>i.id);record.claims.push(key);}
      else if(o.type==='finish'){effects.createdInstanceIds=changeItems(record,q.rewards,1).map(i=>i.id);record.quests[q.id].finished=true;}
      else return 'explicit-process-intent-required';
    }else{
      if(o.type!=='process'||o.process!==intent.processId)return 'process-option-mismatch';
      const p=P.get(o.process);if(own(record.runs,p.id))return 'process-already-started';if(!has(record.inventory,p.requireItems)||!has(record.inventory,p.consumeItems))return 'missing-items';
      const reserved=changeItems(record,p.consumeItems,-1),id=`${record.session}-run-${++record.runSerial}`;
      record.runs[p.id]={id,origin:{questId:q.id,stepId:intent.stepId,optionIndex:intent.optionIndex},startedAt:clock,segmentStartedAt:clock,elapsedMs:0,reserved};effects.runId=id;effects.reservedInstanceIds=reserved.map(i=>i.id);
    }
  }else{
    const p=P.get(intent.processId);if(!p)return 'unknown-process';const run=own(record.runs,p.id);if(!run||run.id!==intent.runId)return 'stale-run';
    const t=timing(run,p,clock);effects.runId=run.id;
    if(intent.type==='process.collect') {if(t.status!=='ready')return 'process-not-ready';delete record.runs[p.id];effects.consumedInstanceIds=run.reserved.map(i=>i.id);effects.createdInstanceIds=changeItems(record,p.createItems,1).map(i=>i.id);}
    else if(intent.type==='process.cancel'){if(t.status==='ready')return 'collect-required';delete record.runs[p.id];effects.restoredInstanceIds=changeItems(record,p.consumeItems,1,run.reserved).map(i=>i.id);}
    else if(intent.type==='process.pause'){if(t.status!=='running')return 'process-not-running';run.elapsedMs=t.elapsedMs;run.segmentStartedAt=null;}
    else if(intent.type==='process.resume'){if(t.status!=='paused')return 'process-not-paused';run.segmentStartedAt=clock;}
  }
  return effects;
}
export function createStandaloneQuestHost({session,store,now=()=>Date.now()}={}) {
  if(typeof session!=='string'||!sessionPattern.test(session)||typeof store?.read!=='function'||typeof store?.transact!=='function')throw Error('Explicit standalone host session and storage required');
  const compatible=(value,clock)=>value===null?fresh(session,clock):verifyRecord(value,session);
  const reply=(intent,accepted,reason,revision,effects={})=>({contract,session,requestId:typeof intent?.requestId==='string'&&keyPattern.test(intent.requestId)?intent.requestId:null,accepted,reason,revision,effects});
  return {
    async snapshot(){const clock=readClock(now);return projection(compatible(await store.read(session),clock),clock);},
    async dispatch(input){
      const intent=normalizeIntent(input);
      // A command aimed at a different session receives no projection.
      if(!intent||intent.session!==session)return {receipt:reply(input,false,!intent?'invalid-intent':'wrong-session',null),snapshot:null};
      return store.transact(session,current=>{
        const clock=readClock(now),record=compatible(current,clock);
        const finish=(receipt,next=undefined)=>({record:next,result:{receipt:clone(receipt),snapshot:projection(next??record,clock)}});
        const prior=record.receipts.find(e=>e.intent.requestId===intent.requestId);
        if(prior){if(JSON.stringify(prior.intent)!==JSON.stringify(intent))return finish(reply(intent,false,'request-id-conflict',record.revision));return finish(prior.receipt);}
        if(record.receipts.length>=RECEIPT_LIMIT)return finish(reply(intent,false,'receipt-capacity',record.revision));
        const next=clone(record);let result;
        if(intent.expectedRevision!==record.revision)result='stale-revision';else if(clock<record.clockFloor)result='clock-regression';else result=apply(next,intent,clock);
        const accepted=typeof result!=='string',updated=accepted?next:clone(record);
        if(accepted){updated.revision++;updated.clockFloor=clock;}
        const receipt=reply(intent,accepted,accepted?'accepted':result,updated.revision,accepted?result:{});
        updated.receipts.push({intent,receipt});verifyRecord(updated,session);return finish(receipt,updated);
      });
    }
  };
}
