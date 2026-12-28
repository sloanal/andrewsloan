import {SOLIDS,RING} from './solids.js'
import {recall,thin} from './collide.js'

// Metal solids dropped onto a pane of glass, seen from underneath. x runs right and
// y down across the pane. z is down, toward the viewer, and the top of the glass is
// at zero. Lengths are in units of a typical solid's radius.
const STEP=1/240,TURNS=8,GRAVITY=25,HEIGHT=5.5,FALLING=9,GRIP=.34,SLICK=.25
const STEEP=.6
// Heavy metal is slow to get going on glass and never gets fast. A hand is as good as
// this many times the weight of whatever it has hold of, and moves no faster than this.
const DRAG=2.6,HAND=14,REACH=15
// How hard a blow of one unit shakes the rest, the most it can, and how fast it spreads.
const SHAKE=.46,HARDEST=6.4,SPREAD=30
// The pane rattles in its frame: how far a blow drives it down, and how far it rocks it.
const DROP=.017,ROCK=.225
// How many points of contact hold each form steady. A ball only ever has the one.
const STEADY=[3,1,2,2,3]
const some=(a,b)=>a+Math.random()*(b-a),hold=(v,a,b)=>Math.max(a,Math.min(b,v))
const shuffle=list=>list.map(v=>[Math.random(),v]).sort((a,b)=>a[0]-b[0]).map(p=>p[1])
const mul=([a,b,c,d],[e,f,g,h])=>[a*e-b*f-c*g-d*h,a*f+b*e+c*h-d*g,a*g-b*h+c*e+d*f,a*h+b*g-c*f+d*e]
// Rows of the matrix that turns a solid's own space into the pane's.
export const matrix=([w,x,y,z])=>[
  1-2*(y*y+z*z),2*(x*y-w*z),2*(x*z+w*y),
  2*(x*y+w*z),1-2*(x*x+z*z),2*(y*z-w*x),
  2*(x*z-w*y),2*(y*z+w*x),1-2*(x*x+y*y)
]
function anyhow(){const q=Array.from({length:4},()=>some(-1,1)+some(-1,1)+some(-1,1)),l=Math.hypot(...q)||1;return q.map(v=>v/l)}

const BEADS=Array.from({length:20},(_,i)=>[Math.cos(i*Math.PI/10)*RING[0],Math.sin(i*Math.PI/10)*RING[0],0])
// Work out where every corner, face and edge has got to.
function place(b){
  const m=matrix(b.q),r=b.r,turned=(v,k,x,y,z)=>[(m[0]*v[0]+m[1]*v[1]+m[2]*v[2])*k+x,(m[3]*v[0]+m[4]*v[1]+m[5]*v[2])*k+y,(m[6]*v[0]+m[7]*v[1]+m[8]*v[2])*k+z]
  b.points=b.solid.corners.map(c=>turned(c,r,b.x,b.y,b.z));b.normals=b.solid.planes.map(p=>turned(p,1,0,0,0));b.ways=b.solid.ways.map(w=>turned(w,1,0,0,0));b.axis=[m[2],m[5],m[8]]
  if(b.solid.form===4)b.beads=BEADS.map(c=>turned(c,r,b.x,b.y,b.z))
}
// `ease` and `spin` are how readily a thing turns across its axis and about it.
const push=(b,n,j,x,y,z)=>{
  if(b.out)return
  b.vx+=n[0]*j*b.lightness;b.vy+=n[1]*j*b.lightness;b.vz+=n[2]*j*b.lightness
  const p=y*n[2]-z*n[1],q=z*n[0]-x*n[2],r=x*n[1]-y*n[0],a=b.axis,k=(a[0]*p+a[1]*q+a[2]*r)*(b.spin-b.ease)
  b.w[0]+=(p*b.ease+a[0]*k)*j;b.w[1]+=(q*b.ease+a[1]*k)*j;b.w[2]+=(r*b.ease+a[2]*k)*j
}
const give=(b,n,x,y,z)=>{
  if(b.out)return 0
  const p=y*n[2]-z*n[1],q=z*n[0]-x*n[2],r=x*n[1]-y*n[0],a=b.axis,k=a[0]*p+a[1]*q+a[2]*r
  return b.lightness+(p*p+q*q+r*r)*b.ease+k*k*(b.spin-b.ease)
}
// The parts of a solid that could be the first to reach a surface facing along n.
function feelers(b,n){
  const [ax,ay,az]=b.axis,r=b.r,on=n[0]*ax+n[1]*ay+n[2]*az,ux=n[0]-ax*on,uy=n[1]-ay*on,uz=n[2]-az*on,l=Math.hypot(ux,uy,uz)
  const rim=(z,a,t=0)=>[b.x+ax*z*r+ux/l*a*r+n[0]*t*r,b.y+ay*z*r+uy/l*a*r+n[1]*t*r,b.z+az*z*r+uz/l*a*r+n[2]*t*r]
  if(b.solid.form===1)return [[b.x+n[0]*r,b.y+n[1]*r,b.z+n[2]*r]]
  if(b.solid.form===4){const t=RING[1]*r,all=b.beads.map(c=>[c[0]+n[0]*t,c[1]+n[1]*t,c[2]+n[2]*t]);return l>.02?[rim(0,...RING),...all]:all}
  return l>.02&&b.solid.hoops.length?[...b.solid.hoops.map(([z,a])=>rim(z,a)),...b.points]:b.points
}
const speed=(b,n,x,y,z)=>n[0]*(b.vx+b.w[1]*z-b.w[2]*y)+n[1]*(b.vy+b.w[2]*x-b.w[0]*z)+n[2]*(b.vz+b.w[0]*y-b.w[1]*x)

