import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const status = document.querySelector('#status');
const viewport = document.querySelector('#viewport');
try {
  const versionResponse = await fetch('/.build/world-version.json', {cache:'no-store'});
  if (!versionResponse.ok) throw new Error('World version metadata unavailable');
  const version = await versionResponse.json();
  if (version?.name !== '@democratizedspace/world' || Object.keys(version).length!==2 || typeof version.version !== 'string' || !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.test(version.version)) throw new Error('World version metadata invalid');
  document.querySelector('#app-version').textContent = 'World v' + version.version;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#091c28');
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
  camera.position.set(3, 2.2, 3.5);
  camera.lookAt(0, 0.35, 0);
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  viewport.append(renderer.domElement);
  scene.add(new THREE.HemisphereLight(0xe6fcff, 0x2d4249, 2));
  const key = new THREE.DirectionalLight(0xffeee3, 3);
  key.position.set(2, 5, 4);
  scene.add(key);
  const { scene: asset } = await new GLTFLoader().loadAsync('/.build/pipeline-fixture.glb');
  scene.add(asset);
  const root = asset.getObjectByName('FixtureRoot');
  if (root?.userData.world_asset_id !== 'pipeline-fixture') throw new Error('Asset ID missing');
  if (root.getWorldPosition(new THREE.Vector3()).length() > 0.001) {
    throw new Error('Asset root pivot drift');
  }
  const bounds = new THREE.Box3().setFromObject(asset);
  const size = bounds.getSize(new THREE.Vector3());
  if (size.distanceTo(new THREE.Vector3(2, 0.8, 1)) > 0.001 || Math.abs(bounds.min.y) > 0.001) {
    throw new Error('Asset bounds or ground pivot drift');
  }
  const meshes = [];
  asset.traverse(object => { if (object.isMesh) meshes.push(object); });
  // Preserve the generator's node assignments and linear PBR material values.
  const deck = { name: 'Deck', color: [0.22, 0.38, 0.34], metalness: 0.15, roughness: 0.64 };
  const frame = { name: 'Frame', color: [0.62, 0.68, 0.72], metalness: 0.75, roughness: 0.32 };
  const expected = new Map([['DeckPanel', deck], ['Support', frame], ['SupportRight', frame]]);
  const near = (actual, wanted) => Number.isFinite(actual) && Math.abs(actual - wanted) < 0.001;
  if (meshes.length !== expected.size || new Set(meshes.map(mesh => mesh.name)).size !== expected.size) {
    throw new Error('Asset mesh names or count drift');
  }
  for (const mesh of meshes) {
    const wanted = expected.get(mesh.name);
    const material = mesh.material;
    if (!wanted || !material?.isMeshStandardMaterial || material.name !== wanted.name ||
        !near(material.metalness, wanted.metalness) || !near(material.roughness, wanted.roughness) ||
        !material.color.toArray().every((value, index) => near(value, wanted.color[index]))) {
      throw new Error(`Asset material assignment or PBR drift: ${mesh.name}`);
    }
  }

  function render() {
    renderer.setSize(viewport.clientWidth, viewport.clientHeight, false);
    camera.aspect = viewport.clientWidth / viewport.clientHeight;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
    const gl = renderer.getContext();
    const sample = new Uint8Array(4);
    gl.readPixels(Math.floor(gl.drawingBufferWidth / 2), Math.floor(gl.drawingBufferHeight / 2), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, sample);
    status.dataset.drawnTriangles = String(renderer.info.render.triangles);
    status.dataset.centerPixel = Array.from(sample).join(',');
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, sample);
    status.dataset.backgroundPixel = Array.from(sample).join(',');
  }
  new ResizeObserver(render).observe(viewport);
  render();
  status.textContent = 'Asset loaded · 2 m × 1 m deck · GLB 2.0';
  status.dataset.state = 'ready';
  status.dataset.meshes = String(meshes.length);
} catch (error) {
  status.textContent = 'Asset could not be loaded';
  if (document.querySelector('#app-version').textContent === 'Version loading…') document.querySelector('#app-version').textContent = 'Version unavailable';
  status.dataset.state = 'error';
  console.error(error);
}
