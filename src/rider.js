// Distances in metres. The student's pose and the front fork share the same grip anchors.
function createRider(modelData) {
  const T=THREE, pi=Math.PI, V=T.Vector3, sin=Math.sin, cos=Math.cos;
  const root=new T.Group(), group=(p,x=0,y=0,z=0)=>{
    const g=new T.Group(); g.position.set(x,y,z); p.add(g); return g;
  };
  const rubber=0x202638, metal=0x435169, rim=0x9aafbd, ivory=0xfff5df,
    blue=0x40c3ff, yellow=0xffbc22, trim=0x1d364b, denim=0x304467,
    orange=0xf9592d, red=0xba3226, forest=0x087768, skin=0xffbd8d, hair=0x352333;
  const paint=new T.MeshPhongMaterial({vertexColors:true,specular:0x35343b,shininess:48,side:T.DoubleSide});
  const cloth=new T.MeshLambertMaterial({vertexColors:true});
  const sides=[-1,1], clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
  // Bake all parts that move together into one indexed, vertex-coloured mesh.
  class Parts {
    constructor(){this.v=[];this.n=[];this.c=[];this.i=[]}
    add(g,color,p,rot){
      if(rot)g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(...rot)));
      if(p)g.translate(...p);
      const start=this.v.length/3, a=g.attributes, c=new T.Color(color);
      for(let i=0;i<a.position.count;i++){
        const k=0.925+0.075*a.normal.getY(i);
        this.v.push(a.position.getX(i),a.position.getY(i),a.position.getZ(i));
        this.n.push(a.normal.getX(i),a.normal.getY(i),a.normal.getZ(i));
        this.c.push(c.r*k,c.g*k,c.b*k);
      }
      for(const i of g.index.array)this.i.push(i+start);
      g.dispose();
    }
    oval(c,p,r,rot,n=10,m=6){
      this.add(new T.SphereGeometry(1,n,m).scale(...r),c,p,rot);
    }
    box(c,p,r,rot){this.add(new T.BoxGeometry(...r),c,p,rot)}
    rod(c,a,b,r,n=7,t=r){
      const d=new V(...b).sub(new V(...a));
      const g=new T.CylinderGeometry(t,r,d.length(),n);
      g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new V(0,1,0),d.normalize()));
      this.add(g,c,a.map((val,i)=>(val+b[i])/2));
    }
    curve(c,ps,r,n=12,k=6){
      this.add(new T.TubeGeometry(new T.CatmullRomCurve3(ps.map(p=>new V(...p))),n,r,k),c);
    }
    // Horizontal profiles given as [height, half-width, half-depth, z, x].
    shell(c,rows,power=0.65,n=12){
      const vs=[],idx=[], sp=a=>Math.sign(a)*Math.pow(Math.abs(a),power);
      for(const [y,w,d,z=0,x=0] of rows){
        const base=vs.length/3;
        for(let j=0;j<n;j++){
          const a=j*2*pi/n; vs.push(x+w*sp(sin(a)),y,z+d*sp(cos(a)));
          if(base){
            const u=base+j,v=base+(j+1)%n;
            idx.push(u-n,v-n,v,v,u,u-n);
          }
        }
      }
      for(const bottom of [true,false]){
        const base=bottom?0:(rows.length-1)*n, q=vs.length/3;
        vs.push(...vs.slice(3*base,3*(base+n)));
        for(let j=1;j<n-1;j++)idx.push(q,q+j+(bottom?1:0),q+j+(bottom?0:1));
      }
      const g=new T.BufferGeometry();g.setIndex(idx);
      g.setAttribute('position',new T.Float32BufferAttribute(vs,3));g.computeVertexNormals();
      this.add(g,c);
    }
    mesh(parent,mat=cloth,pivot=[0,0,0]){
      const g=new T.BufferGeometry();
      for(const [name,data] of [['position',this.v],['normal',this.n],['color',this.c]])
        g.setAttribute(name,new T.Float32BufferAttribute(data,3));
      g.setIndex(this.i);g.translate(-pivot[0],-pivot[1],-pivot[2]);
      const m=new T.Mesh(g,mat);m.position.set(...pivot);parent.add(m);
      m.castShadow=!mat.isMeshBasicMaterial;return m;
    }
  }
  const R=.225,L=.60,A=new V(0,R,-L),axis=new V(0,.979,.205).normalize();
  const lean=group(root),pitch=group(lean,0,R,L),frame=group(pitch,0,-R,-L);
  const grip=s=>new V(s*.303,1.15,-.368);

  // Mobile meshes exported from the two rigged Blender collections.
  let offset=0;
  function bike(kind){
    const chassis=group(frame);
    function part(parent,origin,location,material=paint){
      const size=new Uint32Array(modelData,offset,2);
      const count=size[0],num=size[1];offset+=8;
      const p=new Int16Array(modelData,offset,count*6),n=new Int8Array(modelData,offset,count*12),c=new Uint8Array(modelData,offset,count*12);
      const verts=new Float32Array(count*3),norms=verts.slice(),colors=verts.slice(),col=new T.Color();
      for(let i=0;i<count;i++){
        const j=i*3,k=i*12;
        for(let h=0;h<3;h++){
          verts[j+h]=p[i*6+h]/16000-origin[h];
          norms[j+h]=n[k+6+h]/127;
        }
        col.setRGB(c[k+9]/255,c[k+10]/255,c[k+11]/255,T.SRGBColorSpace);
        colors.set([col.r,col.g,col.b],j);
      }
      offset+=count*12;
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.BufferAttribute(verts,3));g.setAttribute('normal',new T.BufferAttribute(norms,3));
      g.setAttribute('color',new T.BufferAttribute(colors,3));g.setIndex(new T.BufferAttribute(new Uint16Array(modelData,offset,num),1));
      offset+=num*2+2*(num%2);
      const m=new T.Mesh(g,material);parent.add(m);m.position.set(...location);return m;
    }
    const zero=[0,0,0],rearHub=[0,R,L],frontHub=A.toArray();
    part(chassis,zero,zero);
    const fork=part(chassis,frontHub,frontHub),front=part(fork,frontHub,zero),rear=part(chassis,rearHub,rearHub);
    const light=part(chassis,zero,zero,new T.MeshBasicMaterial({color:0xf13336}));
    return {chassis,fork,front,rear,light};
  }
  const bikes=[null,bike(1),bike(2)];
  const actor=group(frame);

  function student(){
    const body=new Parts(), head=new Parts(), cap=new Parts(), locks=new Parts();
    body.oval(denim,[0,.006,0],[.175,.112,.125]);
    body.shell(ivory,[[.027,.17,.124],[.091,.186,.131],[.216,.169,.128],[.333,.197,.132],[.407,.213,.115],[.457,.156,.092],[.479,.084,.061]],.8,16);
    body.shell(forest,[[.023,.175,.129],[.057,.185,.134]],.77,16);
    body.rod(skin,[0,.422,0],[0,.586,0],.079,12);
    body.oval(forest,[0,.46,-.003],[.119,.033,.103]);
    body.oval(skin,[0,.473,-.004],[.094,.033,.083]);
    body.oval(forest,[-.068,.333,-.124],[.027,.034,.008],[0,.24,0]);
    for(const s of sides){
      body.curve(trim,[[s*.123,.357,.155],[s*.14,.468,.011],[s*.151,.401,-.103],[s*.146,.295,-.105],[s*.168,.164,.002],[s*.141,.113,.164]],.028,14,7);
      body.box(metal,[s*.146,.294,-.11],[.063,.038,.051],[.18,0,0]);
      body.box(orange,[s*.146,.288,-.137],[.047,.013,.006],[.18,0,0]);
    }
    // Daypack, water bottle, front zip pocket and flower badge.
    body.curve(red,[[-.06,.384,.175],[-.039,.451,.175],[.039,.451,.175],[.06,.384,.175]],.013);
    body.shell(red,[[.018,.137,.067,.172],[.066,.168,.099,.174],[.323,.169,.087,.171],[.405,.113,.058,.176]],.58);
    body.shell(orange,[[.039,.152,.081,.191],[.089,.17,.102,.187],[.287,.171,.097,.188],[.357,.155,.088,.187],[.405,.091,.061,.185]],.54);
    body.shell(0xe64326,[[.058,.121,.039,.286],[.081,.148,.042,.284],[.203,.145,.04,.282],[.224,.125,.031,.28]],.5);
    body.box(red,[0,.186,.324],[.246,.013,.008]);
    body.box(ivory,[-.09,.168,.332],[.015,.044,.01],[0,0,-.16]);
    body.box(0xffaa34,[.052,.123,.329],[.083,.045,.009]);
    body.box(ivory,[.052,.125,.334],[.058,.017,.003]);
    for(let k=0;k<5;k++){
      const a=k*pi*.4;
      body.oval(ivory,[.033*sin(a),.299+.033*cos(a),.286],[.018,.028,.008],[0,0,-a],8,4);
    }
    body.oval(0xffc125,[0,.299,.296],[.024,.024,.009],null,10,4);
    body.rod(0x66dfcd,[.172,.088,.184],[.172,.254,.184],.044,9);
    body.rod(forest,[.172,.249,.184],[.172,.284,.184],.038,9);
    body.rod(red,[.168,.076,.184],[.168,.172,.184],.053,9);
    const torso=body.mesh(actor);
    // Rounded face, dark fringe, ears, eyebrows, blushing cheeks.
    head.shell(skin,[[-.2,.071,.091,-.047],[-.164,.142,.142,-.032],[-.108,.193,.182,-.018],[.006,.207,.195,-.011],[.116,.186,.168],[.178,.108,.11]],.93,18);
    head.oval(hair,[0,.047,.055],[.235,.214,.197],null,16,10);
    for(const s of sides){
      head.oval(skin,[.202*s,-.054,0],[.039,.056,.036]);
      head.oval(0xdb7d65,[.219*s,-.057,-.024],[.018,.03,.008],[0,-s*.48,0]);
      head.oval(0x26192c,[.081*s,-.054,-.189],[.021,.034,.012],[0,-.39*s,0]);
      head.oval(0xffffff,[.081*s-.003,-.043,-.201],[.006,.008,.004],null,6,4);
      head.oval(0xf89178,[.129*s,-.099,-.158],[.031,.013,.009],[0,-.66*s,0]);
      head.oval(hair,[.083*s,.005,-.189],[.031,.009,.01],[0,-.4*s,.1*s]);
      head.oval(hair,[.182*s,.042,-.102],[.045,.121,.056],[0,0,.12*s]);
      head.oval(hair,[s*.121,.091,-.134],[.067,.103,.046],[.31,0,.58*s]);
      for(let k=0;k<3;k++)head.oval(hair,[s*(.037+.062*k),-.067,.172-.025*k],[.063,.102,.062],[.45,0,s*.21]);
    }
    head.oval(skin,[0,-.091,-.198],[.014,.014,.013]);
    head.curve(0x8e3c3d,[[-.034,-.126,-.191],[0,-.137,-.191],[.034,-.126,-.191]],.004,7,4);
    head.oval(hair,[-.019,.108,-.175],[.083,.129,.051],[.2,0,-.72]);
    head.oval(hair,[.053,.129,-.176],[.06,.104,.048],[.2,0,-.39]);
    locks.oval(hair,[0,.103,-.006],[.236,.167,.214],null,16,9);
    locks.oval(hair,[.046,.212,.053],[.168,.066,.099],[.24,0,.29]);
    locks.oval(0x432938,[-.073,.187,.095],[.158,.073,.119],[.12,0,-.44]);
    locks.oval(hair,[-.063,.259,-.017],[.092,.027,.04],[0,0,-.62]);
    // A half-shell helmet with an inset coloured band, vents, chinstraps and peak.
    cap.shell(rubber,[[.026,.241,.253],[.056,.254,.261],[.089,.248,.252]],.96,20);
    cap.shell(ivory,[[.059,.254,.262],[.129,.247,.255],[.187,.221,.233],[.248,.169,.175],[.281,.09,.106],[.29,.029,.035]],.96,20);
    cap.shell(forest,[[.073,.256,.265],[.109,.252,.262]],.96,20);
    cap.oval(rubber,[0,.041,-.206],[.222,.018,.132],[.1,0,0],16,5);
    cap.oval(forest,[0,.054,-.206],[.222,.017,.133],[.1,0,0],16,5);
    cap.oval(orange,[0,.169,.241],[.062,.023,.012],[-.42,0,0]);
    for(const s of sides){
      cap.oval(trim,[s*.085,.263,0],[.023,.013,.105],[0,0,-.345*s]);
      cap.oval(trim,[s*.156,.197,.157],[.041,.012,.019],[.78,.67*s,-.4*s]);
      cap.curve(trim,[[s*.211,.055,-.075],[s*.195,-.097,-.073],[s*.133,-.182,-.048],[s*.035,-.216,-.038]],.012,10);
      cap.oval(rim,[s*.248,.084,-.016],[.009,.019,.019],null,8,5);
    }
    const face=head.mesh(torso);face.position.set(0,.678,-.013);
    return {torso,face,helmet:cap.mesh(face,paint),locks:locks.mesh(face)};
  }
  const person=student();
  // The spindle follows the student's head. Keep both blades in a single
  // indexed mesh and the soft exposure trails out of the ground shadow pass.
  function bambooRotor(){
    const mount=group(person.face,0,.264,-.005),hub=group(mount,0,.207,0);
    const stem=new Parts(),wings=new Parts(),jade=0x127a60,leaf=0x36b28f,
      cane=0xffce52,honey=0xe0831c,bark=0x885128;
    stem.shell(jade,[[-.021,.104,.098],[.006,.096,.089],[.033,.053,.049]],1,16);
    stem.rod(cane,[0,.01,0],[0,.051,0],.062,12,.035);
    stem.rod(honey,[0,.044,0],[0,.204,0],.026,10,.021);
    for(const y of [.055,.14]){
      stem.rod(jade,[0,y,0],[0,y+.014,0],.033,12);
      stem.rod(cane,[0,y+.014,0],[0,y+.022,0],.031,12);
    }
    stem.rod(bark,[0,.181,0],[0,.193,0],.059,16);
    stem.mesh(mount,paint);
    wings.shell(jade,[[-.018,.058,.058],[.002,.077,.077],[.03,.065,.065]],1,16);
    wings.oval(cane,[0,.03,0],[.052,.027,.052],null,14,6);
    // Tapered bamboo airfoils with more pitch at the root. Each profile
    // specifies radius, chord half-width, sweep, pitch and the band finish.
    const rows=[[.035,.028,0,.48,bark],[.104,.034,0,.45,honey],
      [.254,.061,.008,.4,cane],[.417,.084,.026,.35,cane],
      [.464,.084,.032,.33,honey],[.487,.083,.038,.32,ivory],
      [.55,.079,.046,.31,jade],[.575,.073,.049,.29,leaf],
      [.60,.059,.053,.28,ivory],[.621,.031,.055,.26,jade],[.626,.002,.055,.25]];
    for(const s of sides){
      for(let i=0;i+1<rows.length;i++){
        const v=[],idx=[],g=new T.BufferGeometry(),n=10;
        for(let j=i;j<=i+1;j++){
          const [r,w,sweep,a]=rows[j];
          for(let k=0;k<n;k++){
            const t=2*pi*k/n,h=cos(t)*Math.min(.015,w*.42),z=sin(t)*w;
            v.push(s*r,h*cos(a)-z*sin(a)+.022*r*r,s*(sweep+h*sin(a)+z*cos(a)));
            if(j===i){
              const q=(k+1)%n;
              idx.push(k,q,k+n,k+n,q,q+n);
            }
          }
        }
        g.setIndex(idx);g.setAttribute('position',new T.Float32BufferAttribute(v,3));
        g.computeVertexNormals();wings.add(g,rows[i][4]);
      }
    }
    wings.mesh(hub,paint);
    const v=[],c=[],idx=[],g=new T.BufferGeometry();
    for(const s of sides){
      for(const [lo,hi,arc,color,alpha] of [[.104,.464,1.17,0xffcb49,.30],
        [.464,.622,1.29,0x78ffcc,.27],[.608,.622,1.94,0xfffce0,.72],
        [.457,.473,1.41,0xfffcbb,.49]]){
        const tint=new T.Color(color),start=v.length/3;
        for(let i=0;i<=16;i++){
          const u=i/16,t=.13+u*arc,k=start+i*2;
          for(const r of [lo,hi]){
            v.push(s*r*cos(t),0,s*r*sin(t));
            c.push(tint.r,tint.g,tint.b,alpha*(1-u)*(1-u));
          }
          if(i)idx.push(k-2,k-1,k,k,k-1,k+1);
        }
      }
    }
    g.setIndex(idx);g.setAttribute('position',new T.Float32BufferAttribute(v,3));
    g.setAttribute('color',new T.Float32BufferAttribute(c,4));
    const haze=new T.MeshBasicMaterial({vertexColors:true,transparent:true,side:T.DoubleSide,depthWrite:false});
    haze.forceSinglePass=true;
    const trail=new T.Mesh(g,haze);trail.layers.set(1);hub.add(trail);
    return {mount,hub,haze};
  }
  const rotor=bambooRotor();
  function jointSet(s){
    const sleeve=new Parts(),fore=new Parts(),thigh=new Parts(),shin=new Parts(),shoe=new Parts(),hand=new Parts();
    // Each limb mesh extends one unit down local Y. Its length is fitted by the pose solver.
    sleeve.rod(skin,[0,-1,0],[0,-.51,0],.05,9,.063);
    sleeve.shell(ivory,[[-.81,.093,.093],[-.42,.092,.094],[-.06,.094,.094],[.146,.076,.075],[.232,.049,.049]],.92);
    sleeve.shell(forest,[[-.824,.094,.094],[-.716,.095,.095]],.92);
    sleeve.shell(yellow,[[-.67,.094,.094],[-.634,.095,.095]],.92);
    fore.oval(skin,[0,0,0],[.052,.18,.052]);
    fore.rod(skin,[0,0,0],[0,-.989,0],.052,9,.035);
    if(s===-1)fore.rod(forest,[0,-.869,0],[0,-.728,0],.046,9);
    hand.oval(skin,[0,0,0],[.049,.048,.06]);
    hand.oval(skin,[-s*.037,.006,-.025],[.024,.03,.029]);
    thigh.shell(denim,[[-1.08,.068,.067],[-.94,.077,.076],[-.35,.096,.096],[-.046,.097,.097],[.122,.079,.077]],.84);
    shin.oval(denim,[0,0,0],[.077,.19,.077]);
    shin.shell(denim,[[-.824,.064,.063],[-.242,.077,.076],[0,.076,.076]],.94);
    shin.shell(0x597197,[[-.832,.069,.069],[-.725,.071,.071]],.89);
    shin.rod(ivory,[0,-1,0],[0,-.78,0],.049);
    shoe.shell(0xe69b53,[[-.106,.063,.133,-.056],[-.084,.068,.14,-.056]],.64);
    shoe.shell(ivory,[[-.086,.069,.14,-.056],[-.055,.069,.141,-.056],[-.018,.062,.133,-.052],[.028,.059,.078,-.006]],.59);
    shoe.box(forest,[s*.06,-.021,-.039],[.014,.033,.083],[-.31,0,0]);
    shoe.box(orange,[0,-.015,.071],[.087,.04,.013]);
    for(let j=0;j<3;j++)shoe.box(0xd6dce0,[0,.016-j*.009,-.073-.017*j],[.079,.009,.009]);
    return {s,grip:grip(s),shoulder:new V(),hip:new V(),sleeve:sleeve.mesh(actor),fore:fore.mesh(actor),
      hand:hand.mesh(actor),thigh:thigh.mesh(actor),shin:shin.mesh(actor),shoe:shoe.mesh(actor)};
  }
  const limbs=sides.map(jointSet),down=new V(0,-1,0),dir=new V(),bend=new V(),knee=new V(),along=new V();
  function bone(m,p,q){
    along.subVectors(q,p);m.position.copy(p);m.scale.y=along.length();
    m.quaternion.setFromUnitVectors(down,along.normalize());
  }
  function ik(a,b,start,end,len,hx,hy,hz){
    dir.subVectors(end,start);const mid=dir.length()*.5;
    dir.normalize();bend.set(hx,hy,hz);bend.addScaledVector(dir,-dir.dot(bend)).normalize();
    knee.copy(start).addScaledVector(dir,mid).addScaledVector(bend,Math.sqrt(Math.max(.00018,len*len-mid*mid)));
    bone(a,start,knee);bone(b,knee,end);
  }
  // Detached rider and scooter share only the player's ground origin during an impact.
  const crashQ=new T.Quaternion(),crashP=new V(),up=new V(0,1,0),scratch=new V(),scratchQ=new T.Quaternion();
  const normal=new V(),handhold=new V(),cross=new V(),flat=new V();
  const launchTorso=new T.Quaternion(),launchFace=new T.Quaternion(),launchFork=new T.Quaternion(),launchHip=new V();
  const recover=(t,a,b)=>{const u=clamp((t-a)/(b-a));return u*u*(3-2*u)};
  let falling=false,spin=0,cadence=0,steer=0,walk=0;
  // Shape-preserving cubic splines avoid jumps in velocity at the pose keys.
  function pose(t,keys){
    let i=0;while(i+2<keys.length&&t>keys[i+1][0])i++;
    const a=keys[i],b=keys[i+1],c=keys[i-1],d=keys[i+2],h=b[0]-a[0],u=clamp((t-a[0])/h),s=1-u;
    const tangent=(m,n)=>m*n>0?2*m*n/(m+n):0;
    const out=[];
    for(let k=1;k<a.length;k++){
      const vel=(b[k]-a[k])/h;
      const inV=c?tangent((a[k]-c[k])/(a[0]-c[0]),vel):0;
      const outV=d?tangent(vel,(d[k]-b[k])/(d[0]-b[0])):0;
      out.push(a[k]+(b[k]-a[k])*u*u*(1+2*s)+h*s*u*(s*inV-u*outV));
    }
    return out;
  }
  function detach(active){
    falling=true;
    crashQ.copy(lean.quaternion).multiply(pitch.quaternion);
    crashP.copy(frame.position).applyQuaternion(crashQ).add(scratch.copy(pitch.position).applyQuaternion(lean.quaternion));
    launchTorso.copy(person.torso.quaternion);launchHip.copy(person.torso.position);
    launchFace.copy(person.face.quaternion);launchFork.copy(active.fork.quaternion);
    root.add(actor);
  }
  function resetFall(){
    falling=false;frame.add(actor);
    actor.position.set(0,0,0);actor.quaternion.identity();
    lean.position.set(0,0,0);lean.rotation.set(0,0,0,'XYZ');
    person.torso.rotation.order='XYZ';
    for(const l of limbs)l.shoe.rotation.order='XYZ';
  }
  // Project the actual fairing and fork vertices onto the local ground normal. This
  // lets either scooter come to rest on its own handlebar and sill without sinking.
  function support(active){
    normal.copy(up).applyQuaternion(scratchQ.copy(lean.quaternion).invert());
    let y=normal.y*R-Math.abs(normal.z)*L-.05-.175*Math.sqrt(Math.max(0,1-normal.x*normal.x));
    for(const obj of [active.chassis.children[0],active.fork,active.front,active.rear]){
      const c=(obj===active.front?active.fork:obj).position.dot(normal),v=obj.geometry.attributes.position.array;
      scratch.copy(normal);
      if(obj===active.front)scratch.applyQuaternion(scratchQ.copy(active.fork.quaternion).invert());
      const {x:x1,y:y1,z:z1}=scratch.applyQuaternion(scratchQ.copy(obj.quaternion).invert());
      for(let i=0;i<v.length;i+=3){
        const h=c+v[i]*x1+v[i+1]*y1+v[i+2]*z1;
        if(h<y)y=h;
      }
    }
    return -y;
  }
  // Constrain the knee/elbow circle to the half-space over the road.
  function brace(a,b,start,end,length,hx,hy,hz,clearance){
    dir.subVectors(end,start);
    const distance=Math.min(2*length-.001,dir.length());
    dir.normalize();end.copy(start).addScaledVector(dir,distance);
    const h=distance*.5,r=Math.sqrt(length*length-h*h);
    bend.set(hx,hy,hz);bend.addScaledVector(dir,-dir.dot(bend)).normalize();
    knee.copy(start).addScaledVector(dir,h);
    if(knee.y+bend.y*r<clearance){
      flat.copy(up).addScaledVector(dir,-dir.y).normalize();
      cross.crossVectors(dir,flat);
      const k=clamp((clearance-knee.y)/Math.max(.0001,r*flat.y),-1,1);
      const lateral=cross.dot(bend)<0?-1:1;
      bend.copy(flat).multiplyScalar(k).addScaledVector(cross,lateral*Math.sqrt(1-k*k));
    }
    knee.addScaledVector(bend,r);
    bone(a,start,knee);bone(b,knee,end);
  }
  function tumble(active,t,side,power,time){
    const D=side<0?-1:1,F=clamp(power),p=person.torso;
    const release=recover(t,0,.23),land=.50+.075*F,flight=clamp(t/land),contact=t-land;
    const rise=recover(t,1.73,2.39),mounted=recover(t,2.49,2.8);
    const hit=.405+.052*F,fall=clamp(t/hit),lay=1-rise;
    const bounce=Math.max(0,t-hit);
    const bank=(1.354*fall*fall*(1.46-.46*fall)-(.104+.076*F)*Math.abs(sin(18*bounce))*Math.exp(-8*bounce))*lay;
    const skid=(1-(1-clamp(t/.77))**3)*lay;
    const twist=-D*(.096*skid+(.16+.11*F)*sin(pi*clamp(t/.74)));
    const rearKick=-(.118+.19*F)*sin(pi*clamp(t/.38));
    pitch.rotation.x=0;
    lean.rotation.set(rearKick,twist,D*bank,'YXZ');
    lean.quaternion.slerp(crashQ,1-release);
    active.fork.quaternion.setFromAxisAngle(axis,-D*(.52+.14*F)*skid).slerp(launchFork,1-release);
    lean.position.set(D*(.30*skid-.08*sin(pi*clamp(t/.52))),0,(.24+.063*F)*skid+.12*sin(pi*clamp(t/.64)));
    lean.position.addScaledVector(crashP,1-release);
    lean.position.y=support(active)+.048*F*Math.abs(sin(18*bounce))*Math.exp(-8*bounce);
    active.front.rotation.x=spin-2*pi*(1-Math.exp(-t*(5+4*F)));
    active.rear.rotation.x=spin-4*pi*(1-Math.exp(-t*(2.5+3*F)));
    active.light.material.color.setHex(t<.32?0xffb599:0xf32c39);
    actor.quaternion.identity().slerp(crashQ,1-release);
    actor.position.copy(crashP).multiplyScalar(1-release);
    // A short separation impulse, then free fall onto the outside hip.
    const drift=.83+.135*F,back=.399+.102*F;
    const shift=flight*(1.62-.62*flight);
    const hop=.65+.51*F;
    const hipAir=.927+hop*t-(.718+hop*land)*flight*flight;
    const [px,py,pz,forward,yaw,roll]=pose(t,[
      [0,0,.927,.242,-.192,0,0],
      [.125,.12,1.02,.148,-.52,-.09,-.21],
      [.33,.56,.77,.234,-.162,-.69,-.863],
      [land,drift,.209,back,.018,-1.017,-1.298],
      [land+.087,drift+.035,.248,back+.024,.036,-1.058,-1.365],
      [land+.192,drift+.059,.205,back+.039,.008,-1.063,-1.339],
      [1.036,drift+.059,.205,back+.039,.014,-1.067,-1.325],
      [1.25,.871,.27,.613,-.14,-.47,-.61],
      [1.49,.713,.395,.806,-.657,.41,-.047],
      [1.745,.434,.489,.986,-1.013,.83,.107],
      [1.94,.432,.527,.916,-.992,.87,.113],
      [2.19,.439,.694,.62,-.75,.799,.12],
      [2.395,.382,.794,.421,-.648,.542,.093],
      [2.585,.213,.974,.224,-.382,.247,.045],
      [2.8,0,.927,.242,-.192,0,0]
    ]);
    p.position.set(D*(contact<0?drift*shift:px),contact<0?hipAir:py,pz);
    p.rotation.set(forward,D*yaw,D*roll,'YXZ');
    const start=1-recover(t,0,.145);
    p.position.addScaledVector(scratch.copy(launchHip).sub(handhold.set(0,.927,.242)),start);
    p.quaternion.slerp(launchTorso,start);
    const look=recover(t,1.08,1.54)*(1-recover(t,2.19,2.66));
    person.face.rotation.set(-forward*(.53+.33*mounted)-.139*sin(pi*flight)+.026*sin(2.23*time)*mounted,
      D*(.26*look+.09*sin(6*t)*(1-mounted))+.051*sin(1.58*time)*mounted,
      D*(.13*sin(pi*flight)-.07*look));
    person.face.quaternion.slerp(launchFace,start);
    for(const l of limbs){
      const s=l.s,outer=D*s>0;
      const hip=l.hip.set(s*(.129-.031*recover(t,.14,.38)*(1-mounted)),0,0)
        .applyQuaternion(p.quaternion).add(p.position);
      const shoulder=l.shoulder.set(s*.203,.394,0).applyQuaternion(p.quaternion).add(p.position);
      const foot=l.shoe.position,hand=l.hand.position;
      const [fx,fy,fz]=pose(t,outer?[
        [0,.104,.384,-.074],[.195,.484,.532,-.23],[.39,drift+.151,.389,-.148],
        [land+.035,drift-.184,.095,back-.522],[.77,drift-.278,.093,back-.493],
        [1.05,drift-.278,.093,back-.493],[1.34,.984,.106,.262],
        [1.584,.703,.13,.799],[1.777,.664,.106,1.066],
        [1.993,.664,.106,1.066],[2.242,.623,.153,.684],[2.433,.471,.106,.367],
        [2.569,.471,.106,.367],[2.726,.271,.378,.012],[2.8,.104,.384,-.074]
      ]:[
        [0,-.104,.384,-.074],[.216,.032,.621,.009],[.4,drift-.443,.599,.034],
        [land,drift-.521,.292,back-.262],[.732,drift-.502,.115,back-.198],
        [1.095,drift-.502,.115,back-.198],[1.318,.551,.106,.439],
        [1.644,.452,.106,.661],[1.979,.452,.106,.661],
        [2.182,.354,.106,.339],[2.35,.312,.106,.036],[2.542,.141,.502,-.122],
        [2.706,-.121,.446,-.074],[2.8,-.104,.384,-.074]
      ]);
      foot.set(D*fx,fy,fz);
      const prone=recover(t,.235,land)*(1-recover(t,1.02,1.37));
      l.shoe.rotation.set(-.46*sin(pi*flight),D*(-.89*prone+.672*look)-s*.063,-D*prone*1.18,'YXZ');
      foot.y=Math.max(fy,.106*cos(1.18*prone)+.065*sin(1.18*prone)+.19*sin(.46*sin(pi*flight)));
      const [hx,hy,hz]=pose(t,outer?[
        [0,.303,1.15,-.368],[.185,.784,1.445,-.229],[.332,drift+.552,.753,.052],
        [land-.044,drift+.583,.065,back+.131],[land+.12,drift+.524,.054,back+.086],
        [1.129,drift+.524,.054,back+.086],[1.354,1.145,.061,.604],
        [1.495,.764,.302,.509],[1.799,.168,.38,.467]
      ]:[
        [0,-.303,1.15,-.368],[.18,-.103,1.538,-.191],[.35,drift-.092,1.165,.089],
        [land+.054,drift+.28,.236,back+.144],[land+.24,drift+.326,.076,back+.068],
        [1.155,drift+.326,.076,back+.068],[1.381,.602,.115,.471],
        [1.565,.312,.334,.67],[1.76,.113,.367,.808]
      ]);
      hand.set(D*hx,hy,hz);
      hand.lerp(handhold.copy(l.grip).sub(A).applyQuaternion(launchFork).add(A),start);
      handhold.set(outer?.165*D:.135*D,outer?.575:.739,outer?.334:.527)
        .applyQuaternion(lean.quaternion).add(lean.position);
      hand.lerp(handhold,recover(t,1.464,1.723));
      const reach=outer?recover(t,2.05,2.386):recover(t,2.316,2.724);
      handhold.copy(l.grip).sub(A).applyQuaternion(active.fork.quaternion).add(A)
        .applyQuaternion(lean.quaternion).add(lean.position);
      hand.lerp(handhold,reach);
      hand.y+=.135*sin(pi*reach);
      if(outer)hand.x+=D*.117*sin(pi*reach);
      l.hand.quaternion.identity().slerp(active.fork.quaternion,reach);
      const flex=recover(t,.063,.331)*(1-mounted);
      brace(l.thigh,l.shin,hip,foot,.376,s*.22+D*(.92*prone-.628*look),
        flex*(outer?.103:.39),-1+.47*prone,.086);
      brace(l.sleeve,l.fore,shoulder,hand,.288,.32*s+D*.49*flex+s*.46*look,-1+1.29*flex-.81*look,.488,.059);
    }
  }
  let spool=0,airSpeed=0,vertical=0;
  function flyPose(dt,time,speed,altitude,climb){
    const p=person.torso,air=recover(altitude,0,.78),wave=sin(2.37*time);
    spool+=(1-spool)*(1-Math.exp(-10*dt));
    airSpeed+=(clamp(speed*3.6/70,-1,1)-airSpeed)*(1-Math.exp(-5*dt));
    vertical+=(clamp(climb/8,-1,1)-vertical)*(1-Math.exp(-7*dt));
    const v=air*airSpeed,m=Math.abs(v),rise=air*vertical;
    const roll=-air*steer*(.15+.22*m)+.022*air*sin(2*time);
    p.position.set(.032*air*sin(1.75*time),.852+air*(.021*wave+.043*m),.014+.207*v);
    p.rotation.set(-.017-.068*air-.587*v+.097*rise+.02*wave*air,-.154*steer*air,roll);
    person.face.rotation.set(-.81*p.rotation.x+.036*air+.09*rise+.023*wave,
      -.21*steer+.068*sin(1.56*time),-.41*roll);
    rotor.mount.rotation.x=-.078*v-.035*wave;
    rotor.mount.rotation.z=.21*roll;
    // Keep the apparent angular step below a half-blade interval at low FPS.
    rotor.hub.rotation.y=(rotor.hub.rotation.y+Math.min(1.22,dt*spool*(21+3*m+3*rise)))%(2*pi);
    rotor.haze.opacity=spool;
    for(const l of limbs){
      const s=l.s,flutter=sin(time*(2.5+.32*s)+s)*air;
      const hip=l.hip.set(s*.088,0,0).applyQuaternion(p.quaternion).add(p.position);
      const shoulder=l.shoulder.set(s*.203,.394,0).applyQuaternion(p.quaternion).add(p.position);
      const tuck=Math.max(0,.05*air+.036*flutter+.053*rise+.032*s*air);
      const back=.103*air+.427*v+.039*flutter+.048*s*air;
      const hang=Math.sqrt(Math.max(.06,(.746-tuck)**2-back*back));
      l.shoe.position.set(hip.x+s*(.019+.074*air)+.07*roll,hip.y-hang,hip.z+back-.014*(1-air));
      l.shoe.rotation.set(-.22*air-.52*m-.069*flutter,-s*(.101+.07*air),.19*roll);
      // Let the arms bank with the torso while the feet trail under gravity.
      const sweep=-.085+air*(.207+.04*flutter)+.159*v;
      const drop=.552-.31*air-.18*m+.034*flutter+.072*rise;
      const span=s*Math.sqrt(Math.max(.005,.562**2-sweep*sweep-drop*drop));
      l.hand.position.set(shoulder.x+span*cos(roll)+drop*sin(roll),
        shoulder.y+span*sin(roll)-drop*cos(roll),shoulder.z+sweep);
      l.hand.rotation.set(0,s*air*1.24,roll+s*air*1.13);
      ik(l.thigh,l.shin,hip,l.shoe.position,.376,s*.10,0,-1);
      ik(l.sleeve,l.fore,shoulder,l.hand.position,.288,.32*s,-1,1);
    }
  }
  function update({mode=0,speed=0,wheelie=0,turn=0,time=0,dt=0,braking=false,crash=-1,fallSide=1,impact=.5,
      flying=false,altitude=0,climb=0}={}){
    const active=flying?null:bikes[mode],m=Math.abs(speed),w=active?clamp(wheelie):0;
    const fallingNow=!!active&&crash>=0&&crash<2.8;
    if(fallingNow&&!falling)detach(active);
    if(!fallingNow&&falling)resetFall();
    const smooth=1-Math.exp(-12*Math.max(dt,0));
    steer+=(clamp(turn,-1,1)-steer)*smooth;
    walk+=((active||flying?0:clamp(m/.8))-walk)*smooth;
    if(!active&&!flying)cadence=(cadence+dt*clamp(speed*3.94,-12.8,12.8))%(pi*2);
    const step=active?0:walk, run=step*clamp((m-1.5)/2.1);
    const p=person.torso, bob=step*(.026+.017*run)*sin(2*cadence-pi/2);
    const breath=.004*sin(time*2.3);
    bikes[1].chassis.visible=active===bikes[1];bikes[2].chassis.visible=active===bikes[2];
    person.helmet.visible=!!active;person.locks.visible=!active;
    rotor.mount.visible=flying;
    if(flying){
      pitch.rotation.x=lean.rotation.z=0;
      flyPose(dt,time,speed,altitude,climb);
      return;
    }
    spool=airSpeed=vertical=0;
    if(fallingNow){tumble(active,crash,fallSide,impact,time);return}
    pitch.rotation.x=.752*w;
    lean.rotation.z=active?-steer*clamp(m/7)*(.212-.116*w):0;
    if(active){
      spin=(spin-dt*speed/R)%(2*pi);
      active.fork.quaternion.setFromAxisAngle(axis,-steer*(.359-.237*clamp(m/8))*(1-.72*w));
      active.front.rotation.x=active.rear.rotation.x=spin;
      active.light.material.color.setHex(braking?0xffd3a9:0xf32c39);
      p.position.set(.008*steer,.927+breath,.242);
      p.rotation.set(-.192-.205*w-.081*clamp(m/TOP_MPS),-.107*steer,-.04*steer);
    }else{
      p.position.set(.019*step*sin(cadence),.852-.04*step+bob+breath,.014);
      p.rotation.set(-.017-.064*step-.137*run,-.112*step*cos(cadence),-.056*steer-.031*step*sin(cadence));
    }
    person.face.rotation.set(-p.rotation.x*.86-.549*w+.026*sin(2.23*time),-.263*steer+.051*sin(1.58*time),.034*steer);
    for(const l of limbs){
      const s=l.s,cycle=cadence+(s<0?pi:0),swing=step*cos(cycle),lift=step*Math.max(0,-sin(cycle));
      const hip=l.hip.set(s*(active?.129:.088),0,0).add(p.position);
      const shoulder=l.shoulder.set(s*.203,.394,0).applyQuaternion(p.quaternion).add(p.position);
      if(active){
        l.shoe.position.set(s*.104,.384,-.074);
        l.shoe.rotation.set(0,-s*.063,0);
        l.hand.position.copy(l.grip).sub(A).applyQuaternion(active.fork.quaternion).add(A);
        l.hand.quaternion.copy(active.fork.quaternion);
      }else{
        const tip=lift*(.32+.49*run)*(.64+.36*cos(cycle));
        l.shoe.position.set(s*.107,.106+lift*(.098+.13*run),-(.262+.088*run)*swing);
        l.shoe.rotation.set(-tip,-s*.101,0);
        l.hand.position.set(s*(.265+.036*run),shoulder.y-.552+.065*swing*swing+.033*run*clamp(-swing)+.213*run,shoulder.z+(.242+.052*run)*swing-.085-.076*run);
        l.hand.rotation.set(0,0,0);
      }
      ik(l.thigh,l.shin,hip,l.shoe.position,.376,s*(active?.22:.038),0,-1);
      ik(l.sleeve,l.fore,shoulder,l.hand.position,.288,.32*s,-1,active?.488:1);
    }
  }
  update();
  return {root,update,bikes};
}
