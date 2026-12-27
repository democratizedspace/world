// Native disclosure semantics retain keyboard and non-JS link access.
const details=[...document.querySelectorAll('.world-nav details')];
function close(menu,restore=false){if(!menu.open)return;menu.open=false;if(restore)menu.querySelector('summary')?.focus();}
for(const menu of details){menu.addEventListener('keydown',event=>{if(event.key==='Escape'&&menu.open){event.preventDefault();event.stopPropagation();close(menu,true);}});menu.addEventListener('toggle',()=>{if(menu.open)for(const other of details)if(other!==menu)close(other);});}
document.addEventListener('pointerdown',event=>{for(const menu of details)if(!menu.contains(event.target))close(menu);});
matchMedia('(max-width: 700px)').addEventListener('change',()=>details.forEach(menu=>close(menu)));
