import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {createVisualOcean,nearSegments,compactNearSegments,oceanCoordinates,foundationEnvelope,waveField,noiseOctaves,sampleVisualHeight} from '../web/visual-ocean.mjs';
import {createFoamSampler,crestCandidate,foamPointClear,waterTriangleHeight,foamProfiles,foamSurfaceLift,foamMaxLifetime} from '../web/crest-foam.mjs';
const layout=JSON.parse(readFileSync('assets/manifests/homestead-layout.json'));
const roots=await Promise.all([layout.starter,...layout.modules].map(async mod=>{
 const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(readFileSync(mod.runtime)).buffer,'');scene.name=mod.id;scene.position.fromArray(mod.origin);scene.updateMatrixWorld(true);return scene;
}));
const {nearSpan:span,horizonSpan,waterY,maxVisualAmplitude:amp}=layout.ocean;
function config(profile){
 const segments=profile==='mobile'?compactNearSegments:nearSegments;
 return {field:waveField,octaves:noiseOctaves,envelope:foundationEnvelope(layout,roots,segments),axis:oceanCoordinates(span,horizonSpan,segments).map(Math.fround),span,waterY,sampleHeight:sampleVisualHeight,profile};
}
const close=(a,b,eps=1e-9)=>assert.ok(Math.abs(a-b)<eps,`${a} != ${b}`);

