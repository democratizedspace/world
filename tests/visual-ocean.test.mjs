import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {createVisualOcean,nearSegments,sampleVisualHeight,visualWaveTerms} from '../web/visual-ocean.mjs';
const layout=JSON.parse(readFileSync('assets/manifests/homestead-layout.json'));
test('actual tessellated visual wave geometry has changing bounded vertex heights and static calm surface',()=>{
 const {objects,nearMaterial,horizonMaterial}=createVisualOcean(layout),[o,ring]=objects;const positions=o.geometry.attributes.position;
 assert.equal(visualWaveTerms.length,4);assert.ok(Math.abs(visualWaveTerms.reduce((sum,w)=>sum+w.weight,0)-1)<1e-9);assert.equal(new Set(visualWaveTerms.map(w=>w.time)).size,4);assert.match(nearMaterial.fragmentShader,/float elevation=waveField\(wpos\.xz\)/);
 assert.equal(positions.count,(nearSegments+1)**2);assert.ok(nearSegments>=160);assert.equal(o.position.y,layout.ocean.waterY);assert.equal(ring.position.y,layout.ocean.waterY);
 assert.equal(nearMaterial.uniforms.isNear.value,1);assert.equal(horizonMaterial.uniforms.isNear.value,0);
 assert.match(nearMaterial.vertexShader,/p\.y\+=visualAmplitude\*base\*edgeFade\(p\.xz\)\*isNear/);
 for(const term of visualWaveTerms)assert.ok(nearMaterial.vertexShader.includes(`time*(${term.time})`));
 let crest=-Infinity,trough=Infinity,changed=0,aroundDock=0;const amp=layout.ocean.maxVisualAmplitude,span=layout.ocean.nearSpan;
 for(let i=0;i<positions.count;i++){
  // Plane is rotated -90 degrees about X: its local y maps to -world z.
  const x=positions.getX(i),z=-positions.getY(i),a=sampleVisualHeight(x,z,0,amp,span),b=sampleVisualHeight(x,z,1.4,amp,span);
  assert.ok(Math.abs(a)<=amp+1e-9&&Math.abs(b)<=amp+1e-9);assert.equal(Math.abs(sampleVisualHeight(x,z,1.4,0,span)),0);
  if(x>11&&x<23&&z>-12&&z<0){crest=Math.max(crest,a,b);trough=Math.min(trough,a,b);aroundDock++;if(Math.abs(a-b)>.08)changed++;}
 }
 assert.ok(aroundDock>200&&changed/aroundDock>.35);assert.ok(crest>.18&&trough<-.18);assert.ok(layout.ocean.waterY+crest<-.65,'wave must stay below fixed deck');
 for(const x of [-span/2,span/2])assert.equal(Math.abs(sampleVisualHeight(x,0,1,amp,span)),0,'near/horizon seam remains flat');
 for(const mesh of objects){mesh.geometry.dispose();mesh.material.dispose()}
});
