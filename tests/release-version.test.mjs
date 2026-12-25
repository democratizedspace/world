import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync, renameSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { compareVersions, needsVersionIncrease, validateChangelog, versionIdentity, validScreenshot, assertReleasePolicy } from '../scripts/release-version.mjs';
import { checkVersion, fetchMergedReceipt, verifyMergedReceipt } from '../scripts/check-version.mjs';

// Test initial migration using only the immutable historical prefix and a
// synthetic 0.1.0 entry, so future real 0.x releases never require editing
// regression fixtures just to satisfy a newer production changelog version.
const history=JSON.parse(readFileSync(new URL('../docs/changelog.json',import.meta.url))).entries.slice(0,2);
const changelog={schemaVersion:1,entries:[...history,{
  id:'release-0.1.0',version:'0.1.0',state:'unreleased',kind:'internal',visibility:'internal',
  title:'Synthetic test release contract milestone',changes:['Synthetic fixture only'],
  screenshots:[],noScreenshotReason:'Internal fixture metadata',mergedAt:null,pullRequest:null,mergeCommit:null,
}]};
function nextLog(mergeCommit='3'.repeat(40)){
  const value=structuredClone(changelog),last=value.entries.at(-1);
  Object.assign(last,{state:'merged',mergedAt:'2026-12-25T10:50:00Z',pullRequest:3,mergeCommit});
  value.entries.push({id:'release-0.2.0',version:'0.2.0',state:'unreleased',kind:'feature',visibility:'visible',
    title:'Synthetic test scene milestone',changes:['Synthetic fixture entry only'],
    screenshots:[{...changelog.entries[1].screenshots[0],caption:'Reusable bytes for a test fixture only'}],
    noScreenshotReason:null,mergedAt:null,pullRequest:null,mergeCommit:null});
  return value;
}
const image=readFileSync(new URL('../docs/images/pipeline-proof.png',import.meta.url));
const name='@democratizedspace/world';
const pkg=version=>({name,version});
const lock=version=>({name,version,packages:{'':{name,version}}});

function fixture(t) {
  const cwd=mkdtempSync(join(tmpdir(),'world-version-contract-'));
  t.after(()=>rmSync(cwd,{recursive:true,force:true}));
  const git=(args)=>execFileSync('git',args,{cwd,stdio:['ignore','pipe','pipe'],env:{...process.env,GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_TERMINAL_PROMPT:'0',GIT_LFS_SKIP_SMUDGE:'1'},}).toString().trim();
  git(['init','-q','--initial-branch=main','--template=']);
  git(['config','commit.gpgsign','false']);
  git(['config','core.hooksPath','/dev/null']);
  git(['config','user.name','World Version Contract Test Fixture']);
  git(['config','user.email','world-version-test@example.invalid']);
  const write=(path,value)=>{
    const target=join(cwd,path);mkdirSync(dirname(target),{recursive:true});
    writeFileSync(target,typeof value==='object'&&!Buffer.isBuffer(value)?JSON.stringify(value):value);
  };
  const versions=version=>{write('package.json',pkg(version));write('package-lock.json',lock(version));};
  const commit=()=>{git(['add','-A']);git(['commit','-qm','synthetic version fixture']);return git(['rev-parse','HEAD']);};
  const legacy=()=>{
    versions('0.0.0');write('README.md','legacy design');write('docs/images/pipeline-proof.png',image);
    return commit();
  };
  const current=()=>{
    versions('0.1.0');write('docs/changelog.json',changelog);write('web/main.js','asset proof');write('assets/blender/example.txt','fixture source');
    return commit();
  };
  const receiptLookup=(sha)=>number=>({number,merged:true,merged_at:'2026-12-25T10:50:00Z',merge_commit_sha:sha,base:{sha:git(['rev-parse',sha+'^']),repo:{full_name:'democratizedspace/world'},ref:'main'},head:{sha,repo:{full_name:'democratizedspace/world'}}});
  return {cwd,git,write,versions,commit,legacy,current,nextLog,receiptLookup};
}

