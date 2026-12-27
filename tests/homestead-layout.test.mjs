import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {layoutPath,validateTopology,validateGeometry} from '../scripts/validate-homestead-layout.mjs';

const m=JSON.parse(readFileSync(layoutPath,'utf8'));
test('actual six-location technical layout, named ports, metre scale and independent runtime geometry',async()=>{
  assert.equal(validateTopology(m).length,6);
  await validateGeometry(m);
});
test('misaligned, reversed and missing connections fail closed',()=>{
  const drift=structuredClone(m);drift.modules[0].anchors[0].position[0]+=.1;
  assert.throws(()=>validateTopology(drift),/Connector centers/);
  const opposite=structuredClone(m);opposite.modules[0].anchors[0].normal=[0,0,-1];
  assert.throws(()=>validateTopology(opposite),/deck edge/);
  const missing=structuredClone(m);missing.connections.pop();
  assert.throws(()=>validateTopology(missing));
});
test('duplicate usage, deck overlap and high-amplitude ocean fail closed',()=>{
  const reused=structuredClone(m);reused.connections[1][0]=reused.connections[0][0];
  assert.throws(()=>validateTopology(reused),/reused/);
  const overlap=structuredClone(m);overlap.modules[1].origin[0]-=1;
  assert.throws(()=>validateTopology(overlap),/Overlapping/);
  const wave=structuredClone(m);wave.ocean.maxVisualAmplitude=.4;
  assert.throws(()=>validateTopology(wave));
});
