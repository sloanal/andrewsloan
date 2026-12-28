// A viscous liquid solved with the moving-least-squares material point method.
// Everything inside is in grid cells and seconds. The liquid is kept slightly
// over-full, so it always presses outward and takes the shape of its chamber.
export const CELLS=12,MARGIN=1.15
const PACK=.5,STEP=1/240,SOUND=58
const OVERFULL=1.16,PER_CELL=.96/PACK/PACK
export const MOST=13500
// How near two blobs come, in circles' units, before their edges start to reach out.
export const SWELL=.3

export class Fluid{
  constructor(columns,rows,matter){
    this.matter=matter
    this.gx=Math.ceil((columns-1+MARGIN*2)*CELLS)+1;this.gy=Math.ceil((rows-1+MARGIN*2)*CELLS)+1
    const n=this.gx*this.gy
    this.mass=new Float32Array(n);this.mx=new Float32Array(n);this.my=new Float32Array(n)
    this.wall=new Float32Array(n);this.open=new Float32Array(n)
    this.nx=new Float32Array(n);this.ny=new Float32Array(n);this.wx=new Float32Array(n);this.wy=new Float32Array(n)
    this.who=new Uint8Array(n);this.blobs=[]
    this.fx=new Float32Array(n);this.fy=new Float32Array(n)
    this.count=0;this.time=0;this.debt=0
  }
  // Signed distance to the wall, its direction and its speed at each grid node.
  // An outline has no corners, so within a blob the nearest piece decides the
  // side. Neighbouring blobs swell toward each other a little before they touch.
  survey(belt,discs){
    const S=CELLS,groups=[]
    belt.lines.forEach((l,i)=>{
      if(!i||belt.bodies[i]!==belt.bodies[i-1])groups.push({lines:[],arcs:[]})
      const {lines,arcs}=groups[groups.length-1],a=belt.arcs[i],mid=a.from+a.side*a.sweep/2
      if(!l.solo){
        const dx=l.bx-l.ax,dy=l.by-l.ay,q=dx*dx+dy*dy,length=Math.sqrt(q)
        lines.push([l.ax,l.ay,dx,dy,q,-dy/length,dx/length,discs[l.a],discs[l.b]])
      }
      arcs.push([a.x,a.y,a.r,a.side,Math.cos(mid),Math.sin(mid),l.solo?-2:Math.cos(a.sweep/2),discs[a.disc]])
    })
    const wide=SWELL*S
    return (x,y,out)=>{
      let all=-1e6,nx=0,ny=0,wx=0,wy=0,top=-1e6,who=0
      for(let g=0;g<groups.length;g++){
        const {lines,arcs}=groups[g];let best=1e9,signed=0,bx=0,by=0,vx=0,vy=0
        for(let k=0;k<lines.length;k++){
          const l=lines[k],px=x-l[0],py=y-l[1]
          let t=(px*l[2]+py*l[3])/l[4];if(t<0)t=0;else if(t>1)t=1
          const ex=px-l[2]*t,ey=py-l[3]*t,q=ex*ex+ey*ey
          if(q<best){
            best=q;signed=ex*l[5]+ey*l[6]<0?-Math.sqrt(q):Math.sqrt(q);bx=l[5];by=l[6]
            // A growing disc carries its wall outward as well as along.
            const g=l[7].side*l[7].vr*(1-t)+l[8].side*l[8].vr*t
            vx=l[7].vx*(1-t)+l[8].vx*t-g*bx;vy=l[7].vy*(1-t)+l[8].vy*t-g*by
          }
        }
        for(let k=0;k<arcs.length;k++){
          const a=arcs[k],px=x-a[0],py=y-a[1],r=Math.sqrt(px*px+py*py)
          if(r<1e-6||px*a[4]+py*a[5]<a[6]*r)continue
          const d=r-a[2]
          if(d*d<best){best=d*d;signed=-d*a[3];bx=-px/r*a[3];by=-py/r*a[3];vx=a[7].vx+px/r*a[7].vr;vy=a[7].vy+py/r*a[7].vr}
        }
        signed*=S;if(signed>top){top=signed;who=g}
        const h=Math.max(0,1-Math.abs(all-signed)/wide),m=signed>all?1-h/2:h/2
        all=Math.max(all,signed)+h*h*wide/4
        nx+=(bx-nx)*m;ny+=(by-ny)*m;wx+=(vx*S-wx)*m;wy+=(vy*S-wy)*m
      }
      out[0]=all;out[1]=nx;out[2]=ny;out[3]=wx;out[4]=wy;out[5]=who
    }
  }
  measure(belt,discs,melt=null){
    const {gx,gy,wall,open,nx,ny,wx,wy,who}=this,S=CELLS,near=[0,0,0,0,0,0],old=[0,0,0,0,0,0]
    const now=this.survey(belt,discs),before=melt&&this.survey(melt.belt,melt.discs)
    const probe=(x,y)=>{
      now(x,y,near);if(!before)return
      // Partway between two outlines, the wall moves wherever they disagree.
      before(x,y,old);const k=melt.k,gone=Math.max(-45,Math.min(45,(near[0]-old[0])*melt.rate))
      for(let i=0;i<5;i++)near[i]=old[i]+(near[i]-old[i])*k
      const length=Math.hypot(near[1],near[2])||1;near[1]/=length;near[2]/=length
      near[3]-=near[1]*gone;near[4]-=near[2]*gone
    }
    const put=(n,d)=>{wall[n]=d;open[n]=d<-.5?0:d>.5?1:d+.5;nx[n]=near[1];ny[n]=near[2];wx[n]=near[3];wy[n]=near[4];who[n]=near[5]}
    // Only blocks close to the wall need every node measured.
    for(let v=0;v<gy;v+=4)for(let u=0;u<gx;u+=4){
      const mx=u+1.5,my=v+1.5,jm=Math.min(gy,v+4),im=Math.min(gx,u+4)
      probe(mx/S-MARGIN,my/S-MARGIN)
      const d=near[0],away=Math.abs(d)>4.5
      for(let j=v;j<jm;j++)for(let i=u;i<im;i++){
        if(away)put(j*gx+i,d+(i-mx)*near[1]+(j-my)*near[2])
        else{probe(i/S-MARGIN,j/S-MARGIN);put(j*gx+i,near[0])}
      }
    }
    this.area=belt.area*S*S
    this.blobs=belt.areas.map((area,i)=>{
      const from=belt.starts[i],to=belt.starts[i+1]??discs.length;let spring=null
      for(let k=from;k<to;k++)if(discs[k].side>0&&(!spring||discs[k].r>spring.r))spring=discs[k]
      return {area:area*S*S,spring}
    })
  }
  sample(field,x,y){
    const {gx}=this,i=x|0,j=y|0,u=x-i,v=y-j,n=j*gx+i
    return (field[n]*(1-u)+field[n+1]*u)*(1-v)+(field[n+gx]*(1-u)+field[n+gx+1]*u)*v
  }
  // Well up from the given spots, or start full for people who prefer things still.
  fill(inlets){
    const spots=[]
    for(let y=1.5;y<this.gy-2;y+=PACK)for(let x=1.5;x<this.gx-2;x+=PACK)
      if(this.sample(this.wall,x,y)>.2&&(!inlets||inlets.some(o=>Math.hypot(x/CELLS-MARGIN-o.x,y/CELLS-MARGIN-o.y)<o.r)))spots.push(x+(Math.random()-.5)*.3,y+(Math.random()-.5)*.3)
    const n=this.count=Math.min(MOST,spots.length/2)
    this.x=new Float32Array(MOST*2);this.x.set(spots.slice(0,n*2))
    this.v=new Float32Array(MOST*2);this.c=new Float32Array(MOST*4)
    this.dye=this.x.slice()
    this.density=new Float32Array(MOST).fill(1/PACK/PACK)
    this.warm=new Float32Array(MOST).fill(inlets?1:0)
    this.rest=this.normal/OVERFULL
    this.out=new Float32Array(MOST*5)
  }
  // Particles per cell when full. A huge chamber is packed a little thinner.
  get normal(){return Math.min(PER_CELL,MOST/this.area)}
  get packing(){return this.normal/PER_CELL}
  // Each blob keeps its own supply. A bigger one slowly gets more goo and a
  // smaller one loses some, by splitting particles where it is thin and dropping
  // them where it is crowded. When there is not enough to go round, all go a
  // little short. A brand new one wells up from its own circle.
  balance(elapsed){
    const {x,v,c,dye,density,rest,warm,blobs,who,gx}=this,members=blobs.map(()=>[])
    for(let p=0;p<this.count;p++)members[who[(x[p*2+1]+.5|0)*gx+(x[p*2]+.5|0)]]?.push(p)
    const gone=[],normal=Math.min(this.normal,MOST*.98/this.area)
    blobs.forEach((blob,b)=>{
      const own=members[b],want=blob.area*normal,have=own.length
      if(have<want*.985){
        let change=Math.ceil(Math.min(want-have,elapsed*this.matter.growth)),welling=have<Math.max(30,want*.12)
        for(let tries=change*4;change>0&&tries>0&&this.count<MOST;tries--){
          const p=welling?-1:own[Math.random()*have|0]
          if(p>=0&&density[p]>rest*1.12)continue
          const turn=Math.random()*6.283,far=welling?Math.sqrt(Math.random())*blob.spring.r*CELLS*.5:.3
          const px=(welling?(blob.spring.x+MARGIN)*CELLS:x[p*2])+Math.cos(turn)*far,py=(welling?(blob.spring.y+MARGIN)*CELLS:x[p*2+1])+Math.sin(turn)*far
          if(this.sample(this.wall,px,py)<.3)continue
          const n=this.count++
          x[n*2]=px;x[n*2+1]=py
          if(welling){dye[n*2]=px;dye[n*2+1]=py;v[n*2]=v[n*2+1]=0;density[n]=rest;warm[n]=1;c.fill(0,n*4,n*4+4)}
          else{
            dye[n*2]=dye[p*2]+px-x[p*2];dye[n*2+1]=dye[p*2+1]+py-x[p*2+1]
            v[n*2]=v[p*2];v[n*2+1]=v[p*2+1];density[n]=density[p];warm[n]=warm[p];c.copyWithin(n*4,p*4,p*4+4)
          }
          change--
        }
      }else if(have>want*1.05){
        for(let change=Math.ceil(Math.min(have-want,elapsed*3000)),tries=change*4;change>0&&tries>0;tries--){
          const p=own[Math.random()*have|0];if(density[p]<rest)continue
          gone.push(p);change--
        }
      }
    })
    // Fill the holes from the end, highest first, so no index goes stale.
    for(const p of [...new Set(gone)].sort((a,b)=>b-a)){
      const n=--this.count;if(p===n)continue
      x.copyWithin(p*2,n*2,n*2+2);v.copyWithin(p*2,n*2,n*2+2);dye.copyWithin(p*2,n*2,n*2+2)
      c.copyWithin(p*4,n*4,n*4+4);density[p]=density[n];warm[p]=warm[n]
    }
  }
  // Slow rolling currents keep the colour alive while the walls are at rest.
  stir(strength){
    const {gx,gy,fx,fy}=this,t=this.time,fall=this.matter.weight*Math.max(0,1-this.count/(this.area*this.normal)-.02)
    for(let j=0,n=0;j<gy;j++)for(let i=0;i<gx;i++,n++){
      const x=i*.085,y=j*.085
      fx[n]=strength*(Math.cos(y*1.7+t*.23+Math.sin(x*.9-t*.11)*1.4)+.6*Math.sin(y*3.1-t*.31+x))
      fy[n]=fall+strength*(Math.sin(x*1.5-t*.19+Math.cos(y*1.1+t*.13)*1.4)+.6*Math.cos(x*2.9+t*.27-y))
    }
  }
  advance(elapsed,strength){
    this.debt=Math.min(this.debt+elapsed,STEP*8)
    if(this.debt<STEP)return
    this.time+=elapsed
    // The currents turn slowly enough to update every other frame.
    if(this.beat=!this.beat)this.stir(strength)
    const target=this.normal/OVERFULL
    this.rest+=(target-this.rest)*(1-Math.exp(-elapsed/.9))
    while(this.debt>=STEP){this.step(STEP);this.debt-=STEP}
    this.confine();this.balance(elapsed);this.relax(elapsed)
  }
  step(dt){
    const {gx,mass,mx,my,wall,open,nx,ny,wx,wy,fx,fy,x,v,c,density,count,rest}=this
    mass.fill(0);mx.fill(0);my.fill(0)
    const stiff=4*dt*SOUND*SOUND,thick=4*dt*this.matter.viscosity,hold=-this.matter.tension
    for(let p=0;p<count;p++){
      const px=x[p*2],py=x[p*2+1],i=(px-.5)|0,j=(py-.5)|0,u=px-i,w=py-j
      const u0=.5*(1.5-u)*(1.5-u),u1=.75-(u-1)*(u-1),u2=.5*(u-.5)*(u-.5)
      const w0=.5*(1.5-w)*(1.5-w),w1=.75-(w-1)*(w-1),w2=.5*(w-.5)*(w-.5)
      let push=1-rest/density[p]
      // A little tension holds the liquid together where a wall pulls away.
      if(push<hold)push=hold;else if(push>.6)push=.6
      push*=stiff
      const k=p*4,c0=c[k],c1=c[k+1],c2=c[k+2],c3=c[k+3],shear=thick*(c1+c2)
      const a0=c0+push-2*thick*c0,a1=c1-shear,a2=c2-shear,a3=c3+push-2*thick*c3
      const vx=v[p*2]-a0*u-a1*w,vy=v[p*2+1]-a2*u-a3*w
      for(let b=0;b<3;b++){
        const wb=b===0?w0:b===1?w1:w2,n=(j+b)*gx+i,ex=vx+a1*b,ey=vy+a3*b
        const m0=u0*wb,m1=u1*wb,m2=u2*wb
        mass[n]+=m0;mx[n]+=m0*ex;my[n]+=m0*ey
        mass[n+1]+=m1;mx[n+1]+=m1*(ex+a0);my[n+1]+=m1*(ey+a2)
        mass[n+2]+=m2;mx[n+2]+=m2*(ex+2*a0);my[n+2]+=m2*(ey+2*a2)
      }
    }
    const drag=Math.exp(-this.matter.drag*dt),grip=Math.exp(-this.matter.grip*dt)
    for(let n=0;n<mass.length;n++){
      const m=mass[n];if(m<=0)continue
      let vx=(mx[n]/m+fx[n]*dt)*drag,vy=(my[n]/m+fy[n]*dt)*drag
      const d=wall[n]
      if(d<.6){
        let rx=vx-wx[n],ry=vy-wy[n];const a=nx[n],b=ny[n]
        const into=rx*a+ry*b,least=d<-.4?Math.min(30,-d*10):0
        if(into<least){rx+=(least-into)*a;ry+=(least-into)*b}
        const normal=rx*a+ry*b,tx=(rx-normal*a)*grip,ty=(ry-normal*b)*grip
        vx=wx[n]+normal*a+tx;vy=wy[n]+normal*b+ty
      }
      mx[n]=vx;my[n]=vy
    }
    const top=.45/dt
    for(let p=0;p<count;p++){
      const px=x[p*2],py=x[p*2+1],i=(px-.5)|0,j=(py-.5)|0,u=px-i,w=py-j
      const u0=.5*(1.5-u)*(1.5-u),u1=.75-(u-1)*(u-1),u2=.5*(u-.5)*(u-.5)
      const w0=.5*(1.5-w)*(1.5-w),w1=.75-(w-1)*(w-1),w2=.5*(w-.5)*(w-.5)
      let vx=0,vy=0,c0=0,c1=0,c2=0,c3=0,packed=0,room=0
      for(let b=0;b<3;b++){
        const wb=b===0?w0:b===1?w1:w2,n=(j+b)*gx+i,dy=b-w
        const m0=u0*wb,m1=u1*wb,m2=u2*wb
        const ax=m0*mx[n],bx=m1*mx[n+1],ex=m2*mx[n+2],ay=m0*my[n],by=m1*my[n+1],ey=m2*my[n+2]
        const sx=ax+bx+ex,sy=ay+by+ey
        vx+=sx;vy+=sy
        c0+=bx+2*ex-u*sx;c1+=sx*dy;c2+=by+2*ey-u*sy;c3+=sy*dy
        packed+=m0*mass[n]+m1*mass[n+1]+m2*mass[n+2]
        room+=m0*open[n]+m1*open[n+1]+m2*open[n+2]
      }
      const k=p*4;c[k]=4*c0;c[k+1]=4*c1;c[k+2]=4*c2;c[k+3]=4*c3
      if(vx>top)vx=top;else if(vx<-top)vx=-top
      if(vy>top)vy=top;else if(vy<-top)vy=-top
      v[p*2]=vx;v[p*2+1]=vy
      density[p]=Math.max(.5,packed/Math.max(room,.4))
      const xmax=this.gx-3,ymax=this.gy-3
      x[p*2]=Math.max(2,Math.min(xmax,px+vx*dt));x[p*2+1]=Math.max(2,Math.min(ymax,py+vy*dt))
    }
  }
  // Anything a moving wall has swept over is returned to the wall's surface.
  confine(){
    const {x,v,dye,density,wall,gx,count}=this
    for(let p=0;p<count;p++){
      const px=x[p*2],py=x[p*2+1],d=this.sample(wall,px,py)
      if(d>=.3)continue
      // Between two close walls there may be no way back, so anything lost there
      // rejoins the liquid where it is thinnest.
      if(d<-.5&&Math.random()<.12){
        let to=-1
        for(let tries=0;tries<8;tries++){const q=Math.random()*count|0;if((to<0||density[q]<density[to])&&this.sample(wall,x[q*2],x[q*2+1])>.6)to=q}
        if(to>=0){
          const ax=(Math.random()-.5)*.4,ay=(Math.random()-.5)*.4
          x[p*2]=x[to*2]+ax;x[p*2+1]=x[to*2+1]+ay;dye[p*2]=dye[to*2]+ax;dye[p*2+1]=dye[to*2+1]+ay
          v[p*2]=v[to*2];v[p*2+1]=v[to*2+1];this.c.copyWithin(p*4,to*4,to*4+4);continue
        }
      }
      const n=(py|0)*gx+(px|0)
      let ex=wall[n+1]-wall[n]+wall[n+gx+1]-wall[n+gx],ey=wall[n+gx]-wall[n]+wall[n+gx+1]-wall[n+1]
      const length=Math.hypot(ex,ey)||1,push=Math.min(1.2,.3-d)
      x[p*2]=px+ex/length*push;x[p*2+1]=py+ey/length*push
    }
  }
  // Dye coordinates drift home over several seconds, so colour never turns to mud.
  relax(elapsed){
    const {x,v,dye,density,out,count,rest,warm}=this,k=1-Math.exp(-elapsed/this.matter.home)
    const [slow,fast]=[9,39],fade=Math.exp(-elapsed/this.matter.cool),light=1-Math.exp(-elapsed*9)
    for(let p=0;p<count;p++){
      const a=p*2,b=a+1
      dye[a]+=(x[a]-dye[a])*k;dye[b]+=(x[b]-dye[b])*k
      // An edge that has just met empty space is fresh, and so is anything rushing.
      const rush=Math.min(1,Math.max(0,(Math.abs(v[a])+Math.abs(v[b])-slow)/(fast-slow))),open=density[p]<rest*.62?1:rush*.8
      warm[p]=Math.max(warm[p]*fade,warm[p]+(open-warm[p])*light*open)
      const o=p*5
      out[o]=x[a]/CELLS-MARGIN;out[o+1]=x[b]/CELLS-MARGIN
      out[o+2]=(dye[a]-x[a])/CELLS;out[o+3]=(dye[b]-x[b])/CELLS;out[o+4]=warm[p]
    }
  }
}