test('SemVer precedence, prereleases, build metadata and malformed versions',()=>{
  for(const [a,b] of [['0.1.0','0.0.0'],['1.0.0','0.99.999'],['1.0.0','1.0.0-rc.2'],['1.0.0-rc.10','1.0.0-rc.2'],['1.0.0-rc.a','1.0.0-rc.9'],['1.0.0-a.b','1.0.0-a']])
    assert.equal(compareVersions(a,b),1);
  assert.equal(compareVersions('1.0.0+build.2','1.0.0+build.1'),0);
  for(const invalid of ['v1.0.0','01.0.0','1.0','1.0.0-rc.01','1.0.0-','1.0.0+',' 1.0.0','1.0.0+bad!'])assert.throws(()=>compareVersions(invalid,'0.0.0'));
});
test('root package and lock identity mismatch is rejected at both levels',()=>{
  assert.deepEqual(versionIdentity(pkg('0.1.0'),lock('0.1.0')),pkg('0.1.0'));
  for(const value of [{...lock('0.1.0'),version:'0.2.0'},{...lock('0.1.0'),packages:{'':pkg('0.2.0')}},{...lock('0.1.0'),name:'another'},{}])
    assert.throws(()=>versionIdentity(pkg('0.1.0'),value),/must match/);
});
test('explicit maintenance allowlist is conservative for all runtime/asset/package and unknown files',()=>{
  assert.equal(needsVersionIncrease(['README.md','docs/design/example.md','docs/images/proof.png','tests/check.test.mjs','.github/workflows/design.yml','scripts/check-version.mjs']),false);
  for(const path of ['scripts/release-version.mjs','web/semver.mjs','web/a.js','assets/blender/a.blend','scripts/build-fixture.mjs','package.json','package-lock.json','.gitattributes','.github/custom-render.js','new-file.unknown'])
    assert.equal(needsVersionIncrease([path]),true,path);
});
test('exact initial 0.0.0 -> 0.1.0 migration qualifies PR and pushed identity',t=>{
  const f=fixture(t),base=f.legacy(),head=f.current();
  assert.deepEqual(checkVersion({cwd:f.cwd,base,head}),{base,head,mergeBase:base,changedPaths:5,...pkg('0.1.0')});
  assert.deepEqual(checkVersion({cwd:f.cwd,head}),{head,...pkg('0.1.0'),scope:'structural-only'});
  assert.throws(()=>checkVersion({cwd:f.cwd,base:'main',head}),/full lowercase commit/);
});
test('documentation/test/CI-only changes may keep version',t=>{
  const f=fixture(t);f.legacy();const base=f.current();
  f.write('docs/note.md','doc');f.write('tests/example.test.mjs','test');f.write('.github/workflows/ci.yml','ci');const head=f.commit();
  assert.equal(checkVersion({cwd:f.cwd,base,head}).version,'0.1.0');
});
test('new runtime file, modified asset, renamed asset, deletion and docs-to-asset all require a bump',t=>{
  const f=fixture(t);f.legacy();const base=f.current();
  const cases=[
    ()=>f.write('web/new.js','new'),
    ()=>f.write('assets/blender/example.txt','changed'),
    ()=>renameSync(join(f.cwd,'assets/blender/example.txt'),join(f.cwd,'docs/example.txt')),
    ()=>rmSync(join(f.cwd,'assets/blender/example.txt')),
    ()=>renameSync(join(f.cwd,'README.md'),join(f.cwd,'assets/renamed.md')),
  ];
  for(const action of cases){
    f.git(['checkout','--detach',base]);action();const head=f.commit();
    assert.throws(()=>checkVersion({cwd:f.cwd,base,head}),/strictly increased/);
  }
});
test('true version increase requires a new entry; finalizes the previous unreleased record and preserves merged history',t=>{
  const f=fixture(t);f.legacy();const base=f.current();
  f.versions('0.2.0');f.write('web/main.js','new scene');f.write('docs/changelog.json',f.nextLog(base));const head=f.commit();
  assert.equal(checkVersion({cwd:f.cwd,base,head,receiptLookup:f.receiptLookup(base)}).version,'0.2.0');
  f.git(['checkout','--detach',base]);f.versions('0.2.0');
  const bad=structuredClone(changelog);bad.entries.at(-1).version='0.2.0';f.write('docs/changelog.json',bad);
  assert.throws(()=>checkVersion({cwd:f.cwd,base,head:f.commit(),receiptLookup:f.receiptLookup(base)}),/history/);
});
test('exact target base wins over a behind docs-only branch; no version regression',t=>{
  const f=fixture(t);f.legacy();const shared=f.current();
  f.versions('0.2.0');f.write('docs/changelog.json',f.nextLog(shared));const target=f.commit();
  f.git(['checkout','--detach',shared]);f.write('docs/only.md','doc');const head=f.commit();
  assert.throws(()=>checkVersion({cwd:f.cwd,base:target,head}),/must not regress/);
});
test('base-only runtime path is not falsely attributed to a docs-only PR',t=>{
  const f=fixture(t);f.legacy();const shared=f.current();
  f.write('web/main.js','target-only change for diff fixture');const target=f.commit();
  f.git(['checkout','--detach',shared]);f.write('docs/only.md','doc');const head=f.commit();
  assert.deepEqual(checkVersion({cwd:f.cwd,base:target,head}),{base:target,head,mergeBase:shared,changedPaths:1,...pkg('0.1.0')});
});
test('lock mismatch fails exact head even without base',t=>{
  const f=fixture(t);f.legacy();f.current();
  f.write('package-lock.json',{...lock('0.1.0'),packages:{'':pkg('0.2.0')}});
  assert.throws(()=>checkVersion({cwd:f.cwd,head:f.commit()}),/must match/);
});
test('new visible milestone requires screenshot/caption and actual matching image bytes',()=>{
  const invalid=mutate=>{const f=nextLog();mutate(f.entries.at(-1));assert.throws(()=>validateChangelog(f,'0.2.0',()=>image));};
  invalid(x=>x.screenshots=[]);
  invalid(x=>x.screenshots[0].caption='');
  invalid(x=>x.screenshots[0].path='../secret.png');
  invalid(x=>x.screenshots[0].sha256='0'.repeat(64));
  assert.throws(()=>validateChangelog(changelog,'0.1.0',()=>Buffer.from('not image')),/Screenshot missing/);
});
test('changelog validates exact current version, unique entries, final unreleased state and explicit internal reasons',()=>{
  assert.throws(()=>validateChangelog(changelog,'0.2.0',()=>image),/Latest/);
  for(const mutate of [
    x=>x.entries[2].id=x.entries[1].id,
    x=>x.entries[2].noScreenshotReason=null,
    x=>x.entries[2].mergedAt='2026-12-25T10:45:00Z',
    x=>x.entries[1].mergedAt='2026-12-25T09:00:00Z',
    x=>x.entries[2].version='0.0.0',
  ]){
    const bad=structuredClone(changelog);mutate(bad);assert.throws(()=>validateChangelog(bad,'0.1.0',()=>image));
  }
});
test('existing merged entry and unreleased content cannot be silently rewritten',t=>{
  const f=fixture(t);f.legacy();const base=f.current();
  const bad=f.nextLog(base);bad.entries[1].changes.push('fabricated historical change');
  f.versions('0.2.0');f.write('docs/changelog.json',bad);
  assert.throws(()=>checkVersion({cwd:f.cwd,base,head:f.commit(),receiptLookup:f.receiptLookup(base)}),/history/);
  f.git(['checkout','--detach',base]);const bad2=f.nextLog(base);bad2.entries[2].title='rewritten while finalizing';
  f.versions('0.2.0');f.write('docs/changelog.json',bad2);
  assert.throws(()=>checkVersion({cwd:f.cwd,base,head:f.commit(),receiptLookup:f.receiptLookup(base)}),/Finalization|Unverified/);
});

