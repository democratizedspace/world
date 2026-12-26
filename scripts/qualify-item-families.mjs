import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {readFileSync,realpathSync} from 'node:fs';
import {pinnedCatalog,validateItemFamilies} from './validate-item-family.mjs';
const [flag,catalog,...paths]=process.argv.slice(2);
if(flag!=='--catalog'||!catalog||!paths.length||paths.some(p=>!/^assets\/manifests\/[a-z0-9-]+\.json$/.test(p)))throw Error('Usage: node scripts/qualify-item-families.mjs --catalog <existing DSPACE checkout> assets/manifests/<family>.json [...]');
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const manifests=paths.map(p=>{const full=resolve(root,p);if(realpathSync(full)!==full)throw Error('Manifest symlink not allowed');return JSON.parse(readFileSync(full,'utf8'));});
console.log(await validateItemFamilies(manifests,{root,catalog:pinnedCatalog(resolve(catalog))}));
