import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {basename} from 'node:path';

test('World outage records pair UTC-dated JSON with the Markdown report and required DSPACE schema metadata',()=>{
 const files=readdirSync('outages'),schema=JSON.parse(readFileSync('outages/schema.json','utf8'));
 assert.equal(schema.$schema,'https://json-schema.org/draft-07/schema#');
 assert.deepEqual(schema.required,['id','date','component','rootCause','resolution','references']);
 const records=files.filter(n=>n.endsWith('.json')&&n!=='schema.json');
 assert.ok(records.length>0);
 assert.deepEqual(records.map(n=>n.replace(/\.json$/,'.md')).sort(),files.filter(n=>n.endsWith('.md')).sort());
 for(const file of records){
  const r=JSON.parse(readFileSync('outages/'+file,'utf8'));
  assert.equal(r.id,basename(file,'.json'));assert.match(r.id,/^\d{4}-\d{2}-\d{2}-[a-z0-9-]+$/);
  assert.equal(r.date,r.id.slice(0,10));assert.equal(new Date(r.date+'T00:00:00Z').toISOString().slice(0,10),r.date);
  for(const field of ['component','rootCause','resolution'])assert.equal(typeof r[field],'string'),assert.ok(r[field].trim().length>0);
  assert.ok(Array.isArray(r.references)&&r.references.length&&r.references.every(v=>typeof v==='string'&&v.trim()));
  assert.equal(r.longForm,'outages/'+r.id+'.md');
  const md=readFileSync(r.longForm,'utf8');assert.ok(md.includes(r.id)&&md.includes(r.date));
 }
});
