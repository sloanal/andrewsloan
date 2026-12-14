// Optical density near the ecliptic. A body briefly clears its own path and
// banks a little dust ahead of it. It never changes a texture coordinate.
export const GAS_SPAN=5.4
export class GasField {
  constructor(n=96){
    this.n=n;this.cell=GAS_SPAN/n
    this.density=new Float32Array(n*n)
    this.pixels=new Uint8Array(n*n)
    this.version=0
  }
  pressure(x,y,radius,vx,vy){
    const {n,cell,density}=this
    const speed=Math.hypot(vx,vy),ux=vx/(speed||1),uy=vy/(speed||1)
    const reach=radius*1.9+.095
    const xmin=Math.max(0,Math.floor((x-reach)/cell+n/2)),xmax=Math.min(n-1,Math.ceil((x+reach)/cell+n/2))
    const ymin=Math.max(0,Math.floor((y-reach)/cell+n/2)),ymax=Math.min(n-1,Math.ceil((y+reach)/cell+n/2))
    for(let j=ymin;j<=ymax;j++)for(let i=xmin;i<=xmax;i++){
      const dx=(i+.5-n/2)*cell-x,dy=(j+.5-n/2)*cell-y,d=Math.hypot(dx,dy)
      const sigma=radius*.65+.019
      const shoulder=Math.exp(-.5*((d-radius*1.25)/sigma)**2)
      const bow=.5+.5*(dx*ux+dy*uy)/(d+.001)
      const cavity=Math.exp(-.5*(d/(radius*.9+.014))**2)
      density[j*n+i]+=.19*shoulder*bow-.39*cavity
    }
  }
  update(system,primary){
    if(this.owner===system.bodies && system.time-this.time<1/216)return
    this.owner=system.bodies;this.time=system.time;this.density.fill(0)
    for(const b of system.bodies)if(b!==primary)
      this.pressure(b.x-primary.x,b.y-primary.y,b.r,b.vx-primary.vx,b.vy-primary.vy)
    const {n,cell,density,pixels}=this
    for(const hit of system.waves){
      const age=system.time-hit.time,r=age*2.55,width=.062+age*.12
      const strength=Math.min(1.8,hit.energy)*Math.exp(-age*2.6)*Math.min(1,age*28)
      const dx=hit.x-primary.x,dy=hit.y-primary.y
      const turn=.36*age/(.58+Math.hypot(dx,dy))**1.5
      const x=dx*Math.cos(turn)-dy*Math.sin(turn),y=dx*Math.sin(turn)+dy*Math.cos(turn)
      for(let j=0;j<n;j++)for(let i=0;i<n;i++){
        const d=Math.hypot((i+.5-n/2)*cell-x,(j+.5-n/2)*cell-y),phase=(d-r)/width
        if(Math.abs(phase)<3.5)density[j*n+i]+=strength*.7*Math.exp(-phase*phase*.65)*Math.cos(phase*1.9)
      }
    }
    for(let i=0;i<pixels.length;i++)pixels[i]=Math.round(128+127*Math.max(-1,Math.min(1,density[i])))
    this.version++
  }
}
