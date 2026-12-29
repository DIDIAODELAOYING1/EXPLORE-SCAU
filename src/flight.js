// Altitude follows local ground. Obstacles are separate so flying onto a roof never adds a floor's height.
function makeFlight(s,d,world,keys,toast){
 const space=makeAirspace(d,world),MAX=50,LIMIT=70/3.6;
 const manual=new Set();
 let target=0,raised=false,blocked=false;
 const air={
  on:false,landing:false,height:0,climb:0,
  reset,begin,step,panel,readout,toggleLanding,release,top:space.top
 };
 function release(){
  manual.clear();
  for(const k of ['rise','sink'])$(k).classList.remove('pressed');
 }
 for(const k of ['rise','sink']){
  const el=$(k);
  el.onpointerdown=e=>{
   e.preventDefault();el.setPointerCapture(e.pointerId);
   manual.add(k);el.classList.add('pressed')
  };
  el.onpointercancel=el.onlostpointercapture=el.onpointerup=()=>{
   manual.delete(k);el.classList.remove('pressed')
  };
  el.onclick=e=>{if(!e.detail){air.landing=false;target=clamp(air.height+(k==='rise'?4:-4),1,MAX);panel()}}
 }
 function reset(){
  air.on=air.landing=raised=blocked=false;
  target=air.height=air.climb=0;release()
 }
 function begin(){
  if(!space.landable(s.x,s.y)||space.top(s.x,s.y,.42)>s.z+.5){toast('上方有遮挡，请到空旷处起飞');return false}
  reset();air.on=true;target=16;
  s.z=world.floor(s.x,s.y);s.mode=s.steer=s.speed=0;
  toast('竹蜻蜓  ·  长按升降，松开悬停',1850);
  return true
 }
 function toggleLanding(){
  if(air.landing){
   target=Math.max(1,air.height);air.landing=false;
  }else{
   if(!space.landable(s.x,s.y)){toast('此处无法降落，请移到空旷的陆地上');return}
   air.landing=true;target=0;s.speed=s.steer=0;
  }
  panel()
 }
 function panel(){
  for(const id of ['fly','ride','stunt','swap'])$(id).hidden=air.on;
  for(const id of ['land','rise','sink','altimeter'])$(id).hidden=!air.on;
  $('land').querySelector('span').textContent=air.landing?'取消':'降落';
  if(air.on)readout()
 }
 function readout(){
  $('metres').textContent=air.height.toFixed(1);
  $('altimeter').style.setProperty('--height',air.height*2+'%');
  $('airHint').textContent=air.landing?'降落中':blocked?'受阻':raised?'避障':air.height>=MAX-.01?'限高':air.climb>.18?'上升':air.climb<-.18?'下降':Math.abs(s.speed)>.1?'飞行':'悬停';
 }
 function step(dt,gas){
  const lift=Number(keys.has('Space')||keys.has('KeyR')||manual.has('rise'))-
             Number(keys.has('KeyC')||manual.has('sink'));
  if(lift){
   if(air.landing){air.landing=false;panel()}
   target=clamp(air.height+lift*11*dt,1,MAX)
  }
  if(air.landing){gas=0;s.steer=0}
  const floor=world.floor(s.x,s.y);
  let h=air.height;
  const lastZ=s.z;
  s.yaw+=dt*(2.25-.047*Math.abs(s.speed))*s.steer;
  const ix=Math.sin(s.yaw),iy=Math.cos(s.yaw);
  const direction=gas<0?-1:1;
  raised=blocked=false;
  let min=air.landing?0:Math.max(h>=1?1:0,space.top(s.x,s.y,.42)-floor-.4);
  // Lift ahead of solid objects, and keep this height until the pilot chooses to descend.
  if(gas&&h>.65){
   for(const gap of [1.4,4,9,15,23,31]){
    const u=s.x+direction*ix*gap,v=s.y+direction*iy*gap;
    if(Math.abs(u)>1639.5||Math.abs(v)>952.5)break;
    const obstacle=space.top(u,v,.81)-world.floor(u,v);
    if(obstacle>.55){
     const need=obstacle+1.25;
     if(need>h+.1&&need<=MAX&&need>target){target=need;raised=true}
    }
   }
  }
  if(!air.landing&&h>.72)min=Math.max(min,Math.min(MAX,space.top(s.x,s.y,.42)-floor+.83));
  if(min>target+.001){raised=true;target=min}
  const delta=target-h;
  h=clamp(h+clamp(delta,-11*dt,11*dt),0,MAX);
  if(air.landing&&h<=.005){
   s.z=floor;s.steer=s.speed=0;reset();return true
  }
  const vertical=(h-air.height)/(dt||1);
  const cap=Math.sqrt(Math.max(0,LIMIT**2-vertical**2));
  const desired=gas*(gas>0?cap:6.6);
  s.speed=clamp(s.speed+clamp(desired-s.speed,-dt*15,dt*(gas?9:15)),-cap,cap);
  let u=s.x+s.speed*dt*ix,v=s.y+s.speed*dt*iy;
  if(Math.abs(s.speed)>.001){
   const inBounds=Math.abs(u)<=1639.5&&Math.abs(v)<=952.5;
   if(!inBounds||h<.72||space.top(u,v,.72)+.65>world.floor(u,v)+h){
    blocked=true;s.speed=0
   }else{s.x=u;s.y=v}
  }
  air.height=h;s.z=world.floor(s.x,s.y)+h;
  air.climb=dt?clamp((s.z-lastZ)/dt,-11,11):0;
  return false
 }
 return air
}

