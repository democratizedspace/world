import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { inflateSync } from 'node:zlib';
import { isScreenshotPath } from './proof-browser.mjs';

import { parseVersion } from '../web/semver.mjs';
export { parseVersion };
const compare = (a,b) => a>b?1:a<b?-1:0;
export function compareVersions(a,b) {
  const x=parseVersion(a),y=parseVersion(b);
  for(let i=0;i<3;i++){const c=compare(x.core[i],y.core[i]);if(c)return c;}
  if(!x.pre.length||!y.pre.length)return compare(!x.pre.length,!y.pre.length);
  for(let i=0;i<Math.min(x.pre.length,y.pre.length);i++){
    const l=x.pre[i],r=y.pre[i],ln=/^\d+$/.test(l),rn=/^\d+$/.test(r);
    const c=ln&&rn?compare(BigInt(l),BigInt(r)):ln!==rn?(ln?-1:1):compare(l,r);
    if(c)return c;
  }
  return compare(x.pre.length,y.pre.length);
}
export function versionIdentity(pkg,lock) {
  parseVersion(pkg?.version);
  if(!pkg.name||pkg.name!==lock?.name||pkg.name!==lock?.packages?.['']?.name||
     pkg.version!==lock?.version||pkg.version!==lock?.packages?.['']?.version)
    throw new Error('package.json and package-lock.json root names/versions must match');
  return {name:pkg.name,version:pkg.version};
}
const maintenanceRoots = ['docs/','tests/','.github/workflows/','.github/ISSUE_TEMPLATE/'];
const maintenanceFiles = new Set(['README.md','AGENTS.md','LICENSE','.github/PULL_REQUEST_TEMPLATE.md','playwright.config.mjs',
  'scripts/validate-design.mjs','scripts/validate-release.mjs','scripts/check-version.mjs']);
export const needsVersionIncrease = paths => paths.some(path=>!maintenanceFiles.has(path)&&!maintenanceRoots.some(prefix=>path.startsWith(prefix)));

const plain = x=>x&&typeof x==='object'&&!Array.isArray(x);
const assert = (condition,message)=>{if(!condition)throw new Error(message);};
const fields = (value,keys)=>plain(value)&&Object.keys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k));
const text = value=>typeof value==='string'&&value.trim()===value&&value.length>0;
const iso = value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(value)&&
  Number.isFinite(Date.parse(value))&&new Date(value).toISOString().replace('.000Z','Z')===value;
const sha = x=>typeof x==='string'&&/^[0-9a-f]{40}$/.test(x);
const sha256 = b=>createHash('sha256').update(b).digest('hex');
const entryFields=['id','version','state','kind','visibility','title','changes','screenshots','noScreenshotReason','mergedAt','pullRequest','mergeCommit'];
const screenshotFields=['path','caption','sha256'];
const history = [
  {id:'pr-1',version:'0.0.0',mergedAt:'2026-12-25T09:43:16Z',pullRequest:1,mergeCommit:'d2da71b33a4e814e1f6ade435fc6e4916d2bc2f7'},
  {id:'pr-2',version:'0.0.0',mergedAt:'2026-12-25T10:23:45Z',pullRequest:2,mergeCommit:'183ed977bd314320e0e35f14ca0e99c94c4930e0'},
];

