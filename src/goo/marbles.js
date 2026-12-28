import {Fluid,CELLS,MARGIN} from './fluid.js'

// Not a liquid at all: a few thousand glass balls that fall, shove and roll.
// Positions are solved directly, a few passes at a time, on a hash grid.
const LIMIT=2600,TURNS=5,STEPS=2,GRAVITY=11,PACKED=.835
export const STRIDE=12

export class Marbles extends Fluid{
  fill(inlets){
    // Bigger chambers get bigger marbles, so there are never too many to roll.
    this.scale=Math.max(1,Math.sqrt(this.area/CELLS/CELLS/27))
    this.count=0;this.inlets=inlets;this.world=this.area/CELLS/CELLS
    this.p=new Float32Array(LIMIT*2);this.was=new Float32Array(LIMIT*2);this.v=new Float32Array(LIMIT*2)
    this.r=new Float32Array(LIMIT);this.full=new Float32Array(LIMIT);this.turn=new Float32Array(LIMIT*4)
    this.look=new Float32Array(LIMIT*2);this.out=new Float32Array(LIMIT*STRIDE);this.next=new Int32Array(LIMIT)
    this.held=0
    if(!inlets){for(let n=0;n<LIMIT*3&&this.held<this.world*PACKED;n++)this.drop(true);for(let i=0;i<120;i++)this.advance(1/60);this.v.fill(0)}
    this.write()
  }
  get packing(){return 1}
  size(){
    const roll=Math.random()
    return this.scale*(roll<.5?.052+Math.random()*.028:roll<.88?.085+Math.random()*.04:.15+Math.random()*.085)
  }
  deep(x,y){
    const gx=Math.max(1,Math.min(this.gx-3,(x+MARGIN)*CELLS)),gy=Math.max(1,Math.min(this.gy-3,(y+MARGIN)*CELLS))
    return this.sample(this.wall,gx,gy)/CELLS
  }
  drop(anywhere){
    if(this.count>=LIMIT)return
    const r=this.size(),n=this.count,inlet=this.inlets?.[Math.random()*this.inlets.length|0]
    let x,y,tries=0
    do{
      if(anywhere){x=Math.random()*this.gx/CELLS-MARGIN;y=Math.random()*this.gy/CELLS-MARGIN}
      else{const a=Math.random()*6.283,d=Math.sqrt(Math.random())*inlet.r;x=inlet.x+Math.cos(a)*d;y=inlet.y+Math.sin(a)*d}
      if(++tries>12)return
    }while(this.deep(x,y)<r)
    this.count++;this.held+=Math.PI*r*r
    this.p[n*2]=x;this.p[n*2+1]=y;this.v[n*2]=(Math.random()-.5)*.6;this.v[n*2+1]=anywhere?0:1.5
    this.full[n]=r;this.r[n]=anywhere?r:r*.35
    const q=[0,0,0,0].map(()=>Math.random()-.5),l=Math.hypot(...q)||1;this.turn.set(q.map(v=>v/l),n*4)
    // Colour changes as they pour, so the pile settles in layers.
    this.poured=(this.poured||Math.random())+.0011*this.scale;this.look[n*2]=this.poured+Math.random()*.16;this.look[n*2+1]=Math.random()
  }
  lose(i){
    const n=--this.count;this.held-=Math.PI*this.full[i]**2
    this.p.copyWithin(i*2,n*2,n*2+2);this.v.copyWithin(i*2,n*2,n*2+2);this.turn.copyWithin(i*4,n*4,n*4+4)
    this.look.copyWithin(i*2,n*2,n*2+2);this.r[i]=this.r[n];this.full[i]=this.full[n]
  }
  advance(elapsed){
    if(!this.r)return
    this.world=this.area/CELLS/CELLS
    const want=this.world*PACKED
    for(let n=Math.ceil(elapsed*this.matter.growth);n>0&&this.held<want;n--)this.drop(false)
    for(let n=8;n>0&&this.held>want*1.03&&this.count;n--)this.lose(Math.random()*this.count|0)
    const dt=Math.min(elapsed,1/30)/STEPS
    for(let s=0;s<STEPS;s++)this.settle(dt)
    this.write()
  }
  settle(dt){
    const {p,was,v,r,full,turn,next,count}=this
    let widest=.05
    for(let i=0;i<count;i++){
      if(r[i]<full[i])r[i]=Math.min(full[i],r[i]+full[i]*dt*5)
      widest=Math.max(widest,r[i])
      v[i*2+1]+=GRAVITY*dt
      was[i*2]=p[i*2];was[i*2+1]=p[i*2+1]
      p[i*2]+=v[i*2]*dt;p[i*2+1]+=v[i*2+1]*dt
    }
    const cell=widest*2,wide=Math.ceil(this.gx/CELLS/cell)+3,high=Math.ceil(this.gy/CELLS/cell)+3
    if(!this.first||this.first.length<wide*high)this.first=new Int32Array(wide*high)
    const {first}=this;first.fill(-1)
    const place=(a,most)=>Math.max(1,Math.min(most-2,(a+MARGIN)/cell+1|0))
    for(let i=0;i<count;i++){const n=place(p[i*2+1],high)*wide+place(p[i*2],wide);next[i]=first[n];first[n]=i}
    for(let turnNo=0;turnNo<TURNS;turnNo++){
      for(let i=0;i<count;i++){
        const cx=place(was[i*2]+0,wide),cy=place(was[i*2+1],high)
        for(let gy=cy-1;gy<=cy+1;gy++)for(let gx=cx-1;gx<=cx+1;gx++)for(let j=first[gy*wide+gx];j>=0;j=next[j]){
          if(j<=i)continue
          const dx=p[j*2]-p[i*2],dy=p[j*2+1]-p[i*2+1],reach=r[i]+r[j],q=dx*dx+dy*dy
          if(q>=reach*reach||q<1e-12)continue
          const d=Math.sqrt(q),push=(reach-d)/d*.5,heavy=r[i]*r[i]/(r[i]*r[i]+r[j]*r[j])*2
          p[i*2]-=dx*push*(2-heavy);p[i*2+1]-=dy*push*(2-heavy);p[j*2]+=dx*push*heavy;p[j*2+1]+=dy*push*heavy
        }
      }
      for(let i=0;i<count;i++){
        const x=p[i*2],y=p[i*2+1],d=this.deep(x,y);if(d>=r[i])continue
        const e=.05;let nx=this.deep(x+e,y)-this.deep(x-e,y),ny=this.deep(x,y+e)-this.deep(x,y-e);const l=Math.hypot(nx,ny)||1
        const push=Math.min(r[i]-d,.12);p[i*2]+=nx/l*push;p[i*2+1]+=ny/l*push
      }
    }
    const keep=Math.exp(-1.6*dt),most=7
    for(let i=0;i<count;i++){
      let vx=(p[i*2]-was[i*2])/dt*keep,vy=(p[i*2+1]-was[i*2+1])/dt*keep;const speed=Math.hypot(vx,vy)
      if(speed>most){vx*=most/speed;vy*=most/speed}
      // Glass at rest stays at rest.
      if(speed<.05){vx*=.5;vy*=.5}
      v[i*2]=vx;v[i*2+1]=vy
      const angle=Math.min(.6,speed*dt/r[i]);if(angle<.002)continue
      const s=Math.sin(angle/2)/(speed||1),ax=vy*s,ay=-vx*s,w=Math.cos(angle/2),o=i*4,[X,Y,Z,W]=[turn[o],turn[o+1],turn[o+2],turn[o+3]]
      turn[o]=w*X+ax*W+ay*Z;turn[o+1]=w*Y+ay*W-ax*Z;turn[o+2]=w*Z+ax*Y-ay*X;turn[o+3]=w*W-ax*X-ay*Y
    }
  }
  write(){
    const {out,p,r,turn,look,count,v}=this
    for(let i=0;i<count;i++){
      const o=i*STRIDE;out[o]=p[i*2];out[o+1]=p[i*2+1];out[o+2]=r[i];out[o+3]=look[i*2]
      const l=Math.hypot(turn[i*4],turn[i*4+1],turn[i*4+2],turn[i*4+3])||1
      for(let k=0;k<4;k++)out[o+4+k]=turn[i*4+k]/l
      out[o+8]=look[i*2+1];out[o+9]=Math.min(1,Math.hypot(v[i*2],v[i*2+1])/4)
    }
  }
}
