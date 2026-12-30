const GEARS=[30,70,120], TOP_KMH=GEARS[2], TOP_MPS=TOP_KMH/3.6;
// Wheel centres are 1.20 m apart in both vehicle rigs. Sample each accepted
// movement substep (at most 22 cm) so a 48 cm strip is hit even at 120 km/h.
function roadSuspension(strips=[]){
 const wheel=()=>({strip:null,ground:0,age:1,kick:0,height:0});
 const front=wheel(),rear=wheel();
 function reset(){Object.assign(front,wheel());Object.assign(rear,wheel())}
 function contact(w,x,y,dx,dy,speed){
  for(const b of strips){
   const a=x-b[0],c=y-b[1],width=b[4];
   if(Math.abs(a)>width+.25||Math.abs(c)>width+.25)continue;
   const t=Math.abs(a*b[2]+c*b[3]),edge=Math.max(0,Math.abs(c*b[2]-a*b[3])-width+.22);
   const q=(t/.24)**2+(edge/.22)**2;
   if(q>=1)continue;
   w.ground=.065*Math.min(1,1.14*(1-q));
   if(w.strip===b)return false;
   w.strip=b;w.age=0;
   const across=Math.abs(speed*(dx*b[2]+dy*b[3]));
   w.kick=.18*Math.min(1,across/TOP_MPS);
   return true
  }
  w.strip=null;w.ground=0;return false
 }
 function roll(s,dx,dy,hoist,raining){
  if(!hoist&&s.wheelie<.05)contact(front,s.x+.60*dx,s.y+.60*dy,dx,dy,s.speed);
  else {front.strip=null;front.ground=0}
  const entered=contact(rear,s.x-.60*dx,s.y-.60*dy,dx,dy,s.speed);
  return entered&&hoist&&s.speed>=(raining?70:100)/3.6
 }
 function step(w,dt){
  w.age+=dt;
  // A compression impulse followed by a short damped rebound. Keep the
  // tyre above the rubber even when stopped midway up a strip.
  const spring=w.age<.6 ? w.kick*1.95*Math.exp(-12*w.age)*Math.sin(24*w.age) : 0;
  w.height=Math.max(w.ground,spring)
 }
 function advance(dt){step(front,dt);step(rear,dt)}
 return {front,rear,reset,roll,advance}
}
async function play(){
 const [d,models,clouds,illumination]=await Promise.all([openCampus(),inflateAsset('models'),new T.TextureLoader().loadAsync(skyImage),new T.TextureLoader().loadAsync(staticImage)]);
 const canvas=$('view'),r=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance',alpha:false});
 const sc=new T.Scene(),cam=new T.PerspectiveCamera(55,innerWidth/innerHeight,.215,4400);
 cam.layers.enable(1);
 const world=createWorld(sc,r,d,clouds,illumination),player=createRider(models);sc.add(player.root);world.shadeRider(player.root);
 let tune=0,auto=mobile?1.42:1.5,camMode=0,dialog='',head=0,preview=1,lookAt=0,track=null,hoist=false,holdTime=-1,stuntTime=0;
 let s={x:-123.78,y:-676,z:6,yaw:0,mode:1,speed:0,steer:0,wheelie:0,time:0},vehicle=1,keys=new Set(),seen=new Set();
 try{let data=JSON.parse(localStorage.getItem('scau.exp.v1')||'[]');if(Array.isArray(data))seen=new Set(data.filter(k=>spots.some(t=>t.key===k)))}catch{}
 const bumps=roadSuspension(d.speedBumps);
 let residence=0;
 let gear=2,crash=-1,fallSide=1,impact=0;
 const gears=[...$('gears').children];
 const eligible=()=>!!s.mode&&gear===2&&s.speed>GEARS[1]/3.6&&crash<0;
 const locked=()=>hoist||s.wheelie>.014;
 let lastLock=null,lastReady=null;
 function updateRideUI(){
   const busy=locked(),ready=!s.mode||eligible()||hoist;
   if(busy!==lastLock){
    lastLock=busy;$('gears').classList.toggle('locked',busy);
    $('wheelieWarning').hidden=!busy;
    for(const el of gears)el.setAttribute('aria-disabled',String(busy))
   }
   if(ready!==lastReady){
    lastReady=ready;$('stunt').classList.toggle('gated',!ready);
    $('stunt').title=ready?'':'三挡超过 70 km/h 可翘头';
   }
 }
 function selectGear(i){
   if(crash>=0||!s.mode)return;
   if(locked()){if(i!==gear)toast('前轮落地后才能换挡',1050);return}
   gear=i;updateRideUI();
   gears.forEach((el,j)=>el.setAttribute('aria-pressed',i===j?'true':'false'))
 }
 gears.forEach((el,j)=>el.onclick=()=>selectGear(j));
 selectGear(gear);
 function clearFall(){
   slide=null;
   crash=-1;impact=0;$('impact').hidden=true;$('hud').classList.remove('fall')
 }
 const gate=spots.find(a=>a.key==='southgate');
 function resize(){
  let lim=tune===1?.95:tune===2?2:auto;
  r.setPixelRatio(Math.min(devicePixelRatio,lim,Math.sqrt((tune===2?3500000:1960000)/(innerWidth*innerHeight))));
  r.setSize(innerWidth,innerHeight,false);cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix()
 }
 resize();addEventListener('resize',resize);
 const joy=$('joy'),knob=$('knob');
 let stick=null,ix=0,iy=0,orbit=0,lift=0,pitch=0,frTime=0,hidden=false,notice;
 function toast(str,ms=1900){clearTimeout(notice);$('toast').textContent=str;$('toast').hidden=false;notice=setTimeout(()=>$('toast').hidden=true,ms)}
 const air=makeFlight(s,d,world,keys,toast);
 const sky=makeWeather(world,show);
 function released(){air.release();ix=iy=0;stick=null;knob.style.transform='';track=null;keys.clear();holdTime=-1}
 function show(name){
  dialog=name;released();$('weather').hidden=name!=='weather';$('garage').hidden=name!=='garage';$('settings').hidden=name!=='settings';$('atlas').hidden=name!=='atlas';
  $('hud').hidden=!!name;frTime=performance.now()
 }
 const map=makeMap(d,s,seen,jump,show);
 function unlock(a,silent=false){
  if(seen.has(a.key))return;
  seen.add(a.key);
  if(!silent)toast('已打卡 · '+a.name+'   '+seen.size+' / '+spots.length,2300);
  try{localStorage.setItem('scau.exp.v1',JSON.stringify([...seen]))}catch{}
 }
 function jump(a,init=false){
  bumps.reset();
  air.reset();clearFall();residence=a.dorm?1:0;s.x=a.sx;s.y=a.sy;s.yaw=a.yaw;head=s.yaw;orbit=lift=0;preview=a===gate?1:0;
  s.speed=s.steer=s.wheelie=pitch=0;hoist=sprint=false;stuntTime=0;lookAt=0;
  world.stream(s.x,s.y);s.z=world.floor(s.x,s.y);unlock(a,true);
  if(!init)toast(a.name+'  ·  已抵达');
  $('loc').textContent=a.name;map.update();display();
 }
 function display(){
  updateRideUI();air.panel();let walking=!s.mode;
  $('gears').hidden=walking;
  $('summon').textContent=walking?'召唤':'下车';
  $('rideIcon').setAttribute('href',walking?'#i-bike':'#i-walk');
  $('modeIcon').setAttribute('href',air.on?'#i-prop':walking?'#i-walk':'#i-bike');
  $('vehicle').textContent=air.on?'竹蜻蜓':['步行', '小蓝','小黄'][s.mode];
  $('gauge').style.setProperty('--color',air.on?'#91ffdc':['#fff','#82ebff','#ffe27a'][s.mode]);
  $('trick').textContent=walking?'奔跑':hoist?'落地':'翘头';
  $('stunt').querySelector('use').setAttribute('href',walking?'#i-walk':'#i-up');
  $('stunt').classList.toggle('on',hoist||!!walking&&!!sprint);
 }
 let sprint=false;
 const garage=makeGarage(r,player,show,k=>{vehicle=k;s.mode=0;ride()});
 function garageRequest(){
   if(crash>=0)return;
   if(air.on){show('');toast('降落后可以打开车库');return}
   garage.open(vehicle)
 }
 $('gauge').onclick=$('showroom').onclick=garageRequest;
 $('gauge').onkeydown=e=>{if(e.code==='Enter')garageRequest()};
 function flight(){
   if(crash>=0)return;
   if(air.on){air.toggleLanding();return}
   if(locked()){toast('前轮落地后才能使用竹蜻蜓');return}
   if(!air.begin())return;
   bumps.reset();
   released();sprint=hoist=braking=false;head=s.yaw;
   orbit=pitch=lift=preview=residence=lookAt=s.wheelie=0;
   display();hud()
 }
 $('fly').onclick=$('land').onclick=flight;
 function ride(change=false){
   if(air.on){toast('请先降落再骑车');return}
   if(crash>=0)return;
   bumps.reset();
   hoist=false;sprint=false;holdTime=-1;stuntTime=0;s.wheelie=0;
   if(change)vehicle=3-vehicle;
   s.mode=change||!s.mode?vehicle:0;
   if(!change||!s.mode)s.speed=0;
   if(Math.abs(s.speed)<.5){preview=s.mode?1:0;orbit=lift=0;head=s.yaw}
   hud();display();toast(s.mode?(s.mode===1?'小蓝':'小黄')+'  ·  已上车':'已下车  ·  点「召唤」重新骑行',960)
 }
 function stunt(on){
  if(air.on)return;
  if(crash>=0)return;
  if(on){
   if(holdTime!==-1)return;
   holdTime=performance.now();
   if(s.mode){
    if(!hoist&&!eligible()){
     toast('切到三挡，时速超过 70 km/h 才能翘头',1550);
     return
    }
    hoist=!hoist;
    if(hoist){stuntTime=0;preview=0;$('toast').hidden=true}
   }else sprint=!sprint;
  }else{
   if(holdTime>=0&&performance.now()-holdTime>430){hoist=false;sprint=false}
   holdTime=-1;
  }
  display()
 }
 function view(){residence=0;camMode=(camMode+1)%3;orbit=lift=0;preview=0;toast(['跟随视角','俯瞰视角','侧后视角'][camMode],1000)}
 function moveJoy(e){
   if(stick!==e.pointerId)return;
   let r=joy.getBoundingClientRect(),x=e.clientX-r.left-r.width*.5,y=e.clientY-r.top-r.height*.5;
   let R=r.width*.28,n=Math.max(R,Math.hypot(x,y));
   ix=x/n;iy=-y/n;
   if(Math.abs(ix)<.11)ix=0;if(Math.abs(iy)<.1)iy=0;
   knob.style.transform='translate('+ix*R+'px,'+-iy*R+'px)'
 }
 joy.onpointerdown=e=>{e.preventDefault();if(crash>=0||stick!=null)return;stick=e.pointerId;joy.setPointerCapture(stick);moveJoy(e)};
 joy.onpointermove=moveJoy;joy.onpointerup=joy.onpointercancel=joy.onlostpointercapture=e=>{if(e.pointerId===stick){stick=null;ix=iy=0;knob.style.transform=''}};
 canvas.onpointerdown=e=>{if(track||dialog||crash>=0)return;canvas.setPointerCapture(e.pointerId);track=[e.clientX,e.clientY,e.pointerId]};
 canvas.onpointermove=e=>{
  if(!track||e.pointerId!==track[2])return;
  residence=0;orbit-=(e.clientX-track[0])*.0065;
  lift=clamp(lift+(e.clientY-track[1])*.009,-.72,3.65);
  track[0]=e.clientX;track[1]=e.clientY;lookAt=2.1
 };
 canvas.onpointerup=canvas.onpointercancel=e=>{if(track&&e.pointerId===track[2])track=null};
 canvas.oncontextmenu=e=>e.preventDefault();
 $('stunt').onpointerdown=e=>{e.preventDefault();$('stunt').setPointerCapture(e.pointerId);stunt(true)};
 $('stunt').onpointerup=$('stunt').onpointercancel=()=>stunt(false);
 $('stunt').onclick=e=>{if(e.detail===0){stunt(true);stunt(false)}};
 $('swap').onclick=()=>ride(true);$('ride').onclick=()=>ride();$('camera').onclick=view;
 $('pause').onclick=()=>show('settings');
 for(let el of document.querySelectorAll('.close'))el.onclick=()=>show('');
 $('back').onclick=()=>{show('');jump(gate);camMode=0};
 const rangeOptions=[...$('sight').querySelectorAll('button')];
 function setSight(choice,save=false){
  const [leaf,cluster,crown]=world.setRange(choice);
  rangeOptions.forEach((b,j)=>b.setAttribute('aria-pressed',String(j===choice)));
  $('sightInfo').textContent=['建筑立面约 640 m · 精细构件约 352 m','建筑立面约 960 m · 精细构件约 480 m','建筑立面约 1,280 m · 精细构件约 640 m'][choice];
  $('leafInfo').textContent='精细枝叶 '+leaf+' m · 叶簇 '+cluster+' m · 立体树冠 '+crown+' m';
  if(save)try{localStorage.setItem('explore-scau.range.v1',String(choice))}catch{}
 }
 let selectedSight=1;
 try{
  const saved=localStorage.getItem('explore-scau.range.v1');
  if(['0','1','2'].includes(saved))selectedSight=Number(saved)
 }catch{}
 rangeOptions.forEach((b,j)=>b.onclick=()=>setSight(j,true));
 setSight(selectedSight);
 $('quality').onclick=()=>{tune=(tune+1)%3;resize();$('quality').textContent='画质 · '+['自动','流畅','高清'][tune]};
 if(!document.documentElement.requestFullscreen)$('screen').hidden=true;
 $('screen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{$('screen').textContent='暂不支持全屏'}};
 document.addEventListener('fullscreenchange',()=>{$('screen').textContent=document.fullscreenElement?'退出全屏':'全屏';resize()});
 addEventListener('keydown',e=>{
  if(e.target.tagName==='INPUT'&&e.code!=='Escape'&&!(dialog==='weather'&&e.code==='KeyT'))return;
  if(e.altKey||e.ctrlKey||e.metaKey)return;
  let k=e.code;if(k.startsWith('Arrow')||k==='Space')e.preventDefault();
  if(e.repeat)return;
  if(k==='Escape'||k==='KeyP'){show(dialog?'':'settings');return}
  if(crash<0&&k==='KeyG'){dialog?show(''):garageRequest();return}
  if(crash<0&&k==='KeyT'){show(dialog?'':'weather');return}
  if(k==='KeyM'){dialog?show(''):map.open();return}
  if(dialog||crash>=0)return;
  if(/^(Digit|Numpad)[1-3]$/.test(k)){selectGear(+k.slice(-1)-1);return}
  if(k==='KeyF'){flight();return}
  keys.add(k);
  if(k==='KeyE')ride();if(k==='KeyQ')ride(true);if(k==='KeyV')view();if(k==='Space')stunt(true);
 });
 addEventListener('keyup',e=>{keys.delete(e.code);if(e.code==='Space')stunt(false)});
 addEventListener('blur',()=>{released();hoist=false;sprint=false;display()});
 document.addEventListener('visibilitychange',()=>{hidden=document.hidden;released();frTime=performance.now()});
 const towards=(a,b,k)=>a+clamp(b-a,-k,k),damp=(a,b,k,dt)=>mix(a,b,1-Math.exp(-k*dt));
 function can(x,y){
  let q=s.mode?.34:.24;
  return !world.wall(x,y,q,true,s.z)&&world.dry(x,y)
 }
 let braking=false;
 let slide=null;
 // The fallen rider and bike share a moving ground origin. Check both sides
 // of the lane before choosing where the rider falls, including on a bend.
 function planSlide(dx,dy,speed){
   const duration=.90+.28*impact+(sky.raining?.28:0);
   const initial=speed*.86,range=initial*duration/2;
   function clearance(side){
     let height=s.z;
     for(let d=.16;d<range+1.32;d+=.16){
       const x=s.x+dx*d,y=s.y+dy*d,z=world.floor(x,y,height);
       if(Math.abs(z-height)>.4 || !can(x,y))return Math.max(0,d-1.32);
       for(let off=.42;off<=1.7;off+=.42){
         if(!can(x+dy*side*off,y-dx*side*off))return Math.max(0,d-1.32)
       }
       height=z
     }
     return range
   }
   const left=clearance(-1),right=clearance(1);
   if(left!==right)fallSide=right>left?1:-1;
   const distance=Math.max(left,right);
   if(!distance)return null;
   // Shorten the coast when there is a kerb, wall or water in the way.
   const time=Math.max(.18,2*distance/initial);
   return {x:s.x,y:s.y,dx,dy,distance,time}
 }
 function coast(){
   // Integrate constant deceleration by elapsed time, independent of frame rate.
   const {x,y,dx,dy,distance,time}=slide;
   const remaining=Math.max(0,1-crash/time);
   const travel=distance*(1-remaining*remaining);
   s.x=x+dx*travel;s.y=y+dy*travel;
   s.z=world.floor(s.x,s.y,s.z);
   s.speed=2*distance/time*remaining
 }
 function hit(dx,dy,onStrip=false){
   const k=s.speed*3.6;
   bumps.reset();
   impact=clamp((k-30)/90,0,1);
   crash=0;released();hoist=sprint=braking=false;
   s.speed=s.steer=s.wheelie=pitch=preview=0;
   orbit=lift=lookAt=0;head=s.yaw;
   for(let j=0;!onStrip&&j<5;j++){
     const x=s.x-dx*.13,y=s.y-dy*.13;
     if(!can(x,y))break;
     s.x=x;s.y=y
   }
   s.z=world.floor(s.x,s.y,s.z);
   function room(sign){
    let score=0;
    for(let n=.4;n<=1.9;n+=.28)for(let back of [0,.6,1.2]){
     const x=s.x+sign*dy*n-dx*back,y=s.y-sign*dx*n-dy*back;
     score+=can(x,y)?1:-1
    }
    return score
   }
   fallSide=room(1)>=room(-1)?1:-1;
   slide=onStrip?planSlide(dx,dy,k/3.6):null;
   if(slide)coast();
   $('toast').hidden=true;$('hud').classList.add('fall');
   $('impact').textContent=(onStrip?(sky.raining?'雨天减速带摔车':'减速带摔车'):'摔车')+'  ·  '+(k<30.5?k.toFixed(1):Math.round(k))+' km/h';
   $('impact').hidden=false;display();hud()
 }
 function drive(dt){
   if(crash>=0){
    crash+=dt;
    if(slide&&s.speed>0)coast();
    if(crash>=2.8){clearFall();released();display()}
    return
   }
   const down=(x,y)=>Number(keys.has(x)||keys.has(y));
   let gas=clamp(iy+down('KeyW','ArrowUp')-down('KeyS','ArrowDown'),-1,1);
   let turn=clamp(ix+down('KeyD','ArrowRight')-down('KeyA','ArrowLeft'),-1,1);
   if(Math.abs(gas)+Math.abs(turn)>.07||hoist)residence=damp(residence,0,6,dt);
   if(Math.abs(gas)+Math.abs(turn)>.07||hoist)preview=damp(preview,0,7,dt);
   s.steer=damp(s.steer,turn,11,dt);
   if(air.on){
    if(air.step(dt,gas)){
     released();display();hud();toast('已降落  ·  步行',900)
    }
    follow(dt);return
   }
   braking=s.speed>0&&gas<-.06;
   let limit=s.mode?GEARS[gear]/3.6:sprint||keys.has('ShiftLeft')?5.8:3.05;
   let target=gas*(gas>0?limit:2.9);
   
   if(!s.mode&&sprint&&gas===0)target=5.8;
   const acc=s.mode?(braking?12.8:gas?7.3:3.35):14;
   s.speed=towards(s.speed,target,dt*acc);
   if(hoist&&!eligible()){
    hoist=false;display();toast('已减速至 70 km/h，前轮自动落地',1200)
   }
   const angular=s.mode?(Math.max(.96,1.99-.052*Math.abs(s.speed)))*(1-.32*s.wheelie):2.75;
   s.yaw+=dt*angular*s.steer*(s.speed<-.18?-1:1);
   const dx=Math.sin(s.yaw),dy=Math.cos(s.yaw),dist=s.speed*dt;
   if(Math.abs(dist)>.00001){
    const n=Math.ceil(Math.abs(dist)/.22);
    for(let i=0;i<n;i++){
     let mx=dx*dist/n,my=dy*dist/n,x=s.x+mx,y=s.y+my;
     if(s.mode&&s.speed>0&&(world.structure(x+dx*.56,y+dy*.56,.34)||world.structure(x,y,.34))){
      if(hoist&&eligible()){hit(dx,dy);return}
      s.speed=0;hoist=false;display();break
     }
     const safe=(u,v)=>can(u,v)&&Math.abs(world.floor(u,v,s.z)-s.z)<.42;
     if(safe(x,y)){s.x=x;s.y=y}
     else if(Math.abs(mx)>.012&&safe(x,s.y))s.x=x;
     else if(Math.abs(my)>.012&&safe(s.x,y))s.y=y;
     else {s.speed=0;if(hoist||sprint){hoist=sprint=false;display()}break}
     if(s.mode&&bumps.roll(s,dx,dy,hoist,sky.raining)){hit(dx,dy,true);return}
    }
   }
   if(s.mode)bumps.advance(dt);
   let a=world.floor(s.x,s.y,s.z),front=world.floor(s.x+dx*.60,s.y+dy*.60,a),rear=world.floor(s.x-dx*.60,s.y-dy*.60,a);
   let mean=s.mode?clamp((front+rear)*.5,a-.042,a+.06):a;
   s.z=damp(s.z,mean,mean>s.z?39:28,dt);
   if(Math.abs(s.z-mean)>.34)s.z=mean;
   pitch=damp(pitch,s.mode?clamp(Math.atan((front-rear)/1.2),-.31,.31):0,13,dt);
   if(hoist)stuntTime+=dt;
   s.wheelie=damp(s.wheelie,hoist?.87+.12*clamp(s.speed/14,0,1)-.018*Math.cos(stuntTime*4.8):0,hoist?5.6:7.85,dt);
   s.wheelie=!hoist&&s.wheelie<=.014?0:clamp(s.wheelie,0,1);
   updateRideUI();follow(dt)
 }
 function follow(dt){
   if(!track){
    lookAt-=dt;
    if(lookAt<0&&Math.abs(s.speed)>.03){
     orbit=Math.atan2(Math.sin(orbit),Math.cos(orbit));
     orbit=damp(orbit,0,2.65,dt);lift=damp(lift,0,2.4,dt)
    }
   }
   head=damp(head,s.yaw,Math.abs(s.speed)>.6?6.2:9,dt)
 }
 function draw(dt){
   const {x,y,z,yaw,mode,speed,wheelie,time,steer}=s;
   player.root.visible=false;world.update(x,y,z,yaw+.76*preview,mode,time);player.root.visible=true;
   const back=bumps.rear.height,nose=mix(bumps.front.height,back,wheelie);
   const heave=(nose+back)*.5,tilt=Math.atan((nose-back)/1.20);
   player.root.position.set(x,z+.01+heave,-y);player.root.rotation.set(pitch+tilt,-yaw-.76*preview,0,'YXZ');
   player.update({mode,speed,wheelie,time,turn:steer,dt,braking,crash,fallSide,impact,slideDistance:slide?.distance||0,flying:air.on,altitude:air.height,climb:air.climb});
   let v=clamp(Math.abs(speed)/(TOP_MPS),0,1),portrait=cam.aspect<.81;
   let f=(portrait?69:cam.aspect<1.2?62:58)+4.1*v;
   let far=camMode===1,side=camMode===2;
   let reach=(mode?5.14:4.34)+(far?2.75:0)+v*1.25-(side?.36:0);
   let high=(mode?2.34:2.05)+v*.57+lift+wheelie*.31+3.25*Number(far)-preview*.58;
   reach+=1.98*residence;high+=.68*residence;
   let focus=.71*residence+(mode?1.65:1.5)+v*.22+(far?.27:0)+preview*.11+(portrait?.16:0);
   high+=heave*.48;focus+=heave*.32+tilt*.48;
   if(air.on){
    const e=clamp(air.height*.095,0,1);
    reach+=.64*e;
    high+=(1.5+1.7*Number(far))*e;
    focus-=.52*e;
    f+=3*e
   }
   let angle=head+orbit-(side?1.21:wheelie*.92);
   const fall=crash<0?0:Math.min(1,crash*4,Math.max(0,(2.8-crash)*2.2));
   const jolt=crash<0?0:(.45+impact*.75)*Math.exp(-crash*6);
   if(crash>=0){
    if(slide&&!side)angle-=.90*(1-clamp(crash/.38,0,1));
    angle=mix(angle,yaw-fallSide*.39,fall)+.044*jolt*Math.cos(65*crash);
    high+=fall*.74+.24*jolt*Math.sin(54*crash);
    focus-=fall*.76;reach-=fall*.55;f+=jolt*5;
   }
   const vx=Math.sin(angle),vy=Math.cos(angle);
   for(let l=.72;l<reach;l+=.34){
    if(air.on?
       air.top(x-vx*l,y-vy*l,.14)>z+mix(focus,high,l/reach)-.21:
       world.wall(x-vx*l,y-vy*l,.05,false)){reach=Math.max(.92,l-.3);high+=.42;break}
   }
   const px=x-vx*reach,py=y-vy*reach;
   cam.fov=f;cam.updateProjectionMatrix();
   cam.position.set(px,Math.max(Math.min(z+1.6,world.floor(px,py,z))+.53,z+high),-py);
   cam.lookAt(x+.27*fall*fallSide*Math.cos(yaw),focus+z,-y+.27*fall*fallSide*Math.sin(yaw));
   world.riderShadow(player.root);r.render(sc,cam);
 }
 let nextUI=0,interval=0,avg=0;
 function hud(){
  let k=Math.round(Math.abs(s.speed)*3.6);
  if(air.on)air.readout();
  $('speed').textContent=String(k).padStart(2,'0');
  $('progress').style.width=clamp(7+93*k/(air.on?70:s.mode?GEARS[gear]:21),7,100)+'%';
  let nearest=Infinity,loc=gate;
  for(let a of spots){
   let dist=Math.hypot(s.x-a.sx,s.y-a.sy);
   if(Math.hypot(dist,air.height)<12)unlock(a);
   let proximity=Math.min(dist,Math.hypot(s.x-a.x,s.y-a.y));
   if(proximity<nearest){loc=a;nearest=proximity}
  }
  $('loc').textContent=nearest<160?loc.name:'五山校区';
  map.update()
 }
 function animate(t){
  requestAnimationFrame(animate);
  if(!hidden&&dialog==="garage")garage.draw(clamp((t-frTime)/1000,0,.07));
  if(hidden||dialog&&dialog!=='weather'){frTime=t;return}
  const duration=(t-frTime)/1000;frTime=t;
  let dt=clamp(duration,0,.094);
  if(!tune&&duration>0&&duration<.22){
    avg+=duration;interval++;
    if(interval===74){
      if(avg/interval>.037&&auto>.91){auto=Math.max(auto-.19,.9);resize()}
      interval=0;avg=0
    }
  }
  s.time+=dt;
  if(dialog==='weather'){draw(dt);return}
  let steps=Math.max(1,Math.ceil(dt/.02));
  for(let i=0;i<steps;i++)drive(dt/steps);
  if(s.time>=nextUI){hud();nextUI=s.time+.09}
  draw(dt)
 }
 jump(gate,true);draw(0);
 document.querySelector('#count em').textContent='/ '+spots.length;
 $('hud').hidden=false;$('loading').hidden=true;window.ready=true;
 frTime=performance.now();requestAnimationFrame(animate);
}
play().catch(e=>{console.error(e);$('status').textContent='未能进入校园。请使用支持 WebGL 的新版浏览器打开。 '+e.message});
