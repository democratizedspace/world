import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {itemFamilies,itemVariants} from '../web/item-catalog.mjs';
const hash=b=>createHash('sha256').update(b).digest('hex');
test('every item-family manifest and variant is represented once in the inspection registry',()=>{
 // Both known environment manifests are qualified separately; any other JSON
 // remains a required item-family registry entry and cannot silently disappear.
 const environmentManifests=new Set(['floating-homestead.json','homestead-layout.json']);
 const files=readdirSync('assets/manifests').filter(p=>p.endsWith('.json')&&!environmentManifests.has(p)).sort();
 assert.deepEqual(itemFamilies.map(f=>f.id+'.json').sort(),files);
 assert.equal(new Set(itemVariants.map(v=>v.key)).size,itemVariants.length);
 for(const family of itemFamilies){const manifest=JSON.parse(readFileSync(`assets/manifests/${family.id}.json`));assert.equal(manifest.assetId,family.id);assert.deepEqual(family.variants.map(([id])=>id).sort(),manifest.geometry.variants.map(v=>v.id).sort());}
 for(const v of itemVariants){const manifest=JSON.parse(readFileSync(v.manifest));const variant=manifest.geometry.variants.find(x=>x.id===v.id);assert.equal(variant.runtime.path,v.runtime);assert.equal(hash(readFileSync(v.runtime)),variant.runtime.sha256);}
});
