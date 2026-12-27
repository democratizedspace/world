import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';

const manifest=JSON.parse(readFileSync('assets/manifests/floating-homestead.json'));
const root=resolve('.build');
mkdirSync(root,{recursive:true});
const source=resolve(process.env.WORLD_STARTER_BLEND||manifest.source);
const output=resolve(root,'floating_homestead.glb');
const runtime=resolve(manifest.runtime);
const hash=path=>createHash('sha256').update(readFileSync(path)).digest('hex');
if(hash(source)!==manifest.sourceSha256)throw new Error('Starter source missing hydration or exact source digest mismatch');
if(hash(runtime)!==manifest.glbSha256)throw new Error('Tracked starter runtime digest mismatch');
if(hash(manifest.generator)!==manifest.generatorSha256)throw new Error('Original generator digest mismatch');
if(manifest.sourceRevision&&(manifest.sourceRevision.path!=='scripts/blender/revise-depth-seams.py'||hash(manifest.sourceRevision.path)!==manifest.sourceRevision.sha256))throw new Error('Starter source revision digest mismatch');
rmSync(output,{force:true});
const result=spawnSync(process.env.BLENDER_BIN||'blender',[
  '--background','--factory-startup','--disable-autoexec','--python-exit-code','1',source,
  '--python','scripts/blender/export-starter.py','--',output,
],{stdio:'inherit',env:{...process.env,BLENDER_USER_CONFIG:resolve(root,'blender-config')}});
if(result.error||result.status!==0)throw new Error('Starter cold export failed',{cause:result.error});
if(hash(output)!==manifest.glbSha256||!readFileSync(output).equals(readFileSync(runtime)))throw new Error('Starter GLB differs from approved source export');
console.log('WORLD_STARTER_COLD_EXPORT=PASS '+manifest.glbSha256);
