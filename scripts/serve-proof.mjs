import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname } from 'node:path';

const allowed = new Map([
  ['/', 'web/index.html'],
  ['/web/main.js', 'web/main.js'],
  ['/.build/pipeline-fixture.glb', '.build/pipeline-fixture.glb'],
]);
const types = { '.js': 'text/javascript', '.html': 'text/html', '.glb': 'model/gltf-binary' };
// Only the installed Three.js modules and the explicit synthetic fixture are served.
createServer(async (req, res) => {
  const path = new URL(req.url, 'http://127.0.0.1').pathname;
  const three = /^\/node_modules\/three\/(?:build|examples\/jsm)\/[a-zA-Z0-9_./-]+\.js$/.test(path) && !path.split('/').includes('..');
  const file = allowed.get(path) || (three ? path.slice(1) : null);
  if (req.method !== 'GET' || !file) { res.writeHead(404).end(); return; }
  try {
    const data = await readFile(resolve(file));
    res.writeHead(200, { 'Content-Type': types[extname(file)], 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' });
    res.end(data);
  } catch { res.writeHead(404).end(); }
}).listen(4173, '127.0.0.1');
