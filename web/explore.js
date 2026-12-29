import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {parseVersion} from './semver.mjs';
import {clearAt,look,getForward,viewMix,eyeHeight,radius,analog,movementInput} from './explore-motion.mjs';
import {advancePlayer,createGroundedPlayer,jumpLayout} from './grounded-jump.mjs';
import {connectedLayout,roomAt} from './explore-layout.mjs';
import {defaults,setMode,cameraFrame} from './starter-camera.mjs';
import {createVisualOcean} from './visual-ocean.mjs';
import {createPerformanceOverlay} from './performance-overlay.mjs';
import {createPlayerShell,syncDoorVisuals,exteriorMeshesFor,setPlayRevealVisibility,createGodMarker} from './explore-shell.mjs';
import {doorTarget,nearbyDoorTarget,advanceDoor,toggleDoor,resetDoor,overviewFrame} from './door-motion.mjs';
import {createShellPresentation,labelShellMode,readShellMode,writeShellMode,shellModeStorage,reportShellPresentation} from './shell-presentation.mjs';
const viewport=document.querySelector('#viewport'),status=document.querySelector('#status'),locationLabel=document.querySelector('#location');
const buttons={first:document.querySelector('#first'),god:document.querySelector('#god'),action:document.querySelector('#action'),lock:document.querySelector('#lock'),touch:document.querySelector('#touch')},reticle=document.querySelector('#reticle'),prompt=document.querySelector('#interaction-prompt'),touchpads=document.querySelector('#touchpads'),sprintButton=document.querySelector('#sprint-pad'),jumpButton=document.querySelector('#jump-pad');
try{
 const [meta,m,homesteadResponse]=await Promise.all(['/.build/world-version.json','/assets/manifests/floating-homestead.json','/assets/manifests/homestead-layout.json'].map(url=>fetch(url,{cache:'no-store'})));
 if(!meta.ok||!m.ok||!homesteadResponse.ok)throw Error('Missing prototype metadata');
 const version=await meta.json(),manifest=await m.json(),homestead=await homesteadResponse.json();
 if(version?.name!=='@democratizedspace/world'||Object.keys(version).length!==2)throw Error('Invalid version identity');parseVersion(version.version);
 document.querySelector('#app-version').textContent='World v'+version.version;
 const loader=new GLTFLoader(),source=await loader.loadAsync('/'+homestead.starter.runtime),loaded=new Map();
 await Promise.all(homestead.modules.map(async mod=>{const g=await loader.loadAsync('/'+mod.runtime);let count=0;g.scene.traverse(o=>{if(o.isMesh)count++});if(count!==mod.meshCount||!g.scene.getObjectByName(mod.root)||!mod.anchors.every(a=>g.scene.getObjectByName(a.node)))throw Error('Module shape mismatch');g.scene.name=mod.id;g.scene.position.fromArray(mod.origin);g.scene.updateMatrixWorld(true);loaded.set(mod.id,g)}));
 const layout=await connectedLayout(homestead,manifest,source,loaded,radius);let player=createGroundedPlayer(manifest.anchors.spawn);
 if(!clearAt(player.x,player.z,layout))throw Error('Blocked spawn');
 const scene=new THREE.Scene(),interiorBackground=new THREE.Color('#163642'),seaBackground=new THREE.Color('#86bdc9');scene.background=interiorBackground;const seaFog=new THREE.FogExp2('#a5c7cc',.0035);
 source.scene.name='bedroom';const geometry=new Map([['bedroom',source.scene],...Array.from(loaded,([id,g])=>[id,g.scene])]);scene.add(...geometry.values());const exteriorMeshes=exteriorMeshesFor(geometry);
 scene.add(new THREE.HemisphereLight(0xe4fbff,0x62716b,2.3));const light=new THREE.DirectionalLight(0xffe2bb,2.9);light.position.set(4,9,6);scene.add(light);
 const fill=new THREE.DirectionalLight(0x99ccff,1.5);fill.position.set(-5,4,-3);scene.add(fill);
 // Presentation shell shares the exact geometry builder with the depth audit.
 const {shell,roomShells,corridorShells,doorGroups}=createPlayerShell(layout);scene.add(shell,...[...doorGroups.values()].map(g=>g.root));
 const jumping=jumpLayout(layout,[...geometry.values()],shell,homestead.ocean,manifest.anchors.spawn);
 const shellPresentation=createShellPresentation({shell,geometry,rooms:layout.rooms,floorY:layout.floorY});
 const marker=createGodMarker();scene.add(marker.root);const godHeading=setMode(defaults(),'god').yaw;
 const shellStorage=shellModeStorage(),shellButton=document.querySelector('#shell-mode');let shellMode=readShellMode(shellStorage);labelShellMode(shellButton,shellMode);
 shellButton.onclick=()=>{shellMode=shellMode==='cutaway'?'full':'cutaway';writeShellMode(shellStorage,shellMode);labelShellMode(shellButton,shellMode);draw()};
 const dockConnection=layout.connections.find(c=>c.a==='dock'||c.b==='dock')?.id;
 const raycaster=new THREE.Raycaster(),rayOrigin=new THREE.Vector3(),rayDirection=new THREE.Vector3();let targetKey='',targetDoor=null;
 const sea=createVisualOcean(homestead,{roots:[...geometry.values()],compact:matchMedia('(max-width: 700px), (pointer: coarse)').matches});status.dataset.oceanProfile=sea.profile;status.dataset.oceanTriangles=String(sea.triangleCount);scene.add(...sea.objects,sea.foam.object);status.dataset.foamCap=String(sea.foam.cap);let revealed=false,seaTime=0;
 const renderer=new THREE.WebGLRenderer({antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.13;viewport.prepend(renderer.domElement);
 const pcam=new THREE.PerspectiveCamera(66,1,.05,2200),ocam=new THREE.OrthographicCamera(-1,1,1,-1,.05,2200),camera=new THREE.PerspectiveCamera(66,1,.05,2200);
 const firstRotation=new THREE.Quaternion(),godRotation=new THREE.Quaternion(),fp=new THREE.Vector3(),gp=new THREE.Vector3(),target=new THREE.Vector3();
 const keys=new Set(),sprintKeys=new Set(),shifts=new Set(['ShiftLeft','ShiftRight']),moves=new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight']);
 let desired='first',blend=0,transition=null,frame=null,previous=null,pointer=null,lastW=0,lastH=0,windowActive=true,lockWanted=false,lockAttempt=0,sprinting=false;
 const compactTouchLook=matchMedia('(max-width: 700px), (pointer: coarse)');
 let room='bedroom',moveTouch=null,lookTouch=null,sprintTouch=null,jumpTouch=null,jumpPending=null,jumpKeyHeld=false,jumpTouchUntil=0,lastRecovery=0,touchEnabled=matchMedia('(pointer: coarse)').matches,gamepadArmed=false,gamepadPresent=false,gamepadNeedsNeutral=false,lastPadButtons=[];
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');let menuOpen=false,startHeld=false,startNeedsRelease=false,suppressUnlock=false,wasLocked=false,openedAt=0,pauseStart=0;
 // Route genuine game keys on the active Play page, not on a focus-trapped
 // canvas. UI controls, editable fields, IME and native modifier chords
 // retain their ordinary browser behavior.
 const editable=target=>target instanceof Element&&!!target.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="textbox"]');
 const uiControl=target=>editable(target)||(target instanceof Element&&!!target.closest('button,a[href],summary,[role="button"]'));
 const allowed=()=>!menuOpen&&windowActive&&!document.hidden&&(!uiControl(document.activeElement)||document.pointerLockElement===viewport||moveTouch||lookTouch);

 function lookedDoor(){
  if(menuOpen||!windowActive||document.hidden||transition||(blend!==0&&blend!==1))return null;
  const origin=[player.x,player.y+eyeHeight,player.z],direction=getForward(player);
  const key=[desired,...origin,...direction,...layout.doors.map(d=>d.progress),revealed].join(',');
  if(key===targetKey)return targetDoor;
  targetKey=key;
  const occluded=({door,distance},ray)=>{
   rayOrigin.set(...origin);rayDirection.set(...ray);raycaster.set(rayOrigin,rayDirection);raycaster.far=Math.max(0,distance-.018);
   scene.updateMatrixWorld(true);
   const roots=[...geometry.values(),shell,...[...doorGroups].filter(([id])=>id!==door.id).map(([,g])=>g.root)].filter(o=>o.visible);
   const visible=o=>{for(let x=o;x;x=x.parent)if(!x.visible)return false;return true};
   return raycaster.intersectObjects(roots,true).some(hit=>desired==='god'?shellPresentation.isPhysicalVisible(hit.object):visible(hit.object));
  };
  targetDoor=desired==='god'?nearbyDoorTarget(layout.doors,origin,occluded):doorTarget(layout.doors,origin,direction,hit=>occluded(hit,direction));
  return targetDoor;
 }
 function syncTouch(){touchpads.classList.toggle('visible',touchEnabled);touchpads.hidden=menuOpen||!touchEnabled;document.querySelector('#look-pad').hidden=desired==='god'||compactTouchLook.matches;viewport.classList.toggle('touch-look',touchEnabled&&desired==='first');buttons.touch.setAttribute('aria-pressed',String(touchEnabled));buttons.touch.textContent=touchEnabled?'Touch controls: on':'Touch controls: off';}
 function draw(){
  const w=viewport.clientWidth,h=viewport.clientHeight;if(!w||!h)return;if(w!==lastW||h!==lastH){renderer.setSize(w,h,false);lastW=w;lastH=h;}
  room=roomAt(layout,player.x,player.z)||room;const focus=layout.rooms.find(r=>r.id===room)||layout.rooms[0];
  const godPose=setMode(defaults(),'god');Object.assign(godPose,overviewFrame(layout.rooms,revealed,w/h,godPose.yaw,godPose.pitch));
  scene.background=revealed?seaBackground:interiorBackground;scene.fog=revealed?seaFog:null;
  setPlayRevealVisibility(geometry,exteriorMeshes,revealed);
  for(const g of roomShells.values())g.visible=true;for(const g of corridorShells)g.visible=revealed||blend===0||g.name!==dockConnection;
  for(const o of sea.objects)o.visible=revealed;sea.material.uniforms.time.value=seaTime;sea.material.uniforms.visualAmplitude.value=revealed&&!reduced.matches?homestead.ocean.maxVisualAmplitude:0;syncDoorVisuals(doorGroups,layout.doors);
  pcam.aspect=w/h;pcam.updateProjectionMatrix();fp.set(player.x,player.y+eyeHeight,player.z);const f=getForward(player);pcam.position.copy(fp);pcam.lookAt(fp.x+f[0],fp.y+f[1],fp.z+f[2]);firstRotation.copy(pcam.quaternion);
  const g=cameraFrame(godPose,w/h),half=g.height/2;gp.set(...g.position);target.set(...g.target);ocam.position.copy(gp);ocam.lookAt(target);godRotation.copy(ocam.quaternion);Object.assign(ocam,{left:-half*w/h,right:half*w/h,top:half,bottom:-half});ocam.updateProjectionMatrix();
  camera.position.copy(fp).lerp(gp,blend);camera.quaternion.copy(firstRotation).slerp(godRotation,blend);for(let i=0;i<16;i++)camera.projectionMatrix.elements[i]=THREE.MathUtils.lerp(pcam.projectionMatrix.elements[i],ocam.projectionMatrix.elements[i],blend);camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();reportShellPresentation(status,shellMode,shellPresentation.update({mode:shellMode,camera:ocam,blend}));
  marker.update(player,blend===1&&desired==='god'&&!transition);buttons.lock.disabled=desired!=='first'||blend!==0||!!transition;
  const foam=sea.foam.update(seaTime,sea.material.uniforms.visualAmplitude.value,renderer.domElement.height);
  renderer.render(scene,blend===0?pcam:blend===1?ocam:camera);
  status.dataset.foamParticles=String(foam.particles);status.dataset.foamEmitters=String(foam.emitters);status.dataset.drawnFoamPoints=String(renderer.info.render.points);
  status.dataset.sprintInput=sprinting?'active':'inactive';status.dataset.grounded=String(player.grounded);status.dataset.jumpCount=String(player.jumpCount);status.dataset.verticalVelocity=player.verticalVelocity.toFixed(5);status.dataset.recoveryCount=String(player.recoveryCount);status.dataset.recoveryReason=player.recoveryReason;
  if(player.recoveryCount!==lastRecovery){lastRecovery=player.recoveryCount;status.textContent=player.recoveryReason==='overboard'?'Returned to a dry checkpoint · swimming not available yet':'Returned to a safe dry checkpoint';}else if(!player.recoveryReason&&status.textContent.startsWith('Returned to '))status.textContent='Connected homestead locomotion prototype · interactive sliding doors';
  status.dataset.godMarker=marker.root.visible?'visible':'hidden';status.dataset.godMarkerPosition=marker.root.position.toArray().map(n=>n.toFixed(5)).join(',');
  status.dataset.pose=[player.x,player.y,player.z,player.yaw,player.pitch].map(x=>x.toFixed(5)).join(',');status.dataset.projection=blend===0?'perspective':blend===1?'orthographic':'transition';status.dataset.drawnTriangles=String(renderer.info.render.triangles);status.dataset.view=desired;status.dataset.room=room;status.dataset.ocean=sea.objects.some(o=>o.visible)?'revealed':'concealed';status.dataset.visibleWaterTriangles=String(sea.objects.some(o=>o.visible)?sea.triangleCount:0);status.dataset.waves=sea.material.uniforms.visualAmplitude.value>0?'animated':'static';status.dataset.visibleModules=String([...geometry.values()].filter(o=>o.visible).length);status.dataset.exteriorMeshes=String(exteriorMeshes.filter(o=>o.visible).length);status.dataset.mouse=document.pointerLockElement===viewport?'locked':'drag';status.dataset.gamepad=gamepadPresent?'connected':'disconnected';status.dataset.menu=menuOpen?'open':'closed';reticle.hidden=blend!==0||menuOpen;
  const aimed=lookedDoor(),action=aimed?(aimed.target===1?'Close door':'Open door'):null;
  buttons.action.disabled=!aimed;buttons.action.textContent=action??'Interact';prompt.hidden=!aimed;prompt.disabled=!aimed;prompt.textContent=aimed?(touchEnabled?'Tap to '+action.toLowerCase():action+' [F]'):'';
  const label=aimed?((touchEnabled?action:action+' [F]')+(aimed.obstructed?' · Path obstructed':'')+' · '+focus.label):focus.label;
  if(locationLabel.textContent!==label)locationLabel.textContent=label;
  status.dataset.doorTarget=aimed?.id??'';status.dataset.doors=JSON.stringify(layout.doors.map(({id,progress,target,obstructed})=>({id,progress,target,obstructed})));
 }
 function request(){if(frame===null&&!document.hidden)frame=requestAnimationFrame(tick)}
 function queueJump(source){if(!allowed()||transition||(blend!==0&&blend!==1)||!player.grounded||jumpPending!==null)return; jumpPending=source;request();}
 function standardPad(){try{return Array.from(navigator.getGamepads?.()??[]).find(p=>p?.connected&&p.mapping==='standard')}catch{return undefined}}
 function readGamepad(){const pad=standardPad(),wasPresent=gamepadPresent;gamepadPresent=!!pad;if(!pad){if(wasPresent)startNeedsRelease=true;startHeld=false;gamepadArmed=false;lastPadButtons=[];return {move:[0,0],turn:[0,0]}}const startPressed=!!pad.buttons[9]?.pressed,canStart=windowActive&&!document.hidden;if(!startPressed)startNeedsRelease=false;else if(!canStart)startNeedsRelease=true;const startEdge=canStart&&startPressed&&!startHeld&&!startNeedsRelease;startHeld=startPressed;if(startEdge){if(menuOpen)closeMenu();else openMenu();return {move:[0,0],turn:[0,0]}}const move=analog(pad.axes[0],pad.axes[1]),turn=analog(pad.axes[2],pad.axes[3]),pressed=[0,3,1].map(n=>!!pad.buttons[n]?.pressed);
  if(!allowed()){gamepadArmed=false;gamepadNeedsNeutral=true;lastPadButtons=pressed;return {move:[0,0],turn:[0,0]}}
  // A preconnected controller may become visible only on its first focused
  // gesture. Do not require replug or discard that fresh first input. After
  // any focus interruption, however, deliberately return through neutral.
  if(!wasPresent&&!gamepadNeedsNeutral){gamepadArmed=true;lastPadButtons=[false,false,false]}
  if(!gamepadArmed){gamepadArmed=!move.some(Boolean)&&!turn.some(Boolean)&&!pressed.some(Boolean);if(gamepadArmed)gamepadNeedsNeutral=false;lastPadButtons=pressed;return {move:[0,0],turn:[0,0]}}
  const interactEdge=pressed[0]&&!lastPadButtons[0],viewEdge=pressed[1]&&!lastPadButtons[1],jumpEdge=pressed[2]&&!lastPadButtons[2];lastPadButtons=pressed;if(viewEdge){toggle(desired==='first'?'god':'first');return {move:[0,0],turn:[0,0]}}if(interactEdge)interact();if(jumpEdge)queueJump('gamepad');return {move,turn};
 }
 function tick(now){frame=null;fps.begin();const dt=previous===null?0:Math.min(.1,(now-previous)/1000);previous=now;const wasPad=gamepadPresent,oldPlayer=player,oldBlend=blend,oldSprint=sprinting,pad=readGamepad();sprinting=false;if(transition&&!menuOpen){const t=(now-transition.start)/650;blend=viewMix(transition.from,transition.to,t);if(t>=1)transition=null;}
  // A browser may drop capture without delivering lostpointercapture.
  // Never amplify movement once the exact independently held contact is gone.
  if(sprintTouch!==null&&!sprintButton.hasPointerCapture(sprintTouch))stopSprintTouch(sprintTouch);
  if(jumpTouch!==null&&!jumpButton.hasPointerCapture(jumpTouch))stopJumpTouch(jumpTouch,true);
  // Gravity is shared by both cameras and continues without held input. A
  // modal, hidden page or inactive window freezes the same physical state;
  // a focused UI control suppresses input but cannot strand an airborne body.
  if(!menuOpen&&windowActive&&!document.hidden&&!transition&&(blend===0||blend===1)){const god=desired==='god',inputAllowed=allowed(),input=inputAllowed?movementInput(keys,god,sprintKeys.size>0,sprintTouch!==null,moveTouch?.x??0,moveTouch?.y??0,...pad.move):{right:0,forward:0,sprint:false};sprinting=input.sprint;const jump=inputAllowed&&jumpPending!==null;jumpPending=null;if(input.right||input.forward||jump||!player.grounded)player=advancePlayer(player,{...input,jump},dt,jumping,god?godHeading:player.yaw);
   const recovered=player.recoveryCount!==oldPlayer.recoveryCount;if(recovered){clearInput();targetKey='';}
   if(inputAllowed&&!god&&!recovered){const dx=((Number(keys.has('ArrowRight'))-Number(keys.has('ArrowLeft')))+pad.turn[0])*420*dt,dy=((Number(keys.has('ArrowDown'))-Number(keys.has('ArrowUp')))+pad.turn[1])*420*dt;if(dx||dy)player=look(player,dx,dy);}
  }let doorsChanged=false;
  if(!menuOpen)for(const d of layout.doors){const wasObstructed=d.obstructed,oldTarget=d.target;
   if(advanceDoor(d,dt,player,radius,{reduced:reduced.matches})||wasObstructed!==d.obstructed||oldTarget!==d.target)doorsChanged=true;}
  if(!revealed&&layout.door.progress>0){revealed=true;doorsChanged=true;}
  const waves=revealed&&!reduced.matches&&!menuOpen;if(waves)seaTime+=dt;
  if(fps.active||waves||doorsChanged||oldPlayer!==player||oldBlend!==blend||oldSprint!==sprinting||wasPad!==gamepadPresent)draw();fps.end();
  if((transition&&!menuOpen)||keys.size||moveTouch||sprintTouch!==null||jumpPending!==null||(!player.grounded&&!menuOpen&&windowActive)||gamepadPresent||waves||fps.active||(!menuOpen&&layout.doors.some(d=>d.progress!==d.target)))request();else previous=null;
 }
 function releaseCapture(element,id){if(id!==undefined&&element.hasPointerCapture(id))element.releasePointerCapture(id)}
 function clearInput(){keys.clear();sprintKeys.clear();jumpPending=null;jumpKeyHeld=false;sprinting=false;status.dataset.sprintInput='inactive';const captured=pointer?.id,m=moveTouch?.id,l=lookTouch,s=sprintTouch,j=jumpTouch;pointer=null;moveTouch=null;lookTouch=null;sprintTouch=null;jumpTouch=null;sprintButton.setAttribute('aria-pressed','false');previous=null;gamepadArmed=false;if(gamepadPresent)gamepadNeedsNeutral=true;lastPadButtons=[];releaseCapture(viewport,captured);releaseCapture(document.querySelector('#move-pad'),m);if(l)releaseCapture(l.element,l.id);if(s!==null)releaseCapture(sprintButton,s);if(j!==null)releaseCapture(jumpButton,j);document.querySelector('.knob').style.transform='translate(-50%,-50%)';}
 function exitLock(){lockWanted=false;lockAttempt++;if(document.pointerLockElement===viewport){suppressUnlock=true;document.exitPointerLock?.()}}
 const playMenu=document.querySelector('#play-menu'),fpsButton=document.querySelector('#fps'),fps=createPerformanceOverlay(viewport,fpsButton);
 fpsButton.onclick=()=>{fps.toggle(!menuOpen&&!document.hidden);request()};
 window.addEventListener('pagehide',()=>fps.suspend());
 window.addEventListener('pageshow',()=>{fps.sync(!menuOpen&&!document.hidden);request()});
 function openMenu(){if(menuOpen)return;resetPromptGesture();resetBackdrop();menuOpen=true;fps.suspend();openedAt=pauseStart=performance.now();clearInput();exitLock();syncTouch();playMenu.showModal();document.querySelector('#play-return').focus({preventScroll:true});draw();request();}
 document.querySelector('#play-menu-btn').onclick=openMenu;document.querySelector('#play-return').onclick=closeMenu;
 // A native modal retargets backdrop events to the dialog itself. Require
 // both ends of a primary pointer gesture outside its actual rectangle.
 // Close only on click, after pointerup, so no press reaches gameplay.
 let backdropPress=null,backdropRelease=false;
 function resetBackdrop(){backdropPress=null;backdropRelease=false}
 function isBackdrop(e){const r=playMenu.getBoundingClientRect();return e.target===playMenu&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)}
 playMenu.addEventListener('pointerdown',e=>{resetBackdrop();if(menuOpen&&e.isPrimary&&e.button===0&&isBackdrop(e))backdropPress={id:e.pointerId,x:e.clientX,y:e.clientY}});
 playMenu.addEventListener('pointerup',e=>{backdropRelease=!!backdropPress&&e.pointerId===backdropPress.id&&isBackdrop(e)&&Math.hypot(e.clientX-backdropPress.x,e.clientY-backdropPress.y)<=12;backdropPress=null});
 playMenu.addEventListener('pointercancel',resetBackdrop);
 playMenu.addEventListener('click',e=>{const dismiss=menuOpen&&backdropRelease&&isBackdrop(e);resetBackdrop();if(!dismiss)return;e.preventDefault();e.stopPropagation();closeMenu()});

 playMenu.addEventListener('cancel',event=>{if(performance.now()-openedAt<180)event.preventDefault()});
 // Native dialog.close() removes the visible modal immediately, but its
 // close event can arrive a frame later. Explicit Resume/Escape/Start and
 // backdrop actions must restore Play focus and input in the same task. A
 // queued old close event must never clear a newly pressed gameplay key or
 // close the state of a newly opened dialog. Native dismissal is a fallback.
 function finishMenuClose(){if(!menuOpen||playMenu.open)return;resetBackdrop();if(transition)transition.start+=performance.now()-pauseStart;menuOpen=false;fps.sync(!document.hidden);clearInput();exitLock();syncTouch();viewport.focus({preventScroll:true});draw();request()}
 function closeMenu(){if(!menuOpen)return;if(playMenu.open)playMenu.close();finishMenuClose()}
 playMenu.addEventListener('close',finishMenuClose);
 function toggle(mode){if(mode===desired)return;resetPromptGesture();targetKey='';clearInput();exitLock();desired=mode;const to=mode==='god'?1:0;buttons.first.setAttribute('aria-pressed',String(mode==='first'));buttons.god.setAttribute('aria-pressed',String(mode==='god'));syncTouch();if(reduced.matches){blend=to;transition=null;draw()}else{transition={from:blend,to,start:performance.now()};request()}}
 function interact(){const aimed=lookedDoor();if(aimed){toggleDoor(aimed);draw();request();}}
 // A contextual button is an explicit tap, not a look gesture. Track both
 // ends of that same pointer on the same physical target; drag, cancel or
 // a changed door cannot accidentally open it. Native keyboard clicks work.
 let promptPress=null,promptRelease=null,promptTouchUntil=0;
 function resetPromptGesture(){promptPress=null;promptRelease=null;}
 prompt.addEventListener('pointerdown',e=>{if(e.pointerType==='touch')e.preventDefault();if(promptPress||e.button!==0||(!e.isPrimary&&e.pointerType!=='touch'))return;resetPromptGesture();promptTouchUntil=e.pointerType==='touch'?performance.now()+1000:0;const door=lookedDoor();if(door)promptPress={id:e.pointerId,x:e.clientX,y:e.clientY,door:door.id};});
 prompt.addEventListener('pointermove',e=>{if(promptPress?.id===e.pointerId&&Math.hypot(e.clientX-promptPress.x,e.clientY-promptPress.y)>12)promptPress=null;});
 prompt.addEventListener('pointerup',e=>{
  const touch=e.pointerType==='touch';if(touch)promptTouchUntil=performance.now()+1000;
  if(promptPress?.id!==e.pointerId)return;
  const r=prompt.getBoundingClientRect(),pressedDoor=promptPress.door;
  const valid=Math.hypot(e.clientX-promptPress.x,e.clientY-promptPress.y)<=12&&e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom;promptPress=null;
  if(!valid||lookedDoor()?.id!==pressedDoor)return;
  // Some mobile browsers omit the compatibility click after a touch drag.
  // The validated touch release is the interaction; a later click is not.
  if(touch){e.preventDefault();resetPromptGesture();interact();viewport.focus({preventScroll:true});}
  else promptRelease=pressedDoor;
 });
 for(const type of ['pointercancel','lostpointercapture','pointerleave'])prompt.addEventListener(type,e=>{if(promptPress?.id===e.pointerId){if(e.pointerType==='touch')promptTouchUntil=performance.now()+1000;resetPromptGesture();}});
 prompt.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' ')promptTouchUntil=0;});
 prompt.addEventListener('click',e=>{
  // Native keyboard/assistive activation has detail zero; mouse requires
  // the matching validated pointer release. Ignore touch-generated click
  // even if an older browser exposes it only as a compatibility MouseEvent.
  const touchClick=e.pointerType==='touch'||e.sourceCapabilities?.firesTouchEvents;
  const allowedTap=!touchClick&&(e.detail===0?performance.now()>=promptTouchUntil:promptRelease===lookedDoor()?.id);
  resetPromptGesture();
  if(!allowedTap||!lookedDoor()){
   // A browser-generated compatibility click may focus the prompt *after*
   // the valid touch release returned control to the viewport. Keep active
   // Play focus, but do not move focus from any unrelated control.
   if((touchClick||performance.now()<promptTouchUntil)&&!menuOpen&&document.activeElement===prompt)viewport.focus({preventScroll:true});
   return;
  }
  interact();viewport.focus({preventScroll:true});
 });
 compactTouchLook.addEventListener('change',()=>{resetPromptGesture();clearInput();syncTouch();draw()});
 function requestLock(){if(menuOpen||desired!=='first'||transition||!windowActive||document.hidden||document.pointerLockElement===viewport||lockWanted)return;const attempt=++lockAttempt;lockWanted=true;const reject=()=>{if(lockAttempt===attempt)lockWanted=false};try{if(!viewport.requestPointerLock)return reject();const result=viewport.requestPointerLock();result?.catch?.(reject);}catch{reject()} }
 buttons.first.onclick=()=>{toggle('first');viewport.focus({preventScroll:true})};buttons.god.onclick=()=>{toggle('god');viewport.focus({preventScroll:true})};buttons.action.onclick=()=>{interact();viewport.focus({preventScroll:true})};buttons.lock.onclick=()=>{viewport.focus({preventScroll:true});if(document.pointerLockElement===viewport)exitLock();else requestLock()};buttons.touch.onclick=()=>{resetPromptGesture();clearInput();touchEnabled=!touchEnabled;syncTouch();if(!menuOpen)viewport.focus({preventScroll:true})};
 document.querySelector('#reset').onclick=()=>{resetPromptGesture();clearInput();exitLock();player=createGroundedPlayer(manifest.anchors.spawn);lastRecovery=0;status.textContent='Connected homestead locomotion prototype · interactive sliding doors';room='bedroom';revealed=false;seaTime=0;layout.doors.forEach(resetDoor);targetKey='';draw();viewport.focus({preventScroll:true})};
 document.addEventListener('keydown',e=>{if(e.metaKey||e.ctrlKey||e.altKey||e.isComposing){keys.clear();sprintKeys.clear();jumpPending=null;return}if(!allowed()||uiControl(e.target))return;if(shifts.has(e.code)&&!transition){if(!e.repeat||sprintKeys.has(e.code))sprintKeys.add(e.code);return}if(e.code==='Space'){e.preventDefault();if(!e.repeat&&!jumpKeyHeld){jumpKeyHeld=true;if(!transition)queueJump('keyboard')}return}if(e.code==='KeyM'&&!e.repeat){e.preventDefault();clearInput();exitLock();draw();return}if(e.code==='KeyV'&&!e.repeat){e.preventDefault();toggle(desired==='first'?'god':'first');return}if(e.code==='KeyF'&&!e.repeat&&!e.shiftKey){if(lookedDoor()){e.preventDefault();interact()}return}if(moves.has(e.code)&&!transition){e.preventDefault();if(e.repeat&&!keys.has(e.code))return;keys.add(e.code);request()}});
 document.addEventListener('keyup',e=>{keys.delete(e.code);sprintKeys.delete(e.code);if(e.code==='Space')jumpKeyHeld=false});document.addEventListener('focusin',e=>{if(uiControl(e.target))clearInput()});viewport.addEventListener('blur',()=>{clearInput();exitLock()});window.addEventListener('blur',()=>{resetPromptGesture();windowActive=false;startNeedsRelease=true;clearInput();exitLock()});window.addEventListener('focus',()=>{windowActive=true;clearInput();request()});
 document.addEventListener('keydown',e=>{if(e.key!=='Escape'||e.metaKey||e.ctrlKey||e.altKey||e.isComposing||editable(e.target))return;e.preventDefault();if(e.repeat)return;if(menuOpen){if(performance.now()-openedAt>=180)closeMenu();}else openMenu();},true);
 document.addEventListener('pointerlockchange',()=>{clearInput();const locked=document.pointerLockElement===viewport;if(locked&&(!lockWanted||menuOpen||!windowActive||document.hidden||desired!=='first'||transition)){exitLock();return}if(!locked)lockWanted=false;const unrequested=wasLocked&&!locked&&!suppressUnlock;wasLocked=locked;suppressUnlock=false;buttons.lock.setAttribute('aria-pressed',String(locked));buttons.lock.textContent=locked?'Mouse: Captured · Release':'Mouse: Free · Lock';buttons.lock.setAttribute('aria-label',locked?'Release mouse':'Lock mouse');if(unrequested&&windowActive&&!document.hidden)openMenu();else draw()});
 document.addEventListener('pointerlockerror',()=>{lockWanted=false});
 document.addEventListener('mousemove',e=>{if(!menuOpen&&document.pointerLockElement===viewport&&desired==='first'&&!transition&&windowActive){player=look(player,e.movementX,e.movementY);draw()}});
 function touchLookStart(e,element){if(lookTouch||e.pointerType!=='touch'||menuOpen||desired!=='first'||transition||!touchEnabled)return; e.preventDefault();viewport.focus({preventScroll:true});element.setPointerCapture(e.pointerId);lookTouch={id:e.pointerId,x:e.clientX,y:e.clientY,element};}
 function touchLookMove(e,element){if(lookTouch?.id!==e.pointerId||lookTouch.element!==element||menuOpen||desired!=='first'||transition)return;player=look(player,e.clientX-lookTouch.x,e.clientY-lookTouch.y);lookTouch={...lookTouch,x:e.clientX,y:e.clientY};draw();}
 function touchLookEnd(e,element){if(lookTouch?.id===e.pointerId&&lookTouch.element===element){lookTouch=null;releaseCapture(element,e.pointerId);}}
 viewport.addEventListener('pointerdown',e=>{if(menuOpen||desired!=='first'||transition||document.pointerLockElement===viewport||e.target.closest('.pad,button,a[href],input,select,textarea,[role="button"]'))return;
  if(e.pointerType==='touch'){touchLookStart(e,viewport);return;}
  if(e.pointerType!=='mouse'||e.button!==0)return;viewport.focus({preventScroll:true});viewport.setPointerCapture(e.pointerId);pointer={id:e.pointerId,x:e.clientX,y:e.clientY}});
 viewport.addEventListener('pointermove',e=>{if(e.pointerType==='touch'){touchLookMove(e,viewport);return;}if(pointer?.id!==e.pointerId||desired!=='first'||transition)return;const dx=e.clientX-pointer.x,dy=e.clientY-pointer.y;pointer={id:e.pointerId,x:e.clientX,y:e.clientY};player=look(player,dx,dy);draw()});
 viewport.addEventListener('pointerup',e=>{touchLookEnd(e,viewport);if(pointer?.id!==e.pointerId)return;pointer=null;releaseCapture(viewport,e.pointerId)});for(const event of ['pointercancel','lostpointercapture'])viewport.addEventListener(event,e=>{touchLookEnd(e,viewport);if(pointer?.id===e.pointerId)pointer=null});
 const movePad=document.querySelector('#move-pad'),lookPad=document.querySelector('#look-pad'),knob=document.querySelector('.knob');
 // The sprint contact is separate from movement and look: releasing any one
 // pointer must not release either of the other two. A tap/click never latches.
 sprintButton.addEventListener('pointerdown',e=>{if(menuOpen||transition||!windowActive||document.hidden||!touchEnabled||e.pointerType!=='touch'||sprintTouch!==null)return;e.preventDefault();viewport.focus({preventScroll:true});sprintButton.setPointerCapture(e.pointerId);sprintTouch=e.pointerId;sprintButton.setAttribute('aria-pressed','true');request()});
 function stopSprintTouch(id){if(sprintTouch!==id)return;sprintTouch=null;sprintButton.setAttribute('aria-pressed','false');releaseCapture(sprintButton,id)}
 for(const type of ['pointerup','pointercancel','lostpointercapture'])sprintButton.addEventListener(type,e=>{if(sprintTouch!==e.pointerId)return;if(e.cancelable)e.preventDefault();stopSprintTouch(e.pointerId);request()});
 sprintButton.addEventListener('click',e=>{if(e.pointerType==='touch'||e.sourceCapabilities?.firesTouchEvents){e.preventDefault();if(document.activeElement===sprintButton)viewport.focus({preventScroll:true})}});
 // A momentary fourth contact is independent of move, look and Sprint. A
 // validated touch press jumps once; release never latches or double fires.
 jumpButton.addEventListener('pointerdown',e=>{if(menuOpen||transition||!windowActive||document.hidden||!touchEnabled||e.pointerType!=='touch'||jumpTouch!==null||e.button!==0)return;e.preventDefault();jumpTouchUntil=performance.now()+1000;viewport.focus({preventScroll:true});jumpButton.setPointerCapture(e.pointerId);jumpTouch=e.pointerId;queueJump('touch')});
 function stopJumpTouch(id,cancel){if(jumpTouch!==id)return;jumpTouch=null;if(cancel&&jumpPending==='touch')jumpPending=null;releaseCapture(jumpButton,id)}
 for(const type of ['pointerup','pointercancel','lostpointercapture'])jumpButton.addEventListener(type,e=>{if(jumpTouch!==e.pointerId)return;if(e.cancelable)e.preventDefault();jumpTouchUntil=performance.now()+1000;stopJumpTouch(e.pointerId,type!=='pointerup');request()});
 jumpButton.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' ')jumpTouchUntil=0});
 jumpButton.addEventListener('click',e=>{if(e.pointerType==='touch'||e.sourceCapabilities?.firesTouchEvents||performance.now()<jumpTouchUntil){e.preventDefault();if(document.activeElement===jumpButton)viewport.focus({preventScroll:true});return}if(!touchEnabled||menuOpen)return;viewport.focus({preventScroll:true});queueJump('button')});
 // Only gesture controls suppress touch long-press callouts. Text, forms,
 // and native desktop context menus remain unaffected.
 for(const el of document.querySelectorAll('header nav button,#viewport button,#touchpads .pad,#play-menu .menu-actions button'))el.addEventListener('contextmenu',e=>{if(e.pointerType==='touch'||e.sourceCapabilities?.firesTouchEvents)e.preventDefault()});
 function moveSample(e){const r=movePad.getBoundingClientRect(),x=(e.clientX-r.x-r.width/2)/(r.width*.38),y=(e.clientY-r.y-r.height/2)/(r.height*.38),n=Math.max(1,Math.hypot(x,y));moveTouch={id:e.pointerId,x:x/n,y:y/n};knob.style.transform=`translate(calc(-50% + ${moveTouch.x*r.width*.28}px),calc(-50% + ${moveTouch.y*r.height*.28}px))`;request()}
 for(const el of [movePad,lookPad]){el.addEventListener('pointerdown',e=>{if(menuOpen||transition||e.pointerType!=='touch'||(el===lookPad&&desired!=='first'))return;e.preventDefault();viewport.focus({preventScroll:true});if(el===movePad&&!moveTouch){el.setPointerCapture(e.pointerId);moveSample(e)}else if(el===lookPad)touchLookStart(e,el)});el.addEventListener('pointermove',e=>{if(el===movePad&&moveTouch?.id===e.pointerId)moveSample(e);else if(el===lookPad)touchLookMove(e,el)});for(const type of ['pointerup','pointercancel','lostpointercapture'])el.addEventListener(type,e=>{if(moveTouch?.id===e.pointerId){moveTouch=null;knob.style.transform='translate(-50%,-50%)'}touchLookEnd(e,el)})}
 window.addEventListener('gamepadconnected',()=>{request()});window.addEventListener('gamepaddisconnected',()=>{startNeedsRelease=true;gamepadArmed=false;gamepadNeedsNeutral=true;lastPadButtons=[];request()});
 // Browsers may expose an already connected pad only after its first gesture.
 // A low-frequency discovery check wakes the controller without idle rendering.
 setInterval(()=>{if(windowActive&&!document.hidden&&(gamepadPresent||standardPad()))request()},220);
 document.addEventListener('visibilitychange',()=>{resetPromptGesture();if(document.hidden){startNeedsRelease=true;fps.suspend()}else fps.sync(!menuOpen);clearInput();exitLock();if(frame!==null){cancelAnimationFrame(frame);frame=null}if(!document.hidden){if(transition){blend=transition.to;transition=null;draw();}request()}});
 reduced.addEventListener('change',()=>{if(reduced.matches&&transition){blend=transition.to;transition=null;}draw();request()});
 if(!viewport.requestPointerLock||matchMedia('(pointer: coarse)').matches)buttons.lock.hidden=true;fps.sync(!document.hidden);syncTouch();new ResizeObserver(draw).observe(viewport);draw();request();if(new URLSearchParams(location.search).has('depthAudit'))await (await import('./depth-diagnostics.mjs')).installDepthDiagnostics(scene,()=>blend===0?pcam:blend===1?ocam:camera,renderer);status.dataset.state='ready';status.textContent='Connected homestead locomotion prototype · interactive sliding doors';
}catch(error){status.dataset.state='error';status.textContent='Homestead exploration unavailable';console.error(error);}
