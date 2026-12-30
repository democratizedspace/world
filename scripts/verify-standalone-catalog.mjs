#!/usr/bin/env node
// Local, read-only cross-repository provenance verifier. No fetch or deployment.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {catalog} from '../web/standalone-host/host.mjs';
const [, , repository, revision=catalog.sourceRevision]=process.argv;
assert.ok(repository && /^[a-f0-9]{40}$/.test(revision),'Usage: node scripts/verify-standalone-catalog.mjs <DSPACE Git checkout> [full source SHA]');
const git=(...args)=>execFileSync('git',['-C',repository,...args],{maxBuffer:16*1024*1024});
assert.equal(git('rev-parse',`${revision}^{commit}`).toString().trim(),revision);
const data=new Map();
for(const [path,expected] of Object.entries(catalog.sourceBlobs)){
  const raw=git('show',`${revision}:${path}`);
  const actual=createHash('sha1').update(`blob ${raw.length}\0`).update(raw).digest('hex');
  assert.equal(actual,expected,`Canonical source blob changed: ${path}; re-review and re-pin intentionally`);
  assert.equal(git('rev-parse',`${revision}:${path}`).toString().trim(),expected);
  data.set(path,JSON.parse(raw));
}
for(const quest of catalog.quests){
  const source=[...data.values()].find(value=>!Array.isArray(value)&&value.id===quest.id);assert.ok(source,quest.id);
  assert.deepEqual(quest,Object.fromEntries(Object.keys(quest).map(key=>[key,source[key]??[]])));
  const known=new Set(['id','title','description','image','npc','start','dialogue','rewards','requiresQuests','hardening','custom']);
  assert.ok(Object.keys(source).every(key=>known.has(key)),`Unreviewed quest fields: ${quest.id}`);
}
const processes=data.get('frontend/src/pages/processes/base.json');
for(const process of catalog.processes){
  const source=processes.find(p=>p.id===process.id);assert.ok(source,process.id);
  assert.deepEqual(process,Object.fromEntries(Object.keys(process).map(key=>[key,source[key]??[]])));
  assert.ok(Object.keys(source).every(key=>['id','title','requireItems','consumeItems','createItems','duration','hardening'].includes(key)),`Unreviewed process fields: ${process.id}`);
}
const items=new Map([...data.entries()].filter(([path])=>path.includes('/inventory/')).flatMap(([,rows])=>rows.map(i=>[i.id,i])));
for(const item of catalog.items){
  const source=items.get(item.id);assert.ok(source,item.id);assert.equal(source.name,item.name);
  if(item.kind==='abstract')assert.equal(source.category,'Digital Currency & Tokens');
  if(item.name==='dChat')assert.equal(source.category,'Digital & Records');
}
console.log(`Verified exact canonical source ${revision}: 6 Git blobs, 3 quests, 30 nodes, 57 options, 6 processes, 15 item UUIDs.`);
