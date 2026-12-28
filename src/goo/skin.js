import {Fluid,CELLS,MARGIN} from './fluid.js'

// Skin stretched over the chamber and stitched to its walls. It has no weight and
// no swing: when a wall moves, the skin beside it goes along, and everything
// between is shared out evenly. Where that gathers it, it folds.
const SOAK=7,TIGHT=1.86,DENSE=86,MOST_HAIR=1800
export const HAIR=8
const TAU=Math.PI*2

export class Skin extends Fluid{
  constructor(...all){
    super(...all);const n=this.gx*this.gy,f=()=>new Float32Array(n)
    this.vx=f();this.vy=f();this.ux=f();this.uy=f();this.tx=f();this.ty=f();this.flow=f();this.near=f();this.far=null
    // What the shading reads: how far the skin has moved, how it is squeezed, and
    // the lines it would fold along.
    this.shift=new Float32Array(n*4);this.squeeze=new Float32Array(n*4);this.lines=new Float32Array(n*4)
    this.moving=false;this.settling=0;this.redo=0;this.gather=0;this.sink=null;this.plan='';this.bends=new Float32Array(32*8);this.bendCount=0
  }
  get packing(){return 1}
  measure(belt,discs,melt=null){
    super.measure(belt,discs,melt);this.belt=belt;this.discs=discs;this.moving=true
  }
  fill(inlets){
    const n=this.gx*this.gy
    this.ux.fill(0);this.uy.fill(0);this.vx.fill(0);this.vy.fill(0);this.count=0;this.out=new Float32Array(0)
    this.fresh=false;this.sink=null;this.plan='';this.moving=false;this.gather=inlets?0:1;this.trace();this.fresh=false;this.solve(320)
    // It seeps in from the walls, sooner in some places than in others.
    this.reach=inlets?0:1e3;this.far=new Float32Array(n);this.age=0
    if(inlets){
      const {gx,gy,wall,far}=this,a=Math.random()*9,b=Math.random()*9;this.most=0
      for(let j=0,k=0;j<gy;j++)for(let i=0;i<gx;i++,k++){
        const x=i/CELLS,y=j/CELLS;far[k]=1.2+Math.sin(x*2.1+a+1.3*Math.sin(y*1.7+b))+.7*Math.sin(y*3.3-x*1.4+b)+.5*Math.sin(x*6.1+y*4.7+a)
        if(wall[k]>0)this.most=Math.max(this.most,wall[k]+far[k])
      }
    }
    this.hairs=new Float32Array(MOST_HAIR*4);this.hair=new Float32Array(MOST_HAIR*HAIR);this.hairCount=0
    const want=this.wanted();for(let tries=want*12;tries>0&&this.hairCount<want;tries--)this.sprout(1)
    this.write()
  }
  // Lines the skin would fold along, as the paths of a slow stream that enters at
  // every round end but one and leaves by the last. They crowd together exactly
  // where the chamber narrows and fan out where it opens.
  trace(){
    const {belt,discs}=this,n=belt.arcs.length,plan=belt.arcs.map((a,i)=>(a.side>0?'o':'x')+belt.next[i]).join()
    if(plan!==this.plan){this.plan=plan;this.fresh=true;if(!discs.includes(this.sink))this.sink=null}
    const {next}=belt,pieces=[];let i0=0
    while(i0<n){
      const loop=[i0];for(let i=next[i0];i!==i0;i=next[i])loop.push(i)
      i0+=loop.length;if(belt.lines[loop[0]].solo)continue
      const ends=loop.filter(i=>belt.arcs[i].side>0)
      let sink=ends.find(i=>discs[i]===this.sink)??ends.reduce((a,b)=>discs[b].r*belt.arcs[b].sweep>discs[a].r*belt.arcs[a].sweep?b:a)
      if(loop[0]===0)this.sink=discs[sink]
      let level=0,i=sink
      do{
        const a=belt.arcs[i],l=belt.lines[i],step=a.side<0?0:i===sink?-(ends.length-1):1
        // Half the last turn comes before the start, so both sides of it agree.
        const from=i===sink?(ends.length-1):level,to=from+step
        const m=a.from+a.side*a.sweep/2
        pieces.push({arc:true,x:a.x,y:a.y,r:a.r,cx:Math.cos(m),cy:Math.sin(m),k:Math.cos(a.sweep/2),from,to,a:a.from,side:a.side,sweep:a.sweep})
        level=i===sink?0:to
        const dx=l.bx-l.ax,dy=l.by-l.ay;pieces.push({x:l.ax,y:l.ay,dx,dy,q:dx*dx+dy*dy||1,from:level})
        i=next[i]
      }while(i!==sink)
    }
    const {gx,gy,wall,near}=this;near.fill(NaN)
    for(let j=0,k=0;j<gy;j++)for(let i=0;i<gx;i++,k++){
      if(wall[k]>.6||wall[k]<-2.2)continue
      const x=i/CELLS-MARGIN,y=j/CELLS-MARGIN;let best=.12,at=NaN
      for(const p of pieces){
        const px=x-p.x,py=y-p.y
        if(p.arc){
          const r=Math.hypot(px,py);if(px*p.cx+py*p.cy<p.k*r)continue
          const d=Math.abs(r-p.r);if(d<best){best=d;const t=((Math.atan2(py,px)-p.a)*p.side%TAU+TAU)%TAU/p.sweep;at=p.from+(p.to-p.from)*Math.min(1,t)}
        }else{const t=Math.max(0,Math.min(1,(px*p.dx+py*p.dy)/p.q)),d=Math.hypot(px-p.dx*t,py-p.dy*t);if(d<best){best=d;at=p.from}}
      }
      near[k]=at
    }
    // Bends that press in, with the skin bunched on the inside of the turn.
    let c=0;belt.arcs.forEach(a=>{
      if(a.side>0||c>=32)return
      const m=a.from+a.side*a.sweep/2,strong=Math.max(0,Math.min(1,(a.sweep-.5)/1.1));if(strong<=0)return
      this.bends.set([a.x,a.y,a.r,a.sweep/2,Math.cos(m),Math.sin(m),strong,c*7.3],c*8);c++
    });this.bendCount=c
  }
  // Share out what the boundary says over everything inside it.
  solve(turns){
    const {gx,gy,wall,near,flow}=this
    for(let turn=0;turn<turns;turn++)for(let odd=0;odd<2;odd++)for(let j=1;j<gy-1;j++)for(let k=j*gx+1+(j+odd&1),end=(j+1)*gx-1;k<end;k+=2){
      if(near[k]===near[k])flow[k]=near[k]
      else if(wall[k]>-2)flow[k]+=((flow[k-1]+flow[k+1]+flow[k-gx]+flow[k+gx])*.25-flow[k])*TIGHT
    }
  }
  advance(elapsed){
    const {gx,gy,wall,wx,wy,vx,vy,ux,uy,tx,ty}=this,n=gx*gy,dt=Math.min(elapsed,1/30)
    if(this.reach<1e3){
      // First only a stain along the edges. Then the shape fills.
      this.age+=dt;const go=Math.max(0,Math.min(1,(this.age-1)/.8));this.reach+=dt*(15*Math.exp(-this.age*2.5)+go*go*(12+this.reach*.6))
      if(this.reach>this.most+SOAK)this.reach=1e3
    }
    const moving=this.moving;this.moving=false
    if(moving){
      this.trace();this.settling=30
      for(let turn=0;turn<9;turn++)for(let odd=0;odd<2;odd++)for(let j=1;j<gy-1;j++)for(let k=j*gx+1+(j+odd&1),end=(j+1)*gx-1;k<end;k+=2){
        if(wall[k]<.8){vx[k]=wx[k];vy[k]=wy[k];continue}
        vx[k]+=((vx[k-1]+vx[k+1]+vx[k-gx]+vx[k+gx])*.25-vx[k])*1.7
        vy[k]+=((vy[k-1]+vy[k+1]+vy[k-gx]+vy[k+gx])*.25-vy[k])*1.7
      }
      // Look back along the way it came to find which bit of skin is here now.
      for(let j=1;j<gy-1;j++)for(let k=j*gx+1,end=(j+1)*gx-1;k<end;k++){
        if(wall[k]<-5){tx[k]=ux[k];ty[k]=uy[k];continue}
        const i=k-j*gx,mx=vx[k]*dt,my=vy[k]*dt,x=Math.max(1,Math.min(gx-2.01,i-mx)),y=Math.max(1,Math.min(gy-2.01,j-my))
        tx[k]=this.sample(ux,x,y)-mx/CELLS;ty[k]=this.sample(uy,x,y)-my/CELLS
      }
      this.ux=tx;this.uy=ty;this.tx=ux;this.ty=uy
    }else if(this.settling)this.settling--
    // A different set of bends smooths out before it folds again.
    if(this.fresh){this.gather-=dt*5;if(this.gather<=0){this.gather=0;this.solve(36);if(++this.redo>5){this.fresh=false;this.redo=0}}}
    else{this.gather=Math.min(1,this.gather+dt*1.6);if(moving||this.settling)this.solve(5)}
    this.creep(dt);this.comb(dt,moving);this.write()
  }
  // Skin held stretched or crushed for a while gives a little, but only there.
  creep(dt){
    const {gx,gy,wall,ux,uy}=this
    for(let j=1;j<gy-1;j++)for(let k=j*gx+1,end=(j+1)*gx-1;k<end;k++){
      if(wall[k]<-6)continue
      const ax=(ux[k-1]+ux[k+1]+ux[k-gx]+ux[k+gx])*.25-ux[k],ay=(uy[k-1]+uy[k+1]+uy[k-gx]+uy[k+gx])*.25-uy[k]
      const strain=Math.abs(ux[k+1]-ux[k-1])+Math.abs(uy[k+1]-uy[k-1])+Math.abs(ux[k+gx]-ux[k-gx])+Math.abs(uy[k+gx]-uy[k-gx])
      const give=wall[k]<-1?.5:Math.min(.4,dt*(.5+Math.max(0,strain*CELLS*.5-1)*9)),let_=1-dt*.5*Math.max(0,Math.min(1,strain*CELLS*.5-1.2))
      ux[k]=(ux[k]+ax*give)*let_;uy[k]=(uy[k]+ay*give)*let_
    }
  }
  deep(x,y){return this.sample(this.wall,Math.max(1,Math.min(this.gx-3,(x+MARGIN)*CELLS)),Math.max(1,Math.min(this.gy-3,(y+MARGIN)*CELLS)))/CELLS}
  wanted(){return Math.min(MOST_HAIR,this.area/CELLS/CELLS*DENSE|0)}
  // One hair: where its root is, which way it lies, how long, and its own number.
  sprout(age){
    const x=Math.random()*this.gx/CELLS-MARGIN,y=Math.random()*this.gy/CELLS-MARGIN,d=this.deep(x,y);if(d<.012)return
    // It lies in drifts, thick in some places and thin in others.
    const thick=.5+.5*Math.sin(x*1.9+1.4*Math.sin(y*1.3+2))*Math.cos(y*1.6+1.1*Math.sin(x*1.1));if(Math.random()>.05+1.1*thick**3)return
    const n=this.hairCount++,h=this.hair,o=n*HAIR
    let turn=.9+1.5*Math.sin(x*.55+y*.4+1)+1.1*Math.cos(y*.75-x*.35)+(Math.random()-.5)*1.3,long=.05+.08*Math.random()+.07*Math.random()**4
    // Now and then one at the edge stands out over it.
    if(d<.075&&Math.random()<.52){
      const e=.04,gx=this.deep(x+e,y)-this.deep(x-e,y),gy=this.deep(x,y+e)-this.deep(x,y-e);turn=Math.atan2(-gy,-gx)+(Math.random()-.5)*1.7;long=d+.05+.10*Math.random()
    }
    h[o]=x;h[o+1]=y;h[o+2]=turn;h[o+3]=long;h[o+4]=(Math.random()-.5)*1.5;h[o+5]=Math.random();h[o+6]=age;h[o+7]=.6+.8*Math.random()**2
  }
  comb(dt,moving){
    const h=this.hair,want=this.wanted();let n=this.hairCount
    for(let i=n-1;i>=0;i--){
      const o=i*HAIR;h[o+6]=Math.min(1,h[o+6]+dt*.9)
      if(!moving)continue
      const x=Math.max(1,Math.min(this.gx-3,(h[o]+MARGIN)*CELLS)),y=Math.max(1,Math.min(this.gy-3,(h[o+1]+MARGIN)*CELLS))
      h[o]+=this.sample(this.vx,x,y)*dt/CELLS;h[o+1]+=this.sample(this.vy,x,y)*dt/CELLS
      if(this.deep(h[o],h[o+1])<-.004){n--;h.copyWithin(o,n*HAIR,n*HAIR+HAIR)}
    }
    this.hairCount=n
    for(let tries=0;tries<60&&this.hairCount<want;tries++)this.sprout(0)
    if(n>want*1.08)this.hairCount-=Math.min(12,n-want)
  }
  write(){
    const {gx,gy,ux,uy,flow,wall,shift,squeeze,lines,far,reach,gather}=this,c=CELLS/2
    for(let j=1;j<gy-1;j++)for(let k=j*gx+1,end=(j+1)*gx-1,o=k*4;k<end;k++,o+=4){
      if(wall[k]<-4)continue
      shift[o]=ux[k];shift[o+1]=uy[k];shift[o+2]=reach>=1e3?1:Math.max(0,Math.min(1,(reach-Math.max(0,wall[k])-far[k])/SOAK))
      const a=(ux[k+1]-ux[k-1])*c,b=(ux[k+gx]-ux[k-gx])*c,d=(uy[k+1]-uy[k-1])*c,e=(uy[k+gx]-uy[k-gx])*c
      squeeze[o]=a+(a*a+d*d)/2;squeeze[o+1]=(b+d+a*b+d*e)/2;squeeze[o+2]=e+(b*b+e*e)/2;squeeze[o+3]=gather
      lines[o]=flow[k];lines[o+1]=(flow[k+1]-flow[k-1])*c;lines[o+2]=(flow[k+gx]-flow[k-gx])*c
    }
  }
}
