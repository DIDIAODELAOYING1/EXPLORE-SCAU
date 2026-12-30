function makeMap(d,s,visits,jump,show){
 const cvs=$('plan'),mini=$('mini'),mc=mini.getContext('2d'),ctx=cvs.getContext('2d');
 let selected,goal,cx=0,cy=0,scale=1,W,H,minScale,drag,options=[];
 const distance=a=>Math.hypot(s.x-a.sx,s.y-a.sy);
 function polygon(c,pts,fill){
  c.beginPath();for(let i=0;i<pts.length;i++){let p=pts[i];if(i)c.lineTo(p[0],p[1]);else c.moveTo(p[0],p[1])}
  if(fill){c.closePath();c.fillStyle=fill;c.fill()}else c.stroke()
 }
 const buildings=d.footprints.map(e=>e[1][0]);
 const roads=d.roads.concat([[[-123.78,-695],[-123.78,-640]],[[320,-589.81],[565,-582.99]]]);
 const map=document.createElement('canvas');map.width=3500;map.height=2200;
 const art=map.getContext('2d');art.setTransform(1,0,0,-1,1750,1100);
 art.fillStyle='#dae3d5';art.fillRect(-1750,-1100,3500,2200);
 for(let p of d.outline)polygon(art,p,'#b1dc9e');
 for(let t of d.planting){art.fillStyle=t[5]===1?'#e5abac':'#92cf90';art.beginPath();art.arc(t[0],t[1],t[4]*1.25,0,TAU);art.fill()}
 for(let p of d.water)polygon(art,p,'#55c6e1');
 art.lineCap=art.lineJoin='round';
 for(let a of [[10,'#c0c7b5'],[8,'#fffdf1']]){
  art.strokeStyle=a[1];art.lineWidth=a[0];for(let road of roads)polygon(art,road)
 }
 for(let p of d.walkBridges)polygon(art,p,'#f6deab');
 for(let b of buildings){art.strokeStyle='#97b1ae';art.lineWidth=2;polygon(art,b,'#fff1d5');art.stroke()}
 art.strokeStyle='#92766c';art.lineWidth=3;
 for(let p of d.fences?.walls||[])polygon(art,p);
 function draw(c,w,h,dx,dy,k){
  c.save();c.fillStyle='#dce7d7';c.fillRect(0,0,w,h);
  c.translate(w/2,h/2);c.scale(k,-k);c.translate(-dx,-dy);
  c.save();c.scale(1,-1);c.drawImage(map,-1750,-1100);c.restore();
  if(k>1.6){
   c.lineCap=c.lineJoin='round';c.strokeStyle='#fffdf2';c.lineWidth=7.15;
   for(let p of roads)if(p.some(e=>Math.abs(e[0]-dx)<w/k*.6+65&&Math.abs(e[1]-dy)<h/k*.6+65))polygon(c,p);
   for(let p of d.walkBridges)polygon(c,p,'#f6deab');
   for(let b of buildings)if(Math.abs(b[0][0]-dx)<w/k*.6+150&&Math.abs(b[0][1]-dy)<h/k*.6+150){
    c.lineWidth=1.4;c.strokeStyle='#a3b0a5';polygon(c,b,'#ffedcf');c.stroke();
   }
  }
  c.restore()
 }
 function player(c,x,y,yaw,k){
  c.save();c.translate(x,y);c.rotate(yaw);c.scale(k,k);
  c.beginPath();c.moveTo(0,-14);c.lineTo(9.6,10);c.lineTo(0,6);c.lineTo(-9.6,10);c.closePath();c.fillStyle='#1671ee';c.strokeStyle='white';c.lineJoin='round';c.lineWidth=3.4;c.shadowBlur=6;c.shadowColor='#06384699';c.stroke();c.fill();c.restore()
 }
 function dot(c,x,y,col,r){
  c.beginPath();c.arc(x,y,r,0,TAU);c.fillStyle=col;c.fill();c.strokeStyle='white';c.lineWidth=r*.32;c.stroke()
 }
 function guide(c,x,y,u,v){
  c.save();c.strokeStyle='#f79328';c.lineWidth=3.6;c.beginPath();c.setLineDash([7,6]);c.moveTo(x,y);c.lineTo(u,v);c.stroke();c.restore();
 }
 function update(){
  let k=1.46;draw(mc,328,328,s.x,s.y,k);
  for(let a of spots)if(distance(a)<92&&distance(a)>12)dot(mc,164+(a.sx-s.x)*k,164-(a.sy-s.y)*k,visits.has(a.key)?'#099a7d':'#ff9e22',9);
  if(goal){
   let dist=distance(goal),r=Math.min(140,dist*k),dx=(goal.sx-s.x)*r/(dist||1),dy=(s.y-goal.sy)*r/(dist||1);
   guide(mc,164,164,164+dx,164+dy);dot(mc,164+dx,164+dy,'#ff832d',12);
   $('target').querySelector('b').textContent=goal.name;
   $('target').querySelector('span').textContent=Math.round(dist)+' m';
   if(dist<12)goal=null
  }
  $('target').hidden=!goal;
  player(mc,164,164,s.yaw,2.54);
  $('found').textContent=visits.size;
 }
 function paint(){
  if($('atlas').hidden)return;
  ctx.setTransform(cvs.width/W,0,0,cvs.height/H,0,0);
  draw(ctx,W,H,cx,cy,scale);
  const X=x=>(x-cx)*scale+W/2,Y=y=>(cy-y)*scale+H/2;
  if(goal)guide(ctx,X(s.x),Y(s.y),X(goal.sx),Y(goal.sy));
  ctx.textAlign='center';ctx.lineJoin='round';
  let used=[];
  if(selected)used.push([X(selected.sx),Y(selected.sy)-20,ctx.measureText(selected.name).width*.6+12]);
  for(let a of spots){
   let x=X(a.sx),y=Y(a.sy);
   if(x<-6||y<-6||x>W+6||y>H+6)continue;
   dot(ctx,x,y,visits.has(a.key)?'#139582':'#335572',scale>.41?6:4);
   if(scale>.74||scale>.27&&['southgate','clock','614119172','614119184','ningyin','xihu','205489317','qilin','qilinfield','chebei','zijing','arboretum'].includes(a.key)){
    ctx.font='bold 12px Microsoft YaHei,sans-serif';
    let w=ctx.measureText(a.name).width*.5+5;
    if(a===selected||x-w<0||x+w>W||used.some(p=>Math.abs(x-p[0])<w+p[2]&&Math.abs(y-12-p[1])<20))continue;
    used.push([x,y-12,w]);
    ctx.strokeStyle='#fff';ctx.lineWidth=3;ctx.strokeText(a.name,x,y-12);ctx.fillStyle='#214353';ctx.fillText(a.name,x,y-12);
   }
  }
  player(ctx,X(s.x),Y(s.y),s.yaw,1);
  if(selected){
   let x=X(selected.sx),y=Y(selected.sy);
   ctx.lineWidth=3;ctx.strokeStyle='#f07831';ctx.beginPath();ctx.arc(x,y,13,0,TAU);ctx.stroke();
   ctx.font='bold 13px Microsoft YaHei,sans-serif';ctx.lineWidth=4;ctx.strokeStyle='#fff';ctx.strokeText(selected.name,x,y-20);ctx.fillStyle='#85441a';ctx.fillText(selected.name,x,y-20)
  }
 }
 function resize(reset=false){
  if($('atlas').hidden)return;
  W=cvs.clientWidth;H=cvs.clientHeight;
  cvs.width=Math.round(W*1.75);cvs.height=Math.round(H*1.75);
  minScale=Math.min(W/3370,H/2020);scale=reset?minScale:clamp(scale,minScale,4);paint()
 }
 function select(a,move=false){
  selected=a;
  if(move){cx=a.sx;cy=a.sy;scale=Math.max(scale,.81)}
  for(let [o,b] of options)b.classList.toggle('active',o===a);
  $('selected').textContent=a.name;$('walkdist').textContent='直线距离 '+Math.round(distance(a))+' m';
  $('seek').textContent=goal===a?'取消目标':'设为目标';paint()
 }
 function list(){
  let q=$('search').value.trim().toLowerCase(),all=spots.filter(a=>a.name.toLowerCase().includes(q)||a.kind.includes(q)).sort((a,b)=>Number(b.name===q)-Number(a.name===q)||distance(a)-distance(b));
  $('listing').replaceChildren();options=[];
  for(let a of all){
   let b=document.createElement('button');b.innerHTML='<svg><use href="#i-'+(visits.has(a.key)?'star':'pin')+'"/></svg><span></span><small>'+Math.round(distance(a))+' m</small>';
   b.querySelector('span').textContent=a.name;
   if(visits.has(a.key))b.classList.add('visited');
   b.onclick=()=>select(a,true);$('listing').appendChild(b);options.push([a,b]);
  }
  $('seek').disabled=$('teleport').disabled=!all.length;if(!all.length)$('listing').textContent='没有匹配的地标';else if(q)select(all[0],true);
 }
 function open(){
   show('atlas');$('search').value='';$('total').textContent='已打卡 '+visits.size+' / '+spots.length;
   cx=0;cy=-35;resize(true);list();select(goal||options[0][0]);$('listing').scrollTop=0
 }
 function zoom(f,x=W/2,y=H/2){
  const k=clamp(scale*f,minScale,4);cx+=(x-W/2)*(1/scale-1/k);cy-=(y-H/2)*(1/scale-1/k);scale=k;
  if(scale===minScale){cx=0;cy=-35}paint()
 }
 $('search').oninput=list;
 $('radar').onclick=$('place').onclick=$('target').onclick=open;
 $('plus').onclick=()=>zoom(1.7);$('minus').onclick=()=>zoom(1/1.7);
 $('here').onclick=()=>{cx=s.x;cy=s.y;scale=1.3;paint()};
 $('seek').onclick=()=>{goal=goal===selected?null:selected;show('');update()};
 $('teleport').onclick=()=>{goal=null;show('');jump(selected)};
 cvs.onpointerdown=e=>{cvs.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,cx,cy]};
 cvs.onpointermove=e=>{if(drag){cx=clamp(drag[2]-(e.clientX-drag[0])/scale,-1600,1600);cy=clamp(drag[3]+(e.clientY-drag[1])/scale,-910,920);paint()}};
 cvs.onpointerup=e=>{
  if(drag&&Math.hypot(e.clientX-drag[0],e.clientY-drag[1])<8){
   const x=cx+(e.offsetX-W/2)/scale,y=cy-(e.offsetY-H/2)/scale;
   let nearest=spots.slice().sort((a,b)=>Math.hypot(x-a.sx,y-a.sy)-Math.hypot(x-b.sx,y-b.sy))[0];
   select(nearest);let item=options.find(t=>t[0]===nearest);if(item)item[1].scrollIntoView({block:'nearest'})
  }drag=null
 };
 cvs.onpointercancel=()=>drag=null;
 cvs.onwheel=e=>{e.preventDefault();zoom(e.deltaY>0?.80:1.25,e.offsetX,e.offsetY)};
 window.addEventListener('resize',()=>resize());
 return {open,update}
}
