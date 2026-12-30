const T=THREE,$=id=>document.getElementById(id),clamp=(x,a,b)=>Math.min(b,Math.max(a,x)),mix=(a,b,t)=>a+(b-a)*t;
const PI=Math.PI, TAU=PI*2, mobile=matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>0;
function inside(x,y,poly){
 let c=false;
 for(let i=0,j=poly.length-1;i<poly.length;j=i++){
  let a=poly[i],b=poly[j];
  if((a[1]>y)!=(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])c=!c;
 }
 return c;
}
const inflateAsset=loadBinary;
async function openCampus(){
 const buf=await inflateAsset('archive');
 let n=new DataView(buf).getUint32(0,true),d=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,4,n)));
 let o=4+n+(n&1);
 d.tiles=d.cells.map(([x,y,n])=>{
   const q=new Int16Array(buf,o,n*9),c=new Uint8Array(buf,o+n*18,n*4);
   o+=n*22;
   return {x:x*80+40,y:y*80+40,n,q,c};
 });
 if(d.beds){
  d.pxyz=new Int16Array(buf,o,d.beds*3);d.pstate=new Uint8Array(buf,o+d.beds*6,d.beds*4)
 }
 return d;
}
function createWorld(scene,renderer,d,clouds,illumination){
 if(illumination){illumination.flipY=false;illumination.needsUpdate=true}
 if(clouds){clouds.flipY=false;clouds.wrapS=T.RepeatWrapping;clouds.needsUpdate=true}
 const skyMap={value:clouds};
 const root=new T.Group();scene.add(root);
 const sun=new T.Vector3(-.86,.79,.52).normalize(),light=new T.DirectionalLight(0xffebc6,2.25);
 const hemi=new T.HemisphereLight(0xeffaff,0xb7aacc,1.85);
 light.position.copy(sun);scene.add(light,hemi);
 scene.fog=new T.Fog(0xc7e6fa,36,232);
 const shadeMX=new T.Matrix4(), depthSize=mobile?1024:2048;
 const rt=new T.WebGLRenderTarget(depthSize,depthSize,{depthTexture:new T.DepthTexture(depthSize,depthSize,T.UnsignedIntType)});
 const shadowCam=new T.OrthographicCamera(-55,55,55,-55,1,245);
 const depthMat=new T.MeshBasicMaterial({side:T.DoubleSide,colorWrite:false});
 const clock={value:0},pos={value:new T.Vector4()},axis={value:new T.Vector2()},lightDir={value:sun};
 // Geometry-only tools do not construct a renderer or load the climate module.
 const climate=renderer?createCampusClimate(scene,d,clock,sun,light,hemi):{uniforms:{}};
 const climateUniforms=climate.uniforms;

 function setClimate(weather,season,hour){
   climate.setClimate(weather,season,hour);
   mirrorStamp=-Infinity;
   sx=Infinity; // invalidate directional shadows even while standing still
 }
 const mk=new T.Matrix4(),rshadow=new T.WebGLRenderTarget(256,256,{minFilter:T.LinearFilter,magFilter:T.LinearFilter});
 const rcam=new T.OrthographicCamera(-2.6,2.6,2.6,-2.6,.2,18);
 const rigid=new T.MeshBasicMaterial({side:T.DoubleSide,color:0x000000});
 const occScene=new T.Scene();
 occScene.background=new T.Color(0xffffff);occScene.overrideMaterial=rigid;
 const center=new T.Vector3();
 function riderShadow(model){
  center.copy(model.position);center.y+=.42;
  rcam.position.copy(center).addScaledVector(sun,9);rcam.lookAt(center);rcam.updateMatrixWorld();
  mk.multiplyMatrices(rcam.projectionMatrix,rcam.matrixWorldInverse);
  occScene.add(model);
  renderer.setRenderTarget(rshadow);renderer.render(occScene,rcam);renderer.setRenderTarget(null);
  scene.add(model);
 }
 function shadeRider(model){
  const done=new Set();
  model.traverse(o=>{
    const m=o.material;
    if(!o.isMesh||(!m?.isMeshPhongMaterial&&!m?.isMeshLambertMaterial)||done.has(m))return;
    done.add(m);
    m.onBeforeCompile=g=>{
      g.uniforms.scauDepth={value:rt.depthTexture};g.uniforms.scauMX={value:shadeMX};
      g.uniforms.weather=climateUniforms.weather;
      g.vertexShader='varying vec3 campusWP;\n'+g.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\ncampusWP=(modelMatrix*vec4(transformed,1.)).xyz;');
      g.fragmentShader='uniform sampler2D scauDepth; uniform mat4 scauMX; varying vec3 campusWP; uniform vec4 weather;\n'+g.fragmentShader.replace('#include <opaque_fragment>',`
       vec3 q=(scauMX*vec4(campusWP,1.)).xyz*.5+.5;
       float direct=smoothstep(q.z-.0011,q.z-.0002,texture2D(scauDepth,q.xy).r);
       float rim=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
       float edge=smoothstep(.51,.96,rim);
       float sunward=smoothstep(-.4,.45,dot(normal,directionalLights[0].direction));
       direct=mix(direct,1.,smoothstep(.42,.49,max(abs(q.x-.5),abs(q.y-.5))));
       outgoingLight*=mix(vec3(.48,.568,.82),vec3(1.),mix(direct,1.,weather.z*.57));
       outgoingLight+=edge*mix(vec3(.039,.075,.122),mix(vec3(.317,.216,.097),vec3(.14,.227,.34),weather.x),sunward*direct);
       #include <opaque_fragment>`);
    }
  })
 }
 function makeNameplates(){
  if(!d.signs?.length||typeof document==='undefined')return;
  const c=document.createElement('canvas');c.width=2048;c.height=2048;
  const g=c.getContext('2d');g.scale(.66,.66);g.textAlign='center';g.textBaseline='middle';
  let pos=[],uv=[];
  for(let j=0;j<d.signs.length;j++){
   const [name,x,y,z,tx,ty,w,h]=d.signs[j];
   const X=j%6*512,Y=Math.floor(j/6)*80;
   const gilded=['林风亭','静思亭','儒亭'].includes(name);
   g.fillStyle=gilded?'#20211c':name.includes('↓')?'#1263a9':'#244761';g.fillRect(X,Y,512,80);
   g.strokeStyle='#dfc292';g.lineWidth=3;g.strokeRect(X+5,Y+5,502,70);
   g.fillStyle=gilded?'#ffdc84':'#fff5cb';g.font='bold 49px "Microsoft YaHei", sans-serif';
   g.fillText(name.split(' · ')[0],X+256,Y+41,472);
   const width=w*.71;
   for(const [u,v] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]){
    let k=(u-.5)*width;
    pos.push(x+tx*k+ty*1.467,z+h+.097+(.5-v)*width*.147,-y-ty*k+tx*1.467);
    uv.push(.66*(X+2+u*508)/2048,1-.66*(Y+2+v*76)/2048)
   }
  }
  const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;
  const mesh=new T.BufferGeometry();mesh.setAttribute('position',new T.Float32BufferAttribute(pos,3));mesh.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  scene.add(new T.Mesh(mesh,new T.MeshBasicMaterial({map:tex,side:T.DoubleSide})))
 }
 makeNameplates();
 // Paint the entrance directory from the game map. The board has no network dependencies.
 function makeWayfinding(){
  if(!d.guideBoard||typeof document==='undefined')return;
  function panel([x,y,z,a,w,h],canvas){
   const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
   const mesh=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map,transparent:true,alphaTest:.08}));
   mesh.position.set(x,z,-y);mesh.rotation.y=a;scene.add(mesh);
  }
  const c=document.createElement('canvas');c.width=1024;c.height=616;
  const g=c.getContext('2d'),ink='#185248',cream='#fff8df';
  function rect(x,y,w,h,color){g.fillStyle=color;g.fillRect(x,y,w,h)}
  function text(s,x,y,px,color=ink){
   g.font='bold '+px+'px "Microsoft YaHei",sans-serif';g.fillStyle=color;g.fillText(s,x,y);
  }
  rect(0,0,1024,616,cream);rect(0,0,1024,94,ink);
  text('华南农业大学   校园导览图',32,62,44,cream);
  text('五山校区',812,59,33,'#efce82');
  rect(16,108,992,488,'#e0eccf');
  g.save();g.beginPath();g.rect(16,108,992,488);g.clip();
  const X=x=>512+x*.30,Y=y=>361-y*.255;
  function path(points,color,width=0){
   g.beginPath();for(const [x,y] of points)g.lineTo(X(x),Y(y));
   if(width){g.strokeStyle=color;g.lineWidth=width;g.stroke()}else{g.fillStyle=color;g.fill()}
  }
  for(const p of d.water)path(p,'#67bfd5');
  for(const p of d.roads)path(p,'#fffff9',3.8);
  for(const [,p] of d.footprints)path(p[0],'#b58963');
  for(const [name,x,y] of [['华山',-1370,315],['燕山',-237,555],['启林北',1110,480],['启林南',1042,138],['泰山',1045,-550],['主校区',-600,-184],['树木园',180,-363]]){
   g.lineWidth=5;g.strokeStyle=cream;g.font='bold 25px sans-serif';g.strokeText(name,X(x),Y(y));
   text(name,X(x),Y(y),25);
  }
  const x=X(d.guideBoard[0]),y=Y(d.guideBoard[1]);
  g.beginPath();g.arc(x,y,10,0,TAU);g.fillStyle='#db462e';g.fill();
  rect(x-190,y-20,177,39,'#be442b');text('当前位置 · 西南门',x-183,y+7,20,'white');
  text('↑ 北',919,149,25);g.restore();panel(d.guideBoard,c);
  if(!d.inscription)return;
  const stone=document.createElement('canvas');stone.width=128;stone.height=512;
  const brush=stone.getContext('2d');brush.fillStyle='#9d311f';brush.font='bold 110px KaiTi, serif';
  [...'林風亭'].forEach((v,i)=>brush.fillText(v,9,i*160+125));
  panel([...d.inscription,0,.34,1.15],stone);
 }
 makeWayfinding();
 // Blossom petals drift from local trees. A single dynamic geometry keeps draw calls low.
 function blossomWind(){
  const flowers=d.planting.filter(t=>t[5]===1);
  const p=new Float32Array(180*9),v=new T.BufferAttribute(p,3).setUsage(T.DynamicDrawUsage);
  const g=new T.BufferGeometry();g.setAttribute('position',v);
  const wind=new T.Mesh(g,new T.MeshBasicMaterial({color:0xffc6dd,side:T.DoubleSide}));
  wind.frustumCulled=false;scene.add(wind);
  let xx=Infinity,yy=Infinity,close=[];
  return (x,y,time)=>{
   const q=climateUniforms.season.value;
   if(q.x+q.z+q.w>0){wind.visible=false;return}
   wind.material.color.setHex(q.y>0?0xff922c:0xffc6dd).multiplyScalar(1-climateUniforms.weather.value.x*.85);
   if((x-xx)**2+(y-yy)**2>12){xx=x;yy=y;close=flowers.filter(t=>(t[0]-x)**2+(t[1]-y)**2<31**2).slice(0,12)}
   let j=0;
   for(const [x,y,z,h,r] of close)for(let i=0;i<15;i++){
    const phase=(time*.11+i*.382+x*.24)%1,life=(phase+1)%1;
    const t=time+i*7.25+y,b=i*28.35+x;
    const px=x+Math.sin(b)*r+Math.sin(t)*.69+life*2.96;
    const py=z+.2+(1-life)*h*.78;
    const pz=-y+Math.sin(b*4)*r+.64*Math.cos(t*.8);
    const k=.038*Math.min(1,life*9,(1-life)*8),dx=k*Math.sin(2*t),dz=k*Math.cos(2*t);
    v.setXYZ(j++,px+dx,py+k*.4,pz+dz);
    v.setXYZ(j++,px-dx,py-k*.72,pz-dz);
    v.setXYZ(j++,px+dz,py+.57*k*Math.sin(t*3),pz-dx)
   }
   g.setDrawRange(0,j);wind.visible=j>0;v.needsUpdate=true
  }
 }
 const petals=blossomWind();
 const reflectedMap={value:null},reflectedVP={value:new T.Matrix4()},lakePlane={value:new T.Vector4(0,0,0,0)};
 let mirrorStamp=-Infinity;
 const terrainMat=new T.ShaderMaterial({
   name:'五山 · 校园与滨水景观',
   uniforms:{...climateUniforms,lampMap:climate.lightMap,indirect:{value:illumination},skyMap,riderMX:{value:mk},riderTex:{value:rshadow.texture},shadowMX:{value:shadeMX},depthMap:{value:rt.depthTexture},clock,pos,axis,lightDir,px:{value:1/depthSize}},
   side:T.DoubleSide,
   vertexShader:`
    attribute vec4 tint;
    attribute vec3 faceN;
    varying vec3 flatN;
    varying vec4 vColor;
    varying vec3 wp;
    void main(){wp=(modelMatrix*vec4(position,1.)).xyz;vColor=tint;flatN=faceN;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
   `,
   fragmentShader:`
   varying vec3 flatN;
   uniform float clock,px;
   uniform sampler2D reflectedMap;
   uniform mat4 reflectedVP;
   uniform vec4 lakePlane;
   uniform vec4 pos;
   uniform vec2 axis;
   uniform mat4 shadowMX,riderMX; uniform sampler2D riderTex;
   uniform vec3 lightDir;
   uniform vec4 weather,season;
   uniform float haze;
   uniform vec3 tone,horizon;
   uniform sampler2D depthMap,skyMap,indirect,lampMap;
   varying vec4 vColor;
   varying vec3 wp;
   float rand(vec2 p){vec3 n=fract(vec3(p.xyx)*.1031);n+=dot(n,n.yzx+33.33);return fract((n.x+n.y)*n.z);}
   float lightNoise(vec2 p){
     vec2 k=floor(p),q=fract(p);q=q*q*(3.-2.*q);
     return mix(mix(rand(k),rand(k+vec2(1.,0.)),q.x),mix(rand(k+vec2(0.,1.)),rand(k+1.),q.x),q.y);
   }
   float getLight(vec3 p,float scalar){
     vec3 q=(shadowMX*vec4(p,1.)).xyz*.5+.5;
     float edge=max(abs(q.x-.5),abs(q.y-.5));
     if(edge>.495)return 1.;
     float s=0.;
     float z=q.z-(.00035+.00095*(1.-scalar));
     s+=step(z, texture2D(depthMap,q.xy+vec2(-1.0,-1.0)*px).x);
     s+=step(z, texture2D(depthMap,q.xy+vec2(-1.0,0.0)*px).x);
     s+=step(z, texture2D(depthMap,q.xy+vec2(-1.0,1.0)*px).x);
     s+=step(z, texture2D(depthMap,q.xy+vec2(0.0,-1.0)*px).x);
     s+=step(z, texture2D(depthMap,q.xy+vec2(0.0,0.0)*px).x);
     s+=step(z, texture2D(depthMap,q.xy+vec2(0.0,1.0)*px).x);
     s+=step(z, texture2D(depthMap,q.xy+vec2(1.0,-1.0)*px).x);
     s+=step(z, texture2D(depthMap,q.xy+vec2(1.0,0.0)*px).x);
     s+=step(z, texture2D(depthMap,q.xy+vec2(1.0,1.0)*px).x);
     return mix(s/9.,1.,smoothstep(.355,.49,edge));
   }
   void main(){
    vec3 c=vColor.rgb, n=flatN*(gl_FrontFacing?1.:-1.);
    vec3 v=cameraPosition-wp;
    float dst=length(v),type=floor(vColor.a*255.+.5);
    if(lakePlane.z>.5 && (type==4. || wp.y<lakePlane.x+.008))discard;
    float s=max(0.,dot(n,lightDir)),vis=getLight(wp+n*.035,s);
    float detail=1.-smoothstep(10.,55.,dst);
    float night=weather.x,glow=weather.y,cloudiness=weather.z,rain=weather.w,snow=season.w;
    vec3 emission=vec3(0.);
    vec2 xy=wp.xz;
    if(type==1.){
      c=mix(vec3(.18,.48,.26),vec3(.62,.79,.355),clamp((c.r-.42)*1.53+.09*sin(xy.x*1.7+sin(xy.y))+.07*cos(xy.y*1.18),0.,1.));
      vec2 grass=xy*vec2(14.,21.);
      grass.x+=floor(grass.y)*.49;
      float stipple=rand(floor(grass));
      float meadowValue=lightNoise(xy*.65);
      c+=vec3(.136,.096,.038)*(meadowValue-.5)+vec3(.034,.041,.012)*(stipple-.5)*detail;
      c+=vec3(.078,.069,.023)*step(.84,stipple)*detail*meadowValue;
      c*=.984+.018*step(.5,fract(.24*xy.y-.04*xy.x));
      c*=vec3(1.)+season.x*vec3(-.29,-.048,.105)+season.y*vec3(.36,-.088,-.156);
      c=mix(c,vec3(.533,.575,.465)*(.67+.59*meadowValue),season.z*.82);
      c=mix(c,vec3(.812,.88,.943)+.093*(meadowValue-.5),snow*.94);
    }else if(type==2.||type==8.){
      float noise=rand(floor(xy*58.));
      float wear=lightNoise(xy*.21);
      float pebble=rand(floor(xy*35.));
      c=vec3(.313,.345,.423)+.011*sin(xy.x*.78+xy.y*.13)+.058*(noise-.5)*detail+.022*(rand(floor(xy*11.))-.5)*detail+.018*(rand(floor(xy*4.))-.5)*detail;
      c+=vec3(.045,.042,.044)*(wear-.5)+(.038*step(.95,pebble)-.024*step(pebble,.06))*detail;
      float lightPath=pow(max(0.,dot(reflect(-normalize(v),n),lightDir)),18.);
      c+=vis*vec3(.148,.132,.107)*lightPath*(.35+wear);
      if(rain>.0){
       float ripple=sin(1.5*clock+xy.x*29.+10.*wear)*.008;
       float puddle=smoothstep(.47,.73,wear+ripple);
       float gloss=pow(1.-clamp(abs(v.y)/dst,0.,1.),3.);
       c*=.75;
       c+=vec3(.356,.422,.522)*gloss*(.49+.57*puddle);
       if(dst<31.){
        vec2 tile=xy*2.64,cell=floor(tile);
        float seed=rand(cell);
        float age=fract(clock*1.29+seed*7.);
        vec2 centre=vec2(.27+.46*seed,.27+.46*rand(cell+17.));
        float ring=1.-smoothstep(.024,.079,abs(length(fract(tile)-centre)-age*.277));
        c+=vec3(.351,.392,.45)*ring*(1.-age)*step(.61,seed)*(1.-smoothstep(13.,30.,dst));
       }
      }
      c=mix(c,vec3(.80,.85,.91),snow*(.124+.322*smoothstep(.64,.89,wear)));
    }else if(type==3.){
      vec2 uv=xy*vec2(1.65,2.93);uv.x+=floor(uv.y)*.5;
      vec2 grid=abs(fract(uv-.5)-.5)/max(fwidth(uv),vec2(.001));
      float line=1.-min(min(grid.x,grid.y),1.);
      c=mix(c,vec3(.784,.746,.69),.68)+.06*(rand(floor(uv))-.5)-.107*line*detail;
      c+=.026*detail*(rand(floor(xy*35.))-.5);
      c*=1.-.19*rain;
      c=mix(c,vec3(.84,.89,.92),snow*.52);
    }else if(type==4.){
      float shoal=step(.45,c.r),pool=step(.8,c.b);
      float flow=step(.63,c.b)*(1.-pool);
      vec2 p=xy-vec2(.32,.56)*clock*flow;
      float wide=sin(dot(p,vec2(.83,1.59))+clock*.85+sin(p.y*.48));
      float wave=sin(p.y*7.6+p.x*1.8+wide*1.65+clock*1.82);
      float fine=lightNoise(p*vec2(2.6,7.4)+vec2(clock*.56,-clock*.87))-.5;
      float glint=wide*.23+wave*.39+fine*(1.3+rain);
      vec2 ripple=vec2(wave*.24+wide*.51+fine,glint)*(.64+rain*.58);
      vec3 N=normalize(vec3(.048*ripple.x,1.,.066*ripple.y));
      vec3 dir=reflect(-normalize(v),N);
      float shine=pow(1.-clamp(dot(normalize(v),N),0.,1.),3.);
      vec3 cirrus=texture2D(skyMap,vec2(.5+atan(dir.x,-dir.z)*.159155+.00029*clock,abs(dir.y)*.63662)).rgb;
      vec3 skyTint=mix(vec3(.33,.707,.933),vec3(.80,.912,.954),cirrus.r*cirrus.g);
      vec3 lagoon=mix(vec3(.048,.405,.444),vec3(.107,.536,.501),shoal*.63+fine*.11);
      c=mix(lagoon,vec3(.08,.615,.76),pool)+.026*glint;
      c=mix(c,skyTint,.24+.55*shine);
      c=mix(c,vec3(.29,.435,.506)+.028*wave,.64*cloudiness);
      float errorY=abs(wp.y-lakePlane.x);
      float matchHeight=flow*lakePlane.w>.5 ? 1.-smoothstep(.10,.67,errorY) : 1.-step(.045,errorY);
      if(lakePlane.y*matchHeight>.01){
       vec4 pr=reflectedVP*vec4(wp,1.);
       vec2 uv=.5+pr.xy/(2.*max(.01,pr.w)) + ripple*vec2(.006,.013);
       vec2 edge=min(uv,1.-uv);
       float weight=smoothstep(.012,.113,min(edge.x,edge.y))*lakePlane.y*matchHeight;
       vec3 reflected=texture2D(reflectedMap,clamp(uv,.001,.999)).rgb;
       c=mix(c,reflected*vec3(.83,.965,1.)+.017*glint,weight*(.54+.34*shine-.08*shoal));
      }
      emission+=vec3(.82,.949,1.)*smoothstep(.94,1.23,glint)*(.45+.48*shine)*(1.-night)*(1.-cloudiness);
      emission+=vec3(1.,.717,.328)*pow(max(0.,dot(dir,lightDir)),74.)*(glow+.1*night);
    }else if(type==16.){
      vec2 uv=vec2((xy.x+xy.y*.78)*.94,wp.y*3.5);
      if(abs(n.z)<.48)uv.x=xy.y*.96;
      uv.x+=floor(uv.y)*.47;
      vec2 edge=abs(fract(uv)-.5);
      float mortar=smoothstep(.426,.48,max(edge.x*.94,edge.y));
      c+=(rand(floor(uv))-.5)*.115;
      c+=detail*((lightNoise(xy*9.+wp.y*11.)-.5)*.102-mortar*.107);
    }else if(type==0.||type>=10.){
      float span=dot(xy,normalize(vec2(-n.z,n.x)+.000001));
      if((type==11.||type==15.|| (type==0. && c.b>c.r+.055 && c.g>c.r+.018))&&abs(n.y)<.4){
       vec3 ray=reflect(-normalize(v),n);
       float alt=clamp(ray.y+.075,.001,.95);
       vec2 uv=vec2(.5+atan(ray.x,-ray.z)*.159155+clock*.00029,asin(alt)*.63662);
       vec3 cloud=texture2D(skyMap,uv).rgb;
       float panel=rand(floor(vec2(span*.74,wp.y*.31)));
       float pane=fract(span*.74);
       float mull=1.-smoothstep(.01,.026+min(.075,fwidth(span)*.47),abs(pane-.5));
       vec3 tint=mix(vec3(.118,.235,.36),vec3(.264,.568,.764),smoothstep(-.18,.33,ray.y));
       float glint=1.-smoothstep(.012,.075,abs(fract(span*.19+wp.y*.116)-.6));
       c=mix(c,tint,.83)+.16*(panel-.5)+.13*glint*detail;
       c+=vec3(.52,.44,.32)*cloud.r*cloud.g*smoothstep(-.055,.18,ray.y);
       c=mix(c,vec3(.83,.91,.91),mull*(1.-smoothstep(17.,75.,dst))*.8);
       if(type==15.){
        float room=rand(vec2(floor(span*.293),floor(wp.y*.32)));
        c=c*(.48+.15*room)+vec3(.034,.041,.065);
       }
       if(night>.0&&(type==11.||type==15.)){
        float room=rand(vec2(floor(span*.253),floor(wp.y*.32)));
        vec3 bulb=mix(vec3(1.,.646,.261),vec3(.657,.836,1.),smoothstep(.84,.97,room));
        emission+=bulb*step(.485,room)*(.57+.23*panel)*night*(1.-.85*mull);
       }
      }else if(c.g>c.r+.08 && c.g>c.b+.035)c*=vec3(.82,1.05,1.34);
      else if(c.r>c.g*1.29)c=c*vec3(1.12,1.,.98)+vec3(.025,.018,.03);
      if(c.r>.68&&c.b>.48)c=mix(c,vec3(.99,.95,.866),.24);
      if((type==10.||type==12.) && abs(n.y)<.2 && dst<50.){
        bool brick=type==12.;
        vec2 u=vec2(span,wp.y)*(brick?vec2(2.85,7.8):vec2(.92,2.1));
        u.x+=.5*floor(u.y);
        vec2 lines=abs(fract(u-.5)-.5);
        float seam=1.-smoothstep(.012,.066,min(lines.x,lines.y));
        c+=detail*((brick?.076:.028)*(rand(floor(u))-.5)+seam*(brick?.072:-.045));
      }
      if(type==13.&&abs(n.y)>.12){
       float tile=sin(wp.x*20.+wp.z*20.)*.036;
       c+=tile*detail;
      }
    }
    float band=.48*s+.30*smoothstep(.014,.113,s)+.22*smoothstep(.54,.67,s);
    vec3 fill=vec3(.594,.683,.868)+n.y*.048;
    vec3 sunlight=vec3(.595,.493,.305)*band;
    if(type==11.){fill+=vec3(.144,.145,.133);sunlight*=.67;}
    if(type==7. && abs(n.y)<.3){
     vec2 uv=vec2(dot(xy,normalize(vec2(-n.z,n.x)))*.296,wp.y*.308);
     vec2 a=abs(fract(uv)-.5);
     float window=(1.-smoothstep(.283,.305,a.x))*(1.-smoothstep(.218,.238,a.y));
     c=mix(c*.89,vec3(.28,.40,.49),window*.85);
     emission+=night*vec3(.78,.559,.289)*window*step(.61,rand(floor(uv)));
    }
    if(type==1.||type==2.||type==3.||type==6.){
      vec3 shade=texture2D(indirect,.5+xy/vec2(3500.,2200.)).rgb;
      float sunPatch=shade.b;
      if(sunPatch>.06&&dst<58.){
        vec2 g=xy+vec2(.13*sin(clock*1.53+xy.x),.16*cos(clock*1.06+xy.y));
        float fine=.57*lightNoise(g*2.73)+.43*lightNoise(g*6.79);
        float fleck=smoothstep(.57,.79,fine);
        vis=mix(vis,.07+.92*fleck,.71*sunPatch*(1.-smoothstep(23.,58.,dst)));
      }
      float farShadow=max(shade.g,.74*sunPatch);
      vis*=1.-.82*farShadow*smoothstep(26.,65.,dst);
      c*=1.-shade.r*vec3(.47,.414,.307);
    }
    if(type>=10.&&abs(n.y)>.66)c=mix(c,vec3(.862,.896,.953),snow*.874);
    c*=mix(fill+sunlight*vis,vec3(.78,.808,.85)+.11*n.y,cloudiness*.68);
    if(type==6. && vColor.r>.9 && vColor.b>.65)c=mix(c,vec3(.87,.861,.851),.28);
    if(type==0.&&vColor.r>.98&&vColor.g<.8&&vColor.b<.31)c+=vec3(.13,.082,0.);
    vec2 local=wp.xz-pos.xy;
    if(dot(local,local)<10.&&abs(wp.y-pos.z)<.56){
      vec2 a=vec2(dot(local,axis),dot(local,vec2(axis.y,-axis.x)));
      float contact=length(a/vec2(pos.w,.355));
      float ao=.52*exp(-1.90*contact*contact);
      vec2 body=local-vec2(.42,-.34);
      ao+=.13*exp(-dot(body,body)*2.42);
      vec2 uv=(riderMX*vec4(wp,1.)).xy*.5+.5;
      float sh=1.-.25*(texture2D(riderTex,uv+vec2(.002,.002)).r+texture2D(riderTex,uv+vec2(-.002,.002)).r+texture2D(riderTex,uv+vec2(.002,-.002)).r+texture2D(riderTex,uv-vec2(.002,.002)).r);
      c*=1.-vec3(.33,.293,.24)*sh*vis*(1.-.56*cloudiness);
      c*=1.-ao;
    }
    float aim=max(0.,dot(-v/dst,lightDir));
    c+=vec3(1.,.78,.47)*(.092*pow(aim,9.)+.21*pow(aim,49.))*(.38+.62*vis)*(1.-cloudiness);
    c+=vec3(.055,.035,.016)*vis*band*smoothstep(.63,.96,c.r);
    vec3 daylight=c;
    c*=tone;
    if(night>.0){
      if(type==0.&&vColor.r>.99&&abs(vColor.g-.871)<.005&&abs(vColor.b-.541)<.005)
       emission+=vec3(1.5,1.16,.65)*night;
      if(type==1.||type==2.||type==3.||type==6.||type==8.||type==9.){
        float pool=texture2D(lampMap,.5+xy/vec2(3500.,2200.)).r;
        emission+=night*(daylight+.084)*vec3(1.03,.649,.314)*pool*(1.+.32*rain);
        if(pos.w>.8&&abs(wp.y-pos.z)<1.1){
          float u=dot(local,axis),vside=dot(local,vec2(axis.y,-axis.x));
          float beam=exp(-.023*(u-5.)*(u-5.)-.22*vside*vside)*smoothstep(.9,2.3,u);
          emission+=night*beam*(daylight+.15)*vec3(.84,.842,.76);
        }
      }
    }
    c+=emission;
    float range=dst*haze;
    c=mix(c,horizon,clamp(.128*smoothstep(8.,87.,range)+.872*smoothstep(54.,241.,range),0.,1.));
    vec3 hi=max(vec3(0.),c-.88);c=min(c,vec3(.88))+hi/(1.+hi*4.3);
    gl_FragColor=vec4(c,1.);
   }`});
 Object.assign(terrainMat.uniforms,{reflectedMap,reflectedVP,lakePlane});
 const sky=new T.Mesh(new T.SphereGeometry(1,36,20),new T.ShaderMaterial({
   uniforms:{clock,lightDir,skyMap,...climateUniforms},side:T.BackSide,depthWrite:false,
   vertexShader:`varying vec3 v;void main(){v=position;vec4 q=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=q.xyww;}`,
   fragmentShader:`
   uniform float clock;
   uniform vec3 lightDir;
   uniform vec4 weather;
   uniform vec3 horizon;
   varying vec3 v;
   uniform sampler2D skyMap;
   float starSeed(vec2 p){
    vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);
   }
   void main(){
    float night=weather.x,glow=weather.y,cloudiness=weather.z;
    vec3 dir=normalize(v);float h=max(.0,dir.y);
    float ang=atan(dir.x,-dir.z);
    vec2 uv=vec2(ang*.159154943+.5+clock*(.00029+cloudiness*.00092),asin(clamp(h,0.,1.))*.63661977);
    vec3 field=texture2D(skyMap,uv).rgb;
    vec3 color=mix(vec3(.845,.953,1.),vec3(.066,.565,.954),1.-exp(-h*6.7));
    color=mix(color,vec3(.047,.206,.697),smoothstep(.085,.79,h)*.91);
    color+=vec3(.62,.58,.55)*field.b*.29*smoothstep(.04,.25,h)*(1.-smoothstep(.4,.87,h));
    vec3 high=mix(vec3(.416,.647,.917),vec3(1.,1.,1.),smoothstep(.04,.86,field.g));
    high+=vec3(.072,.047,.023)*smoothstep(.67,.94,field.g);
    color=mix(color,high,field.r*smoothstep(-.024,.085,h));
    float jet=abs(dot(dir,normalize(vec3(-.204,1.,.348))));
    float trail=(1.-smoothstep(.00042,.0038,jet))*smoothstep(.15,.37,h)*smoothstep(.2,.66,-dir.z);
    color=mix(color,vec3(1.,.997,.928),.76*trail);
    float f=max(0.,dot(dir,lightDir));
    if(glow>.0){
     vec3 sunset=mix(horizon+vec3(.067,.056,.028),vec3(.549,.38,.685),smoothstep(.0,.32,h));
     sunset=mix(sunset,vec3(.091,.189,.548),smoothstep(.193,.82,h));
     vec3 cloud=mix(vec3(.396,.283,.49),vec3(1.,.672,.479),smoothstep(.07,.82,field.g+f*.21));
     sunset=mix(sunset,cloud,field.r*smoothstep(.01,.125,h));
     sunset+=vec3(.53,.239,.018)*pow(f,7.);
     color=mix(color,sunset,glow);
    }
    if(night>.0){
     vec3 space=mix(horizon,vec3(.021,.046,.17),smoothstep(0.,.658,h));
     vec2 coord=dir.xz/(1.+h)*241.;
     float seed=starSeed(floor(coord));
     float dotSize=1.-smoothstep(.03,.115+.07*seed,length(fract(coord)-.5));
     space+=step(.974,seed)*dotSize*(.695+.215*sin(clock*2.+seed*369.))*smoothstep(.033,.31,h);
     space+=vec3(.274,.353,.54)*pow(f,43.)+vec3(.223,.25,.293)*pow(f,293.);
     float disc=smoothstep(.99896,.99917,f);
     space=mix(space,vec3(1.,.947,.785),disc);
     vec3 cloud=mix(vec3(.066,.095,.205),vec3(.227,.313,.491),field.g);
     space=mix(space,cloud,.76*field.r*smoothstep(.036,.185,h));
     color=mix(color,space,night);
    }
    if(cloudiness>.0){
     float veil=field.b*.241+field.r*(field.g-.56)*.52;
     vec3 cloud=horizon*(.778+veil-.136*smoothstep(.18,.91,h));
     color=mix(color,cloud,cloudiness*.89);
    }
    color+=vec3(1.,.855,.578)*(.245*pow(f,6.)+.43*pow(f,58.)+.76*pow(f,530.)+1.4*smoothstep(.99934,.99958,f))*(1.-night)*(1.-cloudiness);
    color=mix(horizon,color,smoothstep(-.07,.12,dir.y));
    gl_FragColor=vec4(color,1.);
   }`}));
 sky.frustumCulled=false;sky.renderOrder=-10;scene.add(sky);
 const gardenStep=createGarden(scene,d,clock,shadeMX,rt.depthTexture,sun,climateUniforms);
 const treeStep=createTrees(scene,d.planting,floor,lightDir,climateUniforms);
 const barriers=new Map(),canopies=new Map(),tileGrid=new Map();
 function spatial(table,x,y,item){let k=Math.floor(x/20)*500+Math.floor(y/20);if(!table.has(k))table.set(k,[]);table.get(k).push(item)}
 function indexArea(table,x,y,u,v,item){
  for(let i=Math.floor(x/20);i<=Math.floor(u/20);i++)for(let j=Math.floor(y/20);j<=Math.floor(v/20);j++)spatial(table,i*20,j*20,item)
 }
 // Library stairs and landing extend beyond the source footprint.
 const steps=[[-513.22,-128.72],[-484.47,-122.27],[-487.35,-109.55],[-516.10,-116.00]];
 indexArea(barriers,-517.2,-129.8,-483.4,-108.5,[steps]);
 for(let [,rings] of d.footprints){
  let p=rings[0],x=p.map(a=>a[0]),y=p.map(a=>a[1]);
  indexArea(barriers,Math.min(...x)-1,Math.min(...y)-1,Math.max(...x)+1,Math.max(...y)+1,rings);
 }
 for(let t of d.planting)indexArea(canopies,t[0]-1,t[1]-1,t[0]+1,t[1]+1,t);
 const key=(x,y)=>Math.floor(x/20)*500+Math.floor(y/20);
 const furniture=new Map();
 for(let seat of d.benches||[]){
   let [x,y,u,v]=seat;
   indexArea(furniture,Math.min(x,u)-1,Math.min(y,v)-1,Math.max(x,u)+1,Math.max(y,v)+1,seat)
 }
 const boundary=new Map();
 for(const path of d.fences?.walls||[]){
  for(let i=1;i<path.length;i++){
   const [x,y]=path[i-1],[u,v]=path[i];
   indexArea(boundary,Math.min(x,u)-1,Math.min(y,v)-1,Math.max(x,u)+1,Math.max(y,v)+1,[x,y,u,v]);
  }
 }
 function closeTo(x,y,r,a,b,c,d){
   const dx=c-a,dy=d-b,s=clamp(((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy||1),0,1);
   return (x-a-dx*s)**2+(y-b-dy*s)**2<=r*r
 }
 function structure(x,y,r=.28){
  let a=Math.abs(x+123.78);
  if(a<16&&Math.abs(y+653.21)<3.2+r&&[4.16,9.66,13.87].some(t=>Math.abs(t-a)<.86+r))return true;
  if(Math.abs(x-656)<2.25+r&&Math.abs(y+660)<2.25+r)return true;

  let k=key(x,y),edges=boundary.get(k),items=barriers.get(k);
  if(edges)for(let e of edges)if(closeTo(x,y,r+.22,...e))return true;
  if(items)for(let b of items){
   if(inside(x,y,b[0])&&!b.slice(1).some(p=>inside(x,y,p)))return true;
   if(r>0)for(let p of b)for(let i=0,j=p.length-1;i<p.length;j=i++)
    if(closeTo(x,y,r,p[j][0],p[j][1],p[i][0],p[i][1]))return true
  }
  return false
 }
 function wall(x,y,r=.28,tree=true,z){
  if(Math.abs(x)>1640||Math.abs(y)>953||structure(x,y,r))return true;
    // The railings and flower boxes are above the road passing under the bridge.
    if(d.bridgeFrame && z>13.5 && x>318 && x<569){
     const [ox,oy,c,s]=d.bridgeFrame,t=(x-ox)*c+(y-oy)*s;
     const side=Math.abs((y-oy)*c-(x-ox)*s);
     if(t>0 && t<244 && Math.abs(side-9.42)<.135+r)return true;
     if(t>15.8 && t<232.2 && (Math.abs(side-4.34)<.18+r || Math.abs(side-7.285)<.245+r))return true;
    }
  if(Math.abs(x+614)<2.65+r&&Math.abs(y+388)<1.45+r||Math.abs(x+486.2)<2.6+r&&Math.abs(y+370.56)<2.1+r)return true;
  const seats=tree&&furniture.get(key(x,y));
  if(seats)for(let [u,v,a,b,w] of seats)if(closeTo(x,y,r+w,u,v,a,b))return true;
  let items=tree&&canopies.get(key(x,y));
  if(items)for(let t of items)if((t[0]-x)**2+(t[1]-y)**2<(r+.14+t[4]*.024)**2)return true;
  return false;
 }
 function dry(x,y){return !d.water.some(p=>inside(x,y,p))||d.walkBridges.some(p=>inside(x,y,p))}
 function base(x,y){
  const i=(x+2176)/16,j=(y+1344)/16,u=Math.floor(i),v=Math.floor(j),a=i-u,b=j-v,p=d.terrain[v],q=d.terrain[v+1];
  return .01*(a+b<=1?p[u]*(1-a-b)+p[u+1]*a+q[u]*b:q[u+1]*(a+b-1)+p[u+1]*(1-b)+q[u]*(1-a));
 }
 const batches=renderer?campusBatches(d.tiles,root,terrainMat):null;
 if(renderer)addOuterGround(d.terrain,root,terrainMat);
 // Collision queries need only local walkable surfaces, independent of the view range.
 function indexFloor(t){
  const {x,y,n,q,c}=t,tris=[];
  for(let i=0,ia=0;i<n;i++,ia+=9){
   const mat=c[i*4+3];
   if(mat===0||mat>=10||mat===7||mat===4||mat===8)continue;
   const ax=x+q[ia]*.005,ay=y+q[ia+1]*.005,az=25+q[ia+2]*.002;
   const bx=x+q[ia+3]*.005,by=y+q[ia+4]*.005,cx=x+q[ia+6]*.005,cy=y+q[ia+7]*.005;
   let det=(bx-ax)*(cy-ay)-(cx-ax)*(by-ay);
   // Inlaid pitch markings share their edges with the turf. Even the smallest
   // triangles at a line crossing are part of the walk surface (5 mm XY grid).
   if(Math.abs(det)<(mat===6 ? .00001 : .004))continue;
   const tri=[ax,ay,az,(cy-ay)/det,(ax-cx)/det,(ay-by)/det,(bx-ax)/det,(q[ia+5]-q[ia+2])*.002,(q[ia+8]-q[ia+2])*.002];
   tris.push(tri);
   indexArea(tileGrid,Math.min(ax,bx,cx),Math.min(ay,by,cy),Math.max(ax,bx,cx),Math.max(ay,by,cy),tri);
  }
  t.tris=tris;
 }
 let oldX=Infinity,oldY=Infinity,sx=Infinity,sy=Infinity;
 function stream(x,y){
  batches?.update(x,y);
  if((oldX-x)**2+(oldY-y)**2<64)return;
  oldX=x;oldY=y;
  let purge=false;
  for(let t of d.tiles){
   const r2=(t.x-x)**2+(t.y-y)**2;
   if(r2<304*304&&!t.tris)indexFloor(t);
   else if(r2>347*347&&t.tris){
    for(let tri of t.tris)tri.dead=true;
    t.tris=null;purge=true;
   }
  }
  if(purge)for(let [k,tris] of tileGrid){
   if(!tris.some(t=>t.dead))continue;
   let live=tris.filter(t=>!t.dead);live.length?tileGrid.set(k,live):tileGrid.delete(k);
  }
 }
 function floor(x,y,hint){
  let h=base(x,y),a=tileGrid.get(key(x,y)),upper=h+.18;
  if(x>309&&x<568&&Math.abs(y+589.81-.02794*(x-321))<10.2&&(hint==null||hint>13.5||x<335||x>547))upper=29;
  if(d.archZones)for(const [u,v,r] of d.archZones){
   if((x-u)**2+(y-v)**2<r*r){upper=h+2.68;break}
  }
  if(a)for(const t of a){
   const dx=x-t[0],dy=y-t[1],u=t[3]*dx+t[4]*dy,v=t[5]*dx+t[6]*dy;
   if(u<-.0001||v<-.0001||u+v>1.0001)continue;
   const f=t[2]+u*t[7]+v*t[8];
   if(f>h&&f<upper)h=f;
  }
  // Use a smooth walk surface through the centre of the 24 stone treads.
  const p=d.pavilion;
  if(p && Math.abs(x-p[0])<p[2] && y>=p[4] && y<p[1]+p[2]){
   const dx=Math.abs(x-p[0]),dy=Math.abs(y-p[1]);
   if(y<p[5] && dx<p[7])h=Math.max(h,mix(p[6],p[3],clamp((y-p[4]+.225)/(p[5]-p[4]),0,1)));
   if(dy<=p[2]*.866026 && dx+dy*.57735<=p[2])h=p[3];
  }
  return h;
 }
 function update(x,y,z,yaw,mode,time){
   clock.value=time;stream(x,y);treeStep(x,y,time);petals(x,y,time);gardenStep(x,y);
   axis.value.set(Math.sin(yaw),-Math.cos(yaw));pos.value.set(x,-y,z,mode?.99:.43);
   if((x-sx)**2+(y-sy)**2>225){
    sx=x;sy=y;
    const target=new T.Vector3(x,Math.min(z,base(x,y)+8),-y);
    shadowCam.position.copy(target).addScaledVector(sun,128);shadowCam.lookAt(target);shadowCam.updateMatrixWorld();
    shadeMX.multiplyMatrices(shadowCam.projectionMatrix,shadowCam.matrixWorldInverse);
    sky.visible=false;climate.hideEffects(true);scene.overrideMaterial=depthMat;
    renderer.setRenderTarget(rt);renderer.render(scene,shadowCam);renderer.setRenderTarget(null);
    scene.overrideMaterial=null;sky.visible=true;climate.hideEffects(false);
   }
 }
 // Only the nearest visible lake gets a reflection pass. Reproject cached
 // frames between updates, using each lake's own horizontal water plane.
 const mirrorCam=new T.PerspectiveCamera(),mirrorPos=new T.Vector3(),mirrorDir=new T.Vector3();
 const look=new T.Vector3(),eye=new T.Vector3(),target=new T.Vector3();
 let mirrorRT,lastLake=-1;
 function reflectWater(cam,model){
  if(!d.hydro||!renderer)return;
  const plane=lakePlane.value,time=clock.value;
  const {x,y,z}=cam.position;
  let best=mobile?56:88,id=-1;
  cam.getWorldDirection(look);
  for(let i=0;i<d.hydro.length;i++){
   const [l,b,r,t,h]=d.hydro[i];
   const dist=Math.hypot(x-clamp(x,l,r),-z-clamp(-z,b,t),y-h);
   if(dist>=best||y<h+.06)continue;
   if(look.x*((l+r)/2-x)+look.z*(-(t+b)/2-z)+look.y*(h-y)<-.5*Math.hypot(t-b,r-l))continue;
   best=dist;id=i;
  }
  if(id<0){plane.y=0;return}
  const h=d.hydro[id][4];
  plane.set(h,1-smoothStepWater(best/(mobile?56:88)),0,d.hydro[id][5]||0);
  if(!mirrorRT){
   const width=mobile?288:512;
   mirrorRT=new T.WebGLRenderTarget(width,width,{minFilter:T.LinearFilter,magFilter:T.LinearFilter});
  }
  const age=time-mirrorStamp;
  if(id===lastLake && age>=0 && age<(mobile?.18:.105) && mirrorPos.distanceToSquared(cam.position)<6.25 && mirrorDir.dot(look)>.975)return;
  lastLake=id;mirrorStamp=time;mirrorPos.copy(cam.position);mirrorDir.copy(look);
  eye.set(x,2*h-y,z);
  target.copy(look);target.y*=-1;target.add(eye);
  mirrorCam.position.copy(eye);mirrorCam.up.set(0,-1,0);mirrorCam.lookAt(target);
  mirrorCam.aspect=cam.aspect;mirrorCam.fov=Math.min(106,cam.fov+9);
  mirrorCam.near=.21;mirrorCam.far=mobile?240:355;
  mirrorCam.updateProjectionMatrix();mirrorCam.updateMatrixWorld();
  reflectedVP.value.multiplyMatrices(mirrorCam.projectionMatrix,mirrorCam.matrixWorldInverse);
  const wasVisible=model?.visible;
  if(model)model.visible=false;
  plane.z=1;reflectedMap.value=null;climate.hideEffects(true);
  const original=renderer.getRenderTarget();
  renderer.setRenderTarget(mirrorRT);
  renderer.render(scene,mirrorCam);
  renderer.setRenderTarget(original);
  climate.hideEffects(false);plane.z=0;reflectedMap.value=mirrorRT.texture;
  if(model)model.visible=wasVisible;
 }
 function smoothStepWater(d){d=clamp((d-.57)/.43,0,1);return d*d*(3-2*d)}
 return {floor,wall,structure,dry,stream,update,base,riderShadow,shadeRider,setClimate,reflectWater,setRange(choice){batches?.setRange(choice);return treeStep.setRange(choice)}};
}


