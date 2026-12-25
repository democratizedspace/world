import { readFileSync, lstatSync, realpathSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { validateChangelog, versionIdentity } from './release-version.mjs';

const root=realpathSync('.');
const identity=versionIdentity(JSON.parse(readFileSync('package.json')),JSON.parse(readFileSync('package-lock.json')));
validateChangelog(JSON.parse(readFileSync('docs/changelog.json')),identity.version,path=>{
  const full=resolve(root,path);
  if(!lstatSync(full).isFile()||!realpathSync(full).startsWith(root+sep+'docs'+sep+'images'+sep))throw new Error('Screenshot must be a regular local image');
  return readFileSync(full);
});
console.log('Validated World release '+identity.version+' and changelog');
