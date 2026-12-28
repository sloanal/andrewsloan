import {RING} from './solids.js'

// Where two solids meet. They are apart if any face or any pair of edges can be
// slid between them; otherwise the thinnest overlap says how they touch.
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const NONE=[]
// The direction, first solid to second, that last kept two apart.
let split=null
const lowest=(list,n)=>{let low=Infinity;for(const p of list){const d=p[0]*n[0]+p[1]*n[1]+p[2]*n[2];if(d<low)low=d}return low}

function facing(a,b){
  let best=-Infinity,face=-1
  for(let i=0;i<a.normals.length;i++){
    const n=a.normals[i],gap=lowest(b.points,n)-dot(n,a.points[a.solid.loops[i][0]])
    if(gap>best){best=gap;face=i;if(gap>0)break}
  }
  if(best>0)split=a.normals[face]
  return {gap:best,face}
}

// Lay the other solid's nearest face over this one and keep what falls inside.
function overlay(a,face,b){
  const n=a.normals[face],loop=a.solid.loops[face].map(i=>a.points[i])
  let other=0,least=Infinity
  b.normals.forEach((m,i)=>{const d=dot(m,n);if(d<least){least=d;other=i}})
  let shape=b.solid.loops[other].map(i=>b.points[i])
  for(let i=0;i<loop.length&&shape.length;i++){
    const p=loop[i],q=loop[(i+1)%loop.length],ex=q[0]-p[0],ey=q[1]-p[1],ez=q[2]-p[2]
    const side=[ey*n[2]-ez*n[1],ez*n[0]-ex*n[2],ex*n[1]-ey*n[0]],h=dot(side,p),kept=[]
    for(let j=0;j<shape.length;j++){
      const s=shape[j],t=shape[(j+1)%shape.length],ds=dot(side,s)-h,dt=dot(side,t)-h
      if(ds<=0)kept.push(s)
      if(ds*dt<0){const k=ds/(ds-dt);kept.push([s[0]+(t[0]-s[0])*k,s[1]+(t[1]-s[1])*k,s[2]+(t[2]-s[2])*k])}
    }
    shape=kept
  }
  const h=dot(n,loop[0]),out=[]
  for(const p of shape){const deep=h-dot(n,p);if(deep>0)out.push({p,deep})}
  return out
}

// Four well-spread points hold a flat contact as well as twenty do.
export function thin(spots){
  if(spots.length<5)return spots
  const far=(a,b)=>(a[0]-b[0])**2+(a[1]-b[1])**2+(a[2]-b[2])**2,most=score=>{let best=spots[0],top=-Infinity;for(const s of spots){const v=score(s);if(v>top){top=v;best=s}}return best}
  const a=most(s=>s.deep),b=most(s=>far(s.p,a.p)),c=most(s=>Math.min(far(s.p,a.p),far(s.p,b.p))),d=most(s=>Math.min(far(s.p,a.p),far(s.p,b.p),far(s.p,c.p)))
  return [...new Set([a,b,c,d])]
}

function nearest(p,q,r,s){
  const d=[q[0]-p[0],q[1]-p[1],q[2]-p[2]],e=[s[0]-r[0],s[1]-r[1],s[2]-r[2]],w=[p[0]-r[0],p[1]-r[1],p[2]-r[2]]
  const a=dot(d,d),b=dot(d,e),c=dot(e,e),f=dot(d,w),g=dot(e,w),bottom=a*c-b*b,hold=v=>Math.max(0,Math.min(1,v))
  const t=bottom>1e-9?hold((b*g-c*f)/bottom):.5,u=hold((b*t+g)/c)
  return [0,1,2].map(i=>(p[i]+d[i]*t+r[i]+e[i]*u)/2)
}

function flats(a,b){
  const one=facing(a,b);if(one.gap>0)return NONE
  const two=facing(b,a);if(two.gap>0){split=split.map(v=>-v);return NONE}
  let best=-Infinity,axis=null,ia=0,ib=0
  const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z
  for(let i=0;i<a.ways.length;i++)for(let j=0;j<b.ways.length;j++){
    const u=a.ways[i],v=b.ways[j]
    let x=u[1]*v[2]-u[2]*v[1],y=u[2]*v[0]-u[0]*v[2],z=u[0]*v[1]-u[1]*v[0];const l=Math.hypot(x,y,z)
    if(l<.05)continue
    const s=(x*dx+y*dy+z*dz<0?-1:1)/l;x*=s;y*=s;z*=s
    let high=-Infinity;for(const p of a.points){const d=p[0]*x+p[1]*y+p[2]*z;if(d>high)high=d}
    const gap=lowest(b.points,[x,y,z])-high
    if(gap>0){split=[x,y,z];return NONE}
    if(gap>best){best=gap;axis=[x,y,z];ia=i;ib=j}
  }
  const face=Math.max(one.gap,two.gap)
  // Faces make steadier contact than edges, so edges have to be clearly better.
  if(axis&&best>face*.9+.002){
    const pick=(body,way,sign)=>{
      let top=-Infinity,edge=null
      for(const [p,q] of body.solid.edges){
        const s=body.points[p],t=body.points[q],d=[t[0]-s[0],t[1]-s[1],t[2]-s[2]]
        if(Math.abs(dot(d,way))<Math.hypot(...d)*.999)continue
        const reach=sign*(dot(s,axis)+dot(t,axis));if(reach>top){top=reach;edge=[s,t]}
      }
      return edge
    }
    const p=pick(a,a.ways[ia],1),q=pick(b,b.ways[ib],-1)
    if(p&&q)return [{n:axis,p:nearest(...p,...q),deep:-best}]
  }
  const first=one.gap>=two.gap-.001,n=first?a.normals[one.face]:b.normals[two.face].map(v=>-v)
  return thin(first?overlay(a,one.face,b):overlay(b,two.face,a)).map(s=>({n,...s}))
}

