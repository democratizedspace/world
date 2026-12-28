import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync,mkdtempSync,readFileSync,rmSync,realpathSync} from 'node:fs';
import {join,resolve,basename} from 'node:path';
import {layoutPath,validateTopology,validateGeometry} from './validate-homestead-layout.mjs';

const m=JSON.parse(readFileSync(layoutPath,'utf8'));
validateTopology(m);
const sha=b=>createHash('sha256').update(b).digest('hex');
const source=resolve(m.source);
if(m.source!=='assets/blender/homestead-module-family.blend'||realpathSync(source)!==source||
   m.generator!=='scripts/blender/generate-module-family.py'||m.exporter!=='scripts/blender/export-module-family.py'||
   m.blenderVersion!=='5.2.2'||m.exportTexcoords!==false)throw Error('Invalid export contract');
for(const key of ['source','generator','exporter'])if(sha(readFileSync(m[key]))!==m[key+'Sha256'])throw Error('Exact source/generator/exporter identity mismatch: '+key);
if(m.sourceRevision&&(m.sourceRevision.path!=='scripts/blender/revise-depth-seams.py'||sha(readFileSync(m.sourceRevision.path))!==m.sourceRevision.sha256))throw Error('Module source revision digest mismatch');
if(m.supportRevision&&(m.supportRevision.path!=='scripts/blender/revise-maintenance-support.py'||m.supportRevision.baseSourceSha256!=='57faf55d9d2ffdfcf98f4142a452df97c421336443799d24da2517e0ab7b9ce9'||sha(readFileSync(m.supportRevision.path))!==m.supportRevision.sha256))throw Error('Module support revision digest mismatch');
await validateGeometry(m);
const build=resolve('.build');mkdirSync(build,{recursive:true});
const work=mkdtempSync(join(build,'homestead-layout-'));
try{
  for(let i=0;i<2;i++){
    const out=join(work,'pass-'+i);mkdirSync(out);
    const r=spawnSync(process.env.BLENDER_BIN||'blender',[
      '--background','--factory-startup','--disable-autoexec','--python-exit-code','1',source,
      '--python',m.exporter,'--',layoutPath,out,
    ],{stdio:'inherit',timeout:120000,env:{...process.env,BLENDER_USER_CONFIG:join(work,'config-'+i)}});
    if(r.error||r.status!==0)throw Error('Module-family cold export failed',{cause:r.error});
    for(const module of m.modules){
      const runtime=resolve(module.runtime);
      if(realpathSync(runtime)!==runtime)throw Error('Runtime path must be regular');
      const output=readFileSync(join(out,basename(runtime))),expected=readFileSync(runtime);
      if(!output.equals(expected)||sha(output)!==module.sha256)throw Error('Independent cold export differs from tracked runtime: '+module.id);
      console.log('WORLD_MODULE_COLD_EXPORT=PASS '+module.id+' pass '+(i+1)+' '+module.sha256);
    }
    if(sha(readFileSync(source))!==m.sourceSha256)throw Error('Source modified during export');
  }
}finally{rmSync(work,{recursive:true,force:true});}
