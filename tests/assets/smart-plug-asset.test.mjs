import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync,mkdtempSync,rmSync,existsSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {Box3,Vector3} from 'three';
import {alignSmartPlugOutlet} from '../../web/smart-plug-fit.mjs';
const original='assets/blender/smart-plug.blend',sourceSHA='c99f82041cbac4c5a599baf7b7108b2cf36de480f8b9de1fac0580134deb1060';
const hash=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
async function load(p){const b=readFileSync(p);return (await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'')).scene;}
const mounted='assets/runtime/smart-plug-mounted.glb',loose='assets/runtime/smart-plug-loose.glb',outlet='assets/runtime/wall-outlet-default.glb';
test('owner original is hydrated and both visual variants preserve mesh/material identity, floor and symbolic wall alignment',async()=>{
 assert.equal(hash(original),sourceSHA);assert.equal(readFileSync(original).length,124313);
 const a=await load(mounted),b=await load(loose),f=await load(outlet);const expected=['Housing_shell','Plug_prongs','Power_button','Status_LED'];
 for(const model of [a,b]){const names=[];let tris=0;model.traverse(o=>{if(o.isMesh){names.push(o.name);tris+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;assert.equal(o.geometry.attributes.uv,undefined);}});assert.deepEqual(names.sort(),[...expected].sort());assert.equal(tris,1098);assert.equal(model.getObjectByName('Housing_shell').material.name,'Housing_WarmPolymer');}
 const fit=alignSmartPlugOutlet(a,f);assert.ok(fit.gap>=0&&fit.gap<.001);assert.ok(fit.prongBounds.min.z<fit.fixtureBounds.max.z);assert.ok(fit.housingBounds.min.z>=fit.fixtureBounds.max.z);
 assert.ok(Math.abs(new Box3().setFromObject(b.getObjectByName('Housing_shell'),true).min.y)<1e-7);assert.ok(new Box3().setFromObject(b.getObjectByName('Plug_prongs'),true).min.y>.005);assert.ok(b.getObjectByName('Floor_contact').getWorldPosition(new Vector3()).length()<1e-7);
 const misaligned=await load(mounted);misaligned.getObjectByName('Outlet_mount').position.x=.01;
 const freshOutlet=await load(outlet);assert.throws(()=>alignSmartPlugOutlet(misaligned,freshOutlet),/identity root/);
});
test('source adapter rejects an actually used null material slot and unknown variant without output or resave',()=>{
 const temp=mkdtempSync(join(tmpdir(),'world-original-plug-negative-'));try{const run=(expression,variant,file)=>spawnSync(process.env.BLENDER_BIN||'blender',['--background','--factory-startup','--disable-autoexec','--python-exit-code','1',resolve(original),'--python-expr',expression,'--python',resolve('scripts/blender/export-smart-plug.py'),'--',resolve('assets/manifests/smart-plug.json'),variant,file],{encoding:'utf8',timeout:60000,env:{...process.env,BLENDER_USER_CONFIG:join(temp,'private-config')}});
 const bad=join(temp,'bad.glb');let r=run("import bpy; bpy.data.objects['Housing_shell'].data.polygons[0].material_index=1",'mounted',bad);assert.notEqual(r.status,0);assert.match(r.stdout+r.stderr,/Unexpected original material assignment/);assert.ok(!existsSync(bad));r=run('pass','not-approved',bad);assert.notEqual(r.status,0);assert.match(r.stdout+r.stderr,/Invalid smart-plug variant/);assert.ok(!existsSync(bad));assert.equal(hash(original),sourceSHA);
 }finally{rmSync(temp,{recursive:true,force:true});}
});