// The nearest point of a flat-sided solid to a ball, if the ball reaches it.
function press(c,radius,b){
  let most=-Infinity,face=0;const gaps=[]
  for(let i=0;i<b.normals.length;i++){
    const gap=dot(b.normals[i],c)-dot(b.normals[i],b.points[b.solid.loops[i][0]]);gaps.push(gap)
    if(gap>radius)return null
    if(gap>most){most=gap;face=i}
  }
  if(most<=1e-6)return {n:b.normals[face].map(v=>-v),deep:radius-most}
  let best=Infinity,spot=null
  for(let i=0;i<gaps.length;i++){
    if(gaps[i]<=0)continue
    const n=b.normals[i],loop=b.solid.loops[i],p=[c[0]-n[0]*gaps[i],c[1]-n[1]*gaps[i],c[2]-n[2]*gaps[i]];let near=null,least=Infinity
    for(let j=0;j<loop.length;j++){
      const s=b.points[loop[j]],t=b.points[loop[(j+1)%loop.length]],e=[t[0]-s[0],t[1]-s[1],t[2]-s[2]],w=[p[0]-s[0],p[1]-s[1],p[2]-s[2]]
      if((e[1]*n[2]-e[2]*n[1])*w[0]+(e[2]*n[0]-e[0]*n[2])*w[1]+(e[0]*n[1]-e[1]*n[0])*w[2]<=0)continue
      const k=Math.max(0,Math.min(1,dot(e,w)/dot(e,e))),q=[s[0]+e[0]*k,s[1]+e[1]*k,s[2]+e[2]*k],d=Math.hypot(q[0]-p[0],q[1]-p[1],q[2]-p[2])
      if(d<least){least=d;near=q}
    }
    const q=near||p,d=Math.hypot(q[0]-c[0],q[1]-c[1],q[2]-c[2]);if(d<best){best=d;spot=q}
  }
  if(!spot||best>=radius)return null
  return {n:[(spot[0]-c[0])/best,(spot[1]-c[1])/best,(spot[2]-c[2])/best],deep:radius-best}
}
// The same for a ball, and for a ring, whose nearest part is a ball on its circle.
function graze(c,radius,b){
  let x=b.x,y=b.y,z=b.z,other=b.r
  if(b.solid.form===4){
    const vx=c[0]-x,vy=c[1]-y,vz=c[2]-z,[ax,ay,az]=b.axis,h=vx*ax+vy*ay+vz*az,ux=vx-ax*h,uy=vy-ay*h,uz=vz-az*h,l=Math.hypot(ux,uy,uz)
    if(l<1e-4)return null
    const k=RING[0]*b.r/l;x+=ux*k;y+=uy*k;z+=uz*k;other=RING[1]*b.r
  }
  const dx=x-c[0],dy=y-c[1],dz=z-c[2],d=Math.hypot(dx,dy,dz)||1e-6,deep=radius+other-d
  return deep>0?{n:[dx/d,dy/d,dz/d],deep}:null
}

// Points of contact, each with a normal that runs from the first solid to the second.
// Balls and rings are taken as beads, so a thing can fall right through a ring.
export function touch(a,b){
  const flat=s=>s.solid.form!==1&&s.solid.form!==4
  if(flat(a)&&flat(b))return flats(a,b)
  if(flat(a)||b.solid.form===1&&a.solid.form===4)return touch(b,a).map(s=>({...s,n:s.n.map(v=>-v)}))
  const ball=a.solid.form===1,radius=ball?a.r:RING[1]*a.r,out=[]
  for(const c of ball?[[a.x,a.y,a.z]]:a.beads){
    if((c[0]-b.x)**2+(c[1]-b.y)**2+(c[2]-b.z)**2>(radius+b.r)**2)continue
    const found=flat(b)?press(c,radius,b):graze(c,radius,b)
    if(found){const k=radius-found.deep/2;out.push({...found,p:[c[0]+found.n[0]*k,c[1]+found.n[1]*k,c[2]+found.n[2]*k]})}
  }
  return thin(out)
}

// The same, but quicker for two that were looked at a moment ago. What kept them
// apart probably still does, and slow contacts can be used again for a few steps.
export function recall(a,b,slow,memo){
  if(memo.found&&slow&&memo.left-->0){
    const x=a.x-b.x-memo.x,y=a.y-b.y-memo.y,z=a.z-b.z-memo.z
    return memo.found.map(s=>({...s,deep:s.deep+s.n[0]*x+s.n[1]*y+s.n[2]*z})).filter(s=>s.deep>0)
  }
  memo.found=null
  if(memo.split){
    const n=memo.split;let high=-Infinity;for(const p of a.points){const d=dot(p,n);if(d>high)high=d}
    if(lowest(b.points,n)>high)return NONE
    memo.split=null
  }
  split=null
  const found=touch(a,b)
  if(found.length){memo.found=found;memo.left=3;memo.x=a.x-b.x;memo.y=a.y-b.y;memo.z=a.z-b.z}
  else if(a.points.length&&b.points.length)memo.split=split
  return found
}
