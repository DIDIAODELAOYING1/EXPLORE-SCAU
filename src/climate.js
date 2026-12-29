// All custom campus materials share these uniforms. Light colours for Three's
// built-in materials are linear. The painted landscape works in display RGB.
function createCampusClimate(scene,d,clock,sun,light,hemi){
 const weather={value:new T.Vector4()},season={value:new T.Vector4()};
 const tone={value:new T.Vector3()},horizon={value:new T.Vector3()},haze={value:1};
 const uniforms={weather,season,tone,horizon,haze};
 const weatherFog=scene.fog;
 const {glow:lamps,lightMap}=campusLamps(scene,d,uniforms);
 const particles=campusPrecipitation(scene,clock,uniforms);
 function smooth(lo,hi,x){const p=clamp((x-lo)/(hi-lo),0,1);return p*p*(3-2*p)}
 function setClimate(sky='sunny',quarter='spring',hour=14){
  const rain=+(sky==='rain'),snow=+(sky==='snow');
  const cloud=rain?1:snow?.85:sky==='cloudy'?.78:0;
  const elevation=Math.cos((hour-12)*TAU/24);
  const night=1-smooth(-.36,.047,elevation);
  const glow=(1-smooth(.04,.49,Math.abs(elevation)))*(1-night*.92)*(1-.72*cloud);
  const dusk=hour>12;
  // The original hand-painted sunlight and baked occlusion match 14:00.
  const heading=clamp((12-hour)*.515,-1.47,1.47);
  const height=Math.sin(.664*Math.abs(elevation)/.8660254);
  const headingMoon=clamp((hour<12?-hour:24-hour)*.445,-1.4,1.4);
  const direction=mix(heading,headingMoon,smooth(.11,.93,night));
  sun.set(Math.sin(direction)*Math.sqrt(1-height*height),Math.max(.065,height),Math.cos(direction)*Math.sqrt(1-height*height)).normalize();
  light.position.copy(sun);
  weather.value.set(night,glow,cloud,rain);
  season.value.set(+(quarter==='summer'),+(quarter==='autumn'),+(quarter==='winter'),snow);
  tone.value.set(1-.18*cloud+.09*snow,1-.122*cloud+.105*snow,1-.064*cloud+.09*snow)
      .lerp(new T.Vector3(1.13,dusk?.73:.796,dusk?.58:.76),glow)
      .lerp(new T.Vector3(.263,.338,.536).multiplyScalar(1-.2*cloud+.25*snow),night);
  horizon.value.set(.755,.877,.98)
      .lerp(new T.Vector3(.64-.13*rain+.18*snow,.73-.13*rain+.15*snow,.815-.1*rain+.116*snow),cloud)
      .lerp(new T.Vector3(1,dusk?.597:.714,dusk?.468:.697),glow)
      .lerp(new T.Vector3(.112,.179,.329).multiplyScalar(1-.17*rain+.55*snow),night);
  // Custom landscape shaders and Three.js materials use separate fog paths.
  haze.value=sky==='sunny'?0:1+.23*cloud+.21*rain+.39*snow;
  scene.fog=haze.value?weatherFog:null;
  if(scene.fog){
   scene.fog.color.setRGB(...horizon.value.toArray()).convertSRGBToLinear();
   scene.fog.near=36/haze.value;scene.fog.far=232/haze.value;
  }
  light.color.setHex(0xffebc6).lerp(new T.Color(0xff944a),glow).lerp(new T.Color(0x95b6fe),night);
  light.intensity=2.25*(1-.71*cloud)*(1-.51*night);
  hemi.color.setHex(0xeffaff).lerp(new T.Color(0xffcfca),glow).lerp(new T.Color(0xa6c6fe),night);
  hemi.intensity=(1.85+.19*cloud)*(1-.63*night);
  lamps.visible=night>.005;
  particles.visible=!!(rain||snow);
 }
 setClimate();
 return {uniforms,setClimate,lightMap,hideEffects(hidden){
  lamps.visible=!hidden&&weather.value.x>.005;
  particles.visible=!hidden&&(weather.value.w>0||season.value.w>0);
 }};
}