// Trees extend past the last street tiles. Continue the original 16 m
// elevation grid to its boundary without drawing over the campus itself.
function addOuterGround(heights,root,material){
 const rows=heights.length,cols=heights[0].length;
 const xyz=[],dye=[],normals=[],indices=[],ids=new Map();
 function vertex(row,col){
  const key=row*cols+col;
  if(!ids.has(key)){
   ids.set(key,xyz.length/3);
   xyz.push(16*col-2176,heights[row][col]*.01-.18,1344-16*row);
   dye.push(148,176,98,1);normals.push(0,127,0)
  }
  return ids.get(key)
 }
 for(let r=0;r<rows-1;r++)for(let c=0;c<cols-1;c++){
  if(Math.abs(16*c-2168)<1776&&Math.abs(16*r-1336)<1056)continue;
  const a=vertex(r,c),b=vertex(r,c+1),e=vertex(r+1,c),f=vertex(r+1,c+1);
  indices.push(a,b,e,f,e,b)
 }
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
 geo.setAttribute('faceN',new T.Int8BufferAttribute(normals,3,true));
 geo.setAttribute('tint',new T.Uint8BufferAttribute(dye,4,true));
 geo.setIndex(indices);
 const ground=new T.Mesh(geo,material);
 ground.name='外围地形';ground.layers.set(1);root.add(ground)
}

