import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import {itemVariants} from '../web/item-catalog.mjs';

const allowed = new Map([
  ['/', 'web/index.html'],
  ['/starter/', 'web/starter.html'], ['/items/', 'web/items.html'],
  ['/about','web/about.html'], ['/about/','web/about.html'], ['/web/about.js','web/about.js'],
  ['/licenses/stats.js.txt','docs/licenses/stats.js.txt'], ['/web/performance-overlay.mjs','web/performance-overlay.mjs'], ['/node_modules/stats.js/src/Stats.js','node_modules/stats.js/src/Stats.js'],
  ['/web/world-navigation.css','web/world-navigation.css'], ['/web/world-navigation.mjs','web/world-navigation.mjs'],
  ...['world-favicon.svg','world-favicon-16.png','world-favicon-32.png'].map(name=>[`/assets/branding/${name}`,`assets/branding/${name}`]),
  ['/starter', 'web/starter.html'],
  ['/explore','web/explore.html'],
  ['/explore/','web/explore.html'],
  ['/homestead/','web/homestead.html'],
  ['/web/visual-ocean.mjs','web/visual-ocean.mjs'],
  ['/web/crest-foam.mjs','web/crest-foam.mjs'],
  ['/web/explore.js','web/explore.js'],
  ...['explore-runtime','world-lifetime','world-assets'].map(id=>['/web/'+id+'.mjs','web/'+id+'.mjs']),
  ['/web/explore-motion.mjs','web/explore-motion.mjs'],
  ['/web/grounded-jump.mjs','web/grounded-jump.mjs'],
  ['/web/explore-layout.mjs','web/explore-layout.mjs'],
 ['/web/door-motion.mjs','web/door-motion.mjs'],
  ['/web/explore-shell.mjs','web/explore-shell.mjs'],
  ['/web/shell-presentation.mjs','web/shell-presentation.mjs'],
  ...['depth-audit','depth-camera','depth-diagnostics'].map(id=>['/web/'+id+'.mjs','web/'+id+'.mjs']),
  ['/assets/manifests/floating-homestead.json','assets/manifests/floating-homestead.json'],
  ['/items', 'web/items.html'],
  ['/homestead', 'web/homestead.html'],
  ['/web/homestead.js', 'web/homestead.js'],
  ['/assets/manifests/homestead-layout.json', 'assets/manifests/homestead-layout.json'],
  ['/assets/runtime/floating_homestead.glb','assets/runtime/floating_homestead.glb'],
  ...['common','garage','garden','maintenance','dock'].map(id => [`/assets/runtime/homestead-${id}.glb`,`assets/runtime/homestead-${id}.glb`]),
  ['/web/items.js', 'web/items.js'],
  ['/web/item-catalog.mjs', 'web/item-catalog.mjs'],
  ['/web/smart-plug-fit.mjs', 'web/smart-plug-fit.mjs'],
  ...itemVariants.flatMap(v=>[[`/${v.manifest}`,v.manifest],[`/${v.runtime}`,v.runtime]]),
  ['/web/starter.js', 'web/starter.js'],
  ['/web/starter-camera.mjs', 'web/starter-camera.mjs'],
  ['/.build/floating_homestead.glb', '.build/floating_homestead.glb'],
  ['/web/main.js', 'web/main.js'],
  ['/web/semver.mjs', 'web/semver.mjs'],
  ['/.build/pipeline-fixture.glb', '.build/pipeline-fixture.glb'],
  ['/.build/world-version.json', '.build/world-version.json'],
]);
const types = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.html': 'text/html', '.glb': 'model/gltf-binary', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.css':'text/css', '.txt':'text/plain' };
// Only the installed Three.js modules and the explicit synthetic fixture are served.
const server = createServer(async (req, res) => {
  let path;
  try {
    // Accept only origin-form request targets; malformed URLs must not reject
    // the async handler or turn into a request for an unrelated origin.
    if (typeof req.url !== 'string' || !req.url.startsWith('/') || req.url.startsWith('//')) {
      throw new Error('Invalid request target');
    }
    path = new URL(req.url, 'http://127.0.0.1').pathname;
  } catch {
    res.writeHead(400).end();
    return;
  }
  const three = /^\/node_modules\/three\/(?:build|examples\/jsm)\/[a-zA-Z0-9_./-]+\.js$/.test(path) && !path.split('/').includes('..');
  const file = allowed.get(path) || (three ? path.slice(1) : null);
  if (req.method !== 'GET' || !file) { res.writeHead(404).end(); return; }
  try {
    const data = await readFile(resolve(file));
    res.writeHead(200, { 'Content-Type': types[extname(file)], 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' });
    res.end(data);
  } catch { res.writeHead(404).end(); }
});
// Captures use a child-owned ephemeral port; the interactive preview keeps 4173.
const port=process.env.WORLD_PROOF_PORT===undefined?4173:Number(process.env.WORLD_PROOF_PORT);
if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Invalid WORLD_PROOF_PORT');
server.listen(process.argv.includes('--ephemeral') ? 0 : port, '127.0.0.1', () => {
  process.send?.({ type: 'proof-listening', port: server.address().port });
});
