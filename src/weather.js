function makeWeather(world,show){
 const defaults={weather:'sunny',season:'spring',hour:14};
 const storage='explore-scau.sky.v1';
 let prefs={...defaults};
 const list=id=>Array.from($(id).querySelectorAll('button'));
 const valid=(id,val)=>list(id).some(el=>el.dataset.v===val);
 try{
  const a=JSON.parse(localStorage.getItem(storage));
  if(a&&valid('weathers',a.weather)&&valid('seasons',a.season)&&Number.isInteger(a.hour*4)&&a.hour>=0&&a.hour<24)prefs=a;
 }catch{}
 function apply(save=true){
  const {weather,season,hour}=prefs;
  const stamp=String(Math.floor(hour)).padStart(2,'0')+':'+String((hour%1)*60).padStart(2,'0');
  $('hour').textContent=stamp;
  $('clockRange').value=String(Math.round(hour*4));
  $('clockRange').setAttribute('aria-valuetext',stamp);
  const icon={sunny:hour<6||hour>=19?'moon':'sun',cloudy:'cloud',rain:'rain',snow:'snow'}[weather];
  $('skyIcon').setAttribute('href','#i-'+icon);
  for(const [id,v] of [['weathers',weather],['seasons',season],['times',hour]]){
   for(const b of list(id))b.setAttribute('aria-pressed',String(b.dataset.v===String(v)))
  }
  world.setClimate(weather,season,hour);
  if(save)try{localStorage.setItem(storage,JSON.stringify(prefs))}catch{}
 }
 for(const [id,key] of [['weathers','weather'],['seasons','season'],['times','hour']]){
  for(const b of list(id))b.onclick=()=>{prefs[key]=key==='hour'?Number(b.dataset.v):b.dataset.v;apply()}
 }
 $('clockRange').oninput=e=>{prefs.hour=Number(e.target.value)/4;apply()};
 $('restoreSky').onclick=()=>{prefs={...defaults};apply()};
 $('forecast').onclick=()=>show('weather');
 $('weather').onclick=e=>{if(e.target===$('weather'))show('')};
 apply(false);
 return {get raining(){return prefs.weather==='rain'}}
}
