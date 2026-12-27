import {spawnSync} from 'node:child_process';
import {readFileSync,mkdtempSync,mkdirSync,rmSync,realpathSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {itemVariants} from '../web/item-catalog.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
const root=resolve('.build');mkdirSync(root,{recursive:true});
const work=mkdtempSync(join(root,'item-families-'));
try{for(const v of itemVariants){const manifest=JSON.parse(readFileSync(v.manifest,'utf8'));const variant=manifest.geometry.variants.find(x=>x.id===v.id);if(manifest.assetId!==v.family||variant?.runtime.path!==v.runtime)throw Error('Unexpected runtime mapping: '+v.key);const src=resolve(manifest.source.path),runtime=resolve(v.runtime);if(realpathSync(src)!==src||realpathSync(runtime)!==runtime)throw Error('Asset path symlink: '+v.key);const exporter=v.family==='smart-plug'?'scripts/blender/export-smart-plug.py':'scripts/blender/export-item-family.py';if(manifest.export.exporter.path!==exporter||sha(readFileSync(exporter))!==manifest.export.exporter.sha256)throw Error('Unexpected exporter: '+v.key);const expected=readFileSync(runtime);if(sha(expected)!==variant.runtime.sha256||sha(readFileSync(src))!==manifest.source.sha256)throw Error('Hydrated source or runtime identity mismatch: '+v.key);
for(let i=0;i<2;i++){const out=join(work,`${v.key}-${i}.glb`);const result=spawnSync(process.env.BLENDER_BIN||'blender',['--background','--factory-startup','--disable-autoexec','--python-exit-code','1',src,'--python',exporter,'--',v.manifest,v.id,out],{stdio:'inherit',timeout:90000,env:{...process.env,BLENDER_USER_CONFIG:join(work,`config-${i}`)}});if(result.error||result.status!==0)throw Error('Cold export failed: '+v.key,{cause:result.error});const bytes=readFileSync(out);if(!bytes.equals(expected)||sha(bytes)!==variant.runtime.sha256)throw Error('Cold export differs from tracked GLB: '+v.key);}
if(sha(readFileSync(src))!==manifest.source.sha256)throw Error('Source modified during cold export: '+v.key);console.log('WORLD_ITEM_COLD_EXPORT=PASS '+v.key+' '+variant.runtime.sha256);}}
finally{rmSync(work,{recursive:true,force:true});}