export class Bodies{
  constructor(calm){
    this.calm=calm;this.list=[];this.kinds=[];this.sizes=[];this.time=0;this.left=0;this.held=null;this.width=8;this.height=5
    // How far the glass leans, as a slope, where it is being asked to lean, and how fast it is going.
    this.tilt=[0,0];this.want=[0,0];this.swing=[0,0];this.quiet=0;this.blows=[];this.made=0;this.calmly=0;
    // The rattle is quick and only seen. It rides on top of the slow lean.
    this.rock=[0,0];this.rocking=[0,0];this.sunk=0;this.sinking=0;this.pairs=new Map
  }
  get lie(){return [this.tilt[0]+this.rock[0],this.tilt[1]+this.rock[1]]}
  get asleep(){return this.quiet>.5&&!this.held}
  stir(){this.quiet=0}
  // Whatever is at rest is left out of the sums until something disturbs it.
  rouse(){this.stir();for(const b of this.list)this.wake(b)}
  // Take hold of one. In the hand it has the weight of the arm behind it, so whatever
  // is in the way gives way.
  grab(b){
    this.drop();if(!b)return
    this.held=b;this.pull={x:b.x,y:b.y};b.own=[b.lightness,b.ease,b.spin];b.lightness/=HAND;b.ease/=HAND;b.spin/=HAND;this.rouse()
  }
  drop(){
    const b=this.held;if(!b)return
    [b.lightness,b.ease,b.spin]=b.own;this.held=null
    // Let go of, it is only its own weight again, and doesn't fly off.
    const v=Math.hypot(b.vx,b.vy);if(v>5){b.vx*=5/v;b.vy*=5/v}
  }
  wake(b){b.out=false;b.rest=0;b.mark=null}
  fit(width,height){
    for(const b of this.list){b.x*=width/this.width;b.y*=height/this.height}
    this.width=width;this.height=height;this.rouse()
  }
  // Lean toward a point on the glass, or the way a phone is tipped. The middle is level
  // and the edges are steep.
  lean(p,tip=[0,0]){
    let [x,y]=p?[hold(p.x/this.width*2-1,-1,1),hold(p.y/this.height*2-1,-1,1)]:tip
    if(x||y){
      const far=Math.min(1,Math.hypot(x,y))||1,t=hold((far-.12)/.88,0,1),k=t*t*(3-2*t)*STEEP/far;x*=k;y*=k
    }
    if(Math.abs(x-this.want[0])+Math.abs(y-this.want[1])>.004){this.want=[x,y];this.rouse()}
  }
  // Every shape and every size comes round before any repeats.
  deal(){if(!this.kinds.length)this.kinds=shuffle(SOLIDS.map((_,i)=>i));return this.kinds.pop()}
  weigh(){if(!this.sizes.length)this.sizes=shuffle([.4,.52,.66,.84,1.06,1.34]);return this.sizes.pop()*some(.93,1.07)}
  add(x,y,{kind=this.deal(),size=this.weigh(),height=HEIGHT}={}){
    const solid=SOLIDS[kind],r=solid.size*size,mass=solid.volume*r**3
    const inside=(v,most)=>most>r*2?hold(v,r,most-r):most/2
    x=inside(x,this.width);y=inside(y,this.height)
    // It starts clear of whatever is already over that spot, in the air or in a heap.
    for(const b of this.list)if(!b.gone&&Math.hypot(b.x-x,b.y-y)<b.r+r)height=Math.max(height,b.r-b.z+(b.landed?2:0))
    const body={solid,r,mass,lightness:1/mass,ease:1/(solid.inertia[0]*mass*r*r),spin:1/(solid.inertia[1]*mass*r*r),x,y,z:-height-r,vx:0,vy:0,vz:FALLING,q:anyhow(),w:[some(-1.6,1.6),some(-1.6,1.6),some(-1,1)],
      id:this.made++,mark:null,squeezed:0,light:0,air:1,rest:0,out:false,calmed:0,feet:0,firm:0,landed:false,gone:false}
    place(body);this.list.push(body);this.stir();this.calmly=0
    if(this.calm){for(let i=0;i<240*6&&!this.asleep;i++)this.advance(STEP);for(const b of this.list)b.light=1}
    return body
  }
  // Lifted back the way it came, and out of the list once it is out of sight.
  dismiss(body){
    if(!body)return
    if(body===this.held)this.drop();body.gone=true;this.rouse()
    if(this.calm)this.list=this.list.filter(b=>b!==body)
  }
  // Pick everything up together, just as it lies, and let it fall again.
  again(){for(const b of this.list){b.z-=HEIGHT;b.vx=b.vy=0;b.vz=FALLING;b.w=[some(-.4,.4),some(-.4,.4),some(-.4,.4)];b.landed=false;b.light=0;b.air=1;place(b)};this.tilt=[0,0];this.swing=[0,0];this.rock=[0,0];this.rocking=[0,0];this.sunk=this.sinking=0;this.blows=[];this.rouse()}
  pick(p,see){
    let best=null
    for(const b of this.list){
      if(b.gone)continue
      const [x,y]=see(p,-b.z);if(Math.hypot(x-b.x,y-b.y)<b.r*.85&&(!best||b.z+b.r>best.z+best.r))best=b
    }
    return best
  }
  step(elapsed){
    if(this.calm||this.asleep)return
    this.left=Math.min(this.left+elapsed,.05)
    // With a great many on the move, slow time a little rather than drop frames.
    const from=performance.now()
    while(this.left>=STEP){this.left-=STEP;this.advance(STEP);if(performance.now()-from>9)this.left=0}
    if(this.list.some(b=>b.gone&&b.light<.004)){this.list=this.list.filter(b=>!(b.gone&&b.light<.004));this.pairs.clear()}
  }
  advance(h){
    this.time+=h
    const {list,tilt,swing,want}=this,surge=[0,0]
    for(let i=0;i<2;i++){surge[i]=(want[i]-tilt[i])*46-swing[i]*9.5;swing[i]+=surge[i]*h;tilt[i]+=swing[i]*h}
    for(let i=0;i<2;i++){this.rocking[i]-=(this.rock[i]*1050+this.rocking[i]*8.5)*h;this.rock[i]+=this.rocking[i]*h}
    this.sinking-=(this.sunk*1500+this.sinking*10)*h;this.sunk+=this.sinking*h
    const flat=1/Math.hypot(1,...tilt),down=[tilt[0]*flat*GRAVITY*.76,tilt[1]*flat*GRAVITY*.76,flat*GRAVITY]
    for(const b of list){
      if(b.out)continue
      if(b.gone){b.vz-=9*h;b.light*=Math.exp(-h*3.2)}
      else{
        // It falls straight until it lands, so it comes down where it was sent.
        b.vz+=down[2]*h;if(b.landed){
          b.vx+=down[0]*h;b.vy+=down[1]*h
          // Glass that drops away leaves things light, and glass that rises throws them.
          b.vz-=hold((surge[0]*(b.x-this.width/2)+surge[1]*(b.y-this.height/2))*.2,-GRAVITY*.8,GRAVITY*1.25)*h
        }
        b.light+=(1-b.light)*(1-Math.exp(-h*30));if(b.landed)b.air*=Math.exp(-h*9)
      }
      if(b===this.held){
        // The big ones lag behind the hand a little.
        const room=(v,most)=>most>b.r*2?hold(v,b.r*.8,most-b.r*.8):most/2
        let gx=(room(this.pull.x,this.width)-b.x)*13,gy=(room(this.pull.y,this.height)-b.y)*13;const far=Math.hypot(gx,gy);
        // Something pinned against the edge can't get out of the way, so the hand eases off.
        const most=REACH/(1+(b.squeezed/.05)**2);if(far>most){gx*=most/far;gy*=most/far}
        const ax=(gx-b.vx)*34,ay=(gy-b.vy)*34,k=Math.min(1,320/Math.max(b.mass,1)**.35/(Math.hypot(ax,ay)||1))
        b.vx+=ax*k*h;b.vy+=ay*k*h
      }
      // Nearly still, and well supported, is on its way to still.
      const idle=b.landed&&b.feet&&b!==this.held&&Math.hypot(b.vx,b.vy,b.vz)+Math.hypot(...b.w)*b.r<(Math.hypot(...tilt)<.15?.35:.1)?(b.firm>0?5:b.feet>1?2.5:0):0
      const drag=Math.exp(-h*(.12+idle)),slow=Math.exp(-h*(b.landed?(b.solid.form?1.3:.55)+idle:.05));b.vx*=drag;b.vy*=drag;b.vz*=drag
      // What rolls would otherwise run away from what slides.
      if(b.feet&&b.landed&&b!==this.held){const stiff=Math.exp(-h*DRAG*(b.feet<3?1.7:1));b.vx*=stiff;b.vy*=stiff}
      const turn=b===this.held?slow*Math.exp(-h*5):b.feet&&b.landed?slow*Math.exp(-h*DRAG*.5):slow
      for(let i=0;i<3;i++)b.w[i]*=turn
    }
    this.settle(h);this.shake(h)
    let busy=Math.hypot(...swing)>.01||Math.hypot(want[0]-tilt[0],want[1]-tilt[1])>.004||!!this.held
    const level=!busy;this.calmly=level?this.calmly+h:0
    // The longer it goes on, the less it takes to call it still.
    const ease=1+Math.min(3,this.calmly*.4)
    for(const b of list){
      if(b.out)continue
      b.x+=b.vx*h;b.y+=b.vy*h;b.z+=b.vz*h
      // Nothing goes faster than this unless the sums have gone wrong.
      const rush=Math.hypot(b.vx,b.vy,b.vz),whirl=Math.hypot(...b.w)
      if(rush>32){b.vx*=32/rush;b.vy*=32/rush;b.vz*=32/rush}
      if(whirl>45)b.w=b.w.map(v=>v*45/whirl)
      const [x,y,z]=b.w,k=h/2,q=mul([0,x*k,y*k,z*k],b.q);b.q=b.q.map((v,i)=>v+q[i]);const l=Math.hypot(...b.q);b.q=b.q.map(v=>v/l)
      place(b)
      const pace=Math.hypot(b.vx,b.vy,b.vz)+Math.hypot(x,y,z)*b.r
      const slack=pace>(b.firm>0?.09:.035)
      b.rest=b.gone||!b.landed||pace>.3||b===this.held?0:Math.max(0,b.rest+(slack?-2*h:h))
      // In a heap a thing may tremble without getting anywhere. That is rest too.
      const m=b.mark;let stuck=false
      if(b.gone||!b.landed||!level)b.mark=null
      else if(!m||this.time-m.time>.6){
        if(m)stuck=Math.hypot(b.x-m.x,b.y-m.y,b.z-m.z)<.012*ease&&Math.abs(b.q.reduce((s,v,i)=>s+v*m.q[i],0))>1-.00002*ease*ease
        b.mark={time:this.time,x:b.x,y:b.y,z:b.z,q:b.q}
      }
      if((b.rest>.45||stuck)&&level&&(!(b.squeezed>.04)||this.calmly>5)){b.out=true;b.vx=b.vy=b.vz=0;b.w=[0,0,0]}else busy=true
    }
    if(Math.hypot(...this.rocking)>.04||Math.abs(this.sinking)>.006)busy=true
    this.quiet=busy?0:this.quiet+h
  }
  // Everything that touches pushes back, all together, a few times over.
  settle(h){
    const {list,width,height}=this,met=[]
    // First, whatever is about to be touched by something moving wakes up, so that
    // everything below agrees on what can move.
    const pace=b=>b.out?0:Math.hypot(b.vx,b.vy,b.vz)+Math.hypot(...b.w)*b.r,near=[]
    for(let i=0;i<list.length;i++){
      const a=list[i];if(a.gone)continue
      for(let j=i+1;j<list.length;j++){
        const b=list[j],r=a.r+b.r,x=a.x-b.x;if(x>r||x<-r||b.gone||a.out&&b.out)continue
        const y=a.y-b.y,z=a.z-b.z;if(x*x+y*y+z*z>r*r)continue
        const key=a.id*65536+b.id;let memo=this.pairs.get(key);if(!memo)this.pairs.set(key,memo={})
        const pa=pace(a),pb=pace(b),found=recall(a,b,pa<.5&&pb<.5,memo);if(!found.length)continue
        near.push([a,b,found]);if(a.out&&pb>.4)this.wake(a);if(b.out&&pa>.4)this.wake(b)
      }
    }
    for(const b of list){b.firm=b.feet>=STEADY[b.solid.form]?.1:b.firm-h;b.feet=0;b.squeezed=0}
    const meet=(a,b,n,p,deep,bounce,grip)=>{
      a.feet++;if(b)b.feet++
      const c={a,b,n,deep,grip,ax:p[0]-a.x,ay:p[1]-a.y,az:p[2]-a.z,sum:0,sx:0,sy:0}
      if(b){c.bx=p[0]-b.x;c.by=p[1]-b.y;c.bz=p[2]-b.z}
      // Two directions along the surface, for friction.
      const t=Math.abs(n[0])>.7?[-n[1],n[0],0]:[0,-n[2],n[1]],l=Math.hypot(...t);c.t=t.map(v=>v/l)
      c.u=[n[1]*c.t[2]-n[2]*c.t[1],n[2]*c.t[0]-n[0]*c.t[2],n[0]*c.t[1]-n[1]*c.t[0]]
      const soft=d=>1/(give(a,d,c.ax,c.ay,c.az)+(b?give(b,d,c.bx,c.by,c.bz):0))
      c.kn=soft(n);c.kt=soft(c.t);c.ku=soft(c.u)
      const into=this.closing(c,n);c.back=into>.9?into*bounce:0;c.into=into;met.push(c)
    }
    // Normals here run from the solid into whatever it has met.
    const WALLS=[[[0,0,1],p=>p[2]],[[-1,0,0],p=>-p[0]],[[1,0,0],p=>p[0]-width],[[0,-1,0],p=>-p[1]],[[0,1,0],p=>p[1]-height]]
    for(const b of list){
      if(b.gone||b.out)continue
      // Small things ring and skip. Big ones land and stay.
      const bounce=hold(.34-.2*b.r,.06,.3)
      for(const [n,past] of WALLS)if(past([b.x,b.y,b.z])>-b.r){
        const under=[];for(const p of feelers(b,n)){const deep=past(p);if(deep>0)under.push({p,deep})}
        for(const {p,deep} of thin(under))meet(b,null,n,p,deep,bounce,n[2]?GRIP:SLICK)
      }
    }
    for(const [a,b,found] of near){
      if(a.out&&b.out)continue
      const falling=a.landed?b.landed?null:b:a
      for(const {n,p,deep} of found){meet(a,b,n,p,deep,a===this.held||b===this.held?.6:.3,SLICK);met.at(-1).falling=falling}
      if(a.landed||b.landed)a.landed=b.landed=true
    }
    for(let turn=0;turn<TURNS;turn++)for(const c of met){
      const was=c.sum;c.sum=Math.max(0,was+(this.closing(c,c.n)+c.back)*c.kn);this.part(c,c.n,c.sum-was)
      const most=c.grip*c.sum,x=c.sx,y=c.sy
      c.sx+=this.closing(c,c.t)*c.kt;c.sy+=this.closing(c,c.u)*c.ku
      const l=Math.hypot(c.sx,c.sy);if(l>most){c.sx*=most/l;c.sy*=most/l}
      this.part(c,c.t,c.sx-x);this.part(c,c.u,c.sy-y)
    }
    // Ease overlaps apart without adding any speed.
    const eased=new Map
    for(const c of met){
      // Landing on the heap shakes the glass as well, through whatever is in between.
      if(c.falling&&c.into>3.2)this.strike(c.falling,c.sum*.8)
      if(!c.b&&c.n[2]){
        c.a.landed=true
        // The glass gives where it is struck, and everything else on it feels the blow.
        // Something merely tossed by a blow doesn't start another, or they would never stop.
        if(c.into>3.2&&this.time>c.a.calmed)this.strike(c.a,c.sum)
        if(c.into>1.2){const blow=c.sum*.011;this.swing[0]+=hold(blow*(c.a.x/width*2-1),-.7,.7);this.swing[1]+=hold(blow*(c.a.y/height*2-1),-.7,.7)}
      }
      const key=c.b?c.a.id+'/'+c.b.id:c.a.id+'|'+c.n,worst=eased.get(key);if(!worst||c.deep>worst.deep)eased.set(key,c)
    }
    // The glass and its edges have the last word, however hard something is squeezed.
    for(const {a,b,n,deep} of [...eased.values()].sort((p,q)=>!p.b-!q.b)){
      a.squeezed=Math.max(a.squeezed,deep);if(b)b.squeezed=Math.max(b.squeezed,deep)
      const over=Math.max(0,(deep-.0025)*.25,b?0:deep-.05);if(!over)continue
      const light=o=>o.out?0:o===this.held?o.own[0]:o.lightness,la=light(a),lb=b?light(b):0,share=b?la/(la+lb||1):1
      a.x-=n[0]*over*share;a.y-=n[1]*over*share;a.z-=n[2]*over*share
      if(lb){b.x+=n[0]*over*(1-share);b.y+=n[1]*over*(1-share);b.z+=n[2]*over*(1-share)}
    }
  }
  // Something has come down hard. The pane is knocked down and rocks toward that side.
  strike(from,force){
    const last=this.blows.at(-1),x=from.x/this.width*2-1,y=from.y/this.height*2-1
    if(last&&last.from===from&&last.age<.03)last.force+=force;else this.blows.push({from,x:from.x,y:from.y,force,age:0})
    this.sinking=hold(this.sinking+force*DROP,-2,2)
    this.rocking[0]=hold(this.rocking[0]+force*ROCK*x,-12,12);this.rocking[1]=hold(this.rocking[1]+force*ROCK*y,-12,12)
  }
  // A blow runs out through the glass and tosses whatever it passes under, by the
  // weight and speed of the thing that landed. It fades with distance.
  shake(h){
    for(const blow of this.blows){
      const was=blow.age*SPREAD;blow.age+=h;const now=blow.age*SPREAD
      for(const b of this.list){
        if(b===blow.from||b.gone||!b.landed)continue
        // How high a thing hops goes with the square of its speed, so the root here
        // makes the height, which is what shows, proportional to the blow.
        const x=b.x-blow.x,y=b.y-blow.y,far=Math.hypot(x,y)||.01;if(far<was||far>=now)continue
        const toss=Math.min(HARDEST,Math.sqrt(blow.force*SHAKE/(1+far*.2))),turn=toss/b.r
        if(b.out){if(toss<.12)continue;this.wake(b)}
        b.calmed=this.time+1.2;b.vz-=toss;b.vx+=x/far*toss*.16;b.vy+=y/far*toss*.16
        b.w[0]+=some(-.5,.5)*turn;b.w[1]+=some(-.5,.5)*turn;b.w[2]+=some(-.25,.25)*turn
      }
    }
    this.blows=this.blows.filter(b=>b.age<.6)
  }
  closing(c,n){return speed(c.a,n,c.ax,c.ay,c.az)-(c.b?speed(c.b,n,c.bx,c.by,c.bz):0)}
  part(c,n,j){push(c.a,n,-j,c.ax,c.ay,c.az);if(c.b)push(c.b,n,j,c.bx,c.by,c.bz)}
}