// Each source triangle belongs to just one batch. Large faces stay visible
// across campus, then windows and finally small fixtures are added locally.
function campusBatches(tiles,root,material){
 const groups=[new Map(),new Map(),new Map()];
 for(const t of tiles){
  const {q,c,n}=t;
  const tiers=t.tiers=new Uint8Array(n),counts=[0,0,0];
  for(let i=0,j=0;i<n;i++,j+=9){
   const m=c[i*4+3];
   let level=0;
   if(m===0||m>=10){
    // Cross product in quantized coordinates. 80,000 units = one square metre.
    const u=q[j+3]-q[j],v=q[j+4]-q[j+1],w=.4*(q[j+5]-q[j+2]);
    const a=q[j+6]-q[j],b=q[j+7]-q[j+1],h=.4*(q[j+8]-q[j+2]);
    const area2=((v*h-w*b)**2+(w*a-u*h)**2+(u*b-v*a)**2)/6.4e9;
    level=area2>=(m===0?64:16)?0:area2>=(m===0?1:.1156)?1:2
   }
   counts[level]++;tiers[i]=level
  }
  // Group distant geometry into 320 m sectors. Small, dense props keep
  // their original 80 m cells for tight frustum culling and cheap disposal.
  for(let level=0;level<3;level++){
   if(!counts[level])continue;
   const size=320>>level,x=(Math.floor(t.x/size)+.5)*size,y=(Math.floor(t.y/size)+.5)*size;
   const map=groups[level],key=x*10000+y;
   if(!map.has(key))map.set(key,{x,y,tiles:[],n:0,mesh:null});
   const g=map.get(key);g.tiles.push(t);g.n+=counts[level]
  }
 }
 function load(g,level){
  let p=new Int16Array(g.n*9);
  const rgb=new Uint8Array(g.n*12),normals=new Int8Array(g.n*9);
  let radius2=0,s=0,b=0;
  for(const t of g.tiles){
   const {n,q,c,tiers}=t,ox=(t.x-g.x)*200,oz=(g.y-t.y)*200;
   for(let i=0,j=0;i<n;i++,j+=9){
    if(tiers[i]!==level)continue;
    const ux=q[j+3]-q[j],uy=.4*(q[j+5]-q[j+2]),uz=q[j+1]-q[j+4];
    const vx=q[j+6]-q[j],vy=.4*(q[j+8]-q[j+2]),vz=q[j+1]-q[j+7];
    const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
    const inv=127/(Math.sqrt(nx*nx+ny*ny+nz*nz)||1);
    const ax=Math.round(nx*inv),ay=Math.round(ny*inv),az=Math.round(nz*inv);
    for(let k=j;k<j+9;k+=3){
     const x=ox+q[k],y=q[k+2],z=oz-q[k+1];
     // Only a few sectors contain unusually long triangles across their edges.
     if(p.BYTES_PER_ELEMENT===2&&(Math.abs(x)>32767||Math.abs(z)>32767))p=new Float32Array(p);
     p[s]=x;p[s+1]=y;p[s+2]=z;
     radius2=Math.max(radius2,x*x+y*y*.16+z*z);
     normals[s++]=ax;normals[s++]=ay;normals[s++]=az;
     rgb[b++]=c[4*i];rgb[b++]=c[4*i+1];rgb[b++]=c[4*i+2];rgb[b++]=c[4*i+3]
    }
   }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.BufferAttribute(p,3));
  geo.setAttribute('faceN',new T.BufferAttribute(normals,3,true));
  geo.setAttribute('tint',new T.BufferAttribute(rgb,4,true));
  geo.boundingSphere=new T.Sphere(new T.Vector3(),Math.sqrt(radius2)+1);
  const mesh=g.mesh=new T.Mesh(geo,material);
  mesh.position.set(g.x,25,-g.y);mesh.scale.set(.005,.002,.005);
  mesh.matrixAutoUpdate=false;mesh.updateMatrix();mesh.name=['校园轮廓','建筑立面','近景细节'][level];
  root.add(mesh)
 }
 for(const g of groups[0].values())load(g,0);
 let limits=[Infinity,960,480],lastX=Infinity,lastY=Infinity;
 function setRange(choice){
  limits=[[Infinity,640,352],[Infinity,960,480],[Infinity,1280,640]][choice];
  lastX=Infinity
 }
 function update(x,y){
  if((x-lastX)**2+(y-lastY)**2<64)return;
  const margin=Number.isFinite(lastX)?48:0;
  lastX=x;lastY=y;
  for(let level=1;level<=2;level++){
   const r=limits[level];
   for(const g of groups[level].values()){
    const r2=(g.x-x)**2+(g.y-y)**2;
    if(!g.mesh&&r2<=r*r)load(g,level);
    else if(g.mesh&&r2>(r+margin)**2){
     root.remove(g.mesh);g.mesh.geometry.dispose();g.mesh=null
    }
   }
  }
 }
 return {update,setRange}
}
