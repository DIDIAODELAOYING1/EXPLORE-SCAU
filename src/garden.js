// Packed vegetation. Query only the nearby 32 m cells. Distances and angles are in metres and radians.
function createGarden(scene,d,clock,matrix,depth,sun,climate) {
 if(!d.beds)return ()=>{};
 const {pxyz:q,pstate:v}=d, grid=new Map(),groups=[],buckets=[],visible=[];
 const mobileLimit=mobile?.77:1;
 const distanceLimit=[150,150,150,150,150,88,58,58];
 const span=Math.ceil(Math.max(...distanceLimit)/32);
 for(let j=0;j<d.beds;j++){
  const key=Math.floor(q[3*j]/576)*512+Math.floor(q[3*j+1]/576);
  if(!grid.has(key))grid.set(key,[]);
  grid.get(key).push(j)
 }
 const paint=new T.ShaderMaterial({
   uniforms:{...climate,clock,sun:{value:sun},matrixSun:{value:matrix},lightmap:{value:depth}},
   side:T.DoubleSide,
   vertexShader:`
    attribute vec3 leaf;
    attribute vec3 faceN;
    uniform float clock;
    uniform vec3 sun;
    uniform vec4 season,weather;
    uniform vec3 tone,horizon;
    uniform float haze;
    uniform mat4 matrixSun;
    uniform sampler2D lightmap;
    varying vec3 c;varying vec3 gardenPoint;
    void main(){
     vec3 origin=instanceMatrix[3].xyz;
     vec3 p=(instanceMatrix*vec4(position,1.)).xyz;
     float t=position.y;
     float phase=dot(origin.xz,vec2(.31,.53))+clock*1.42;
     p.x+=max(t,0.)*.026*(sin(phase)+.41*sin(p.z*4.+clock*2.32));
     vec3 n=normalize(mat3(instanceMatrix)*faceN);
     float light=dot(sun,n);
     float side=smoothstep(-.18,.42,light);
     vec3 at=(matrixSun*vec4(p+vec3(0.,.09,0.),1.)).xyz*.5+.5;
     float vis=step(at.z-.001,texture2D(lightmap,at.xy).r);
     vis=mix(vis,1.,smoothstep(.36,.49,max(abs(at.x-.5),abs(at.y-.5))));
     float life=fract(sin(dot(origin.xz,vec2(13.4,27.3)))*316.11);
     vec3 pigment=leaf*mix(vec3(.81,.96,1.06),vec3(1.08,1.03,.87),life);
     if(pigment.g>pigment.r){
      pigment*=vec3(1.)+season.x*vec3(-.19,.05,.19)+season.y*vec3(.81,-.087,-.164);
      pigment=mix(pigment,vec3(.367,.501,.466),season.z*.7);
     }
     pigment=mix(pigment,vec3(.908,.945,.988),season.w*smoothstep(.33,.86,t));
     float edge=pow(1.-abs(dot(normalize(cameraPosition-p),n)),3.);
     c=pigment*(vec3(.61,.71,.87)+vis*vec3(.59,.45,.24)*(.31+.69*side));
     c+=vec3(.16,.14,.048)*edge*vis*max(0.,t-.2);
     c*=.70+.30*smoothstep(-.03,.73,t);
     float depth=distance(p,cameraPosition)*haze;
     c=mix(c*tone,horizon,.128*smoothstep(8.,87.,depth)+.872*smoothstep(54.,241.,depth));
     gardenPoint=p;
     gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    }`,
   fragmentShader:`varying vec3 c; varying vec3 gardenPoint;
    float dab(vec2 b){vec3 t=fract(vec3(b.xyx)*.1031);t+=dot(t,t.yzx+33.33);return fract((t.x+t.y)*t.z);}
    void main(){
      float nearV=smoothstep(.033,.094,gl_FragCoord.w);
      vec3 col=c;
      if(nearV>.001){
       vec2 u=gardenPoint.xz*vec2(10.,14.)+gardenPoint.y*vec2(2.,11.);
       float d=dab(floor(u));
       float leaf=1.-smoothstep(.20,.49,length(fract(u)-.5));
       col+=nearV*(leaf*(d-.41)*vec3(.14,.124,.024)+.021*(d-.50));
      }
      gl_FragColor=vec4(col,1.);
    }`
 });
 for(let kind=0;kind<8;kind++)for(let lod=0;lod<2;lod++){
  const [verts,rgb]=d.bushes[kind][lod],a=new Float32Array(verts.length),b=new Uint8Array(a.length);
  for(let i=0;i<a.length;i+=3){
   a[i]=verts[i]*.001;a[i+1]=verts[i+2]*.001;a[i+2]=-verts[i+1]*.001;
   const k=3*Math.floor(i/9);
   b.set([rgb[k],rgb[k+1],rgb[k+2]],i)
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.BufferAttribute(a,3));geo.computeVertexNormals();
  geo.setAttribute('faceN',geo.getAttribute('normal'));geo.deleteAttribute('normal');
  geo.setAttribute('leaf',new T.BufferAttribute(b,3,true));
  const cap=Math.ceil((lod?[780,450,380,380,380,645,260,240]:[105,78,72,64,64,122,64,75])[kind]*mobileLimit);
  const mesh=new T.InstancedMesh(geo,paint,cap);
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.frustumCulled=false;mesh.visible=false;mesh.count=0;mesh.name='花境 '+kind+' / '+lod;
  scene.add(mesh);groups.push(mesh);buckets.push([])
 }
 d.bushes=null;
 let oldX=Infinity,oldY=Infinity;
 const mat=new T.Matrix4();
 return (x,y)=>{
  if((x-oldX)**2+(y-oldY)**2<5.3)return;
  oldX=x;oldY=y;
  const px=Math.floor(x/32),py=Math.floor(y/32);
  for(const p of buckets)p.length=0;
  for(let i=px-span;i<=px+span;i++)for(let k=py-span;k<=py+span;k++){
   const list=grid.get(i*512+k);
   if(!list)continue;
   for(let n of list){
    const dx=q[3*n]/18-x,dy=q[3*n+1]/18-y,dist=dx*dx+dy*dy;
    const kind=v[4*n+3];
    if(dist>distanceLimit[kind]**2)continue;
    visible[n]=dist;
    buckets[kind*2].push(n)
   }
  }
  for(let j=0;j<16;j+=2){
   const batch=buckets[j],near=groups[j],far=groups[j+1];
   batch.sort((a,b)=>visible[a]-visible[b]);
   near.count=far.count=0;
   for(let n of batch){
    const mesh=visible[n]<(j<10?625:324)&&near.count<near.instanceMatrix.count?near:far;
    if(mesh.count===mesh.instanceMatrix.count)break;
    const s=n*4,l=n*3,a=v[s+2]/40,c=Math.cos(a),t=Math.sin(a);
    const shrink=clamp((distanceLimit[j/2]-Math.sqrt(visible[n]))*.095,.025,1);
    const r=v[s+1]*.01*shrink;
    mat.set(r*c,0,r*t,q[l]/18, 0,v[s]*.01*shrink,0,q[l+2]/500, -r*t,0,r*c,-q[l+1]/18, 0,0,0,1);
    mesh.setMatrixAt(mesh.count++,mat)
   }
   for(const mesh of [near,far]){
    mesh.visible=mesh.count>0;
    if(mesh.visible)mesh.instanceMatrix.needsUpdate=true
   }
  }
 }
}