test('design workflow verifies exact pull request coordinates and push identity without broader permissions',()=>{
  const workflow=readFileSync(new URL('../.github/workflows/design.yml',import.meta.url),'utf8');
  assert.match(workflow,/on:\s*pull_request:/);
  assert.match(workflow,/fetch-depth: 0/);
  assert.match(workflow,/contents: read/);
  assert.doesNotMatch(workflow,/pull_request_target|contents: write/);
  assert.ok(workflow.includes('github.event.pull_request.base.sha'));
  assert.ok(workflow.includes('github.event.pull_request.head.sha'));
  assert.ok(workflow.includes('--base "$VERSION_BASE" --head "$VERSION_HEAD"'));
  assert.ok(workflow.includes('github.sha'));
});

test('signature-only and truncated PNGs cannot qualify despite accurate digest; only actual PNG capture accepted',()=>{
  const original=changelog.entries[1].screenshots[0];
  assert.equal(validScreenshot(original.path,image),true);
  for(const bytes of [image.subarray(0,8),image.subarray(0,-1),image.subarray(0,40),Buffer.concat([image,Buffer.from('extra')])]){
    const log=nextLog();
    log.entries.at(-1).screenshots=[{path:'docs/images/new.png',caption:'test',sha256:createHash('sha256').update(bytes).digest('hex')}];
    assert.throws(()=>validateChangelog(log,'0.2.0',path=>path===original.path?image:bytes),/Screenshot missing/);
  }
  const corrupted=Buffer.from(image);corrupted[40]^=0xff;
  assert.equal(validScreenshot(original.path,corrupted),false);
  assert.equal(validScreenshot('docs/images/invalid.jpg',Buffer.from([255,216,255,217])),false);
  assert.equal(validScreenshot('docs/images/invalid.webp',Buffer.from('RIFF0000WEBP')),false);
});
test('new merged entries cannot enter history via initial or later migrations',()=>{
  const baseIdentity=pkg('0.0.0'),headIdentity=pkg('0.2.0'),headChangelog=nextLog();
  assert.throws(()=>assertReleasePolicy({baseIdentity,headIdentity,baseChangelog:null,headChangelog,paths:['web/main.js']}),/unreleased/);
  const later=structuredClone(headChangelog);
  later.entries.splice(3,0,{...later.entries[2],id:'fake-merged',version:'0.1.1',pullRequest:4});
  assert.throws(()=>assertReleasePolicy({baseIdentity:pkg('0.1.0'),headIdentity,baseChangelog:changelog,headChangelog:later,paths:['web/main.js'],verifyReceipt:()=>true}),/unreleased/);
});
test('exact version increments follow milestone kind including reset and breaking releases',()=>{
  for(const [version,kind,ok] of [
    ['0.2.0','feature',true],['0.1.1','feature',false],['0.3.0','feature',false],
    ['0.2.1','feature',false],['0.1.1','fix',true],['0.1.2','fix',false],
    ['0.2.0','fix',false],['1.0.0','feature',false],['1.0.0','breaking',true],
    ['2.0.0','breaking',false],['0.1.1','internal',true],['0.2.0-rc.1','feature',false],
  ]){
    const headChangelog=nextLog();Object.assign(headChangelog.entries.at(-1),{version,kind});
    const check=()=>assertReleasePolicy({baseIdentity:pkg('0.1.0'),headIdentity:pkg(version),baseChangelog:changelog,headChangelog,paths:['web/main.js'],verifyReceipt:()=>true});
    if(ok)assert.doesNotThrow(check);else assert.throws(check,/Version increment/);
  }
});
test('merged receipt requires actual API coordinates, exact target-ancestor and original release entry',t=>{
  const f=fixture(t);f.legacy();const base=f.current();
  f.versions('0.2.0');f.write('web/main.js','new');f.write('docs/changelog.json',f.nextLog(base));const head=f.commit();
  const verified=f.receiptLookup(base);
  assert.equal(checkVersion({cwd:f.cwd,base,head,receiptLookup:verified}).version,'0.2.0');
  assert.equal(checkVersion({cwd:f.cwd,head,receiptLookup:verified}).version,'0.2.0');
  for(const change of [{number:4},{merged:false},{merged_at:'2026-12-25T10:50:01Z'},{merge_commit_sha:'0'.repeat(40)},{base:{repo:{full_name:'unrelated/repo'},ref:'main'}},{base:{repo:{full_name:'democratizedspace/world'},ref:'other'}}]){
    assert.throws(()=>checkVersion({cwd:f.cwd,base,head,receiptLookup:n=>({...verified(n),...change})}),/Unverified merged PR receipt/);
  }
  assert.throws(()=>checkVersion({cwd:f.cwd,base,head}),/Unverified merged PR receipt/);
  f.git(['checkout','--detach',base]);f.write('docs/side.md','unmerged side branch');const side=f.commit();
  f.git(['checkout','--detach',head]);f.write('docs/changelog.json',f.nextLog(side));const wrong=f.commit();
  assert.throws(()=>checkVersion({cwd:f.cwd,base,head:wrong,receiptLookup:f.receiptLookup(side)}),/Unverified merged PR receipt/);
});
test('public receipt fetch is fixed repository, bounded and fail-closed without secrets',async()=>{
  const reply={number:3,merged:true};
  const result=await fetchMergedReceipt(3,async(url,opts)=>{
    assert.equal(url,'https://api.github.com/repos/democratizedspace/world/pulls/3');
    assert.equal(opts.redirect,'error');assert.ok(opts.signal);assert.equal(opts.headers.Authorization,undefined);
    return {ok:true,text:async()=>JSON.stringify(reply)};
  });
  assert.deepEqual(result,reply);
  await assert.rejects(fetchMergedReceipt(3,async()=>({ok:false,status:403})),/HTTP 403/);
  await assert.rejects(fetchMergedReceipt('3/../../secret',async()=>assert.fail()),/Invalid PR/);
});

