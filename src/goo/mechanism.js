import {fits,wind,depth,gaps} from './belt.js'
import {arrange,clearance} from './shapes.js'

export const VOID=.4,SMALLEST=.15,LARGEST=2.4,MOST=30
const SEED=.045
const SPEED=5.5,REACH=1.5,LEAN=.3,REST=1.5
// A shape drawn clear of the wordmark never drifts closer to it than this.
const BERTH=.15
// A lobe breaks away once it is this far from the rest of its blob, or a little
// further than it was drawn. Blobs closer than CLOSE join, and so do blobs closer
// than NEAR when someone is pushing one at the other.
const LEASH=1.4,GIVE=.5,CLOSE=.15,NEAR=.34,PUSH=.28,APART=.5,JOIN=1.2
const ease=t=>t<.5?4*t*t*t:1-(2-2*t)**3/2
function* choose(list,n,from=0){
  if(!n){yield [];return}
  for(let i=from;i<=list.length-n;i++)for(const more of choose(list,n-1,i+1))yield [list[i],...more]
}
const ease2=t=>t*t*(3-2*t)
const swell=t=>1-(1-t)**3
// Ways to trade travel against growth when squeezing past other discs.
const GROWTH=[swell,t=>t,t=>t*t*t,t=>Math.min(1,t*6)]
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
const swap=(discs,i,change)=>discs.map((d,j)=>j===i?{...d,...change}:d)

