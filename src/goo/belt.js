// A chamber wall is a taut belt wound around rigid discs. A disc with side +1
// sits inside the chamber and makes a lobe. Side -1 sits outside and presses in.
// Consecutive discs are joined by their common tangent, so the outline is only
// ever arcs and straight lines, however the discs are arranged. Discs that share
// a `body` share a belt, and there can be several separate bodies on a sheet. A
// body of one disc is a plain circle, with a `solo` line that has no length.
const TAU=Math.PI*2
export const GAP=.06

export function wind(discs){
  const n=discs.length,lines=[],arcs=[],next=[],prev=[]
  for(let i=0,first=0;i<n;i++){
    const last=i===n-1||discs[i+1].body!==discs[i].body
    next[i]=last?first:i+1;prev[next[i]]=i
    if(last)first=i+1
  }
  for(let i=0;i<n;i++){
    const a=discs[i],b=discs[next[i]]
    if(a===b){
      if(a.side<0)return null
      const x=a.x+a.r;lines.push({ax:x,ay:a.y,bx:x,by:a.y,a:i,b:i,solo:true});continue
    }
    const dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy)
    const k=(b.side*b.r-a.side*a.r)/length
    if(!(Math.abs(k)<1))return null
    const angle=Math.atan2(dy,dx)-Math.asin(k),tx=Math.cos(angle),ty=Math.sin(angle)
    lines.push({
      ax:a.x+a.side*a.r*ty,ay:a.y-a.side*a.r*tx,
      bx:b.x+b.side*b.r*ty,by:b.y-b.side*b.r*tx,a:i,b:next[i]
    })
  }
  for(let i=0;i<n;i++){
    const d=discs[i],enter=lines[prev[i]],leave=lines[i]
    if(leave.solo){arcs.push({x:d.x,y:d.y,r:d.r,side:1,from:0,sweep:TAU,disc:i});continue}
    const from=Math.atan2(enter.by-d.y,enter.bx-d.x),to=Math.atan2(leave.ay-d.y,leave.ax-d.x)
    const sweep=(((to-from)*d.side)%TAU+TAU)%TAU
    // A nearly complete turn means the belt has slipped off the disc.
    if(sweep>TAU*.86)return null
    arcs.push({x:d.x,y:d.y,r:d.r,side:d.side,from,sweep,disc:i})
  }
  return {lines,arcs,next,prev,bodies:discs.map(d=>d.body)}
}

// One closed run of points per body.
export function trace(belt,step=.11){
  const loops=[]
  for(let i=0;i<belt.arcs.length;i++){
    if(!i||belt.next[i-1]!==i)loops.push([])
    const points=loops[loops.length-1],a=belt.arcs[i],l=belt.lines[i]
    const turns=Math.max(1,Math.ceil(a.sweep*a.r/step))
    for(let j=0;j<turns;j++){
      const t=a.from+a.side*a.sweep*j/turns
      points.push(a.x+Math.cos(t)*a.r,a.y+Math.sin(t)*a.r)
    }
    if(l.solo)continue
    const dx=l.bx-l.ax,dy=l.by-l.ay,parts=Math.max(1,Math.ceil(Math.hypot(dx,dy)/step))
    for(let j=0;j<parts;j++)points.push(l.ax+dx*j/parts,l.ay+dy*j/parts)
  }
  return loops
}

export function area(points){
  let sum=0
  for(let i=0,j=points.length-2;i<points.length;j=i,i+=2)sum+=points[j]*points[i+1]-points[i]*points[j+1]
  return sum/2
}

function within(p,x,y){
  let odd=false
  for(let i=0,j=p.length-2;i<p.length;j=i,i+=2)if(p[i+1]>y!==p[j+1]>y&&x<(p[j]-p[i])*(y-p[i+1])/(p[j+1]-p[i+1])+p[i])odd=!odd
  return odd
}