test('receipt lookup retries only bounded transient failures, never semantic or authorization failures',async()=>{
  let attempts=0;const delays=[];
  const response=await fetchMergedReceipt(3,async()=>{
    attempts++;
    if(attempts===1)throw new Error('transient network');
    if(attempts===2)return {ok:false,status:503};
    return {ok:true,text:async()=>JSON.stringify({number:3})};
  },async ms=>delays.push(ms));
  assert.deepEqual(response,{number:3});assert.deepEqual(delays,[1000,2000]);assert.equal(attempts,3);
  attempts=0;
  await assert.rejects(fetchMergedReceipt(3,async()=>{attempts++;return {ok:false,status:429};},async()=>{}),/HTTP 429/);
  assert.equal(attempts,3);
  attempts=0;
  await assert.rejects(fetchMergedReceipt(3,async()=>{attempts++;return {ok:false,status:403};},async()=>assert.fail()),/HTTP 403/);
  assert.equal(attempts,1);
});

test('CRC-valid high-bit chunk bytes are rejected rather than aliased to ASCII',()=>{
  const malformed=Buffer.from(image);
  // First chunk is IHDR. Independently rebuild matching PNG CRC after
  // injecting high bits, so CRC failure cannot mask the type-name defect.
  assert.equal(malformed.toString('latin1',12,16),'IHDR');
  for(let i=12;i<16;i++)malformed[i]|=128;
  const length=malformed.readUInt32BE(8),end=16+length;
  let crc=0xffffffff;
  for(let i=12;i<end;i++){
    crc^=malformed[i];
    for(let bit=0;bit<8;bit++)crc=crc&1?(crc>>>1)^0xedb88320:crc>>>1;
  }
  malformed.writeUInt32BE((crc^0xffffffff)>>>0,end);
  assert.equal(malformed.toString('ascii',12,16),'IHDR'); // the prior vulnerability
  assert.equal(validScreenshot(changelog.entries[1].screenshots[0].path,malformed),false);
});
test('actual two-parent release PR succeeds with later target advance; unrelated later docs PR cannot take credit',t=>{
  const f=fixture(t),legacy=f.legacy();
  f.git(['checkout','-b','release',legacy]);const source=f.current();
  f.git(['checkout','main']);f.write('docs/target-only.md','target progressed');const predecessor=f.commit();
  f.git(['merge','--no-ff','release','-m','merge synthetic release PR']);const merged=f.git(['rev-parse','HEAD']);
  const entry=f.nextLog(merged).entries[2];
  const receipt={...f.receiptLookup(merged)(3),head:{sha:source,repo:{full_name:'democratizedspace/world'}},base:{sha:legacy,ref:'main',repo:{full_name:'democratizedspace/world'}}};
  assert.equal(f.git(['rev-parse',merged+'^1']),predecessor);
  assert.equal(verifyMergedReceipt(f.cwd,merged,entry,receipt),true);
  // A public fork's exact head is preserved as the second parent; deleted
  // fork metadata is irrelevant when the commit remains in target history.
  const forkReceipt={...receipt,head:{sha:source,repo:{full_name:'contributor/world-fork'}}};
  assert.equal(verifyMergedReceipt(f.cwd,merged,entry,forkReceipt),true);
  assert.equal(verifyMergedReceipt(f.cwd,merged,entry,{...forkReceipt,head:{sha:source,repo:null}}),true);
  for(const bad of [
    {...forkReceipt,base:{...receipt.base,repo:{full_name:'contributor/world-fork'}}},
    {...forkReceipt,head:{...forkReceipt.head,sha:legacy}},
    {...forkReceipt,head:{repo:forkReceipt.head.repo}},
    {...forkReceipt,head:null},
    {...forkReceipt,head:{...forkReceipt.head,sha:'9'.repeat(40)}},
  ])assert.equal(verifyMergedReceipt(f.cwd,merged,entry,bad),false);
  // A drifted base.sha is not relied on for a real two-parent merge.
  assert.equal(verifyMergedReceipt(f.cwd,merged,entry,{...receipt,base:{...receipt.base,sha:merged}}),true);
  assert.equal(verifyMergedReceipt(f.cwd,merged,entry,{...receipt,head:{...receipt.head,sha:legacy}}),false);
  f.git(['checkout','-b','docs-only',merged]);f.write('docs/change.md','not a release');const docsHead=f.commit();
  f.git(['checkout','main']);f.git(['merge','--no-ff','docs-only','-m','merge docs-only PR']);const docsMerge=f.git(['rev-parse','HEAD']);
  const falseEntry={...entry,pullRequest:4,mergeCommit:docsMerge,mergedAt:'2026-12-25T10:51:00Z'};
  const falseReceipt={...receipt,number:4,merge_commit_sha:docsMerge,merged_at:falseEntry.mergedAt,head:{...receipt.head,sha:docsHead},base:{...receipt.base,sha:merged}};
  assert.equal(verifyMergedReceipt(f.cwd,docsMerge,falseEntry,falseReceipt),false);
  assert.equal(verifyMergedReceipt(f.cwd,docsMerge,entry,receipt),true);
  // Finalization-only merge cannot itself be the release's receipt.
  f.git(['checkout','-b','finalize-only']);const log=structuredClone(changelog);log.entries[2]=entry;
  f.write('docs/changelog.json',log);const finalize=f.commit();
  f.git(['checkout','main']);f.git(['merge','--no-ff','finalize-only','-m','merge finalization']);const finalMerge=f.git(['rev-parse','HEAD']);
  const finalEntry={...entry,pullRequest:5,mergeCommit:finalMerge,mergedAt:'2026-12-25T10:52:00Z'};
  assert.equal(verifyMergedReceipt(f.cwd,finalMerge,finalEntry,{...receipt,number:5,merge_commit_sha:finalMerge,merged_at:finalEntry.mergedAt,head:{...receipt.head,sha:finalize}}),false);
});
test('single-parent squash receipt requires available exact source/tree and actual predecessor',t=>{
  const f=fixture(t),legacy=f.legacy();
  f.git(['checkout','-b','release',legacy]);f.current();
  f.write('docs/extra.md','second PR commit');const source=f.commit();
  f.git(['checkout','main']);f.git(['merge','--squash','release']);f.git(['commit','-qm','squashed release']);const merged=f.git(['rev-parse','HEAD']);
  assert.notEqual(merged,source);
  const entry=f.nextLog(merged).entries[2];
  const receipt={...f.receiptLookup(merged)(3),head:{sha:source,repo:{full_name:'democratizedspace/world'}}};
  assert.equal(verifyMergedReceipt(f.cwd,merged,entry,receipt),true);
  const forkReceipt={...receipt,head:{sha:source,repo:{full_name:'contributor/world-fork'}}};
  assert.equal(verifyMergedReceipt(f.cwd,merged,entry,forkReceipt),true);
  assert.equal(verifyMergedReceipt(f.cwd,merged,entry,{...forkReceipt,head:{sha:source,repo:null}}),true);
  assert.equal(verifyMergedReceipt(f.cwd,merged,entry,{...forkReceipt,head:{sha:'9'.repeat(40),repo:forkReceipt.head.repo}}),false);
  assert.equal(verifyMergedReceipt(f.cwd,merged,entry,{...receipt,base:{...receipt.base,sha:merged}}),false);
  assert.equal(verifyMergedReceipt(f.cwd,merged,entry,{...receipt,head:{...receipt.head,sha:legacy}}),false);
  assert.equal(verifyMergedReceipt(f.cwd,merged,entry,{...receipt,head:{...receipt.head,sha:'9'.repeat(40)}}),false);
  // Simulated multi-commit rebase ending on a single parent that is not the
  // recorded target base: no contiguous source proof, fail closed.
  assert.equal(verifyMergedReceipt(f.cwd,source,{...entry,mergeCommit:source},{...receipt,merge_commit_sha:source}),false);
});

