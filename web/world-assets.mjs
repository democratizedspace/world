// Explicit relative URLs let native ESM and host bundlers resolve the packed
// artifact at its real nested deployment path. No caller-supplied URL is used.
const paths=Object.freeze({
  'assets/manifests/battery-pack-200wh.json':new URL('../assets/manifests/battery-pack-200wh.json',import.meta.url).href,
  'assets/manifests/floating-homestead.json':new URL('../assets/manifests/floating-homestead.json',import.meta.url).href,
  'assets/manifests/fused-cable-kit.json':new URL('../assets/manifests/fused-cable-kit.json',import.meta.url).href,
  'assets/manifests/homestead-layout.json':new URL('../assets/manifests/homestead-layout.json',import.meta.url).href,
  'assets/manifests/portable-solar-panel.json':new URL('../assets/manifests/portable-solar-panel.json',import.meta.url).href,
  'assets/manifests/small-solar-enclosure.json':new URL('../assets/manifests/small-solar-enclosure.json',import.meta.url).href,
  'assets/manifests/smart-plug.json':new URL('../assets/manifests/smart-plug.json',import.meta.url).href,
  'assets/manifests/solar-charge-controller.json':new URL('../assets/manifests/solar-charge-controller.json',import.meta.url).href,
  'assets/manifests/wall-outlet.json':new URL('../assets/manifests/wall-outlet.json',import.meta.url).href,
  'assets/runtime/battery-pack-200wh-default.glb':new URL('../assets/runtime/battery-pack-200wh-default.glb',import.meta.url).href,
  'assets/runtime/floating_homestead.glb':new URL('../assets/runtime/floating_homestead.glb',import.meta.url).href,
  'assets/runtime/fused-cable-kit-default.glb':new URL('../assets/runtime/fused-cable-kit-default.glb',import.meta.url).href,
  'assets/runtime/homestead-common.glb':new URL('../assets/runtime/homestead-common.glb',import.meta.url).href,
  'assets/runtime/homestead-dock.glb':new URL('../assets/runtime/homestead-dock.glb',import.meta.url).href,
  'assets/runtime/homestead-garage.glb':new URL('../assets/runtime/homestead-garage.glb',import.meta.url).href,
  'assets/runtime/homestead-garden.glb':new URL('../assets/runtime/homestead-garden.glb',import.meta.url).href,
  'assets/runtime/homestead-maintenance.glb':new URL('../assets/runtime/homestead-maintenance.glb',import.meta.url).href,
  'assets/runtime/portable-solar-panel-deployed.glb':new URL('../assets/runtime/portable-solar-panel-deployed.glb',import.meta.url).href,
  'assets/runtime/small-solar-enclosure-closed.glb':new URL('../assets/runtime/small-solar-enclosure-closed.glb',import.meta.url).href,
  'assets/runtime/small-solar-enclosure-open-empty.glb':new URL('../assets/runtime/small-solar-enclosure-open-empty.glb',import.meta.url).href,
  'assets/runtime/smart-plug-loose.glb':new URL('../assets/runtime/smart-plug-loose.glb',import.meta.url).href,
  'assets/runtime/smart-plug-mounted.glb':new URL('../assets/runtime/smart-plug-mounted.glb',import.meta.url).href,
  'assets/runtime/solar-charge-controller-default.glb':new URL('../assets/runtime/solar-charge-controller-default.glb',import.meta.url).href,
  'assets/runtime/wall-outlet-default.glb':new URL('../assets/runtime/wall-outlet-default.glb',import.meta.url).href,
});
export const worldAssetPaths=Object.freeze(Object.keys(paths));
export function worldAssetURL(path){if(typeof path!=='string'||!Object.hasOwn(paths,path))throw Error('Unknown World runtime asset');return paths[path];}

