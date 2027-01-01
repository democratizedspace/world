import {execFileSync} from 'node:child_process';
import {mkdtempSync,mkdirSync,readFileSync,writeFileSync,rmSync,realpathSync,existsSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {worldAssetPaths} from '../../web/world-assets.mjs';

export function preparePackedWorld({archive,packReceipt}={}){
 const root=resolve('.'),build=join(root,'.build');mkdirSync(build,{recursive:true});
 const directory=mkdtempSync(join(build,'world-package-proof-')),consumer=join(directory,'consumer');mkdirSync(consumer);
 const cleanup=()=>rmSync(directory,{recursive:true,force:true});
 const read=path=>JSON.parse(readFileSync(path,'utf8'));
 try{
  const pkg=read(join(root,'package.json')),lock=read(join(root,'package-lock.json'));
  assert.equal(Boolean(archive),Boolean(packReceipt),'archive and receipt must be supplied together');
  const [receipt]=archive?[read(packReceipt)]:JSON.parse(execFileSync('npm',['pack','--ignore-scripts','--json','--pack-destination',directory],{cwd:root,encoding:'utf8'}));
  const tarball=archive?resolve(archive):join(directory,receipt.filename);
  assert.equal(receipt.name,pkg.name);assert.equal(receipt.version,pkg.version);
  assert.equal(receipt.integrity,'sha512-'+createHash('sha512').update(readFileSync(tarball)).digest('base64'));
  assert.deepEqual(receipt.files.map(f=>f.path).sort(),[...pkg.files,'package.json','README.md','LICENSE'].sort());
  assert.equal(receipt.entryCount,receipt.files.length);
  assert.ok(worldAssetPaths.every(asset=>pkg.files.includes(asset)));
  writeFileSync(join(consumer,'package.json'),JSON.stringify({name:'world-proof-consumer',version:'0.0.0',private:true,type:'module'})+'\n');
  // npm ci primes the package tarballs, not necessarily registry metadata.
  // Explicitly use the source lock's resolved URLs; offline cannot contact a
  // registry, and the resulting exact dependency integrity is checked below.
  const deps=Object.keys(pkg.dependencies).map(name=>lock.packages['node_modules/'+name].resolved);
  execFileSync('npm',['install','--offline','--ignore-scripts','--no-audit','--no-fund','--omit=dev',tarball,...deps],{cwd:consumer,encoding:'utf8',timeout:120000});
  const installed=join(consumer,'node_modules/@democratizedspace/world'),consumerLock=read(join(consumer,'package-lock.json'));
  assert.equal(consumerLock.packages['node_modules/@democratizedspace/world'].integrity,receipt.integrity);
  assert.equal(realpathSync(installed),installed,'packed installation must not be a source link');
  const runtimeDependencies=Object.keys(pkg.dependencies);
  assert.deepEqual(Object.keys(consumerLock.packages).sort(),['','node_modules/@democratizedspace/world',...runtimeDependencies.map(name=>'node_modules/'+name)].sort(),'no unexpected installed runtime dependency graph');
  for(const name of runtimeDependencies){
   const got=consumerLock.packages['node_modules/'+name],expected=lock.packages['node_modules/'+name];assert.equal(got.version,expected.version);assert.equal(got.integrity,expected.integrity);
   const manifest=read(join(consumer,'node_modules',name,'package.json'));
   assert.equal(manifest.name,name);assert.equal(manifest.version,expected.version);
   // npm considers overrides only at the consumer root, not in an installed
   // dependency (three has a dev-only override and documentation directories).
   // https://docs.npmjs.com/cli/v11/configuring-npm/package-json#overrides
   // Reject actual install/runtime surfaces, including implicit executable or
   // native/shrinkwrap metadata, rather than benign documentation fields.
   assert.ok(!manifest.directories?.bin&&!manifest.directories?.man,'unqualified dependency executable directory: '+name);
   assert.ok(!existsSync(join(consumer,'node_modules',name,'binding.gyp'))&&!existsSync(join(consumer,'node_modules',name,'npm-shrinkwrap.json')),'unqualified dependency native/shrinkwrap metadata: '+name);
   for(const key of ['dependencies','optionalDependencies','peerDependencies','peerDependenciesMeta','bundledDependencies','bundleDependencies','bin','man']){
    const value=manifest[key];assert.ok(!value||(typeof value==='object'&&Object.keys(value).length===0),'unqualified runtime dependency surface: '+name+' '+key);
   }
   for(const key of ['preinstall','install','postinstall','prepack','postpack','prepare','prepublish','prepublishOnly','publish','postpublish','preprepare','postprepare']){
    assert.ok(!Object.hasOwn(manifest.scripts??{},key),'unqualified runtime lifecycle: '+name+' '+key);
   }
  }
  for(const {path} of receipt.files)assert.deepEqual(readFileSync(join(installed,path)),readFileSync(join(root,path)),path);
  const output=execFileSync(process.execPath,['--input-type=module','-e',`
    for(const name of ['window','document','localStorage','fetch','setInterval','requestAnimationFrame'])Object.defineProperty(globalThis,name,{configurable:true,get(){throw Error('Ambient access: '+name)}});
    const exports=await import('@democratizedspace/world');
    if(Object.keys(exports).join()!=='mountWorld'||typeof exports.mountWorld!=='function')throw Error('Unexpected export');
    const css=import.meta.resolve('@democratizedspace/world/style.css');
    const manifest=import.meta.resolve('@democratizedspace/world/package.json');
    if(!css.endsWith('/web/world-embed.css')||!manifest.endsWith('/world/package.json'))throw Error('Unexpected public subpath');
    console.log(import.meta.resolve('@democratizedspace/world'));
  `],{cwd:consumer,encoding:'utf8'});
  assert.ok(output.trim().endsWith('/consumer/node_modules/@democratizedspace/world/web/world-package.mjs'),output);
  return {directory,consumer,installed,tarball,receipt,cleanup};
 }catch(error){cleanup();throw error;}
}

// Qualification of the exact externally retained archive, with the same clean
// offline consumer and byte checks used by the ordinary package contract test.
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [, ,archiveFlag,archive,receiptFlag,packReceipt,...rest]=process.argv;
 assert.ok(archiveFlag==='--archive'&&archive&&receiptFlag==='--receipt'&&packReceipt&&!rest.length,'Expected exact archive and pack receipt');
 const proof=preparePackedWorld({archive,packReceipt});
 try{console.log('WORLD_PACKED_CONSUMER=PASS');}finally{proof.cleanup();}
}
