// The same MIT-licensed stats.js 0.17.0 FPS monitor used by danielsmith.io.
// Begin/end count actual frames rendered by the caller while enabled.
import Stats from '/node_modules/stats.js/src/Stats.js';
const preferenceKey='dspace-world:fps-display';
export function createPerformanceOverlay(viewport,button){
 let enabled=false,stats=null;
 try{enabled=localStorage.getItem(preferenceKey)==='true'}catch{}
 const syncButton=()=>{button.setAttribute('aria-pressed',String(enabled));button.textContent=enabled?'FPS display: on':'FPS display: off';};
 function suspend(){if(stats){stats.dom.remove();stats=null}}
 function sync(active){
  if(!enabled||!active){suspend();return}
  if(stats)return;
  stats=new Stats();stats.showPanel(0);
  stats.dom.className='world-fps-display';stats.dom.dataset.worldFps='stats.js-0.17.0';
  stats.dom.setAttribute('aria-label','Frames per second performance monitor');
  stats.dom.setAttribute('role','img');stats.dom.style.position='absolute';stats.dom.style.pointerEvents='none';stats.dom.style.cursor='default';
  viewport.append(stats.dom);
 }
 function toggle(active){
  enabled=!enabled;
  try{localStorage.setItem(preferenceKey,String(enabled))}catch{}
  syncButton();sync(active);
 }
 syncButton();
 return {get active(){return stats!==null},sync,toggle,suspend,begin(){stats?.begin()},end(){stats?.end()}};
}