// A body's discs may touch its belt but never cut through it, no part of a
// chamber may pinch shut, and bodies may not run into each other, though one can
// nest in another's hollow. A move that breaks a rule is refused, like a hard stop.
export function fits(discs){
  const belt=wind(discs)
  if(!belt)return null
  const loops=trace(belt);belt.area=0;belt.areas=[];belt.starts=discs.map((d,i)=>i).filter(i=>!i||discs[i-1].body!==discs[i].body)
  for(let a=0;a<loops.length;a++){
    const p=loops[a],n=p.length/2,size=area(p),body=discs[belt.starts[a]].body
    if(!(size>0))return null
    belt.area+=size;belt.areas.push(size)
    for(let i=0;i<n;i++){
      const x=p[i*2],y=p[i*2+1]
      for(const d of discs){
        if(d.body!==body)continue
        const dx=x-d.x,dy=y-d.y,r=d.r-.012
        if(dx*dx+dy*dy<r*r)return null
      }
      for(let j=i+6;j<n;j++){
        if(n-j+i<6)break
        const dx=p[j*2]-x,dy=p[j*2+1]-y
        if(dx*dx+dy*dy<GAP*GAP)return null
      }
      for(let b=a+1;b<loops.length;b++){
        const o=loops[b]
        if(!i&&(within(o,x,y)||within(p,o[0],o[1])))return null
        for(let j=0;j<o.length;j+=2){const dx=o[j]-x,dy=o[j+1]-y;if(dx*dx+dy*dy<GAP*GAP)return null}
      }
    }
  }
  return belt
}

export function beltPath(belt){
  let d=''
  belt.arcs.forEach((a,i)=>{
    const l=belt.lines[i]
    if(!i||belt.next[i-1]!==i)d+=`${i?'Z':''}M${a.x+Math.cos(a.from)*a.r} ${a.y+Math.sin(a.from)*a.r}`
    if(l.solo){d+=`A${a.r} ${a.r} 0 0 1 ${a.x-a.r} ${a.y}A${a.r} ${a.r} 0 0 1 ${l.ax} ${l.ay}`;return}
    d+=`A${a.r} ${a.r} 0 ${a.sweep>Math.PI?1:0} ${a.side>0?1:0} ${l.ax} ${l.ay}L${l.bx} ${l.by}`
  })
  return d+'Z'
}

// Signed distance to the wall, positive inside. Ask about one body, or about all.
export function depth(belt,x,y,body=null){
  let best=Infinity,signed=0
  for(let i=0;i<belt.lines.length;i++){
    if(body!==null&&belt.bodies[i]!==body)continue
    const l=belt.lines[i],a=belt.arcs[i]
    if(!l.solo){
      const dx=l.bx-l.ax,dy=l.by-l.ay,q=dx*dx+dy*dy
      const t=Math.max(0,Math.min(1,((x-l.ax)*dx+(y-l.ay)*dy)/q)),ex=x-l.ax-dx*t,ey=y-l.ay-dy*t,d=Math.hypot(ex,ey)
      if(d<best){best=d;signed=ey*dx-ex*dy<0?-d:d}
    }
    const mid=a.from+a.side*a.sweep/2,px=x-a.x,py=y-a.y,r=Math.hypot(px,py)
    if(!l.solo&&px*Math.cos(mid)+py*Math.sin(mid)<Math.cos(a.sweep/2)*r)continue
    if(Math.abs(r-a.r)<best){best=Math.abs(r-a.r);signed=(a.r-r)*a.side}
  }
  return signed
}

// How close one body comes to each of the others.
export function gaps(belt,body){
  const near=new Map(),loops=trace(belt),starts=belt.arcs.map((a,i)=>i).filter(i=>!i||belt.bodies[i-1]!==belt.bodies[i])
  loops.forEach((points,k)=>{
    const other=belt.bodies[starts[k]];if(other===body)return
    let least=Infinity
    for(let i=0;i<points.length;i+=2)least=Math.min(least,-depth(belt,points[i],points[i+1],body))
    near.set(other,least)
  })
  return near
}