test('crest criterion rejects troughs, flat elevated water and non-crest steep faces',()=>{
 const directions=[{dx:1,dz:0},{dx:0,dz:1}];
 for(const field of [()=>-.4,()=>.8,(x)=>.65+x*.1])assert.equal(crestCandidate(field,directions,0,0,0,amp),null);
 assert.equal(crestCandidate(()=>.9,directions,0,0,0,0),null);
 const crest=crestCandidate((x,z)=>.8-x*x-z*z,directions,0,0,0,amp);
 assert.ok(crest&&crest.curvature>.045&&crest.steepness>.047);
});
test('particle height follows the exact indexed ocean triangle, including its diagonal',()=>{
 const heights=new Map([['0,0',0],['1,0',1],['0,1',2],['1,1',8]]),height=(x,z)=>heights.get(x+','+z);
 close(waterTriangleHeight([0,1],.2,.3,height),.8);
 close(waterTriangleHeight([0,1],.75,.75,height),4.75);
 close(waterTriangleHeight([0,1],.5,.5,height),1.5);
});
test('deterministic clustered crest emission, finite lifetime, drift and all-phase footprint exclusion for both profiles',()=>{
 for(const profile of ['desktop','mobile']){
  const cfg=config(profile),sampler=createFoamSampler(cfg),other=createFoamSampler(cfg);let peak=0,minimum=Infinity,emitters=0;
  assert.equal(sampler.cap,foamProfiles[profile].cap);
  assert.throws(()=>createFoamSampler({...cfg,profile:'unknown'}),/Unknown foam/);
  for(const [t,a] of [[NaN,amp],[-1,amp],[0,NaN],[0,-.1]])assert.throws(()=>sampler.frame(t,a),/Invalid foam/);
  assert.deepEqual(sampler.frame(0,0),{particles:[],emitters:0});
  for(let time=.17;time<16;time+=.23){
   const frame=sampler.frame(time,amp),pts=frame.particles;
   assert.equal(sampler.frame(time,amp),frame,'no repeated simulation work at a frozen render time');
   assert.ok(pts.length<=sampler.cap&&frame.emitters<=pts.length);
   peak=Math.max(peak,pts.length);minimum=Math.min(minimum,pts.length);emitters=Math.max(emitters,frame.emitters);
   const perEmitter=new Map();
   for(const p of pts){
    assert.ok(p.age>0&&p.age<p.lifetime&&p.lifetime<=foamMaxLifetime&&p.opacity>0&&p.opacity<.5);
    close(p.x,p.spawnX+p.vx*p.age);close(p.z,p.spawnZ+p.vz*p.age);
    assert.ok(Math.hypot(p.spawnX-p.crestX,p.spawnZ-p.crestZ)<.35,'correlated crest-local birth');
    const origin=crestCandidate(waveField,noiseOctaves,p.crestX,p.crestZ,p.time,amp);assert.ok(origin);close(origin.center,p.crestHeight);close(origin.curvature,p.crestCurvature);close(origin.steepness,p.crestSteepness);
    // Conservative circle/line clearance: the full sprite and its complete
    // drift segment remain outside all actual module footprints and guard.
    assert.ok(foamPointClear(p.spawnX,p.spawnZ,cfg.envelope,p.size+Math.hypot(p.vx,p.vz)*p.lifetime));
    assert.ok(foamPointClear(p.x,p.z,cfg.envelope,p.size));
    assert.ok(Math.hypot(p.x,p.z)<=span*.36);
    const exact=waterTriangleHeight(cfg.axis,p.x,p.z,(x,z)=>sampleVisualHeight(x,z,time,amp,span,cfg.envelope));
    close(p.y,waterY+exact+foamSurfaceLift);assert.ok(p.y<=waterY+amp+foamSurfaceLift+1e-8);
    perEmitter.set(p.emitter,(perEmitter.get(p.emitter)??0)+1);
   }
   assert.equal(perEmitter.size,frame.emitters);assert.ok([...perEmitter.values()].every(n=>n<=3));
  }
  assert.ok(peak>(profile==='desktop'?40:20)&&emitters>10&&minimum<peak,JSON.stringify({profile,peak,minimum,emitters}));
  const direct=other.frame(5.31,amp);assert.deepEqual(sampler.frame(5.31,amp),direct,'seek/backward time and arbitrary prior frames deterministic');
  assert.deepEqual(sampler.frame(5.31,0),{particles:[],emitters:0});assert.deepEqual(sampler.frame(5.31,amp),direct,'motion reset cannot retain stale particles');
  assert.deepEqual(other.frame(9999.65,amp),createFoamSampler(cfg).frame(9999.65,amp),'large gap has bounded deterministic reconstruction');
  const hull=cfg.envelope.rects[0];assert.equal(foamPointClear((hull.minX+hull.maxX)/2,(hull.minZ+hull.maxZ)/2,cfg.envelope),false);
  console.log('WORLD_CREST_FOAM',profile,{peak,minimum,emitters,cap:sampler.cap});
 }
});
test('one bounded dynamic point draw renders foam without changing triangles, disables cleanly and disposes idempotently',()=>{
 for(const compact of [false,true]){
  const sea=createVisualOcean(layout,{compact,roots}),{foam}=sea,{object}=foam;
  assert.equal(sea.objects.length,1);assert.equal(sea.triangleCount,compact?56448:86528);
  assert.ok(object.isPoints);assert.equal(object.material.depthTest,true);assert.equal(object.material.depthWrite,false);assert.equal(object.material.transparent,true);
  assert.equal(object.geometry.attributes.position.count,foam.cap);assert.equal(object.geometry.drawRange.count,0);assert.equal(object.visible,false);
  const visible=foam.update(4.91,amp,844);assert.ok(visible.particles>0&&visible.particles<=foam.cap&&visible.emitters>0);
  assert.equal(object.geometry.drawRange.count,visible.particles);assert.equal(object.visible,true);assert.equal(object.material.uniforms.pixelHeight.value,844);
  const pos=object.geometry.attributes.position;for(let i=0;i<visible.particles;i++)assert.ok(Number.isFinite(pos.getY(i)));
  assert.deepEqual(foam.update(4.91,0,844),{particles:0,emitters:0});assert.equal(object.visible,false);assert.equal(object.geometry.drawRange.count,0);
  foam.dispose();foam.dispose();assert.deepEqual(foam.update(5,amp,844),{particles:0,emitters:0});
  sea.objects[0].geometry.dispose();sea.material.dispose();
 }
});

test('birth buckets and exact water vertices are not resampled redundantly across render frames',()=>{
 const cfg=config('desktop');let births=0,heights=0;const sampled=new Set();
 const sampler=createFoamSampler({...cfg,field(...args){births++;return cfg.field(...args)},sampleHeight(x,z,...args){const key=x+','+z;assert.ok(!sampled.has(key),'same mesh vertex sampled twice in one frame');sampled.add(key);heights++;return cfg.sampleHeight(x,z,...args)}});
 const a=sampler.frame(1.01,amp),birthCount=births;assert.ok(a.particles.length>0&&birthCount>0&&heights<a.particles.length*3);
 sampled.clear();heights=0;const b=sampler.frame(1.05,amp);assert.equal(births,birthCount,'no new crest work inside same fixed birth bucket');assert.ok(heights<b.particles.length*3);
 const oldHeights=heights;assert.equal(sampler.frame(1.05,amp),b);assert.equal(heights,oldHeights);
 sampled.clear();sampler.frame(1.25,amp);assert.ok(births>birthCount,'new bucket generates fresh candidates');
});