// Canonical ID binding, never an authority/inventory. Only item-family IDs
// from the checked-in manifests; fixed wall outlet cannot be claimed as an
// owned item. Unplaced counts use the loose/default example variant.
const previewFamilies=Object.freeze({
  'a5395e29-1862-4eb7-8517-5d161635e032':Object.freeze({assetId:'smart-plug',variant:'loose',manifest:'assets/manifests/smart-plug.json',runtime:'assets/runtime/smart-plug-loose.glb',sha256:'e4d060dfaae4c68417c7c20ff4122ef704e0eb729dcbd1ae03f72906c686e1a6'}),
  'cfe87611-623a-45b0-9243-422cd8a73a16':Object.freeze({assetId:'battery-pack-200wh',variant:'default',manifest:'assets/manifests/battery-pack-200wh.json',runtime:'assets/runtime/battery-pack-200wh-default.glb',sha256:'a3816cd17515ea09c925bfcbfe8b4a9119cdbd5343d5ac8fce2979ca5545adbb'}),
  '02b32152-a7b2-458e-9643-7b754c722165':Object.freeze({assetId:'portable-solar-panel',variant:'deployed',manifest:'assets/manifests/portable-solar-panel.json',runtime:'assets/runtime/portable-solar-panel-deployed.glb',sha256:'b868ce20e06f1552e4a574d90021df05acc2e136a1f341a548141f49e27927b1'}),
  '67a682f8-a8a4-4a14-8806-5ccd3620fd3b':Object.freeze({assetId:'solar-charge-controller',variant:'default',manifest:'assets/manifests/solar-charge-controller.json',runtime:'assets/runtime/solar-charge-controller-default.glb',sha256:'c9f230ba0ca85b6ce0748a99481c55e7a9c9feb26dad20ed62af2724324bb74e'}),
  '3720a674-e205-4950-aa1d-b10dca1885ca':Object.freeze({assetId:'small-solar-enclosure',variant:'closed',manifest:'assets/manifests/small-solar-enclosure.json',runtime:'assets/runtime/small-solar-enclosure-closed.glb',sha256:'4d9557858def8cc396ea29d1b8b5083caa121c881a0add112a97b34a00fa65ab'}),
  '0ccc4a37-b719-4f7c-ba73-9e4becdcd778':Object.freeze({assetId:'fused-cable-kit',variant:'default',manifest:'assets/manifests/fused-cable-kit.json',runtime:'assets/runtime/fused-cable-kit-default.glb',sha256:'eb4a3b714a040b27062f4631feb0d3a283ef321922a89b6a8ecff78725c92be1'}),
});
export const worldPreviewItems=previewFamilies;
export function previewItem(itemId,assetId){const item=Object.hasOwn(previewFamilies,itemId)?previewFamilies[itemId]:null;return item?.assetId===assetId?item:null;}
const validSha=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
export async function worldAssetBytes(path,{signal,fetcher=fetch}={}){
 const url=worldAssetURL(path),response=await fetcher(url,{cache:'no-store',signal,redirect:'error'});
 if(!response?.ok)throw Error('World runtime asset unavailable');
 return response.arrayBuffer();
}
export async function worldAssetJson(path,options){return JSON.parse(new TextDecoder().decode(await worldAssetBytes(path,options)));}
export async function verifyWorldBytes(bytes,expected){
 if(!validSha(expected))throw Error('Missing qualified World asset hash');
 const actual=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
 if(actual!==expected)throw Error('World asset hash mismatch');
 return bytes;
}
// GLTFLoader.parseAsync itself may finish after fetch cancellation. Its
// decoded scene belongs to the same lifetime even when that lifetime ended.
export async function loadWorldGltf(path,expected,{lifetime,resources,loader,fetcher=fetch}){
 const bytes=await verifyWorldBytes(await worldAssetBytes(path,{signal:lifetime.signal,fetcher}),expected);lifetime.check();
 // All source-qualified GLBs are self-contained. Never allow a corrupted or
 // externally referring GLB to initiate unrelated URI loads.
 const view=new DataView(bytes);if(bytes.byteLength<20||view.getUint32(0,true)!==0x46546c67||view.getUint32(4,true)!==2||view.getUint32(8,true)!==bytes.byteLength||view.getUint32(16,true)!==0x4e4f534a||view.getUint32(12,true)>bytes.byteLength-20)throw Error('Invalid World GLB');
 const descriptor=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,20,view.getUint32(12,true))));
 if([...(descriptor.buffers??[]),...(descriptor.images??[])].some(v=>Object.hasOwn(v,'uri')))throw Error('External World GLB resource forbidden');
 if(descriptor.scenes?.length!==1)throw Error('Expected a single owned World GLB scene');
 const gltf=await loader.parseAsync(bytes,new URL('.',worldAssetURL(path)).href);
 lifetime.own(()=>resources.object(gltf.scene));lifetime.check();
 return gltf;
}