test('receipt response body transport failures retry with bounded exponential backoff',async()=>{
  const broken=()=>new Response(new ReadableStream({
    start(controller){
      controller.enqueue(new TextEncoder().encode('{"number":'));
      controller.error(new Error('truncated transport'));
    },
  }));
  let attempts=0;const delays=[];
  const result=await fetchMergedReceipt(3,async()=>{
    attempts++;
    return attempts<3?broken():new Response('{"number":3,"merged":true}');
  },async ms=>delays.push(ms));
  assert.deepEqual(result,{number:3,merged:true});
  assert.equal(attempts,3);assert.deepEqual(delays,[1000,2000]);
  attempts=0;delays.length=0;
  await assert.rejects(fetchMergedReceipt(3,async()=>{attempts++;return broken();},async ms=>delays.push(ms)),/network unavailable/);
  assert.equal(attempts,3);assert.deepEqual(delays,[1000,2000]);
});
test('complete invalid JSON and semantic mismatch are not transport retries',async()=>{
  let attempts=0;
  await assert.rejects(fetchMergedReceipt(3,async()=>{attempts++;return new Response('{"number":');},async()=>assert.fail()),/invalid JSON/);
  assert.equal(attempts,1);
  attempts=0;
  const unexpected=await fetchMergedReceipt(3,async()=>{attempts++;return new Response('{"number":4,"merged":false}');},async()=>assert.fail());
  // The receipt verifier rejects this mismatch; the transport does not retry.
  assert.deepEqual(unexpected,{number:4,merged:false});
  assert.equal(attempts,1);
});

