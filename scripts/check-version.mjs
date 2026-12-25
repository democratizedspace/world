import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { assertReleasePolicy, planReleasePolicy, validateChangelog, versionIdentity, compareVersions } from './release-version.mjs';

// Exact event commits, not mutable branch labels or the synthetic merge checkout.
const git=(cwd,args)=>execFileSync('git',args,{cwd,maxBuffer:25*1024*1024,stdio:['ignore','pipe','pipe']});
function exactCommit(cwd,value){
  if(typeof value!=='string'||!(/^[0-9a-f]{40}$/).test(value))throw new Error('Expected a full lowercase commit SHA');
  const resolved=git(cwd,['rev-parse','--verify',value+'^{commit}']).toString().trim();
  if(value!==resolved)throw new Error('Reference does not identify the exact commit');
  return resolved;
}
function read(cwd,commit,path){return git(cwd,['show',commit+':'+path]);}
function exists(cwd,commit,path){
  return git(cwd,['ls-tree','-z',commit,'--',path]).length>0;
}
function image(cwd,commit,path){
  const line=git(cwd,['ls-tree','-z',commit,'--',path]).toString();
  if(!/^100(?:644|755) blob [0-9a-f]{40}\t/.test(line)||!line.endsWith('\t'+path+'\0'))throw new Error('Screenshot must be tracked regular file: '+path);
  return read(cwd,commit,path);
}
function load(cwd,commit,allowLegacy=false){
  const identity=versionIdentity(JSON.parse(read(cwd,commit,'package.json')),JSON.parse(read(cwd,commit,'package-lock.json')));
  const present=exists(cwd,commit,'docs/changelog.json');
  if(!present&&allowLegacy&&identity.version==='0.0.0')return {identity,changelog:null};
  const changelog=validateChangelog(JSON.parse(read(cwd,commit,'docs/changelog.json')),identity.version,path=>image(cwd,commit,path));
  return {identity,changelog};
}
// Verify the receipt from the public repository's REST API, plus the exact
// target Git history and actual release entry present in that merge commit.
// Tests inject synthetic receipts; the CLI never accepts receipt data from disk.
const repository='democratizedspace/world';
export function verifyMergedReceipt(cwd,target,entry,receipt) {
  if(!receipt||receipt.number!==entry.pullRequest||receipt.merged!==true||
     receipt.merged_at!==entry.mergedAt||receipt.merge_commit_sha!==entry.mergeCommit||
     receipt.base?.repo?.full_name!==repository||receipt.base?.ref!=='main')return false;
  try{
    const mergedSha=exactCommit(cwd,entry.mergeCommit),targetSha=exactCommit(cwd,target);
    // A release must have entered the target's first-parent history, not a
    // side branch merely reachable from a later merge.
    const firstParent=git(cwd,['rev-list','--first-parent',targetSha]).toString().trim().split('\n');
    if(!firstParent.includes(mergedSha))return false;
    const parents=git(cwd,['show','-s','--format=%P',mergedSha]).toString().trim().split(' ').filter(Boolean);
    const headSha=exactCommit(cwd,receipt.head?.sha);
    // PR heads may originate from a fork (or a subsequently deleted fork).
    // The fixed target-repository API receipt and locally available exact
    // source commit are authoritative; head repository metadata is neither
    // an authorization check nor a reason to fetch from an external repo.
    if(parents.length<1||parents.length>2)return false;
    const predecessor=parents[0];
    if(parents.length===2){
      // Normal merge: Git proves the PR head is the second parent. The
      // actual first-parent predecessor is authoritative; API base can drift.
      if(parents[1]!==headSha)return false;
    }else{
      // Squash/single-commit rebase: require source head and exact target
      // predecessor, with identical source and merged trees. This is the
      // unambiguous case with no concurrent target changes. Multi-commit
      // rebase or missing original source history is intentionally rejected.
      if(receipt.base?.sha!==predecessor)return false;
      git(cwd,['merge-base','--is-ancestor',predecessor,headSha]);
      if(!git(cwd,['rev-parse',headSha+'^{tree}']).equals(git(cwd,['rev-parse',mergedSha+'^{tree}'])))return false;
    }
    const before=load(cwd,predecessor,true);
    const merged=load(cwd,mergedSha);
    const source=load(cwd,headSha);
    const original={...entry,state:'unreleased',mergedAt:null,pullRequest:null,mergeCommit:null};
    if(before.identity.name!==merged.identity.name||source.identity.name!==merged.identity.name||
       compareVersions(before.identity.version,entry.version)>=0||
       before.changelog?.entries.some(x=>x.id===entry.id||x.version===entry.version))return false;
    return merged.identity.version===entry.version&&source.identity.version===entry.version&&
      isDeepStrictEqual(merged.changelog.entries.at(-1),original)&&
      isDeepStrictEqual(source.changelog.entries.at(-1),original);
  }catch{return false;}
}
export async function fetchMergedReceipt(number,fetcher=fetch,sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))){
  if(!Number.isSafeInteger(number)||number<1)throw new Error('Invalid PR number');
  for(let attempt=0;attempt<3;attempt++){
    let response,body;
    try{
      response=await fetcher('https://api.github.com/repos/'+repository+'/pulls/'+number,{
        headers:{Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},
        redirect:'error',signal:AbortSignal.timeout(12000),
      });
      // Fetch resolves once headers arrive; the body transport can still fail.
      if(response.ok)body=await response.text();
    }catch{
      response=undefined;
      if(attempt===2)throw new Error('Cannot verify merged PR receipt: network unavailable');
    }
    // A complete but malformed response is not a transport failure. Never
    // retry parsing or semantic receipt mismatches, or expose body contents.
    if(response?.ok){
      try{return JSON.parse(body);}
      catch{throw new Error('Cannot verify merged PR receipt: invalid JSON');}
    }
    if(response&&(attempt===2||(response.status!==429&&(response.status<500||response.status>599))))
      throw new Error('Cannot verify merged PR receipt: HTTP '+response.status);
    await sleep(1000*2**attempt);
  }
}
// Structural preparation reads and validates every image and history entry
// before contacting GitHub. Exact target-base history is immutable; only
// the single newly finalized prior release requires a provenance lookup.
function prepareVersionCheck({cwd=process.cwd(),base,head}) {
  head=exactCommit(cwd,head);
  const candidate=load(cwd,head);
  if(!base)return {result:{head,...candidate.identity,scope:'structural-only'},finalization:null};
  base=exactCommit(cwd,base);
  const original=load(cwd,base,true);
  // Use merge base for PR-introduced paths (not changes only in advanced
  // target branch), but compare version and history to exact target base.
  const mergeBase=git(cwd,['merge-base',base,head]).toString().trim();
  exactCommit(cwd,mergeBase);
  const paths=git(cwd,['diff','--name-only','--no-renames','-z',mergeBase,head,'--']).toString().split('\0').filter(Boolean);
  const policy={baseIdentity:original.identity,headIdentity:candidate.identity,baseChangelog:original.changelog,headChangelog:candidate.changelog,paths};
  const finalization=planReleasePolicy(policy);
  return {cwd,base,policy,finalization,result:{base,head,mergeBase,changedPaths:paths.length,...candidate.identity}};
}
function qualifyPrepared(prepared,receiptLookup){
  if(prepared.policy){
    assertReleasePolicy({...prepared.policy,verifyReceipt:entry=>
      verifyMergedReceipt(prepared.cwd,prepared.base,entry,receiptLookup(entry.pullRequest))});
  }
  return prepared.result;
}
export function checkVersion({receiptLookup=()=>undefined,...options}) {
  return qualifyPrepared(prepareVersionCheck(options),receiptLookup);
}
async function runCLI(){
  const argv=process.argv.slice(2); const options={};
  while(argv.length){const flag=argv.shift(),value=argv.shift();if(!['--base','--head'].includes(flag)||!value||Object.hasOwn(options,flag.slice(2)))throw new Error('Usage: check-version.mjs --head SHA [--base SHA]');options[flag.slice(2)]=value;}
  if(!options.head)throw new Error('Explicit --head commit required');
  const prepared=prepareVersionCheck(options);
  const entry=prepared.finalization?.entry;
  const receipt=entry?await fetchMergedReceipt(entry.pullRequest):undefined;
  console.log('WORLD_VERSION_CONTRACT=PASS '+JSON.stringify(qualifyPrepared(prepared,number=>
    number===entry?.pullRequest?receipt:undefined)));
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))try{await runCLI();}catch(error){console.error('WORLD_VERSION_CONTRACT=FAIL: '+error.message);process.exitCode=1;}