// Browser proof captures are PNG (RGB/RGBA, 8 bit, non-interlaced).
// Validate the actual chunk integrity and bounded decoded scanline structure;
// rejecting other formats avoids pretending a magic-number check is a decoder.
function crc32(bytes) {
  let crc=0xffffffff;
  for(const b of bytes){crc^=b;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
  return (crc^0xffffffff)>>>0;
}
export function validScreenshot(path,bytes) {
  if(!isScreenshotPath(path)||!Buffer.isBuffer(bytes)||bytes.length>25*1024*1024||
    !bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))return false;
  let pos=8,width,height,channels,ended=false,seenData=false,closedData=false,seenPalette=false;
  const data=[];
  while(pos+12<=bytes.length){
    const size=bytes.readUInt32BE(pos),type=bytes.toString('latin1',pos+4,pos+8),end=pos+12+size;
    if(end>bytes.length||!/^[A-Za-z]{2}[A-Z][A-Za-z]$/.test(type)||crc32(bytes.subarray(pos+4,end-4))!==bytes.readUInt32BE(end-4))return false;
    const chunk=bytes.subarray(pos+8,end-4);
    if(pos===8&&type!=='IHDR')return false;
    if(type==='IHDR'){
      if(pos!==8||size!==13)return false;
      width=chunk.readUInt32BE(0);height=chunk.readUInt32BE(4);channels=chunk[9]===2?3:chunk[9]===6?4:0;
      if(!width||!height||width>8192||height>8192||!channels||chunk[8]!==8||chunk[10]||chunk[11]||chunk[12])return false;
    }else if(type==='PLTE'){
      if(seenPalette||seenData||size<3||size>768||size%3!==0)return false;
      seenPalette=true;
    }else if(type==='IDAT'){
      if(closedData)return false;
      seenData=true;data.push(chunk);
    }else if(type==='IEND'){
      if(size!==0||!seenData||end!==bytes.length)return false;
      ended=true;break;
    }else{
      if(type[0]===type[0].toUpperCase())return false;
      if(seenData)closedData=true;
    }
    pos=end;
  }
  if(!ended)return false;
  const stride=width*channels+1,expected=stride*height;
  if(expected>64*1024*1024)return false;
  try{
    const compressed=Buffer.concat(data);
    const {buffer:raw,engine}=inflateSync(compressed,{maxOutputLength:expected,info:true});
    if(raw.length!==expected||engine.bytesWritten!==compressed.length)return false;
    for(let offset=0;offset<raw.length;offset+=stride)if(raw[offset]>4)return false;
    return true;
  }catch{return false;}
}
export function validateChangelog(document,version,readImage) {
  assert(fields(document,['schemaVersion','entries'])&&document.schemaVersion===1&&Array.isArray(document.entries)&&document.entries.length>=3,'Invalid changelog document');
  const seen=new Set(),receipts=new Set();let lastTime=-Infinity;let previous=null;
  document.entries.forEach((entry,index)=>{
    assert(fields(entry,entryFields),'Invalid entry fields');
    assert(text(entry.id)&&/^[a-z0-9]+(?:[.-][a-z0-9]+)*$/.test(entry.id)&&!seen.has(entry.id),'Duplicate or invalid entry ID');
    seen.add(entry.id); parseVersion(entry.version);
    assert(['merged','unreleased'].includes(entry.state)&&['design','feature','fix','internal','breaking'].includes(entry.kind)&&['visible','internal'].includes(entry.visibility),'Invalid entry state/kind/visibility');
    assert(text(entry.title)&&Array.isArray(entry.changes)&&entry.changes.length>0&&entry.changes.every(text),'Missing changelog title/changes');
    if(index<history.length){
      for(const [k,v] of Object.entries(history[index]))assert(entry[k]===v,'Legacy 0.0.0 milestone identity changed');
      assert(entry.state==='merged'&&entry.visibility===(index===0?'internal':'visible'),'Legacy milestone classification changed');
      if(index===1)assert(entry.screenshots?.length===1&&entry.screenshots[0].path==='docs/images/pipeline-proof.png'&&entry.screenshots[0].sha256==='6c6af9c640b3360fce38b02e148c672442d27278c3191badc446df0704d9e6cc','Legacy fixture screenshot provenance changed');
    }
    if(previous){
      const c=compareVersions(entry.version,previous.version);
      assert(c>=0,'Changelog versions must be monotonic');
      if(index>=history.length&&entry.visibility==='visible')assert(c>0,'Visible milestones must increase SemVer');
    }
    if(entry.state==='merged'){
      assert(iso(entry.mergedAt)&&Date.parse(entry.mergedAt)>=lastTime&&Number.isSafeInteger(entry.pullRequest)&&entry.pullRequest>0&&!receipts.has(entry.pullRequest)&&sha(entry.mergeCommit)&&!/^0+$/.test(entry.mergeCommit)&&Date.parse(entry.mergedAt)<=Date.now(),'Invalid or nonmonotonic merge receipt');
      receipts.add(entry.pullRequest);lastTime=Date.parse(entry.mergedAt);
    } else {
      assert(index===document.entries.length-1&&entry.mergedAt===null&&entry.pullRequest===null&&entry.mergeCommit===null,'Only the final unreleased entry may omit a merge receipt');
    }
    assert(Array.isArray(entry.screenshots),'Invalid screenshot list');
    if(entry.visibility==='visible'){
      assert(entry.screenshots.length>0&&entry.noScreenshotReason===null,'Visible milestone requires screenshot reference and caption');
    }else{
      assert(entry.screenshots.length===0&&text(entry.noScreenshotReason),'Internal milestone needs explicit no-screenshot reason');
    }
    const images=new Set();
    for(const image of entry.screenshots){
      assert(fields(image,screenshotFields)&&text(image.caption)&&isScreenshotPath(image.path)&&!images.has(image.path)&&/^[a-f0-9]{64}$/.test(image.sha256),'Invalid screenshot reference');
      images.add(image.path);
      const bytes=readImage(image.path);
      assert(validScreenshot(image.path,bytes)&&sha256(bytes)===image.sha256,'Screenshot missing, invalid or digest mismatch: '+image.path);
    }
    previous=entry;
  });
  assert(previous.version===version,'Latest changelog version must equal package version');
  return document;
}
const sameEntry=isDeepStrictEqual;
function assertHistoryRetained(base,head) {
  let finalization=null;
  const retained=base?.entries.length||history.length;
  const additions=head.entries.slice(retained);
  assert(additions.length<=1&&additions.every(x=>x.state==='unreleased'),'Only one new unreleased changelog entry may be appended');
  if(!base)return;
  assert(head.entries.length>=base.entries.length,'Changelog history removed');
  for(let i=0;i<base.entries.length;i++){
    const before=base.entries[i],after=head.entries[i];
    if(sameEntry(before,after))continue;
    assert(before.state==='unreleased'&&after.state==='merged'&&i===base.entries.length-1,'Existing merged changelog history cannot be rewritten');
    const preserved=({...after,state:'unreleased',mergedAt:null,pullRequest:null,mergeCommit:null});
    assert(sameEntry(before,preserved),'Finalization may change only the merge receipt');
    finalization={entry:after,before};
  }
  return finalization;
}
// Validate the entire structural delta before any external provenance lookup.
// The returned transition is only a plan, not a successful release check.
export function planReleasePolicy({baseIdentity,headIdentity,baseChangelog,headChangelog,paths}) {
  const order=compareVersions(headIdentity.version,baseIdentity.version);
  assert(order>=0,'World version must not regress relative to target base; refresh branch');
  assert(baseIdentity.name===headIdentity.name,'Package name changed unexpectedly');
  if(!baseChangelog)assert(baseIdentity.version==='0.0.0','Missing base changelog outside initial migration');
  const finalization=assertHistoryRetained(baseChangelog,headChangelog);
  if(needsVersionIncrease(paths)) {
    assert(order>0,'Runtime/asset/package changes require a strictly increased World SemVer');
  }
  if(order>0){
    assert(headChangelog.entries.length>(baseChangelog?.entries.length||0)&&headChangelog.entries.at(-1).version===headIdentity.version&&headChangelog.entries.at(-1).state==='unreleased','New World version needs a new unreleased changelog entry');
    const entry=headChangelog.entries.at(-1);
    const a=parseVersion(baseIdentity.version),b=parseVersion(headIdentity.version);
    const [major,minor,patch]=a.core;
    const bootstrap=!baseChangelog&&baseIdentity.version==='0.0.0'&&entry.kind==='internal';
    const expected=entry.kind==='feature'||bootstrap?[major,minor+1n,0n]:entry.kind==='breaking'?[major+1n,0n,0n]:[major,minor,patch+1n];
    assert(!b.pre.length&&headIdentity.version===expected.join('.'),'Version increment must match changelog kind: feature +minor, fix/internal +patch, explicitly reviewed breaking +major');
  }else{
    assert(headIdentity.version===baseIdentity.version,'Build metadata alone is not a version increase');
    assert(baseChangelog&&headChangelog.entries.length===baseChangelog.entries.length,'Unchanged version cannot append new milestone');
  }
  return finalization||null;
}
export function assertReleasePolicy(policy) {
  const finalization=planReleasePolicy(policy);
  if(finalization){
    const {entry,before}=finalization;
    assert(policy.verifyReceipt&&policy.verifyReceipt(entry,before),'Unverified merged PR receipt: '+entry.pullRequest);
  }
}