// Recover the marked upper triangle of each lamp diffuser directly from the
// packed geometry, so light pools and halos stay aligned across tile borders.
function campusLamps(scene,d,uniforms){
 const w=1750,h=1100,atlas=new Uint8Array(w*h),heads=[],corners=[];
 for(const {q,c,x,y} of d.tiles)for(let j=0,i=0;j<c.length;j+=4,i+=9){
  if(c[j]!==255||c[j+1]!==222||c[j+2]!==138||c[j+3]!==0)continue;
  if(q[i+3]-q[i]!==174||q[i+4]!==q[i+1]||q[i+7]-q[i+1]!==174)continue;
  const px=x+(q[i]+87)*.005,pz=-y-(q[i+1]+87)*.005,py=24.83+(q[i+2]+q[i+8])*.001;
  for(const a of [-1,-1,1,-1,1,1,-1,-1,1,1,-1,1])corners.push(a);
  for(let k=0;k<6;k++)heads.push(px,py,pz);
  const u=(w+px)*.5-.5,v=(h+pz)*.5-.5;
  for(let y=Math.floor(v)-7;y<=v+7;y++)for(let x=Math.floor(u)-7;x<=u+7;x++){
   if(x<0||x>=w||y<0||y>=h)continue;
   const n=y*w+x;
   atlas[n]=Math.min(255,atlas[n]+255*Math.exp(-.087*((x-u)**2+(y-v)**2)));
  }
 }
 const tex=new T.DataTexture(atlas,w,h,T.RedFormat);tex.minFilter=tex.magFilter=T.LinearFilter;tex.needsUpdate=true;
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(heads,3));
 geo.setAttribute('uv',new T.Float32BufferAttribute(corners,2));
 const glow=new T.Mesh(geo,new T.ShaderMaterial({
  uniforms,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
  vertexShader:`
    varying vec2 pt;
    varying float intensity;
    uniform vec4 weather;
    void main(){
     vec4 p=viewMatrix*vec4(position,1.);
     intensity=weather.x*(1.-smoothstep(35.,195.,-p.z));
     pt=uv;p.xy+=uv*(2.68+weather.w*.93);p.z+=.53;
     gl_Position=projectionMatrix*p;
    }`,
  fragmentShader:`
    varying vec2 pt;
    varying float intensity;
    void main(){
     float r=length(pt);
     float glare=.84*exp(-16.*r)+.23*exp(-3.6*r)+.075*exp(-41.*abs(pt.y));
     gl_FragColor=vec4(vec3(1.,.756,.416),glare*intensity*(1.-smoothstep(.43,1.,r)));
    }`
 }));
 glow.frustumCulled=false;scene.add(glow);
 return {glow,lightMap:{value:tex}};
}

// A camera-centred volume wraps in world coordinates. Drops keep their paths
// when turning or ascending and are depth-tested against scenery and the rider.
function campusPrecipitation(scene,clock,uniforms){
 const geo=new T.BufferGeometry(),centres=[],corners=[];
 let seed=1543;
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 for(let n=0;n<(mobile?1750:3000);n++){
  const x=rand()*32,y=rand()*20,z=rand()*32;
  for(let k=0;k<6;k++)centres.push(x,y,z);
  corners.push(-1,-1,1,-1,1,1,-1,-1,1,1,-1,1);
 }
 geo.setAttribute('position',new T.Float32BufferAttribute(centres,3));
 geo.setAttribute('uv',new T.Float32BufferAttribute(corners,2));
 const drops=new T.Mesh(geo,new T.ShaderMaterial({
  uniforms:{clock,...uniforms},transparent:true,depthWrite:false,
  vertexShader:`
   uniform float clock;
   uniform vec4 weather;
   varying float alpha;
   varying vec2 pt;
   void main(){
    float wind=fract(position.x*.856+position.y*.157);
    float rain=weather.w;
    vec3 drift=mix(vec3(.48,-1.06,.19),vec3(2.8,-15.,.52),rain);
    vec3 p=position+drift*clock*(.68+.57*wind);
    if(rain<.5)p.xz+=vec2(sin(clock*1.19+position.z),cos(clock*1.44+position.x))*.42;
    vec3 box=vec3(32.,20.,32.);
    p=mod(p-cameraPosition+box*.5,box)-box*.5;
    vec3 mv=mat3(viewMatrix)*p;
    float dist=length(p);
    alpha=(1.-smoothstep(8.,16.,dist))*smoothstep(.4,1.85,dist)*(1.-smoothstep(8.,10.,abs(p.y)));
    pt=uv;
    float size=(.62+.66*wind);
    if(rain>.5){
     vec2 line=(mat3(viewMatrix)*drift).xy;
     vec2 across=normalize(vec2(line.y,-line.x)+vec2(.0001));
     mv.xy+=size*(uv.y*line*.016+uv.x*across*(.008+.00144*dist));
    }else mv.xy+=uv*.041*size;
    gl_Position=projectionMatrix*vec4(mv,1.);
   }`,
  fragmentShader:`
   varying vec2 pt;
   varying float alpha;
   uniform vec4 weather;
   void main(){
    float cover=1.-smoothstep(.1,1.,length(pt));
    vec3 tint=mix(vec3(.984,.99,1.),vec3(.7,.86,1.),weather.w);
    gl_FragColor=vec4(tint,alpha*cover*mix(.94,.66,weather.w)*(1.-weather.x*.24));
   }`
 }));
 drops.frustumCulled=false;drops.renderOrder=4;scene.add(drops);
 return drops;
}
