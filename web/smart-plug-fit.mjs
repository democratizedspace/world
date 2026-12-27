import {Box3,Vector3} from 'three';

// This is a visual mating check against the authored outlet reference, NOT
// a socket/connector geometry or electrical certification. Actual prong
// recesses are not modeled; the fixture's socket markers are symbolic.
export function alignSmartPlugOutlet(plug,outlet) {
  const mount=plug.getObjectByName('Outlet_mount');
  const socket=outlet.getObjectByName('socket-upper-visual');
  const lower=outlet.getObjectByName('socket-lower-visual');
  const shell=plug.getObjectByName('Housing_shell');
  const prongs=plug.getObjectByName('Plug_prongs');
  if(!mount||!socket||!lower||!shell?.isMesh||!prongs?.isMesh)throw Error('Smart plug or outlet anchor absent');
  plug.updateMatrixWorld(true);outlet.updateMatrixWorld(true);
  const anchor=mount.getWorldPosition(new Vector3());
  if(anchor.length()>1e-7)throw Error('Mounted plug anchor must equal its identity root');
  outlet.position.add(anchor.clone().sub(socket.getWorldPosition(new Vector3())));outlet.updateMatrixWorld(true);
  const fixture=new Box3().setFromObject(outlet,true),housing=new Box3().setFromObject(shell,true),pins=new Box3().setFromObject(prongs,true);
  const gap=housing.min.z-fixture.max.z;
  if(socket.getWorldPosition(new Vector3()).distanceTo(anchor)>1e-7||gap< -1e-7||gap>.001||housing.max.z<=fixture.max.z||pins.min.z>=fixture.max.z||pins.max.z<anchor.z||housing.min.y<=lower.getWorldPosition(new Vector3()).y+.022||housing.max.y>fixture.max.y+.002||housing.min.x<fixture.min.x-.003||housing.max.x>fixture.max.x+.003)throw Error('Visual wall attachment does not align');
  return {gap,fixtureBounds:fixture,housingBounds:housing,prongBounds:pins};
}