// Discs live on lattice points. They lean toward a nearby pointer, follow a
// drag until something rigid stops them, and can be added, resized or removed.
export class Mechanism{
  constructor(sheet,calm,shape=0){
    this.calm=calm;this.use(sheet);this.reset(shape)
  }
  use(sheet){
    this.sheet=sheet;this.columns=sheet.columns;this.rows=sheet.rows
  }
  reset(shape=this.shape){
    this.shape=shape
    this.discs=arrange(this.sheet,shape).map(d=>this.disc(d))
    this.belt=fits(this.discs);this.nominal=this.belt.area;this.edited=false
    this.clearing=Math.min(BERTH,clearance(this.belt,this.sheet.text))
    this.slide=null;this.held=-1;this.mode='';this.wait=REST;this.moved=true;this.last=null
    this.morph=null;this.grown=null;this.news='';this.room=Infinity;this.shy=this.strain=this.dull=0
  }
  // After a small change of page, keep what someone built if it still fits.
  adopt(sheet){
    if(sheet.columns!==this.columns||sheet.rows!==this.rows)return false
    const old=this.sheet
    if(this.slide)this.land()
    this.morph=null;this.use(sheet)
    const belt=fits(this.discs)
    if(!belt){this.use(old);return false}
    this.belt=belt;this.moved=true;return true
  }
  disc({x,y,r,side,body=0}){return {x,y,r,side,body,leash:LEASH,size:r,homeX:x,homeY:y,restX:x,restY:y,vx:0,vy:0,vr:0,stuck:0}}
  within(x,y,r){
    // A lobe may hang a little way off the page, as far as the liquid is simulated.
    const inset=Math.max(-.35,r-1)
    return [clamp(x,inset,this.columns-1-inset),clamp(y,inset,this.rows-1-inset)]
  }
  covers(p){
    const {page}=this.sheet
    return p.x>page.x0&&p.y>page.y0&&p.x<page.x1&&p.y<page.y1
  }
  pick(p,slack=.12){
    let best=-1,near=Infinity
    this.discs.forEach((d,i)=>{const gap=Math.hypot(p.x-d.x,p.y-d.y)-d.r;
      // Where circles nest, the smaller one is on top.
      const rank=gap<0?-1/d.r:gap
      if(gap<slack&&rank<near){near=rank;best=i}})
    return best
  }
  onRim(i,p){const d=this.discs[i];return Math.abs(Math.hypot(p.x-d.x,p.y-d.y)-d.r)<Math.min(.075,d.r*.3)}
  grab(i,p,mode='move'){
    if(this.slide)this.land()
    const d=this.discs[i];if(!d)return
    this.held=i;this.mode=mode;this.strain=0;this.grip={x:d.x-p.x,y:d.y-p.y,r:d.r-Math.hypot(p.x-d.x,p.y-d.y)};this.tether()
  }
  // Finish whatever is sliding right away.
  land(){
    const s=this.slide;this.slide=null
    if(s.leaving){this.pull(s.disc);return}
    if(s.adding){this.touched();return}
    s.disc.homeX=s.disc.x;s.disc.homeY=s.disc.y;s.disc.size=Math.max(SMALLEST,s.disc.r)
  }
  drop(){
    const i=this.held;if(i<0)return
    const moved=this.mode==='move',d=this.discs[i]
    this.held=-1;this.mode='';this.pause(REST*2)
    if(moved)this.settle(i);else{d.homeX=d.x;d.homeY=d.y}
    this.touched()
  }
  touched(){
    for(const d of this.discs){d.restX=d.homeX;d.restY=d.homeY}
    this.edited=true;this.nominal=this.belt.area
  }
  pause(seconds){this.wait=Math.max(this.wait,seconds)}
  // Click onto the lattice when nearly there, otherwise stay where it was put.
  settle(i){
    const d=this.discs[i];d.homeX=d.x;d.homeY=d.y
    const x=clamp(Math.round(d.x),0,this.columns-1),y=clamp(Math.round(d.y),0,this.rows-1),distance=Math.hypot(x-d.x,y-d.y)
    const [ix,iy]=this.within(x,y,d.r)
    if(distance>.32||ix!==x||iy!==y||!this.clear(i,x,y))return
    d.homeX=x;d.homeY=y
    this.slide={disc:d,x0:d.x,y0:d.y,r0:d.r,x,y,r:d.size,t:0,time:.22+distance*.35,shape:ease,swell:ease}
  }
  clear(i,x,y){
    const rest=this.discs.map(d=>({...d,x:d.homeX,y:d.homeY})),d=this.discs[i]
    const steps=Math.max(2,Math.ceil(Math.hypot(x-d.x,y-d.y)/.12))
    for(let s=1;s<=steps;s++)if(!fits(swap(rest,i,{x:d.x+(x-d.x)*s/steps,y:d.y+(y-d.y)*s/steps})))return false
    return true
  }
  // A disc enters the belt as a bead sitting on one of its straight runs.
  bead(line,x,y,side){
    const dx=line.bx-line.ax,dy=line.by-line.ay,q=dx*dx+dy*dy,length=Math.sqrt(q)
    const t=clamp(((x-line.ax)*dx+(y-line.ay)*dy)/q,.06,.94),lift=side*(SEED-.012)
    return {x:line.ax+dx*t-dy/length*lift,y:line.ay+dy*t+dx/length*lift,r:SEED}
  }
  // A lone circle has no straight run, so use the tangent facing the newcomer.
  tangent(i,p){
    const d=this.discs[i],a=Math.atan2(p.y-d.y,p.x-d.x),c=Math.cos(a),s=Math.sin(a),x=d.x+c*d.r,y=d.y+s*d.r
    return {ax:x+s*.02,ay:y-c*.02,bx:x-s*.02,by:y+c*.02}
  }
  travels(discs,i,from,to){
    const steps=Math.max(6,Math.ceil(Math.hypot(to.x-from.x,to.y-from.y)/.16))
    return GROWTH.find(grow=>{
      for(let s=0;s<=steps;s++){
        const t=s/steps
        if(!fits(swap(discs,i,{x:from.x+(to.x-from.x)*t,y:from.y+(to.y-from.y)*t,r:from.r+(to.r-from.r)*grow(t)})))return false
      }
      return true
    })
  }
  // What is left of a blob without this disc. Hollows that only shaped the link
  // to it have nothing to press on any more, so as few as possible are let go.
  rest(d,nub=true){
    const all=this.discs.filter(o=>o.body===d.body),i=all.indexOf(d),chain=[...all.slice(i+1),...all.slice(0,i)]
    const lobes=chain.filter(o=>o.side>0),n=chain.length
    if(!lobes.length)return null
    if(lobes.length===1)return lobes
    // Try every set of hollows, fewest lost first and those next to it soonest.
    const near=i=>Math.min(i,n-1-i),hollows=chain.map((o,i)=>i).filter(i=>chain[i].side<0).sort((a,b)=>near(a)-near(b)).slice(0,9)
    let left=90
    for(let lose=0;left>0&&lose<=hollows.length;lose++)for(const gone of choose(hollows,lose)){
      const kept=chain.filter((o,i)=>!gone.includes(i));if(fits(kept))return kept
      if(!--left)break
    }
    // Packed too tightly to close up again. Leave a small nub where it tore, and
    // if even that has no room, let the hollows beside the tear give way a little.
    for(const give of [1,.88,.74,.6]){
      const soft=give===1?chain:chain.map((o,i)=>o.side<0&&near(i)<3?this.disc({...o,r:Math.max(SMALLEST,o.r*give)}):o)
      if(give<1){
        if(fits(soft))return soft
        for(const i of hollows){const kept=soft.filter((o,k)=>k!==i);if(fits(kept))return kept}
      }
      if(!nub||d.side<0)continue
      const p=chain[0],q=chain[n-1],mx=(p.x+q.x)/2,my=(p.y+q.y)/2
      for(const t of [.85,.6,.35])for(const k of [.5,.3]){
        const kept=[this.disc({x:d.x+(mx-d.x)*t,y:d.y+(my-d.y)*t,r:Math.max(SMALLEST,d.r*k),side:1,body:d.body}),...soft]
        if(fits(kept))return kept
      }
    }
    return null
  }
  stretch(d,rest,at=d){return -depth(wind(rest),at.x,at.y)-d.r}
  // Note how far the held lobe already reaches, so a long arm can still be handled.
  tether(){
    const d=this.discs[this.held];if(!d||d.side<0)return
    const rest=this.rest(d);d.leash=rest?Math.max(LEASH,this.stretch(d,rest)+GIVE):LEASH
  }
  fresh(){return Math.max(...this.discs.map(d=>d.body))+1}
  others(body){return this.discs.filter(d=>d.body!==body).map(d=>[d,d.body])}
  // Give the discs new belts. The wall melts from the old outline into the new
  // one while everything keeps moving, so links pinch off and bridges well up.
  change(list,time,news){
    const belt=fits(list.map(([d,body])=>({...d,body})));if(!belt)return false
    const held=this.discs[this.held]
    this.morph={list:this.discs.map(d=>[d,d.body]),belt:this.belt,discs:this.discs,t:0,k:0,rate:0,time}
    this.discs=list.map(([d,body])=>{d.body=body;return d})
    this.held=held?this.discs.indexOf(held):-1
    this.belt=belt;this.moved=true;this.news=news
    this.touched();this.tether();this.pause(REST*2);return true
  }
  // Pulled far enough, a circle takes its goo and becomes a blob of its own. If
  // it cannot follow the pointer at all, the strain tears it loose instead.
  part(d,goal,dt){
    const lag=Math.hypot(goal.x-d.x,goal.y-d.y)
    this.strain=lag>.55&&Math.hypot(d.vx,d.vy)<1.4?this.strain+dt:0
    if(this.dull>0){this.dull-=dt;return false}
    const rest=this.rest(d);if(!rest){this.dull=.12;return false}
    const body=this.fresh(),kept=[...this.others(d.body),...rest.map(o=>[o,o.body])]
    if(d.side>0&&this.stretch(d,rest)>d.leash)return this.change([...kept,[d,body]],.7,'A new blob broke away')
    // Look again shortly. Every frame would be more than anyone could notice.
    if(this.strain<.22||this.stretch(d,rest,goal)<.45){this.dull=.04;return false}
    // It wells up again under the pointer. A hollow comes out solid.
    const seed=this.disc({...goal,r:SMALLEST,side:1,body});seed.size=d.size
    if(!this.change([...kept,[seed,body]],.6,'A new blob broke away'))return false
    this.held=this.discs.indexOf(seed);this.strain=0;return true
  }
  // Two blobs near enough, or pressed together, share one belt from then on.
  meet(d,push){
    if(this.shy>0)return false
    let to=null,least=Infinity
    for(const [body,gap] of gaps(this.belt,d.body))if(gap<least){least=gap;to=body}
    if(least>CLOSE&&!(least<NEAR&&push>PUSH))return false
    const a=this.discs.filter(o=>o.body===to),b=this.discs.filter(o=>o.body===d.body),far=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y)
    const rest=this.discs.filter(o=>o.body!==to&&o.body!==d.body).map(o=>[o,o.body])
    // Open both belts and tie the ends together wherever that adds least.
    const tie=(a,b,from=0,to_=10)=>{
      const ways=[];let best=null,size=Infinity
      a.forEach((p,i)=>{const p2=a[(i+1)%a.length];b.forEach((q,j)=>{const q2=b[(j+1)%b.length]
        ways.push([far(p,q2)+far(q,p2)-far(p,p2)-far(q,q2),i,j])})})
      ways.sort((x,y)=>x[0]-y[0])
      for(const [,i,j] of ways.slice(from,to_)){
        const list=[...rest,...[...a.slice(0,i+1),...b.slice(j+1),...b.slice(0,j+1),...a.slice(i+1)].map(o=>[o,to])]
        const belt=fits(list.map(([o,body])=>({...o,body})))
        if(belt&&belt.area<size){best=list;size=belt.area}
      }
      return best
    }
    // A hollow caught between them gives way, nearest first.
    const caught=(own,other)=>own.filter(o=>o.side<0).map(o=>[o,Math.min(...other.filter(q=>q.side>0).map(q=>far(o,q)-o.r-q.r))]).filter(o=>o[1]<.6)
    const loose=[...caught(a,b),...caught(b,a)].sort((x,y)=>x[1]-y[1]).slice(0,4).map(o=>o[0])
    for(let n=0;n<=loose.length;n++){
      const gone=loose.slice(0,n),keep=o=>!gone.includes(o),best=tie(a.filter(keep),b.filter(keep))
      if(best)return this.change(best,.65,'Two blobs merged')
    }
    // Pressed hard, look further afield for a way before giving up.
    if(push>PUSH){
      for(const gone of [[],loose]){
        const keep=o=>!gone.includes(o),best=tie(a.filter(keep),b.filter(keep),10,30)
        if(best)return this.change(best,.65,'Two blobs merged')
      }
      // Then let the empty circles around the contact shrink to make room.
      for(const give of [.75,.5]){
        const soften=(own,other)=>own.map(o=>o.side<0&&other.some(q=>far(o,q)-o.r-q.r<1.3)?this.disc({...o,r:Math.max(SMALLEST,o.r*give)}):o)
        const best=tie(soften(a,b),soften(b,a),0,24)
        if(best)return this.change(best,.65,'Two blobs merged')
      }
      for(const reach of [1.3,3]){
        const thin=(own,other)=>own.filter(o=>o.side>0||!other.some(q=>far(o,q)-o.r-q.r<reach)),best=tie(thin(a,b),thin(b,a),0,24)
        if(best)return this.change(best,.65,'Two blobs merged')
      }
    }
    // No way to join from here. Searching again every frame would be a waste.
    this.shy=.2;return false
  }
  // Where a new disc would join, and the outline it would make. Outside the
  // chamber it pulls the wall out into a lobe. Inside, it presses the wall in.
  // Too far out to join anything, it starts a blob of its own.
  plan(p,size){
    if(this.slide||this.morph||this.discs.length>=MOST)return null
    const inside=depth(this.belt,p.x,p.y),side=inside>0?-1:1
    if(-inside-size>JOIN)return this.alone(p,size)||this.attach(p,size,side)
    return this.attach(p,size,side)||(side>0?this.alone(p,size):null)
  }
  alone(p,size){
    const body=this.fresh()
    for(let r=size;r>=SMALLEST;r*=.8){
      const [x,y]=this.within(p.x,p.y,r),belt=fits([...this.discs,{x,y,r,side:1,body}])
      if(belt&&Math.min(...gaps(belt,body).values())>NEAR)return {at:this.discs.length,x,y,r,side:1,body,belt,from:{x,y,r:SEED},grow:swell,alone:true}
    }
    return null
  }
  attach(p,size,side){
    const runs=this.belt.lines.map((l,i)=>{if(l.solo)return {i,l:this.tangent(i,p),d:Math.hypot(p.x-l.ax+this.discs[i].r,p.y-l.ay)-this.discs[i].r};const b=this.bead(l,p.x,p.y,side);return {i,l,d:Math.hypot(b.x-p.x,b.y-p.y)}})
      .sort((a,b)=>a.d-b.d).slice(0,5)
    for(let r=size;r>=SMALLEST;r=r>SMALLEST&&r*.8<SMALLEST?SMALLEST:r*.8){
      const [x,y]=this.within(p.x,p.y,r)
      for(const {i,l} of runs){
        const {body}=this.discs[i],next=[...this.discs];next.splice(i+1,0,{x,y,r,side,body})
        const belt=fits(next);if(!belt)continue
        const from=this.bead(l,x,y,side)
        const grow=this.travels(next,i+1,from,{x,y,r})
        if(grow)return {at:i+1,x,y,r,side,body,belt,from,grow}
      }
      if(r===SMALLEST)break
    }
    return null
  }
  add(plan){
    const d=this.disc({...plan,...plan.from})
    d.homeX=plan.x;d.homeY=plan.y;d.size=plan.r
    this.discs.splice(plan.at,0,d);this.belt=fits(this.discs);this.moved=true
    this.slide={disc:d,x0:d.x,y0:d.y,r0:d.r,x:plan.x,y:plan.y,r:plan.r,t:0,time:.42+Math.hypot(plan.x-d.x,plan.y-d.y)*.3,adding:true,grow:plan.grow}
    this.edited=true;this.pause(REST*3)
  }
  resize(i,size){
    const d=this.discs[i];if(!d||this.slide?.disc===d)return
    d.size=clamp(size,SMALLEST,LARGEST);d.stuck=0;this.grown=d;this.pause(REST*2);this.edited=true
  }
  remove(i){
    const d=this.discs[i];if(!d||this.slide||this.morph)return false
    const mates=this.discs.filter(o=>o.body===d.body),others=this.discs.filter(o=>o!==d)
    if(mates.length===1){
      if(!others.length)return false
      this.leave(d,{x:d.x,y:d.y,r:SEED},swell);return true
    }
    // Shrink it back into the wall if there is a way. Otherwise let the wall melt.
    const belt=mates.length>2&&fits(others)
    if(belt){
      const run=belt.lines[others.indexOf(this.discs[this.belt.prev[i]])],to=this.bead(run,d.x,d.y,d.side)
      const grow=this.travels(this.discs,i,to,d)
      if(grow){this.leave(d,to,grow);return true}
    }
    const rest=this.rest(d,false);if(!rest)return false
    if(this.held>=0){this.held=-1;this.mode=''}
    return this.change([...this.others(d.body),...rest.map(o=>[o,o.body])],.5,'')
  }
  leave(d,to,grow){
    if(this.held>=0){this.held=-1;this.mode=''}
    this.slide={disc:d,x0:d.x,y0:d.y,r0:d.r,x:to.x,y:to.y,r:to.r,t:0,time:.45,leaving:true,grow}
    this.pause(REST*2)
  }
  pull(d){
    const rest=this.discs.filter(o=>o!==d),belt=fits(rest)
    if(belt){this.discs=rest;this.belt=belt;this.moved=true;this.touched()}
    else{d.homeX=d.x;d.homeY=d.y;d.size=Math.max(SMALLEST,d.r)}
  }
  // One candidate a frame keeps the search invisible.
  compose(){
    const i=Math.random()*this.discs.length|0,d=this.discs[i]
    if(d===this.last||this.morph)return
    // Breathe around where the disc was put, so the drawing stays itself.
    const turn=Math.random()*Math.PI*2,sway=.25+Math.random()*.5
    const x=d.restX+Math.cos(turn)*sway,y=d.restY+Math.sin(turn)*sway,distance=Math.hypot(x-d.homeX,y-d.homeY)
    if(distance<.4)return
    const [ix,iy]=this.within(x,y,d.r);if(ix!==x||iy!==y)return
    if(this.discs.some(o=>o!==d&&o.body===d.body&&Math.hypot(o.homeX-x,o.homeY-y)<o.r+d.r-.02))return
    const rest=this.discs.map(d=>({...d,x:d.homeX,y:d.homeY})),after=swap(rest,i,{x,y}),next=fits(after)
    if(!next||next.area<this.nominal*.78||next.area>this.nominal*1.3)return
    if(next.arcs.some(a=>a.sweep<.3))return
    // Drifting never brings two blobs together. That is left to whoever is dragging.
    const apart=Math.min(...gaps(next,d.body).values())
    if(apart<APART&&apart<Math.min(...gaps(this.belt,d.body).values()))return
    if(!this.edited){
      // Left alone, a lobe never slides off an edge it was drawn inside.
      const {x0,y0,x1,y1}=this.sheet.page,over=(u,v)=>[x0+.15-u+d.r,u+d.r-x1+.15,y0+.15-v+d.r,v+d.r-y1+.15].map(n=>Math.max(0,n))
      const drawn=over(d.restX,d.restY)
      if(d.side>0&&over(x,y).some((n,k)=>n>drawn[k]+.001))return
      if(this.clearing>0&&clearance(next,this.sheet.text)<this.clearing-.001)return
    }
    if(!this.clear(i,x,y))return
    d.homeX=x;d.homeY=y;this.last=d
    this.slide={disc:d,x0:d.x,y0:d.y,r0:d.r,x,y,r:d.size,t:0,time:.8+distance*.9,shape:ease}
  }
  step(dt,pointer,still=false){
    const {discs}=this
    this.moved=false
    if(this.slide)this.slide.t=Math.min(1,this.slide.t+dt/this.slide.time)
    else if(this.held<0&&!this.calm&&!still){
      this.wait-=dt
      if(this.wait<0)this.compose()
      if(this.slide)this.wait=REST
    }
    const slide=this.slide
    const goals=discs.map((d,i)=>{
      let x=d.homeX,y=d.homeY,r=d.size,rate=9,grow=14
      if(i===this.held&&pointer){
        if(this.mode==='rim')r=d.size=clamp(Math.hypot(pointer.x-d.x,pointer.y-d.y)+this.grip.r,SMALLEST,LARGEST),x=d.x,y=d.y,grow=24
        else if(this.mode==='move'){x=pointer.x+this.grip.x;y=pointer.y+this.grip.y;rate=22}
        else{x=d.x;y=d.y}
      }else if(slide?.disc===d){
        const t=slide.t,k=(slide.shape||(v=>v))(t),grown=slide.grow||swell,g=slide.leaving?1-grown(1-t):grown(t)
        x=slide.x0+(slide.x-slide.x0)*k;y=slide.y0+(slide.y-slide.y0)*k;r=slide.r0+(slide.r-slide.r0)*g;rate=grow=30
      }else if(pointer&&!this.calm&&!still){
        const dx=pointer.x-x,dy=pointer.y-y,distance=Math.hypot(dx,dy)
        const pull=Math.max(0,1-distance/REACH)**2*LEAN*Math.min(1,distance*4)*clamp((this.room-NEAR)/.2,0,1)
        if(distance>.001){x+=dx/distance*pull;y+=dy/distance*pull}
      }
      if(slide?.disc!==d)[x,y]=this.within(x,y,Math.max(r,d.r))
      const k=1-Math.exp(-rate*dt);let mx=(x-d.x)*k,my=(y-d.y)*k
      const far=Math.hypot(mx,my),most=SPEED*dt
      if(far>most){mx*=most/far;my*=most/far}
      const mr=clamp((r-d.r)*(1-Math.exp(-grow*dt)),-most*.6,most*.6)
      return [mx,my,mr]
    })
    const before=discs.map(d=>[d.x,d.y,d.r]),idle=g=>Math.abs(g[0])+Math.abs(g[1])+Math.abs(g[2])<2e-5
    if(!goals.every(idle)){
      const all=discs.map((d,i)=>({...d,x:d.x+goals[i][0],y:d.y+goals[i][1],r:d.r+goals[i][2]})),belt=fits(all)
      if(belt){this.belt=belt;all.forEach((d,i)=>{const o=discs[i];o.x=d.x;o.y=d.y;o.r=d.r;o.stuck=0})}
      else for(let i=0;i<discs.length;i++){
        if(idle(goals[i]))continue
        const [mx,my,mr]=goals[i],d=discs[i],u=(mx+my)*.5,v=(mx-my)*.5
        // Hard contact: move along whatever direction is still open.
        let free=false
        for(const [x,y,r] of [[mx,my,mr],[mx,my,0],[0,0,mr],[mx*.5,my*.5,0],[mx,0,0],[0,my,0],[u,u,0],[v,-v,0]]){
          if(Math.abs(x)+Math.abs(y)+Math.abs(r)<1e-5)continue
          const belt=fits(swap(discs,i,{x:d.x+x,y:d.y+y,r:d.r+r}))
          if(belt){d.x+=x;d.y+=y;d.r+=r;this.belt=belt;free=true;break}
        }
        d.stuck=free?0:d.stuck+dt
        // Something solid is in the way for good, so stop asking.
        if(d.stuck>.35&&i!==this.held&&slide?.disc!==d){d.homeX=d.x;d.homeY=d.y;d.size=Math.max(SMALLEST,d.r);d.stuck=0}
      }
    }
    discs.forEach((d,i)=>{d.vx=(d.x-before[i][0])/dt;d.vy=(d.y-before[i][1])/dt;d.vr=(d.r-before[i][2])/dt})
    this.moved=discs.some(d=>d.vx||d.vy||d.vr)
    if(slide?.t===1){
      this.slide=null
      if(slide.leaving)this.pull(slide.disc)
      else if(slide.adding)this.touched()
    }
    this.shy=Math.max(0,this.shy-dt)
    if(this.morph)this.melt(dt)
    else this.join(pointer,dt)
    const several=this.discs.some(d=>d.body!==this.discs[0].body)
    if(!several)this.room=Infinity
    else if(this.moved||this.room===Infinity)this.room=Math.min(...[...new Set(this.discs.map(d=>d.body))].flatMap(b=>[...gaps(this.belt,b).values()]))
  }
  // See whether what is being dragged or resized should break away or join.
  join(pointer,dt){
    const d=this.discs[this.held]
    if(d&&pointer&&this.mode==='move'){
      const [x,y]=this.within(pointer.x+this.grip.x,pointer.y+this.grip.y,d.r),alone=this.discs.every(o=>o===d||o.body!==d.body)
      if(!alone&&this.part(d,{x,y},dt))return
      this.meet(d,Math.hypot(x-d.x,y-d.y))
    }else{
      const g=d&&this.mode==='rim'?d:this.grown
      if(!g||!this.discs.includes(g)){this.grown=null;return}
      const push=g.size-g.r;if(Math.abs(push)<.003&&g!==d){this.grown=null;return}
      if(push>0)this.meet(g,push*2)
    }
  }
  set(){this.morph=null;this.moved=true}
  melt(dt){
    const m=this.morph,k=m.k;m.t=Math.min(1,m.t+dt/m.time);m.k=ease2(m.t);m.rate=(m.k-k)/dt
    m.belt=wind(m.list.map(([d,body])=>({...d,body})))||m.belt
    m.discs=m.list.map(([d])=>d);this.moved=true
    if(m.t===1)this.morph=null
  }
}
