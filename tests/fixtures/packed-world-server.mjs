import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {join,extname} from 'node:path';
import {once} from 'node:events';
import {preparePackedWorld} from './packed-world.mjs';
const prefix='/nested/deps/@democratizedspace/world/',depPrefix='/nested/deps/';
export async function startPackedWorldServer(){
 const proof=preparePackedWorld(),allowed=new Map(proof.receipt.files.map(({path})=>[prefix+path,join(proof.installed,path)]));
 allowed.set('/nested/host/quest/','tests/fixtures/packed-world-host.html');
 allowed.set('/nested/host/quest/packed-world-host.mjs','tests/fixtures/packed-world-host.mjs');
 allowed.set(depPrefix+'stats.js/src/Stats.js',join(proof.consumer,'node_modules/stats.js/src/Stats.js'));
 const types={'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.json':'application/json','.glb':'model/gltf-binary','.css':'text/css'};
 const server=createServer(async(req,res)=>{
  try{
   if(req.method!=='GET'||typeof req.url!=='string'||!req.url.startsWith('/')||req.url.startsWith('//'))return res.writeHead(404).end();
   const path=new URL(req.url,'http://127.0.0.1').pathname;
   const three=/^\/nested\/deps\/three\/(?:build|examples\/jsm)\/[a-zA-Z0-9_./-]+\.js$/.test(path)&&!path.split('/').includes('..');
   const file=allowed.get(path)??(three?join(proof.consumer,'node_modules',path.slice(depPrefix.length)):null);
   if(!file)return res.writeHead(404).end();
   res.writeHead(200,{'Content-Type':types[extname(file)]??'application/octet-stream','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(await readFile(file));
  }catch{if(!res.headersSent)res.writeHead(404);res.end();}
 });
 try{server.listen(0,'127.0.0.1');await once(server,'listening');return {url:'http://127.0.0.1:'+server.address().port+'/nested/host/quest/',async stop(){await new Promise(resolve=>server.close(resolve));proof.cleanup();}};}catch(error){proof.cleanup();throw error;}
}
