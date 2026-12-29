import {appearance} from './appearance.js'
// Distances are relative to the outer seed orbit. One time unit has G * primary mass = 1.
const STAR_MASS = 80
export const G = 1 / STAR_MASS
export const TRAIL_LIFE = 2.8
export const LIMIT = 48
export const FIXED_STEP = 1/480
const SOFT2 = .021 ** 2
const WARMUP = 1.28
const seeds = [
  { name: 'Vesper', mass: .095, a: .53, e: .11, phase: -.12, peri: .2 },
  { name: 'Cinder', mass: .82, a: .96, e: .12, phase: 1.48, peri: -.15 },
  { name: 'Ione', mass: .43, a: 1.81, e: .04, phase: 4.98, peri: .3 },
  { name: 'Viridian', mass: .69, a: 3.16, e: .055, phase: 4.25, peri: .04 },
]
export function radius(mass, kind=0) {
  return kind<0 ? (.47*2/3)*Math.cbrt(mass/STAR_MASS) : .051*Math.cbrt(mass/.62)
}
function coreRadius(b){return b.r*(b.kind<0?.66:.55)}
function body(id, name, mass, x, y, vx, vy, kind, family) {
  return { id, name, mass, x, y, previousX:x, previousY:y, vx, vy, kind, appearance:appearance(family), r: radius(mass,kind), history: [], ax: 0, ay: 0 }
}
export class System {
  reset(count = 5) {
    this.time = -WARMUP
    this.oldTrails = []
    this.stepCount = 0
    this.impacts = []
    this.waves = []
    this.next = count
    this.event = ''
    const star = body(0, 'Sol', STAR_MASS, 0, 0, 0, 0, -1, 0)
    this.bodies = [star]
    // Jacobi coordinates give each new orbit the enclosed mass and barycentric velocity.
    let mass = star.mass, cx = 0, cy = 0, cvx = 0, cvy = 0
    seeds.slice(0, count - 1).forEach(({name, mass: m, a, e: eccentricity, phase: initialPhase, peri}, i) => {
      const e = count > 2 ? eccentricity * .15 : eccentricity
      const phase=initialPhase-WARMUP*Math.sqrt(G*(mass+m)/(a*a*a))
      const p = a * (1 - e*e), r = p / (1 + e*Math.cos(phase))
      const v = Math.sqrt(G*(mass+m)/p), angle = phase+peri
      const x = cx+r*Math.cos(angle), y = cy+r*Math.sin(angle)
      const vx = cvx-v*(Math.sin(angle)+e*Math.sin(peri)), vy = cvy+v*(Math.cos(angle)+e*Math.cos(peri))
      this.bodies.push(body(i+1, name, m, x, y, vx, vy, i, i+1))
      cx = (cx*mass+x*m)/(mass+m); cy = (cy*mass+y*m)/(mass+m)
      cvx = (cvx*mass+vx*m)/(mass+m); cvy = (cvy*mass+vy*m)/(mass+m)
      mass += m
    })
    for (const b of this.bodies) { b.x -= cx; b.y -= cy; b.vx -= cvx; b.vy -= cvy }
    // Expose a short genuine integration history on the first frame.
    for(let i=0;i<640;i++)this.step(.002)
    this.time=0;this.stepCount=0
  }
  get primary() { return this.bodies.reduce((a,b) => a.mass>b.mass ? a : b) }
  // `carried` is how long a launched planet rides the sling, at the velocity it will
  // leave with, before gravity and contacts reach it.
  add(x,y,mass,velocity,look,carried=0) {
    if (this.bodies.length >= LIMIT) { this.event = 'Field at capacity'; return false }
    const [vx,vy]=velocity??this.startCircularOrbit(x,y,mass)
    this.bodies.push(body(this.next, 'Body '+String(this.next+1).padStart(2,'0'), mass,x,y,vx,vy,this.next%3))
    if(look)Object.assign(this.bodies.at(-1),{appearance:look,launched:this.time+carried})
    this.bodies.at(-1).carried=carried
    this.bodies.at(-1).history.push([x,y,this.time])
    this.next++
    this.event = 'Body introduced'
    return true
  }
  forecastState(){
    const bodies=this.bodies.map(({id,kind,x,y,vx,vy,r,mass,coolUntil,carried})=>
      ({id,kind,x,y,vx,vy,r,mass,coolUntil,carried,history:[]}))
    return {bodies,time:this.time,next:this.next}
  }
  startCircularOrbit(x,y,mass){
    const star=this.primary
    let host=star,best=Infinity
    // Inside the stable inner part of a planet's Hill sphere, inherit its
    // motion so a gently placed satellite can stay bound to that planet.
    for(const candidate of this.bodies){
      if(candidate===star||candidate.carried>0||candidate.mass<mass)continue
      const hill=Math.hypot(candidate.x-star.x,candidate.y-star.y)*Math.cbrt(candidate.mass/(3*star.mass))
      const d=Math.hypot(x-candidate.x,y-candidate.y),fraction=d/hill
      if(fraction<.48&&fraction<best){best=fraction;host=candidate}
    }
    const dx=x-host.x,dy=y-host.y,sq=dx*dx+dy*dy+SOFT2
    const omega=Math.sqrt(G*(host.mass+mass)/(sq*Math.sqrt(sq)))
    // Split the relative velocity about the pair's center of mass. Building
    // a circular system should not give the pair an unintended bulk kick.
    const vx=-dy*omega,vy=dx*omega,share=mass/(host.mass+mass)
    host.vx-=share*vx;host.vy-=share*vy
    return [host.vx+vx,host.vy+vy]
  }
  forces() {
    const bs = this.bodies
    for (const b of bs) { b.ax=0; b.ay=0 }
    for (let i=0;i<bs.length;i++) for (let j=i+1;j<bs.length;j++) {
      if(bs[i].carried>0||bs[j].carried>0)continue
      const a=bs[i], b=bs[j], dx=b.x-a.x, dy=b.y-a.y, sq=dx*dx+dy*dy+SOFT2
      const k=G/(sq*Math.sqrt(sq))
      a.ax+=k*b.mass*dx; a.ay+=k*b.mass*dy
      b.ax-=k*a.mass*dx; b.ay-=k*a.mass*dy
    }
  }
  resolveContacts() {
    const bs=this.bodies
    for (let i=bs.length-2;i>=0;i--) for (let j=bs.length-1;j>i;j--) {
      if(bs[i].carried>0||bs[j].carried>0)continue
      const a=bs[i], b=bs[j], dx=b.x-a.x, dy=b.y-a.y
      const contact=coreRadius(a)+coreRadius(b)
      const fromX=b.previousX-a.previousX,fromY=b.previousY-a.previousY
      if(Math.min(fromX,dx)>contact||Math.max(fromX,dx)<-contact||
        Math.min(fromY,dy)>contact||Math.max(fromY,dy)<-contact)continue
      const dist=Math.hypot(dx,dy)
      // Test the entire drift segment. Fast direct hits still register while
      // the visible atmospheres can brush past each other on a grazing flyby.
      let hitX=dx,hitY=dy
      if(dist>contact){
        const sx=dx-fromX,sy=dy-fromY,travel2=sx*sx+sy*sy
        if(travel2===0)continue
        const nearest=Math.max(0,Math.min(1,-(fromX*sx+fromY*sy)/travel2))
        if(Math.hypot(fromX+nearest*sx,fromY+nearest*sy)>contact)continue
        const dot=fromX*sx+fromY*sy
        const entry=Math.max(0,(-dot-Math.sqrt(Math.max(0,dot*dot-travel2*(fromX*fromX+fromY*fromY-contact*contact))))/travel2)
        hitX=fromX+entry*sx;hitY=fromY+entry*sy
      }
      const m=a.mass+b.mass, rv=Math.hypot(a.vx-b.vx,a.vy-b.vy)
      const big=a.mass>=b.mass?a:b, small=big===a?b:a
      const x=(a.x*a.mass+b.x*b.mass)/m, y=(a.y*a.mass+b.y*b.mass)/m
      const vx=(a.vx*a.mass+b.vx*b.mass)/m, vy=(a.vy*a.mass+b.vy*b.mass)/m
      const escape=Math.sqrt(2*G*m/Math.sqrt(contact*contact+SOFT2))
      const hitDistance=Math.hypot(hitX,hitY),side=small===b?1:-1
      const nx=hitDistance>.00001?side*hitX/hitDistance:1,ny=hitDistance>.00001?side*hitY/hitDistance:0
      const angle=Math.atan2(ny,nx), ratio=rv/escape
      const hotShard=this.time<(small.coolUntil??0) || this.time<(big.coolUntil??0)
      const count=ratio>.98 && small.mass>.27 && !hotShard
        ? Math.min(ratio>1.55?3:2,LIMIT-bs.length+1) : 0
      const fragment=count>=2
      const eject=fragment ? small.mass*Math.min(.38,.19+.07*ratio) : 0
      // Ejecta inherit the center-of-mass drift, starting at the incoming limb.
      const energy=Math.min(2.8,.55+ratio*.65)
      const tangent=nx*(small.vy-big.vy)-ny*(small.vx-big.vx)
      const impact={
        time:this.time, life:.30+.07*energy, x:big.x+nx*Math.min(hitDistance,big.r),
        y:big.y+ny*Math.min(hitDistance,big.r), vx,vy, angle,
        obliquity:tangent/Math.max(rv,.0001), radius:small.r, energy, fragment,
        seed:small.id*61+this.stepCount
      }
      this.waves.push({time:this.time,x:impact.x,y:impact.y,energy})
      if(this.waves.length>8)this.waves.shift()
      this.impacts.push(impact)
      if(this.impacts.length>12)this.impacts.shift()
      for(const incoming of [a,b])if(incoming.kind>=0&&incoming.history.length>1)this.oldTrails.push(incoming.history)
      Object.assign(big,{x,y,previousX:x,previousY:y,vx,vy,mass:m-eject,r:radius(m-eject,big.kind),history:[]})
      bs[i]=big; bs.splice(j,1)
      if (fragment) {
        // Spread bound fragments along a fan. A mostly tangential impulse lets
        // glancing debris enter orbit. The core carries the equal recoil.
        const sign=tangent>=0?1:-1
        const shardMass=eject/count,shardRadius=radius(shardMass)
        const separation=big.r+shardRadius+.018
        for(let k=0;k<count;k++){
          const offset=(k/(count-1)-.5)*1.8
          const ux=Math.cos(angle+offset),uy=Math.sin(angle+offset)
          const speed=Math.sqrt(G*big.mass/separation)*Math.min(1.28,.88+.12*ratio)
          const outward=.43+.12*Math.abs(offset),tangent=Math.sqrt(1-outward*outward)*sign
          const dvx=speed*(ux*outward-uy*tangent),dvy=speed*(uy*outward+ux*tangent)
          const shard=body(this.next++,'Fragment',shardMass,x+separation*ux,y+separation*uy,vx+dvx,vy+dvy,small.kind<0?1:small.kind)
          shard.coolUntil=this.time+.55;shard.born=this.time
          bs.push(shard)
          big.x-=separation*ux*shardMass/big.mass; big.y-=separation*uy*shardMass/big.mass
          big.vx-=dvx*shardMass/big.mass; big.vy-=dvy*shardMass/big.mass
        }
      }
      this.event=fragment?'Impact · fragments formed':'Impact · dust ejected'
    }
  }
  step(dt) {
    this.forces()
    for (const b of this.bodies) {
      b.previousX=b.x;b.previousY=b.y
      b.vx+=b.ax*dt/2; b.vy+=b.ay*dt/2; b.x+=b.vx*dt; b.y+=b.vy*dt
    }
    for(const b of this.bodies)if(b.carried>0)b.carried-=dt
    this.resolveContacts()
    this.forces()
    for (const b of this.bodies) {
      b.vx+=b.ax*dt/2; b.vy+=b.ay*dt/2
      if (b.kind>=0 && this.stepCount%8===0) {
        b.history.push([b.x,b.y,this.time+dt]); if(b.history.length>168)b.history.shift()
      }
    }
    this.stepCount++; this.time+=dt
    while(this.oldTrails.length && this.time-this.oldTrails[0].at(-1)[2]>TRAIL_LIFE)this.oldTrails.shift()
    while(this.waves.length && this.time-this.waves[0].time>1.45)this.waves.shift()
    while(this.impacts.length && this.time-this.impacts[0].time>this.impacts[0].life)this.impacts.shift()
  }
}
