import {Box3,Vector3} from 'three';
// A conservative view-space bound for the actual composed model. Never use
// the unbounded visual ocean as a dry-geometry depth/near estimate.
export function depthRange(camera,box){
 camera.updateMatrixWorld(true);
 let nearest=Infinity,farthest=-Infinity;
 for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z]){
  const distance=-new Vector3(x,y,z).applyMatrix4(camera.matrixWorldInverse).z;
  nearest=Math.min(nearest,distance);farthest=Math.max(farthest,distance);
 }
 return {nearest,farthest};
}
export function inspectionNear(camera,worldBox,waterY,overview){
 if(!overview||worldBox.isEmpty())return .1;
 const {nearest}=depthRange(camera,worldBox);
 // Only tighten the near plane if the entire dry model is well beyond it
 // and the eye is high enough that the visible water is also safely clear.
 const candidate=Math.min(nearest/8,(camera.position.y-waterY)/4,1.5);
 return Math.max(.1,candidate);
}
export function drySceneBox(scene){
 scene.updateMatrixWorld(true);const box=new Box3();
 scene.traverseVisible(o=>{
  if(o.isMesh&&!['ocean-near','ocean-horizon'].includes(o.name)){
   // setFromObject includes children; current dry assets have mesh leaves.
   // Use local geometry bounds transformed once, avoiding hidden children.
   if(o.isInstancedMesh){o.computeBoundingBox();if(o.boundingBox)box.union(o.boundingBox.clone().applyMatrix4(o.matrixWorld));}
   else{if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();box.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld));}
  }
 });
 return box;
}
