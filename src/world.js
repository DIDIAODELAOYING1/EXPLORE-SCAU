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
 const distant=renderer?clearBackdrop(d,climateUniforms,lightDir):null;
 if(distant)scene.add(distant);
 function setClimate(weather,season,hour){
   climate.setClimate(weather,season,hour);
   distant.visible=weather==='sunny';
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
   g.fillStyle='#244761';g.fillRect(X,Y,512,80);
   g.strokeStyle='#dfc292';g.lineWidth=3;g.strokeRect(X+5,Y+5,502,70);
   g.fillStyle='#fff5cb';g.font='bold 49px "Microsoft YaHei", sans-serif';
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
 const terrainMat=new T.ShaderMaterial({
   uniforms:{...climateUniforms,lampMap:climate.lightMap,indirect:{value:illumination},skyMap,riderMX:{value:mk},riderTex:{value:rshadow.texture},shadowMX:{value:shadeMX},depthMap:{value:rt.depthTexture},clock,pos,axis,lightDir,px:{value:1/depthSize}},
   side:T.DoubleSide,
   vertexShader:`
    attribute vec4 tint;
    attribute vec3 faceN;
    varying vec3 flatN;
    varying vec4 vColor;
    varying vec3 wp;
    void main(){wp=position;vColor=tint;flatN=faceN;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
   `,
   fragmentShader:`
   varying vec3 flatN;
   uniform float clock,px;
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
      float wave=.6*sin(xy.x*.87+clock*1.3+sin(xy.y*2.))+sin(xy.y*6.5+sin(xy.x*2.+clock)+clock*.8);
      float shine=pow(1.-clamp(normalize(v).y,0.,1.),3.);
      vec3 dir=reflect(-normalize(v),vec3(.028*sin(wave),1.,.024*wave));
      vec3 cirrus=texture2D(skyMap,vec2(.5+atan(dir.x,-dir.z)*.159155+clock*.00029,abs(dir.y)*.63662)).rgb;
      c=mix(vec3(.063,.49,.56),vec3(.255,.68,.90),.18+.61*shine+.055*wave);
      c+=vec3(.45,.32,.23)*cirrus.r*cirrus.g*(.25+.73*shine);
      c+=vec3(.52,.57,.46)*smoothstep(1.44,1.57,wave)*(.5+.5*shine);
      c=mix(c,vec3(.32,.46,.57)+.03*wave,.64*cloudiness);
      emission+=vec3(1.,.717,.328)*pow(max(0.,dot(dir,lightDir)),16.)*(glow+.36*night);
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
 function wall(x,y,r=.28,tree=true){
  if(Math.abs(x)>1640||Math.abs(y)>953||structure(x,y,r))return true;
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
 function makeTile(t){
  let {x,y,n,q,c}=t;
  let p=new Float32Array(n*9),rgb=new Uint8Array(n*12),faceN=new Int8Array(n*9),tris=[];
  for(let i=0;i<n;i++){
   let ia=i*9,j=i*4,mat=c[j+3];
   for(let k=0;k<3;k++){
    const s=ia+k*3,b=i*12+k*4;
    p[s]=x+q[s]*.005;p[s+1]=25+q[s+2]*.002;p[s+2]=-y-q[s+1]*.005;
    rgb[b]=c[j];rgb[b+1]=c[j+1];rgb[b+2]=c[j+2];rgb[b+3]=mat;
   }
   const ux=q[ia+3]-q[ia],uy=.4*(q[ia+5]-q[ia+2]),uz=q[ia+1]-q[ia+4];
   const vx=q[ia+6]-q[ia],vy=.4*(q[ia+8]-q[ia+2]),vz=q[ia+1]-q[ia+7];
   const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
   const inv=127/(Math.sqrt(nx*nx+ny*ny+nz*nz)||1.);
   for(let k=ia;k<ia+9;k+=3){faceN[k]=Math.round(nx*inv);faceN[k+1]=Math.round(ny*inv);faceN[k+2]=Math.round(nz*inv)}
   if(mat===0||mat>=10||mat===7||mat===4||mat===8)continue;
   let ax=p[ia],ay=-p[ia+2],az=p[ia+1],bx=p[ia+3],by=-p[ia+5],cx=p[ia+6],cy=-p[ia+8];
   let det=(bx-ax)*(cy-ay)-(cx-ax)*(by-ay);
   if(Math.abs(det)<.004)continue;
   const tri=[ax,ay,az,(cy-ay)/det,(ax-cx)/det,(ay-by)/det,(bx-ax)/det,p[ia+4]-az,p[ia+7]-az];
   tris.push(tri);
   indexArea(tileGrid,Math.min(ax,bx,cx),Math.min(ay,by,cy),Math.max(ax,bx,cx),Math.max(ay,by,cy),tri);
  }
  t.tris=tris;
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.BufferAttribute(p,3));
  geo.setAttribute('faceN',new T.BufferAttribute(faceN,3,true));
  geo.setAttribute('tint',new T.BufferAttribute(rgb,4,true));
  t.mesh=new T.Mesh(geo,terrainMat);
  root.add(t.mesh);
 }
 let oldX=Infinity,oldY=Infinity,sx=Infinity,sy=Infinity;
 function stream(x,y){
  if((oldX-x)**2+(oldY-y)**2<64)return;
  oldX=x;oldY=y;
  let purge=false;
  for(let t of d.tiles){
   const r2=(t.x-x)**2+(t.y-y)**2;
   if(r2<304*304&&!t.mesh)makeTile(t);
   else if(r2>347*347&&t.mesh){
    root.remove(t.mesh);t.mesh.geometry.dispose();t.mesh=null;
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
  if(x>319&&x<568&&Math.abs(y+589.81-.02794*(x-321))<10.2&&(hint==null||hint>13.5||x<335||x>547))upper=29; if(a)for(const t of a){
   const dx=x-t[0],dy=y-t[1],u=t[3]*dx+t[4]*dy,v=t[5]*dx+t[6]*dy;
   if(u<-.0001||v<-.0001||u+v>1.0001)continue;
   const f=t[2]+u*t[7]+v*t[8];
   if(f>h&&f<upper)h=f;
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
 return {floor,wall,structure,dry,stream,update,base,riderShadow,shadeRider,setClimate};
}


// Opaque low-detail backdrop for clear weather. Reuse large faces of the real
// campus, without expanding the active collision grid or the shadow pass.
function clearBackdrop(d,climate,lightDir){
 const positions=[],paint=[];
 const mark=(x,z,y,r,g,b,k)=>{positions.push(x,z,-y);paint.push(r,g,b,k)};
 // The far ground continues under the streamed 80 m tiles, even outside the walls.
 const ground=(x,y)=>mark(x*16-2176,d.terrain[y][x]*.01-1.2,y*16-1344,104,159,84,1);
 for(let y=0;y<d.terrain.length-2;y+=2)for(let x=0;x<d.terrain[y].length-2;x+=2){
  ground(x,y);ground(x+2,y);ground(x,y+2);
  ground(x+2,y+2);ground(x,y+2);ground(x+2,y)
 }
 for(const {q,c,x,y} of d.tiles)for(let j=3,i=0;j<c.length;j+=4,i+=9){
  const m=c[j];
  if(m===1||m===3||m===11||m>=14)continue;
  const u=q[i+3]-q[i],v=q[i+4]-q[i+1],w=.4*(q[i+5]-q[i+2]);
  const a=q[i+6]-q[i],b=q[i+7]-q[i+1],h=.4*(q[i+8]-q[i+2]);
  const nx=v*h-w*b,ny=w*a-u*h,nz=u*b-v*a;
  const road=m===2||m===8,water=m===4;
  const minArea=road||water?10:m===7?34:m===0?48:26;
  if(nx*nx+ny*ny+nz*nz<(minArea*80000)**2)continue;
  for(let k=i;k<i+9;k+=3){
   mark(x+q[k]*.005,25+q[k+2]*.002,y+q[k+1]*.005,
    road?75:water?55:c[j-3],road?87:water?155:c[j-2],road?110:water?188:c[j-1],0)
  }
 }
 // One camera-facing crown per distant tree.
 for(const [x,y,z,h,r] of d.planting){
  const tint=Math.round(26*Math.abs(Math.sin(x+y)));
  for(let k=2;k<=4;k++)mark(x,z+h*.66,y,71+tint,134+tint,76, k)
 }
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 geo.setAttribute('dye',new T.Uint8BufferAttribute(paint,4,true));
 const mesh=new T.Mesh(geo,new T.ShaderMaterial({
  side:T.DoubleSide,uniforms:{...climate,lightDir},
  vertexShader:String.raw`
   attribute vec4 dye;
   varying vec3 col;
   varying vec3 point;
   varying float kind;
   uniform vec4 season;
   void main(){
    point=position;
    kind=floor(dye.w*255.+.5);
    col=dye.rgb;
    if(kind>.5){
     col=mix(col,vec3(.83,.43,.19)+.28*(col.g-.46),season.y);
     col=mix(col,vec3(.55,.58,.47),season.z*.65);
     col.r*=1.-.28*season.x;
    }
    vec4 v=modelViewMatrix*vec4(position,1.);
    if(kind>1.5){
     if(distance(cameraPosition.xz,position.xz)<256.){gl_Position=vec4(2.,2.,2.,1.);return;}
     v.xy+=kind<2.5?vec2(-6.,-2.6):kind<3.5?vec2(6.,-2.6):vec2(0.,5.1);
    }
    gl_Position=projectionMatrix*v;
    gl_Position.z+=.000027*gl_Position.w;
   }`,
  fragmentShader:String.raw`
   varying vec3 col,point;
   varying float kind;
   uniform vec3 tone,lightDir;
   void main(){
    if(distance(point.xz,cameraPosition.xz)<214.)discard;
    vec3 c=col;
    if(kind<.5){
     vec3 n=normalize(cross(dFdx(point),dFdy(point)));
     c*=.72+.31*max(0.,dot(n,lightDir));
     if(abs(n.y)<.55)c=mix(c,vec3(.20,.32,.46),.38*step(.45,fract(point.y*.315)));
    }
    gl_FragColor=vec4(c*tone,1.);
   }`
 }));
 mesh.layers.set(1);mesh.renderOrder=2;
 return mesh
}

