// Static, instance-local presentation markup. DOM construction avoids HTML
// string sinks, host interpolation and fixed IDs, including under Trusted Types.
const stylesheet=new URL('./world-embed.css',import.meta.url).href;
export function createEmbedShell(container,mode){
 const doc=container.ownerDocument;
 function node(tag,attributes={},...children){
  const element=doc.createElement(tag);
  for(const [name,value] of Object.entries(attributes))element.setAttribute(name,value);
  element.append(...children);return element;
 }
 const part=(tag,name,attributes={},...children)=>node(tag,{'data-world-part':name,...attributes},...children);
 const button=(name,label,attributes={})=>part('button',name,{type:'button',...attributes},label);
 const root=node('section',{class:'world-embed','data-world-mode':mode,'aria-label':mode==='quest-preview'?'World quest preview':'World immersive preview'});
 root.append(node('link',{rel:'stylesheet',href:stylesheet}));
 if(mode==='immersive-preview'){
  root.append(
   node('header',{},node('div',{},node('strong',{},'World · Read-only homestead'),part('div','status',{role:'status'},'Loading homestead…')),
    node('nav',{'aria-label':'Preview controls'},
     button('play-menu-btn','Settings',{'aria-label':'Open settings menu','aria-haspopup':'dialog'}),
     button('first','First person',{'aria-pressed':'true'}),button('god','God View',{'aria-pressed':'false'}),
     button('action','Interact',{hidden:''}),button('lock','Mouse: Free · Lock',{'aria-pressed':'false','aria-label':'Lock mouse'}),button('reset','Reset position'))),
   part('div','viewport',{tabindex:'0','aria-label':'Homestead preview canvas'},
    part('span','reticle',{'aria-hidden':'true'},'+'),button('interaction-prompt','',{hidden:''}),
    part('div','touchpads',{hidden:''},
     part('div','move-pad',{class:'pad',role:'group','aria-label':'Touch movement joystick'},node('span',{class:'knob'}),node('b',{},'Move')),
     part('div','look-pad',{class:'pad',role:'group','aria-label':'Touch look pad'},node('span',{},'Drag to look')),
     button('sprint-pad','Sprint (hold)',{'aria-label':'Hold to sprint','aria-pressed':'false'}),
     button('jump-pad','Jump',{'aria-label':'Jump'}))),
   node('footer',{},node('p',{},'Focus the view to move · WASD · Shift sprint · Space jump · arrows or drag look · V God View · M free cursor · Escape settings. Only the host controls quest state and doors.'),part('p','location',{'aria-live':'polite'},'Bedroom')),
   part('dialog','play-menu',{'aria-label':'Play settings'},node('h2',{},'Preview settings'),part('p','app-version',{},'World version loading…'),node('p',{},'Preview paused. Resume or press Escape to return.'),
    node('div',{class:'menu-actions'},button('play-return','Resume play'),button('touch','Touch controls: off',{'aria-pressed':'false'}),button('fps','FPS display: off',{'aria-pressed':'false'}),button('shell-mode','Shell: Cutaway',{'aria-pressed':'false'}))));
 }else root.append(node('div',{class:'world-preview-frame','aria-hidden':'true'}),node('div',{class:'world-preview-label',role:'status'},'Waiting for an authorized preview…'));
 container.append(root);return root;
}
