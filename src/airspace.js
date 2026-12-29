// Flight clearance uses the same triangles as the renderer. Cache a small
// top-down raster around the player, independent of visible Three.js meshes.
function makeAirspace(d,world){
 const size=80,scale=2,N=size*scale,cache=new Map();
 // A face belongs to the tile containing its centroid. Packed vertices may
 // protrude by up to 163.84 m from the tile centre (signed 16-bit at 5 mm).
 function raster(tileX,tileY){
  const ox=tileX*size,oy=tileY*size,grid=new Float32Array(N*N);
  grid.fill(-Infinity);
  // Horizontal extent of an edge after clipping it to one raster row.
  let l,h;
  function clip(ax,ay,bx,by,y){
   if(y>Math.max(ay,by)||y+1<Math.min(ay,by))return;
   const u=ay===by?0:clamp((y-ay)/(by-ay),0,1);
   const v=ay===by?1:clamp((y+1-ay)/(by-ay),0,1);
   const x0=ax+u*(bx-ax),x1=ax+v*(bx-ax);
   l=Math.min(l,x0,x1);h=Math.max(h,x0,x1);
  }
  for(const tile of d.tiles){
   const dx=tile.x-ox,dy=tile.y-oy;
   if(dx<-164||dx>size+164||dy<-164||dy>size+164)continue;
   const {q,c}=tile;
   for(let t=0,p=3;t<q.length;t+=9,p+=4){
    const mat=c[p];
    // Ground and road heights come from world.floor. Include the elevated
    // viaduct, water, walls, railings, lamp posts, roofs and the gate lintel.
    if(mat===1||mat===3||mat===6)continue;
    const ax=(dx+.005*q[t])*scale,bx=(dx+.005*q[t+3])*scale,cx=(dx+.005*q[t+6])*scale;
    const left=Math.min(ax,bx,cx),right=Math.max(ax,bx,cx);
    if(left>=N||right<0)continue;
    const ay=(dy+.005*q[t+1])*scale,by=(dy+.005*q[t+4])*scale,cy=(dy+.005*q[t+7])*scale;
    const low=Math.min(ay,by,cy),high=Math.max(ay,by,cy);
    if(low>=N||high<0)continue;
    const za=25+.002*q[t+2],zb=25+.002*q[t+5],zc=25+.002*q[t+8];
    const top=Math.max(za,zb,zc);
    const ux=bx-ax,uy=by-ay,vx=cx-ax,vy=cy-ay,det=ux*vy-uy*vx;
    let gx=det?((zb-za)*vy-(zc-za)*uy)/det:0,gy=det?(ux*(zc-za)-vx*(zb-za))/det:0;
    // Vertical faces have no single-valued height. Bound them from above
    // along their longest projected edge so a sloped curb stays low.
    if(Math.abs(det)<=.001||Math.abs(gx)+Math.abs(gy)>.8){
     const a=ux*ux+uy*uy,b=vx*vx+vy*vy,c=(bx-cx)**2+(by-cy)**2;
     const len=Math.max(a,b,c);
     if(len<1)gx=gy=0;
     else if(len===a){gx=ux*(zb-za)/len;gy=uy*(zb-za)/len}
     else if(len===b){gx=vx*(zc-za)/len;gy=vy*(zc-za)/len}
     else{gx=(bx-cx)*(zb-zc)/len;gy=(by-cy)*(zb-zc)/len}
    }
    const upper=Math.max(za-gx*ax-gy*ay,zb-gx*bx-gy*by,zc-gx*cx-gy*cy)+Math.max(0,gx)+Math.max(0,gy);
    // Clip each row against all three edges. This covers even vertical
    // triangles and thin fences without filling empty courtyards.
    const start=Math.max(0,Math.floor(low)),end=Math.min(N-1,Math.floor(high));
    for(let y=start;y<=end;y++){
     l=left;h=right;
     if(high-low>1&&right-left>1){
      l=N;h=-1;
      clip(ax,ay,bx,by,y);clip(ax,ay,cx,cy,y);clip(bx,by,cx,cy,y);
     }
     const last=Math.min(N-1,Math.floor(h));
     for(let x=Math.max(0,Math.floor(l));x<=last;x++){
      const i=y*N+x;
      if(grid[i]>=top)continue;
      const z=Math.min(top,upper+gx*x+gy*y);
      if(grid[i]<z)grid[i]=z;
     }
    }
   }
  }
  // Approximate the procedural canopy by a rounded crown, not a full-height box.
  for(const tree of d.planting){
   const u=(tree[0]-ox)*scale,v=(tree[1]-oy)*scale,r=tree[4]*scale+.7;
   if(u+r<0||v+r<0||u-r>=N||v-r>=N)continue;
   for(let y=Math.max(0,Math.floor(v-r));y<=Math.min(N-1,v+r);y++){
    for(let x=Math.max(0,Math.floor(u-r));x<=Math.min(N-1,u+r);x++){
     const q=((x+.5-u)**2+(y+.5-v)**2)/(r*r);
     if(q>1)continue;
     const z=tree[2]+tree[3]*(.73+.35*Math.sqrt(1-q));
     const i=y*N+x;
     if(grid[i]<z)grid[i]=z;
    }
   }
  }
  return grid;
 }
 function top(x,y,r=.5){
  let z=world.floor(x,y);
  const minX=Math.floor((x-r)*scale),maxX=Math.floor((x+r)*scale);
  const minY=Math.floor((y-r)*scale),maxY=Math.floor((y+r)*scale);
  for(let by=Math.floor(minY/N);by<=Math.floor(maxY/N);by++){
   for(let bx=Math.floor(minX/N);bx<=Math.floor(maxX/N);bx++){
    const key=bx*100+by;
    let grid=cache.get(key);
    if(!grid){
     grid=raster(bx,by);
     if(cache.size>=16)cache.delete(cache.keys().next().value);
     cache.set(key,grid);
    }
    const lo=Math.max(0,minX-bx*N),hi=Math.min(N-1,maxX-bx*N);
    for(let j=Math.max(0,minY-by*N);j<=Math.min(N-1,maxY-by*N);j++){
     for(let i=lo;i<=hi;i++)z=Math.max(z,grid[j*N+i]);
    }
   }
  }
  return z;
 }
 function landable(x,y){
  if(world.wall(x,y,.38)||!world.dry(x,y))return false;
  const floor=world.floor(x,y);
  return top(x,y,.5)<=floor+.4;
 }
 return {top,landable};
}
