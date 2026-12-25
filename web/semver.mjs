const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/;
export function parseVersion(value) {
  const match=typeof value==='string'&&SEMVER.exec(value);
  if(!match||match[0]!==value) throw new Error('Invalid SemVer: '+String(value));
  const pre=match[4]?.split('.')||[];
  if(pre.some(x=>/^\d+$/.test(x)&&x.length>1&&x.startsWith('0'))) throw new Error('Invalid numeric prerelease');
  return {core:match.slice(1,4).map(BigInt),pre};
}
