function makeGarage(renderer,player,show,pick){
 const holder=$('garage'),stage=new T.Scene(),camera=new T.PerspectiveCamera(31,1,.018,60);
 const base=new T.Group();stage.add(base);
 const lamp=new T.HemisphereLight(0xfffcf6,0xc4d0ef,1.7);
 const key=new T.DirectionalLight(0xfff6ed,2.25);
 key.position.set(2,4,-2.3);key.castShadow=true;key.shadow.mapSize.set(1024,1024);
 Object.assign(key.shadow.camera,{left:-1.7,right:1.7,top:1.7,bottom:-1.7,near:.2,far:12});
 key.shadow.camera.updateProjectionMatrix();
 key.shadow.normalBias=.004;key.shadow.bias=-.0003;key.shadow.radius=4;
 const rim=new T.DirectionalLight(0xe2faff,1.42);rim.position.set(-3,2,.54);
 const strip=new T.DirectionalLight(0xfeefd9,.9);strip.position.set(.6,.5,3);
 stage.add(lamp,key,strip,rim);
 const skin=new T.MeshPhongMaterial({vertexColors:true,side:T.DoubleSide,shininess:62,specular:0x484c55});
 skin.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
    vec3 vv=normalize(vViewPosition);
    float facing=max(0.,dot(vv,normal));
    vec3 ref=reflect(-vv,normal);
    float sheen=smoothstep(.906,.99,abs(ref.x))*smoothstep(-.15,.06,ref.y);
    outgoingLight+=vec3(.18,.226,.253)*pow(1.-facing,3.)+sheen*vec3(.148,.158,.175);
    #include <opaque_fragment>`);
 };
 const models=[null,...[1,2].map(k=>{
   const body=player.bikes[k].chassis.clone();
   body.traverse(o=>{if(o.isMesh){o.castShadow=o.receiveShadow=true;if(!o.material.isMeshBasicMaterial)o.material=skin}});
   base.add(body);return body;
 })];
 const ground=new T.Mesh(new T.PlaneGeometry(70,70),new T.MeshLambertMaterial({color:0xd5e4ed}));
 ground.rotation.x=-PI/2;ground.position.y=-.003;ground.receiveShadow=true;stage.add(ground);
 const soft=document.createElement('canvas');soft.width=soft.height=256;
 const g=soft.getContext('2d'),gr=g.createRadialGradient(128,128,0,128,128,128);
 gr.addColorStop(0,'rgba(20,36,62,.62)');gr.addColorStop(.39,'rgba(20,36,62,.29)');gr.addColorStop(1,'rgba(20,36,62,0)');g.fillStyle=gr;g.fillRect(0,0,256,256);
 const ao=new T.MeshBasicMaterial({map:new T.CanvasTexture(soft),transparent:true,depthWrite:false});
 for(let z of [0,.6,-.6]){
  const m=new T.Mesh(new T.PlaneGeometry(z?.31:1.12,z?.42:2.3),ao);m.rotation.x=-PI/2;m.position.set(0,z?.001:0,z);stage.add(m)
 }
 let kind=1,theta=2.2,el=.22,zoom=1,active=new Map(),autoplay=true;
 stage.background=new T.Color(0xe0f1fa);stage.fog=new T.Fog(0xe0f1fa,4.2,10.6);
 function change(k){
  kind=k;models[1].visible=k===1;models[2].visible=k===2;
  $('blue').classList.toggle('picked',k===1);$('yellow').classList.toggle('picked',k===2);
 }
 function open(k){
  show('garage');change(k);
  theta=kind===1?2.31:1.04;el=.219;zoom=1;active.clear();autoplay=true;
 }
 $('blue').onclick=()=>change(1);$('yellow').onclick=()=>change(2);
 $('choose').onclick=()=>{show('');pick(kind)};
 let pinch=0;
 function diff(){let [a,b]=active.values();return Math.hypot(a.x-b.x,a.y-b.y)}
 const pad=$('turntable');
 pad.onpointerdown=e=>{const [x,y]=gamePoint(e);active.set(e.pointerId,{x,y});autoplay=false;pad.setPointerCapture(e.pointerId);if(active.size===2)pinch=diff()};
 pad.onpointermove=e=>{
   const a=active.get(e.pointerId);if(!a)return;
   const [x,y]=gamePoint(e),dx=x-a.x,dy=y-a.y;
   a.x=x;a.y=y;
   if(active.size===1){theta-=dx*.009;el=clamp(el+dy*.007,.033,1.34)}
   if(active.size===2){const d=diff();zoom=clamp(zoom*pinch/Math.max(d,1),.49,1.48);pinch=d}
 };
 pad.onpointerup=pad.onpointercancel=pad.onlostpointercapture=e=>active.delete(e.pointerId);
 pad.onwheel=e=>{e.preventDefault();zoom=clamp(zoom+e.deltaY*.00087,.49,1.48)};
 pad.ondblclick=()=>{zoom=1;el=.219;autoplay=true};
 function draw(dt){
  if(autoplay)theta+=dt*.198;
  camera.aspect=renderer.domElement.clientWidth/renderer.domElement.clientHeight;
  const vert=camera.aspect<.86;
  const compact=mobile&&camera.aspect>1.3&&renderer.domElement.clientHeight<480;
  const dist=Math.max(vert?3.16:compact?4.18:3.72,(vert?3.62:4.05)/camera.aspect)*zoom;
  stage.fog.near=dist+1.1;stage.fog.far=dist+7.2;
  camera.position.set(Math.sin(theta)*Math.cos(el)*dist,.61+Math.sin(el)*dist,Math.cos(theta)*Math.cos(el)*dist);
  camera.lookAt(0,.61,0);camera.updateProjectionMatrix();
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  renderer.render(stage,camera);renderer.shadowMap.enabled=false;
 }
 return {open,draw,resetDrag:()=>active.clear()}
}
