import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertReleasePolicy, validateChangelog, versionIdentity } from './release-version.mjs';

// Exact event commits, not mutable branch labels or the synthetic merge checkout.
const git=(cwd,args)=>execFileSync('git',args,{cwd,maxBuffer:25*1024*1024});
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
export function checkVersion({cwd=process.cwd(),base,head}) {
  head=exactCommit(cwd,head);
  const candidate=load(cwd,head);
  if(!base)return {head,...candidate.identity};
  base=exactCommit(cwd,base);
  const original=load(cwd,base,true);
  // Use merge base for PR-introduced paths (not changes only in advanced
  // target branch), but compare version and history to exact target base.
  const mergeBase=git(cwd,['merge-base',base,head]).toString().trim();
  exactCommit(cwd,mergeBase);
  const paths=git(cwd,['diff','--name-only','--no-renames','-z',mergeBase,head,'--']).toString().split('\0').filter(Boolean);
  assertReleasePolicy({baseIdentity:original.identity,headIdentity:candidate.identity,baseChangelog:original.changelog,headChangelog:candidate.changelog,paths});
  return {base,head,mergeBase,changedPaths:paths.length,...candidate.identity};
}
function runCLI(){
  const argv=process.argv.slice(2); const options={};
  while(argv.length){const flag=argv.shift(),value=argv.shift();if(!['--base','--head'].includes(flag)||!value||Object.hasOwn(options,flag.slice(2)))throw new Error('Usage: check-version.mjs --head SHA [--base SHA]');options[flag.slice(2)]=value;}
  if(!options.head)throw new Error('Explicit --head commit required');
  console.log('WORLD_VERSION_CONTRACT=PASS '+JSON.stringify(checkVersion(options)));
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))try{runCLI();}catch(error){console.error('WORLD_VERSION_CONTRACT=FAIL: '+error.message);process.exitCode=1;}
