import {execFileSync} from 'node:child_process';
import {mkdtempSync,mkdirSync,readFileSync,writeFileSync,rmSync,realpathSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {worldAssetPaths} from '../../web/world-assets.mjs';

export function preparePackedWorld(){
 const root=resolve('.'),build=join(root,'.build');mkdirSync(build,{recursive:true});
 const directory=mkdtempSync(join(build,'world-package-proof-')),consumer=join(directory,'consumer');mkdirSync(consumer);
 const cleanup=()=>rmSync(directory,{recursive:true,force:true});
 const read=path=>JSON.parse(readFileSync(path,'utf8'));
 try{
  const pkg=read(join(root,'package.json')),lock=read(join(root,'package-lock.json'));
  const [receipt]=JSON.parse(execFileSync('npm',['pack','--ignore-scripts','--json','--pack-destination',directory],{cwd:root,encoding:'utf8'}));
  const tarball=join(directory,receipt.filename);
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
  for(const name of Object.keys(pkg.dependencies)){
   const got=consumerLock.packages['node_modules/'+name],expected=lock.packages['node_modules/'+name];assert.equal(got.version,expected.version);assert.equal(got.integrity,expected.integrity);
  }
  for(const {path} of receipt.files)assert.deepEqual(readFileSync(join(installed,path)),readFileSync(join(root,path)),path);
  const output=execFileSync(process.execPath,['--input-type=module','-e',`
    for(const name of ['window','document','localStorage','fetch','setInterval','requestAnimationFrame'])Object.defineProperty(globalThis,name,{configurable:true,get(){throw Error('Ambient access: '+name)}});
    const exports=await import('@democratizedspace/world');
    if(Object.keys(exports).join()!=='mountWorld'||typeof exports.mountWorld!=='function')throw Error('Unexpected export');
    console.log(import.meta.resolve('@democratizedspace/world'));
  `],{cwd:consumer,encoding:'utf8'});
  assert.ok(output.trim().endsWith('/consumer/node_modules/@democratizedspace/world/web/world-package.mjs'),output);
  return {directory,consumer,installed,tarball,receipt,cleanup};
 }catch(error){cleanup();throw error;}
}