test('retained historical receipts are immutable without refetching unavailable old sources',t=>{
  const f=fixture(t);f.legacy();f.current();
  const older=nextLog('7'.repeat(40));
  f.versions('0.2.0');f.write('docs/changelog.json',older);f.commit();
  const current=structuredClone(older);
  Object.assign(current.entries.at(-1),{state:'merged',mergedAt:'2026-12-25T10:51:00Z',pullRequest:4,mergeCommit:'8'.repeat(40)});
  current.entries.push({...current.entries.at(-1),id:'release-0.3.0',version:'0.3.0',state:'unreleased',mergedAt:null,pullRequest:null,mergeCommit:null});
  f.versions('0.3.0');f.write('docs/changelog.json',current);const base=f.commit();
  const noLookup=()=>assert.fail('Old receipt API/source must not be queried');
  // These synthetic old source commits are intentionally unavailable, as
  // can happen after previously verified squash/fork source pruning.
  for(const sha of ['7'.repeat(40),'8'.repeat(40)])assert.throws(()=>f.git(['cat-file','-e',sha+'^{commit}']));
  f.write('docs/note.md','maintenance');const docs=f.commit();
  assert.equal(checkVersion({cwd:f.cwd,base,head:docs,receiptLookup:noLookup}).version,'0.3.0');
  assert.equal(checkVersion({cwd:f.cwd,head:docs,receiptLookup:noLookup}).scope,'structural-only');
  // A new release finalizes the exact predecessor once, never either old receipt.
  f.git(['checkout','--detach',base]);
  const next=structuredClone(current);
  Object.assign(next.entries.at(-1),{state:'merged',mergedAt:'2026-12-25T10:52:00Z',pullRequest:5,mergeCommit:base});
  next.entries.push({...next.entries.at(-1),id:'release-0.4.0',version:'0.4.0',state:'unreleased',mergedAt:null,pullRequest:null,mergeCommit:null});
  f.versions('0.4.0');f.write('docs/changelog.json',next);const head=f.commit();
  const seen=[];
  const lookup=number=>{seen.push(number);assert.equal(number,5);return {...f.receiptLookup(base)(number),merged_at:'2026-12-25T10:52:00Z'};};
  assert.equal(checkVersion({cwd:f.cwd,base,head,receiptLookup:lookup}).version,'0.4.0');
  assert.deepEqual(seen,[5]);
  assert.throws(()=>checkVersion({cwd:f.cwd,base,head}),/Unverified merged PR receipt: 5/);
  // Full structural policy is enforced before even the one new lookup.
  for(const mutate of [
    log=>{log.entries[2].mergeCommit='6'.repeat(40);},
    log=>{log.entries[3].title='forged old title';},
    log=>{log.entries.splice(5,0,{...log.entries[4],id:'fake-merged',version:'0.3.1',pullRequest:6,mergeCommit:'9'.repeat(40)});},
  ]){
    f.git(['checkout','--detach',head]);const edited=structuredClone(next);mutate(edited);f.write('docs/changelog.json',edited);
    assert.throws(()=>checkVersion({cwd:f.cwd,base,head:f.commit(),receiptLookup:noLookup}),/history|unreleased|monotonic/);
  }
});
