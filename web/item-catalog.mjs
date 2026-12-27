// Explicit, static inspection allowlist. These are geometry variants, not owned inventory.
export const itemFamilies = Object.freeze([
  {id:'wall-outlet', label:'Wall outlet',variants:[['default','Wall-mounted']]},
  {id:'smart-plug', label:'Smart plug',variants:[['mounted','Mounted'],['loose','Loose']]},
  {id:'battery-pack-200wh', label:'200 Wh battery pack',variants:[['default','Portable']]},
  {id:'portable-solar-panel', label:'Portable solar panel',variants:[['deployed','Deployed']]},
  {id:'solar-charge-controller', label:'Solar charge controller',variants:[['default','Mounted']]},
  {id:'small-solar-enclosure', label:'Small solar enclosure',variants:[['closed','Closed'],['open-empty','Open, empty']]},
  {id:'fused-cable-kit', label:'Fused cable kit',variants:[['default','Unconnected']]},
]);
export const itemVariants = itemFamilies.flatMap(f=>f.variants.map(([id,label])=>({
  family:f.id, id, label:`${f.label} · ${label}`, key:`${f.id}-${id}`,
  manifest:`assets/manifests/${f.id}.json`, runtime:`assets/runtime/${f.id}-${id}.glb`,
})));
