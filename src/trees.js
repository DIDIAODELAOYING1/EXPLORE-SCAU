// Trees and their shadows use the same geometry. A unit tree's vertical
// coordinate is scaled by its height, and both horizontal axes by its radius.
function createTrees(scene, planting, floor, lightDir, climate) {
  const T=THREE,TAU=2*Math.PI;
  let seed=52025;
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const clock={value:0};
  const treeRange=460;
  const seasonalColor=`
    vec3 canopyColor(vec3 base,float phase){
      float hue=.5+.5*sin(phase*2.71);
      if(season.x>.5)return mix(vec3(.146,.454,.286),vec3(.321,.628,.271),hue);
      if(season.y>.5)return mix(vec3(.768,.265,.084),vec3(.967,.703,.156),hue);
      if(season.z>.5)return mix(vec3(.228,.38,.357),vec3(.452,.527,.437),hue);
      return base;
    }`;
  function leafAtlas() {
    if(typeof document==='undefined')return new T.Texture();
    const el = document.createElement('canvas');
    el.width = el.height = 512;
    const ctx = el.getContext('2d');
    // The channels store light intensity, local leaf tint, and highlights.
    for(let n=0;n<4;n++) {
      ctx.setTransform(.5,0,0,.5,128+256*(n%2),128+256*(n>>1));
      const fl=n>1, skew=rand()*6;
      function ellipse(x,y,r,h,angle,l,tint=0,spec=0) {
        ctx.fillStyle='rgb('+Math.floor(l)+','+tint+','+spec+')';
        ctx.beginPath(); ctx.ellipse(x,y,r,h,angle,0,TAU); ctx.fill();
      }
      const sprays=[];
      for(let i=0;i<76;i++) {
        let a=rand()*TAU;
        const d=Math.sqrt(rand())*(157+25*Math.cos(5*a+skew)+17*Math.sin(9*a+skew));
        const x=d*Math.cos(a),y=d*Math.sin(a);
        sprays.push([x,y,d,a]);
      }
      sprays.sort((a,b)=>b[1]-a[1]);
      for(let [x,y,d,a] of sprays){
        const rad=(34+27*rand())*(1-.31*d/200);
        const light=137-.315*y-.12*x+(rand()-.5)*111;
        const leaf=fl&&rand()<.024;
        if(d<148)ellipse(x,y,rad*.93,rad*.65,a,light*.73);
        for(let j=0;j<14;j++) {
          const ang=rand()*TAU, dist=rad*Math.sqrt(rand());
          const px=x+Math.cos(ang)*dist,py=y+Math.sin(ang)*dist*.83;
          const l=42*Math.round((light+rand()*61-32-(py-y)*.89)/42);
          const r=(8+10*rand())*(1-.29*d/200);
          if(!fl||leaf){
            ellipse(px,py,r*1.35,r*.47,ang+.26,l,leaf?203:0);
          }else{
            for(let f=0;f<5;f++) {
              const u=f*1.257+ang;
              ellipse(px+Math.cos(u)*r*.57,py+Math.sin(u)*r*.49,r*.64,r*.426,u,l+17*rand(),0,f===3?58:0);
            }
            ellipse(px,py,r*.26,r*.27,ang,l-70,0,10);
          }
        }
      }
    }
    const tex=new T.CanvasTexture(el);
    tex.premultiplyAlpha=true;
    return tex;
  }
  const paint=new T.ShaderMaterial({
    side:T.DoubleSide,
    uniforms:{...climate,lightDir,treeTime:clock,atlas:{value:leafAtlas()}},
    vertexShader:`
      #include <common>
      varying float mist;
      uniform float haze;
      uniform float treeTime;
      uniform vec4 weather,season;
      uniform vec3 lightDir;
      attribute vec3 style;
      attribute vec3 rounded;
      varying vec3 albedo;
      varying vec4 brush;
      ${seasonalColor}
      void main(){
        vec3 p=position;
        brush=vec4(0.);
        mat3 axes=mat3(instanceMatrix);
        vec3 invScale=vec3(1./dot(axes[0],axes[0]),1./dot(axes[1],axes[1]),1./dot(axes[2],axes[2]));
        vec3 n=normalize(axes*(invScale*mix(normal,rounded,style.x<0. ? .59 : .91)));
        vec3 light=lightDir;
        float phase=dot(instanceMatrix[3].xz,vec2(.071,-.143));
        vec3 base=canopyColor(instanceColor,phase);
        bool bloom=base.r>base.g;
        float sun=dot(n,light);
        float direct=mix(smoothstep(-.24,1.,sun),.35+.28*n.y,weather.z*.7);
        if(style.x<0.){
          vec3 bark=mix(vec3(.329,.256,.253),vec3(.657,.488,.322),.32*direct+.36*smoothstep(.48,.56,direct)+.19*style.y);
          float occlusion=.79+.21*smoothstep(.0,.11,p.y)-.115*smoothstep(.22,.48,p.y);
          albedo=bark*occlusion;
        }else if(style.x<1.5){
          float edge=clamp(length(p.xz),0.,1.);
          float high=smoothstep(.39,.96,p.y);
          float fill=dot(normalize(axes*vec3(p.x,p.y-.58,p.z)),light)*.5+.5;
          float brightness=clamp(.023+.392*direct+.206*high+.17*fill+.19*edge+style.y+.32*style.z,.0,1.);
          float zones=.17*smoothstep(.25,.31,brightness)+.31*smoothstep(.47,.52,brightness)+
                      .30*smoothstep(.63,.70,brightness)+.22*smoothstep(.84,.91,brightness);
          float lightness=mix(brightness,zones,.68);
          float spec=smoothstep(.813,.936,brightness);
          bool fringe=style.x>1.05;
          brush.w=bloom&&season.y<.5?1.:0.;
          if(fringe){
            brush.xy=(uv*.48+.49)*.5+vec2(.5*mod(floor(style.x*200.+phase),2.),brush.w>.5?0.:.5);
            brush.z=2.;
          }else if(style.x>.98){
            brush.xy=vec2(p.x*.94+p.z*.41,p.y*1.91-p.z*.52)*2.16;
            brush.z=1.;
          }
          vec3 cool=base*vec3(.438,.607,.738)+vec3(.018,.087,.09);
          vec3 warm=base*vec3(1.024,1.05,.88)+vec3(.274,.184,.035);
          if(bloom&&season.y<.5){
            cool=base*vec3(.801,.598,.782)+vec3(.058,.065,.105);
            warm=mix(base,vec3(1.,.971,.854),.68)+vec3(.061,.039,.016);
          }
          albedo=mix(cool,warm,lightness)+spec*vec3(.078,.055,.039);
          albedo=mix(albedo,vec3(.835,.898,.991)*(.815+.277*lightness),season.w*smoothstep(-.27,.51,n.y));
          // Warm reflected ground light on the undersides of leaf clusters.
          albedo+=max(-n.y,0.)*vec3(.029,.025,.009)*(.5+.5*edge);
          // Stable, continuous deformation keeps shared trunk/branch rings joined.
          p.y+=smoothstep(.36,.7,p.y)*(.029*sin(phase+3.*p.x)*cos(phase+2.5*p.z));
          p.xz*=1.+.052*sin(phase+3.6*p.x+2.4*p.y)*sin(phase-2.1*p.z);
        }else{
          if(!bloom||season.w>.5){gl_Position=vec4(0.,0.,-3.,1.);return;}
          float k=phase+style.x;
          float f=fract(k+(.121+.023*sin(k))*treeTime);
          float a=f*14.+k;
          p.y-=f*.51;
          p.x+=.72*f+.19*sin(7.*f+k)+.009*style.y*cos(a);
          p.z+=.24*sin(8.*f+k)+.009*style.y*sin(a);
          p.y+=style.z*.0038;
          albedo=mix(base,vec3(1.,.948,.87),.43+.26*cos(a));
        }
        vec4 w=instanceMatrix*vec4(p,1.);
        float breeze=smoothstep(.26,1.,p.y);
        w.x+=breeze*(.084*sin(phase+treeTime*.98)+.024*sin(w.z*1.06+treeTime*1.8));
        w.z+=breeze*.049*cos(phase+.82*treeTime);
        vec4 mvPosition=modelViewMatrix*w;
        if(brush.z>1.5){
          float scale=(style.x-1.065)*length(axes[0]);
          // An ellipse of fine leaves around each solid lobe. Only the fringe
          // rotates towards the eye, so the boughs never pivot with the camera.
          float twist=.76*sin(phase+style.x*123.+p.y*5.)+.046*sin(treeTime*1.7+w.x+w.z);
          float c=cos(twist),s=sin(twist);
          mvPosition.xy+=mat2(c,s,-s,c)*vec2(uv.x,.86*uv.y)*scale;
          mvPosition.z+=scale*.173;
        }
        gl_Position=projectionMatrix*mvPosition;
        float d=length(mvPosition.xyz)*haze;
        mist=.128*smoothstep(8.,87.,d)+.872*smoothstep(54.,241.,d);
      }`,
    fragmentShader:`
      varying float mist;
      varying vec3 albedo;
      varying vec4 brush;
      uniform sampler2D atlas;
      uniform vec3 tone,horizon;
      void main(){
        vec3 c=albedo;
        if(brush.z>.5){
          bool sprig=brush.z>1.5;
          vec2 tc=sprig?brush.xy:fract(brush.xy)*.5+vec2(.5,brush.w>.5?0.:.5);
          vec4 mark=texture2D(atlas,tc);
          if(sprig&&mark.a<.46)discard;
          // A second, offset stroke fills the clear spaces in a close-up
          // without doubling the texture work on distant trees.
          if(!sprig&&gl_FragCoord.w>.034){
            vec2 second=fract(brush.xy*1.32+vec2(.39,.58))*.5+vec2(0.,brush.w>.5?0.:.5);
            mark+=texture2D(atlas,second)*(1.-mark.a)*smoothstep(.034,.061,gl_FragCoord.w);
          }
          float coverage=sprig?1.:smoothstep(.18,.82,mark.a)*.72;
          vec3 flower=mark.rgb/max(.13,mark.a);
          float light=mix(flower.r-.48,(step(.41,flower.r)+step(.68,flower.r)+step(.83,flower.r)-1.16)*.20,.48);
          c+=coverage*(mix(vec3(.36,.283,.174),vec3(.301,.424,.325),brush.w)*light+flower.b*.17);
          c=mix(c,vec3(.539,.703,.42)+light*.28,flower.g*coverage*.47);
        }
        gl_FragColor=vec4(mix(c*tone,horizon,mist),1.);
      }`
  });
  function treeGeometry(level,spire){
    const pts=[],styles=[],normals=[],uvs=[];
    const near=level===0,distant=level===2;
    const shared=new Map(),indices=[];
    const at=(o,a,r,h)=>[o[0]+Math.cos(a)*r,o[1]+h,o[2]+Math.sin(a)*r];
    // A point stores a continuous surface normal as well as the position.
    // Mixing this normal with the face normal retains the facets at a soft edge.
    function face(a,b,c,kind,light,bias=0){
      for(const v of [a,b,c]){
        // Reuse all ring vertices in the small tree meshes (20 instead of 90).
        if(distant){
          if(shared.has(v)){indices.push(shared.get(v));continue}
          indices.push(shared.size);shared.set(v,shared.size);
        }
        pts.push(v[0],v[1],v[2]);
        normals.push(v[3]||0,v[4]||0,v[5]||0);
        styles.push(distant&&kind===1 ? .94 : kind,light,bias);uvs.push(0,0);
      }
    }
    function twig(path,count){
      let last;
      const axis=new T.Vector3(...path[path.length-1].slice(0,3)).sub(new T.Vector3(...path[0].slice(0,3))).normalize();
      if(axis.y>.88)axis.set(0,1,0);
      const v=new T.Vector3().crossVectors(axis,new T.Vector3(.79,.03,.52)).normalize();
      const w=new T.Vector3().crossVectors(v,axis).normalize();
      for(const [x,y,z,r] of path){
        const ring=[];
        for(let i=0;i<count;i++){
          const u=TAU*i/count;
          const n=v.clone().multiplyScalar(Math.cos(u)).addScaledVector(w,Math.sin(u));
          ring.push([x+r*n.x,y+r*n.y,z+r*n.z,n.x,n.y,n.z]);
        }
        if(last)for(let i=0;i<count;i++){
          const j=(i+1)%count,l=.15+.55*(i%2);
          face(last[i],ring[i],last[j],-1,l);face(last[j],ring[i],ring[j],-1,l);
        }
        last=ring;
      }
    }
    // A clump is a closed irregular hull. Upper rings lean out to one
    // side. A shallow scallop at the base catches reflected light.
    function tuft(o,r,h,az,light,id,detail=0){
      seed=41376+id*319;
      const sides=detail===3?6:detail===2?4:detail===1?5:6;
      const profile=detail===3?(spire?[[.95,-.55],[.57,.18]]:[[.91,-.37],[.86,.405]]):
        detail===2?[[1.02,.015]]:detail===1?[[.86,-.38],[.893,.38]]:
        [[.735,-.58],[1,.008],[.798,.574]];
      const lean=.13+.15*rand(),angle=az+.18*rand(),stretch=.82+.14*rand();
      const cs=Math.cos(angle),sn=Math.sin(angle);
      const tip=(dx,dy,dz,nx,ny,nz)=>[o[0]+r*(dx*cs-dz*sn),o[1]+h*dy,o[2]+r*(dz*cs+dx*sn),nx*cs-nz*sn,ny*r/h,nz*cs+nx*sn];
      const bottom=tip(-lean*.5,-.845,.035,0,-1,0);
      const top=tip(lean,.946,-.081,0,1,0);
      let last;
      for(let k=0;k<profile.length;k++){
        const ring=[],[width,y]=profile[k];
        for(let i=0;i<sides;i++){
          const a=(i+.41*k+.08*rand())*TAU/sides;
          const radius=width*(.935+.128*rand()+.067*Math.sin(a*3+.9*id));
          const dh=.076*Math.sin(a*2+.74*id)+.12*(rand()-.5);
          const dy=y+dh;
          ring.push(tip(Math.cos(a)*radius+dy*lean,dy,Math.sin(a)*radius*stretch,Math.cos(a)*width,dy,Math.sin(a)*width));
        }
        for(let i=0;i<sides;i++){
          const j=(i+1)%sides;
          if(!last)face(bottom,ring[i],ring[j],1,light,-.025+rand()*.021);
          else{
            face(last[i],ring[i],ring[j],1,light,rand()*.049-.024);
            face(last[i],ring[j],last[j],1,light,rand()*.049-.024);
          }
          if(k===profile.length-1)face(ring[i],top,ring[j],1,light,.009+.028*rand());
        }
        last=ring;
      }
      if(distant)return;
      const sprays=near?(detail===0?9:4):3;
      const phase=rand()*TAU;
      for(let i=0;i<sprays;i++){
        const ang=phase+i*2.39996,ny=.81-1.65*(i+.45)/sprays;
        const rr=Math.sqrt(1-ny*ny),nx=rr*Math.cos(ang),nz=rr*Math.sin(ang);
        const point=tip(nx*.91+ny*lean,ny*.96,nz*.91,nx,ny,nz);
        const width=Math.min(.426,r*(near ? .486+.23*rand() : .624+.139*rand()));
        const hue=light+.031+(rand()-.5)*.084;
        for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]]){
          pts.push(point[0],point[1],point[2]);
          normals.push(point[3],point[4],point[5]);
          styles.push(1.065+width,hue,0);uvs.push(u,v);
        }
      }
    }
    const foot=[0,-.09,0,.091],base=[0,.018,0,.062],joint=[.018,.279,-.018,.041];
    if(near)twig([foot,base,[-.009,.147,.012,.046],joint,[-.025,.44,.034,.03],[.04,.725,-.03,.011]],8);
    else if(!distant)twig([foot,joint,[0,.66,0,.02]],4);
    else twig([[0,-.072,0,.069],[0,.604,0,.026]],3);
    if(distant){
      tuft([0,.665,0],1.04,.359,0,.018,10,3);
    }else if(spire){
      for(let i=0;i<5;i++){
        const a=2.39*i,y=.40+.122*i,r=.91-.103*i;
        tuft(at([0,y,0],a,.127,0),r,.165,a,.015*i,90+i,near?0:1);
        if(near)for(let j=0;j<3;j++){
          const ang=a+2.09*j;
          const q=at([0,y,0],ang,.706*r,.036*Math.cos(ang));
          twig([[0,y-.061,0,.017],[...q,.005]],3);
          tuft(q,.384*r,.106,ang,.011*i,130+3*i+j,1);
        }
      }
    }else{
      const arms=[
        [.05,.63,.555,.451,.187,.034],
        [1.08,.594,.601,.422,.211,.006],
        [2.24,.596,.526,.42,.184,-.021],
        [3.04,.603,.646,.472,.201,.043],
        [4.29,.652,.579,.498,.191,.004],
        [5.16,.57,.528,.429,.169,-.036]
      ];
      for(let i=0;i<arms.length;i++){
        const [a,r,y,size,h,tint]=arms[i];
        const center=at([0,y,0],a,r,0);
        const bend=at([0,.345+.039*Math.cos(3*i),0],a+.23,.28,0);
        if(near){
          const start=[.009,.226+.034*(i%3),-.007,.017+.004*(i%2)];
          twig([start,[...bend,.013],[...center,.004]],4);
          const b=a+.43*(i%2?1:-1);
          const side=at([0,y-.080-.032*Math.sin(i*2),0],b,r+.134,0);
          twig([[...bend,.008],[...side,.002]],3);
          tuft(side,size*.667,h*.674,b,tint+.013,50+i,1);
          if(i%2===0)tuft(at([0,y-.098,0],a+.119,r-.191,0),size*.566,h*.572,a,tint-.097,70+i,1);
        }
        tuft(center,size*(near?1:1.16),h*(near?1:1.07),a,tint,i+1,near?0:2);
      }
      const topClumps=[
        [[.11,.738,.277],.604,.232,1.276,.049],
        [[-.331,.705,-.142],.533,.23,3.45,.071],
        [[.29,.721,-.28],.505,.215,5.51,.018],
        [[-.129,.858,.002],.462,.155,2.27,.078]
      ];
      for(let i=0;i<topClumps.length;i++){
        const [center,r,h,a,tint]=topClumps[i];
        tuft(center,r,h,a,tint,27+i,near?0:1);
      }
      if(near)for(let i=0;i<5;i++){
        const p=at([0,.514,0],2.4*i,.677+.147*Math.sin(i),0);
        for(const [u,v] of [[1,0],[0,1],[-1,0],[1,0],[-1,0],[0,-1]]){
          pts.push(...p);normals.push(0,1,0);styles.push(2+i*.754,u,v);uvs.push(0,0);
        }
      }
    }
    const geo=new T.BufferGeometry();
    for(const [name,data] of [['position',pts],['rounded',normals],['style',styles]]){
      geo.setAttribute(name,new T.Float32BufferAttribute(data,3));
    }
    geo.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
    if(distant)geo.setIndex(indices);
    geo.computeVertexNormals();return geo;
  }
  const limit=[36,132,3000], pools=[];
  for(let level=0; level<3; level++) {
    const row=[];
    for(let k=0;k<2;k++){
      const cap=level===2&&k===1?planting.filter(t=>t[5]===5).length:limit[level];
      const m = new T.InstancedMesh(treeGeometry(level,k),paint,cap);
      if(level===2)m.layers.set(1);
      m.name='华农 · 林木 '+level+'-'+k;
      m.frustumCulled=false;
      m.instanceMatrix.setUsage(T.DynamicDrawUsage);
      m.setColorAt(0,new T.Color()); m.instanceColor.setUsage(T.DynamicDrawUsage);
      m.count=0;
      row.push(m);
      scene.add(m);
    }
    pools.push(row);
  }
  const treeList=planting.map(([x,y,z,h,r,kind,a,col])=>{
    const c=new T.Color(col).convertLinearToSRGB();
    if(kind===1)c.lerp(new T.Color(.986,.658,.753),.317);else if(kind===2)c.lerp(new T.Color(.983,.802,.461),.44);else c.lerp(new T.Color(.441,.742,.374),.426);
    const matrix=new T.Matrix4().makeRotationY(a).scale(new T.Vector3(r,h,r*(.91+.07*Math.sin(a))));
    matrix.setPosition(x,z,-y);
    return {x,y,kind,matrix,c,r,a,d2:0};
  });
  // A single static batch beyond the 3D trees. Both ranges use the same last
  // update position so moving the camera cannot open a gap between the two.
  const origin=new T.Vector2();
  const crowns=new T.InstancedMesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms:{...climate,lightDir,origin:{value:origin},range:{value:treeRange}},
    vertexShader:`
      uniform vec2 origin;
      uniform float range,haze;
      uniform vec4 season;
      varying float mist;
      varying vec3 leaf;
      varying vec2 offset;
      ${seasonalColor}
      void main(){
        vec3 p=instanceMatrix[3].xyz;
        if(distance(origin,p.xz)<range){gl_Position=vec4(2.,2.,2.,1.);return;}
        float phase=dot(p.xz,vec2(.071,-.143));
        leaf=canopyColor(instanceColor,phase);
        float h=instanceMatrix[1].y;
        // Rotate about the vertical axis so the base stays at the surveyed height.
        float level=.475+.55*position.y;
        vec4 center=modelViewMatrix*vec4(p+vec3(0.,level*h,0.),1.);
        float d=length(center.xyz)*haze;
        mist=.128*smoothstep(8.,87.,d)+.872*smoothstep(54.,241.,d);
        offset=vec2(position.x,(level-.67)/.355);
        float r=length(instanceMatrix[0].xyz);
        center.x+=offset.x*r;
        gl_Position=projectionMatrix*center;
      }`,
    fragmentShader:`
      uniform vec3 tone,lightDir,horizon;
      uniform vec4 season;
      varying float mist;
      varying vec3 leaf;
      varying vec2 offset;
      void main(){
        if(offset.y<-.83&&abs(offset.x)<.057){
          gl_FragColor=vec4(mix(vec3(.326,.249,.204)*tone,horizon,mist),1.);
          return;
        }
        float d=dot(offset,offset);
        if(d>1.)discard;
        vec3 normal=vec3(offset,sqrt(max(0.,1.-d)));
        float sun=dot(normal,mat3(viewMatrix)*lightDir);
        float zone=smoothstep(-.44,.88,sun+.43*offset.y);
        vec3 shade=leaf*vec3(.53,.68,.76)+vec3(.039,.079,.088);
        vec3 crown=mix(shade,leaf+vec3(.235,.18,.04),zone);
        crown=mix(crown,vec3(.835,.898,.991),season.w*smoothstep(-.27,.51,offset.y));
        gl_FragColor=vec4(mix(crown*tone,horizon,mist),1.);
      }`
  }),treeList.length);
  crowns.name='华农 · 远林';
  crowns.layers.set(1);crowns.frustumCulled=false;
  treeList.forEach((t,i)=>{crowns.setMatrixAt(i,t.matrix);crowns.setColorAt(i,t.c)});
  scene.add(crowns);
  // Spread irregular, thumb-sized petals over the actual path and verge.
  const litterGeo=new T.BufferGeometry();
  const litterPosition=new T.BufferAttribute(new Float32Array(560*18),3);
  const litterColors=new T.BufferAttribute(new Float32Array(560*18),3);
  litterGeo.setAttribute('position',litterPosition);
  litterGeo.setAttribute('color',litterColors);
  const litter=new T.Mesh(litterGeo,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2}));
  litter.name='落英';litter.frustumCulled=false;litter.visible=false;scene.add(litter);
  const palePetal=new T.Color(1,.936,.823);
  const shape=[[1,0],[0,.73],[-.88,0],[1,0],[-.88,0],[.2,-.62]];
  function groundPetals() {
    if(!floor)return;
    let n=0;
    for(const t of nearby) {
      if(t.d2>26*26 || n>=560*6)break;
      if(t.kind!==1&&t.kind!==2)continue;
      seed=Math.round(t.a*131931);
      const color=t.c.clone();
      for(let i=0;i<5 && n<560*6;i++) {
        const a=TAU*rand(),r=t.r*(.41+rand()*1.16);
        const x=t.x+Math.cos(a)*r+.68,y=t.y+Math.sin(a)*r;
        for(let j=0;j<5 && n<560*6;j++){
          const px=x+(rand()-.5)*1.65,py=y+(rand()-.5)*1.65;
          const h=floor(px,py)+.012;
          if(!Number.isFinite(h))continue;
          const q=rand()*TAU,s=.014+.025*rand(),dx=Math.cos(q)*s,dz=Math.sin(q)*s;
          color.copy(t.c).lerp(palePetal,rand()*.66).convertSRGBToLinear();
          for(const [i,j] of shape){
            litterPosition.setXYZ(n,px+i*dx+j*dz,h,-py+i*dz-j*dx);
            litterColors.setXYZ(n++,color.r,color.g,color.b);
          }
        }
      }
    }
    litterGeo.setDrawRange(0,n);litter.visible=n>0;
    litterPosition.needsUpdate=litterColors.needsUpdate=true;
  }
  const nearby=[];
  let lastX=Infinity,lastY=Infinity;
  return function updateTrees(x,y,time) {
    clock.value=time;
    const q=climate.season.value;
    crowns.visible=climate.haze.value*(treeRange-15)<241;
    litter.visible=litterGeo.drawRange.count>0&&q.x+q.z+q.w===0;
    litter.material.color.setHex(q.y?0xff8b38:0xffffff).multiplyScalar(1-.86*climate.weather.value.x);
    if((x-lastX)**2+(y-lastY)**2<12.25)return;
    lastX=x;lastY=y;
    origin.set(x,-y);
    nearby.length=0;
    for(const row of pools)for(const m of row)m.count=0;
    function append(t,level){
      const m=pools[level][t.kind===5?1:0];
      if(m.count>=m.instanceMatrix.count)return;
      m.setMatrixAt(m.count,t.matrix);
      m.setColorAt(m.count++,t.c);
    }
    for(const t of treeList){
      if(Math.abs(t.x-x)>treeRange)continue;
      t.d2=(t.x-x)**2+(t.y-y)**2;
      if(t.d2<98*98)nearby.push(t);
      else if(t.d2<treeRange*treeRange)append(t,2);
    }
    nearby.sort((a,b)=>a.d2-b.d2);
    groundPetals();
    if(q.x+q.z+q.w>0)litter.visible=false;
    let near=0,mid=0;
    for(const t of nearby){
      const level=t.d2<44*44 && near<limit[0] ? 0 : t.d2<98*98 && mid<limit[1] ? 1 : 2;
      if(level===0)near++;
      if(level===1)mid++;
      append(t,level);
    }
    for(const row of pools)for(const m of row){
      m.visible=m.count>0;
      m.instanceMatrix.needsUpdate=true;
      m.instanceColor.needsUpdate=true;
    }
  };
}


