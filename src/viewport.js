// In the portrait fallback the entire game rotates clockwise. Invert that
// transform for drags as well as taps, including events with pointer capture.
function gamePoint(e,node){
 const rect=node?.getBoundingClientRect();
 return $('stage').classList.contains('turned')
   ? [e.clientY-(rect?.top||0),(rect?.right||0)-e.clientX]
   : [e.clientX-(rect?.left||0),e.clientY-(rect?.top||0)]
}

function setupViewport(onLayout){
 const stage=$('stage'),root=document.documentElement,full=$('screen');
 const buttons=[$('landscape'),$('orientation')],orientation=window.screen?.orientation;
 let enabled=false,owned=false,lockRequested=false,serial=0;
 let previousWidth=0,previousHeight=0,previousTurn=false;
 stage.classList.toggle('touch',mobile);
 function layout(){
  const w=innerWidth,h=innerHeight;
  // A real landscape viewport takes over from the fallback without a second turn.
  const turned=enabled&&w<h;
  if(!w||!h||w===previousWidth&&h===previousHeight&&turned===previousTurn)return;
  previousWidth=w;previousHeight=h;previousTurn=turned;
  stage.classList.toggle('turned',turned);
  stage.style.width=(turned?h:w)+'px';
  stage.style.height=(turned?w:h)+'px';
  onLayout()
 }
 function updateButtons(){
  const label=enabled?'退出横屏':'开启横屏';
  for(const b of buttons){
   b.hidden=!mobile;
   b.setAttribute('aria-pressed',String(enabled));
   b.setAttribute('aria-label',label);b.title=label
  }
  $('orientation').querySelector('span').textContent=label;
  $('landscape').querySelector('span').textContent=enabled?'还原':'横屏';
  full.hidden=!root.requestFullscreen||document.fullscreenEnabled===false;
  full.textContent=document.fullscreenElement?'退出全屏':'全屏'
 }
 function exitMode(){
  ++serial;enabled=false;owned=false;
  if(lockRequested){
   try{orientation.unlock()}catch{}
   lockRequested=false
  }
  updateButtons();layout()
 }
 async function toggle(){
  if(enabled){
   const close=owned&&document.fullscreenElement===root;
   exitMode();
   if(close)try{await document.exitFullscreen()}catch{}
   return
  }
  const ticket=++serial;
  enabled=true;updateButtons();layout();
  // Fullscreen and orientation may be disallowed independently, particularly
  // in embedded browsers. The rotated stage remains usable if either fails.
  if(!document.fullscreenElement&&!full.hidden){
   try{
    await root.requestFullscreen({navigationUI:'hide'});
    if(ticket!==serial){
     if(!enabled&&document.fullscreenElement===root)await document.exitFullscreen();
     return
    }
    owned=true
   }catch{}
  }
  if(ticket!==serial)return;
  if(orientation?.lock){
   lockRequested=true;
   try{await orientation.lock('landscape')}catch{if(ticket===serial)lockRequested=false}
  }
  layout()
 }
 for(const b of buttons)b.onclick=toggle;
 full.onclick=async()=>{
  try{
   if(document.fullscreenElement)await document.exitFullscreen();
   else await root.requestFullscreen()
  }catch{full.textContent='暂不支持全屏'}
 };
 document.addEventListener('fullscreenchange',()=>{
  if(enabled&&!document.fullscreenElement)exitMode();
  updateButtons();layout()
 });
 window.addEventListener('resize',layout);
 window.addEventListener('pageshow',layout);
 updateButtons();layout()
}
