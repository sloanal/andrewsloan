import {Fluid,CELLS,MARGIN} from './fluid.js'

// A crowd of living things in a dish. Three sorts of body share one set of circles:
//   cells   one circle each. The larger ones have an outline that gives, held as a
//           ring of distances from the middle, so they dent, bulge and wobble.
//   slugs   up to eight circles tied together and drawn as one smooth skin: worms,
//           tubes, lumps and things with arms.
//   specks  small hard beads that fill the gaps.
// Sinew grows between neighbours and lets go again when they drift apart.
const LIMIT=620,LINES=1300,TURNS=4,STEPS=2,CROWD=.64,SMALL=.105,KNOTS=9,MOST_SLUGS=70
export const LINE=12,CELL=32,SLUG=32,RING=16
const TAU=Math.PI*2,any=list=>list[Math.random()*list.length|0],between=(a,b)=>a+Math.random()*(b-a)
// What each creature is, by number, to match the drawing in creatures.js.
const BIG=[1,2,4,7,9,14,19,20,22,24,25,14,19,24,20,22,16,11,17,23],MID=[14,14,1,2,3,5,6,7,8,9,12,13,16,18,19,19,20,20,22,22,23,24,24,25,25,0],WEE=[0,6,10,14,14,21,21,22,22,25,25,20,2],DOT=[15,15,15,21,25]
// Which colours suit which creature.
const DRESS={0:[0,14,1],1:[1,2,13,6],2:[3,8,14,10],3:[8,14,3],4:[6,13,0],5:[2,11,3],6:[14,0,9],7:[8,14,5,7],8:[9,13,6],9:[9,14,10,4],10:[10,14,0,11],11:[11,3,8,2],12:[14,8,12],13:[13,1,3],14:[12,12,12,4,12],15:[10,14,13,0,12,11],16:[14,8,13,3],17:[11,4,8],18:[11,2,13],19:[11,10,14,11,10,14,8],20:[13,13,8,14],21:[14,10,13,11],22:[10,9,14,13,12],23:[13,11,14,10],24:[10,14,9,12],25:[11,9,8,12,13]}
// How far each gives: 0 is a pebble, 1 is a yolk.
const GIVE={0:.35,1:.6,2:.12,3:.10,4:.55,5:.45,6:.6,7:.75,8:.4,9:.85,11:.8,12:.15,13:.3,14:.5,16:.7,17:.3,18:.05,19:.8,20:.9,22:1,23:.95,24:.9,25:1}
// How high it stands, and how much shows through it. More than half of those that
// can lie flat do, and the tall ones ride over them.
const TALL={0:[.2,.6],1:[.25,.8],2:[.5,.8],3:[.2,.5],4:[.3,.9],5:[.8,1],6:[.6,1],7:[.3,.8],8:[.5,1],9:[.4,.9],10:[.2,.9],11:[.4,.8],12:[.3,.7],13:[.2,.6],14:[.15,.55],15:[.15,1],16:[.1,.3],17:[.4,.7],18:[.8,1],19:[.3,.9],20:[.3,.7],21:[.8,1],22:[.5,1],23:[.2,.6],24:[.2,.6],25:[.5,1]}
const ROUND=[5,6,8,18,21]
const CLEAR={1:[0,.4],4:[.2,.8],5:[.5,.9],7:[0,.4],8:[0,.3],9:[.2,.7],11:[.6,.9],16:[0,.4],19:[0,.35],22:[.35,.8],23:[.55,.85],24:[.3,.7],25:[.9,1]}
const SORTS=[{part:.25,from:.23,to:.40,kinds:BIG},{part:.24,from:.105,to:.21,kinds:MID},{part:.10,from:.045,to:.095,kinds:WEE},{part:.045,from:.018,to:.038,kinds:DOT},{part:.365}]
// Slugs, by look: which colours, how clear, and how often.
const LOOKS=[{look:0,often:6,dress:[10,14,11,8],clear:[0,0]},{look:1,often:4,dress:[10,9,13],clear:[.1,.4]},{look:2,often:4,dress:[10,14,9],clear:[.3,.6]},{look:3,often:5,dress:[13,13,8],clear:[0,.2]},{look:4,often:5,dress:[11,9,12,13],clear:[.85,1]},{look:5,often:3,dress:[8,14,3],clear:[.4,.7]},{look:6,often:3,dress:[11,10,14],clear:[0,.2]}]
const DECK=LOOKS.flatMap(l=>Array(l.often).fill(l))

// Dealt like cards, so no creature comes round again until the rest have been.
const deck=()=>{const left=new Map();return list=>{let l=left.get(list);if(!l?.length)left.set(list,l=[...list].sort(()=>Math.random()-.5));return l.pop()}}

export class Pond extends Fluid{
  fill(inlets,discs){
    this.deal=deck();this.springs=inlets||discs;this.scale=Math.max(1,Math.sqrt(this.area/CELLS/CELLS/30))
    this.count=0;this.have=[0,0,0,0,0];this.ropes=[];this.links=[];this.slugs=[];this.lineCount=this.slugCount=0;this.clock=Math.random()*90
    const f=n=>new Float32Array(LIMIT*n)
    this.p=f(2);this.was=f(2);this.v=f(2);this.old=f(2);this.r=f(1);this.full=f(1);this.wide=f(1);this.angle=f(1);this.spin=f(1);this.press=f(3);this.bend=f(2)
    this.stir_=f(1);this.near=f(1);this.roll=f(1);this.gust=f(1);this.movers=new Map();this.kind=new Uint8Array(LIMIT);this.dress=new Uint8Array(LIMIT);this.seed=f(1);this.sort=new Uint8Array(LIMIT)
    this.give=f(1);this.tall=f(1);this.clear=f(1);this.live_=f(1);this.team=new Int32Array(LIMIT);this.place_=new Int32Array(LIMIT)
    // Outlines: where each distance is, where it wants to be, and how fast it is going.
    this.ring=f(RING);this.rest=f(RING);this.rate=f(RING)
    this.id=new Int32Array(LIMIT);this.names=0;this.next=new Int32Array(LIMIT)
    this.out=f(CELL);this.lines=new Float32Array(LINES*LINE);this.skins=new Float32Array(MOST_SLUGS*SLUG);this.hand=null
    // For people who prefer things still, everyone is already in place.
    this.live=1;this.still=-9;if(!inlets){for(let k=0;k<240;k++)this.advance(1/30,0);this.v.fill(0)}this.still=1.9
    this.write()
  }
  get packing(){return 1}
  measure(...walls){
    super.measure(...walls);this.still=0
    // How far each circle has come since last time.
    const now=new Map();for(const d of walls[1]){now.set(d,[d.x,d.y,d.r]);const l=this.stood?.get(d);if(!l)continue;const far=Math.hypot(d.x-l[0],d.y-l[1])+Math.abs(d.r-l[2]);if(far>1e-4)this.movers?.set(d,(this.movers.get(d)||0)+far)}
    this.stood=now
  }
  // Distance to the wall in the lattice's own units.
  deep(x,y){
    const gx=Math.max(1,Math.min(this.gx-3,(x+MARGIN)*CELLS)),gy=Math.max(1,Math.min(this.gy-3,(y+MARGIN)*CELLS))
    return this.sample(this.wall,gx,gy)/CELLS
  }
  add(x,y,r,sort,kind,dress,seed,team=0){
    const n=this.count++,k=RING*n
    this.p[n*2]=x;this.p[n*2+1]=y;this.v[n*2]=this.v[n*2+1]=0;this.old[n*2]=this.old[n*2+1]=0;this.full[n]=r;this.r[n]=r*.2
    this.angle[n]=Math.random()*TAU;this.spin[n]=(Math.random()-.5)*(sort<2?.4:1.2);this.press.fill(0,n*3,n*3+3);this.bend[n*2]=this.bend[n*2+1]=0
    this.kind[n]=kind;this.dress[n]=dress;this.seed[n]=seed;this.sort[n]=sort;this.stir_[n]=this.near[n]=this.roll[n]=this.gust[n]=0;this.id[n]=++this.names;this.team[n]=team
    const tall=TALL[kind]||[.6,1],clear=CLEAR[kind]||[0,0];this.tall[n]=sort<4&&!ROUND.includes(kind)&&Math.random()<.52?between(.03,.17):between(...tall);this.clear[n]=between(...clear)
    this.give[n]=sort<2?(GIVE[kind]??.4)*between(.75,1.1):0
    this.rate.fill(0,k,k+RING);this.shape(n);for(let i=0;i<RING;i++)this.ring[k+i]=this.rest[k+i]
    if(!team)this.have[sort]+=r*r*Math.PI
    // Plumes for the comets, a few long threads for the jellies.
    if(kind===17||kind===11&&r>.15){
      const many=kind===17?17:7,long=r*(kind===17?between(1.6,2.4):between(1.0,1.6)),fan=kind===17?1.7:1.1
      for(let k=0;k<many;k++){const t=many>1?k/(many-1)-.5:0;this.rope(n,t*fan,long*(1-.35*Math.abs(t)*2)*between(.85,1.1),dress,k)}
    }
    return n
  }
  // The outline a cell comes back to. The soft ones are never quite round: beans,
  // pears and lopsided things, some of them slowly changing their minds.
  shape(n){
    const k=RING*n,g=this.give[n],s=this.seed[n]*50
    if(!g){for(let i=0;i<RING;i++)this.rest[k+i]=1;this.wide[n]=1;return}
    const alive=this.clock*(.10+.22*(s*7%1)),a=Math.max(0,g-.25)*.30*(.4+s*3%1),b=Math.max(0,g-.3)*.20*(s*5%1),c=Math.max(0,g-.4)*.14*(s*11%1);let sum=0
    for(let i=0;i<RING;i++){
      const t=i/RING*TAU,q=1+a*Math.cos(2*t+s)+b*Math.cos(3*t+s*2+alive)+c*Math.cos(4*t+s*3-alive*1.3)+a*.4*Math.cos(t+s*4+alive*.5);this.rest[k+i]=q;sum+=q*q
    }
    const even=1/Math.sqrt(sum/RING);let most=1;for(let i=0;i<RING;i++){this.rest[k+i]*=even;most=Math.max(most,this.rest[k+i])}
    this.wide[n]=most*1.12
  }
  rope(n,at,long,dress,k){
    const x=new Float32Array(KNOTS*4)
    for(let i=0;i<KNOTS;i++){x[i*4]=x[i*4+2]=this.p[n*2];x[i*4+1]=x[i*4+3]=this.p[n*2+1]}
    this.ropes.push({id:this.id[n],n,at,long,dress,phase:k*.7,x})
  }
  spawn(sort){
    if(sort===4)return this.slug()
    const {from,to,kinds}=SORTS[sort],r=between(from,to)*this.scale,spot=this.place(r);if(!spot)return false
    const kind=this.deal(kinds);this.add(spot[0],spot[1],r,sort,kind,this.deal(DRESS[kind]),Math.random());return true
  }
  // Anywhere there is room, and as clear of the others as can be found.
  place(r){
    let best=null,most=-9
    for(let tries=0,found=0;tries<90&&found<9;tries++){
      let x,y
      if(tries<4){const s=any(this.springs),a=Math.random()*TAU,d=Math.sqrt(Math.random())*Math.max(.05,s.r*1.1-r);x=s.x+Math.cos(a)*d;y=s.y+Math.sin(a)*d}
      else{x=Math.random()*this.gx/CELLS-MARGIN;y=Math.random()*this.gy/CELLS-MARGIN}
      if(this.deep(x,y)<r*.9)continue
      let gap=.4;for(let i=0;i<this.count;i++)gap=Math.min(gap,Math.hypot(this.p[i*2]-x,this.p[i*2+1]-y)-this.full[i]-r)
      found++;if(gap>most){most=gap;best=[x,y]}
    }
    return best
  }
  // Something with no middle: a row of circles for a worm, or a ring of them round
  // one for a lump with arms.
  slug(){
    if(this.slugs.length>=MOST_SLUGS)return false
    const style=this.deal(DECK),{look}=style,star=look===3?Math.random()<.75:look===4||look===5?Math.random()<.5:look===2?Math.random()<.4:Math.random()<.12
    const size=this.scale*(Math.random()<.35?1.35:1)*between(.75,1.15),many=star?5+Math.random()*4|0:4+Math.random()*5|0
    if(this.count+many>LIMIT)return false
    const r=[],ties=[],home=[[0,0]],base=(star?between(.085,.13):look===0?between(.034,.066):between(.05,.088))*size
    if(star){
      r.push(base*(look===3?1.05:1.25));let turn=Math.random()*TAU
      for(let i=1;i<many;i++){
        const q=base*(look===3?between(.7,1.05):between(.38,.8)),far=(r[0]+q)*(look===3?.70:between(.75,1.15));turn+=TAU/(many-1)*between(.75,1.25)
        r.push(q);home.push([Math.cos(turn)*far,Math.sin(turn)*far])
      }
    }else{
      // Fat at the ends, or tapering, and always bent somewhere.
      const swell=Math.random(),taper=Math.random()<.35,step=base*(look===3?1.35:1.75);let turn=Math.random()*TAU,curl=(Math.random()-.5)*1.1
      for(let i=0;i<many;i++){
        const t=i/(many-1);r.push(base*(taper?1.25-.75*t:1+(swell<.6?.55*(Math.abs(t-.5)*2)**3:.30*Math.sin(i*2.1+swell*30))));if(i)home.push([home[i-1][0]+Math.cos(turn)*step,home[i-1][1]+Math.sin(turn)*step]);turn+=curl;if(Math.random()<.35)curl=-curl*between(.6,1.2)
      }
    }
    const cx=home.reduce((s,h)=>s+h[0],0)/many,cy=home.reduce((s,h)=>s+h[1],0)/many,spot=this.place(base*1.2);if(!spot)return false
    const team=++this.names,dress=this.deal(style.dress),seed=Math.random(),ids=[],firm=look===0?.5:look===4?.12:look===3?.35:.25
    for(let i=0;i<many;i++){const n=this.add(spot[0]+(home[i][0]-cx)*.3,spot[1]+(home[i][1]-cy)*.3,r[i],4,99,dress,seed,team);this.place_[n]=i;ids.push(this.id[n])}
    const far=(i,j)=>Math.hypot(home[i][0]-home[j][0],home[i][1]-home[j][1])
    if(star)for(let i=1;i<many;i++){ties.push([0,i,far(0,i),.8]);const j=i%(many-1)+1;if(j!==i)ties.push([i,j,far(i,j),firm])}
    else for(let i=1;i<many;i++){ties.push([i-1,i,far(i-1,i),.9]);if(i>1)ties.push([i-2,i,far(i-2,i),firm])}
    const size_=r.reduce((s,q)=>s+q*q*(star?2.0:3.1),0);this.have[4]+=size_
    const tall=Math.random()<.5?between(.05,.2):between(.35,look===4||look===6?1:.75);for(const id of ids)this.tall[this.count-1-(ids[many-1]-id)]=tall
    this.slugs.push({team,tall,ids,at:[],ties,star,look,dress,seed,clear:between(...style.clear),size:size_,grown:.2});return true
  }
  lose(i){
    if(this.team[i]){
      const o=this.slugs.find(o=>o.team===this.team[i]);this.slugs=this.slugs.filter(s=>s!==o);if(o)this.have[4]-=o.size
      const t=this.team[i];for(let k=this.count-1;k>=0;k--)if(this.team[k]===t)this.drop(k)
    }else{this.have[this.sort[i]]-=Math.PI*this.full[i]**2;this.drop(i)}
  }
  drop(i){
    const n=--this.count,id=this.id[i];this.ropes=this.ropes.filter(o=>o.id!==id);this.links=this.links.filter(o=>o.a!==id&&o.b!==id)
    if(i===n)return
    for(const [list,w] of [[this.p,2],[this.v,2],[this.old,2],[this.r,1],[this.full,1],[this.wide,1],[this.angle,1],[this.spin,1],[this.press,3],[this.bend,2],[this.stir_,1],[this.near,1],[this.roll,1],[this.gust,1],[this.kind,1],[this.dress,1],[this.seed,1],[this.sort,1],[this.id,1],[this.team,1],[this.place_,1],[this.give,1],[this.tall,1],[this.clear,1],[this.ring,RING],[this.rest,RING],[this.rate,RING]])list.copyWithin(i*w,n*w,n*w+w)
    const moved=this.id[i];for(const o of this.ropes)if(o.id===moved)o.n=i
  }
  advance(elapsed,strength=1){
    if(!this.r)return
    this.live=strength
    // For people who prefer things still: settle after the walls move, then hold.
    if(!strength&&(this.still+=elapsed)>2)return
    // They only hurry when the wall beside them does, or a hand goes through them.
    const fade=Math.exp(-elapsed*5),movers=[...this.movers].map(([d,far])=>[d.x,d.y,d.r,Math.min(4,far/Math.max(elapsed,.004))]);this.movers.clear()
    for(let i=0;i<this.count;i++){let g=this.gust[i]*fade;for(const [x,y,r,s] of movers)g=Math.max(g,s*Math.exp(-Math.max(0,Math.hypot(this.p[i*2]-x,this.p[i*2+1]-y)-r-this.r[i])*5));this.gust[i]=g}
    this.world=this.area/CELLS/CELLS;this.clock+=elapsed*(strength?1:0)
    const room=this.world*CROWD
    // The large ones go first, and the rest find places between them.
    for(let n=0;n<4;n++){
      const short=[0,4,1,2,3].filter(s=>this.have[s]<room*SORTS[s].part*(s===0?.97:1));if(!short.length||this.count>=LIMIT-8)break
      this.spawn(n<2?short[0]:any(short))
    }
    const held=this.have.reduce((a,b)=>a+b)
    if(held>room*1.07)for(let n=0,out=0;n<30&&out<2&&this.count;n++){const i=Math.random()*this.count|0;if(this.have[this.sort[i]]>room*SORTS[this.sort[i]].part){this.lose(i);out++}}
    // Whatever has been left behind outside the walls is let go.
    for(let i=this.count-1;i>=0;i--)if(i<this.count&&this.deep(this.p[i*2],this.p[i*2+1])<-.12)this.lose(i)
    this.seat()
    const dt=Math.min(elapsed,1/30)/STEPS
    for(let s=0;s<STEPS;s++)this.settle(dt)
    this.tie(elapsed);this.sway(Math.min(elapsed,1/30));this.write()
  }
  // Bodies move about in their lists, so look up where each slug's circles are.
  seat(){
    const where=this.where=new Map();for(let i=0;i<this.count;i++)where.set(this.id[i],i)
    for(const o of this.slugs)o.at=o.ids.map(id=>where.get(id))
  }
  // How far out the edge is in one direction.
  edge(i,turn){
    if(!this.give[i])return this.r[i]
    const t=((turn-this.angle[i])/TAU*RING%RING+RING)%RING,a=t|0,k=i*RING,u=t-a;return this.r[i]*(this.ring[k+a%RING]*(1-u)+this.ring[k+(a+1)%RING]*u)
  }
  // Press a dent into one side.
  dent(i,turn,depth,spread){
    const {ring,rate}=this,k=i*RING,t=(turn-this.angle[i])/TAU*RING,much=depth/this.r[i]
    for(let n=0;n<RING;n++){let d=((n-t)%RING+RING)%RING;if(d>RING/2)d=RING-d;d*=TAU/RING;const w=Math.exp(-d*d/spread/spread);if(w<.03)continue;ring[k+n]=Math.max(.42,ring[k+n]-much*w);rate[k+n]-=much*w*2.2}
  }
  settle(dt){
    const {p,was,v,old,r,full,wide,press,next,count,angle,spin,stir_,give,team,place_,tall,near,roll,gust}=this,t=this.clock,hand=this.nudge,pull=hand&&hand[2]>.05
    const hx=pull&&this.hand?(hand[0]-this.hand[0])/(dt*STEPS):0,hy=pull&&this.hand?(hand[1]-this.hand[1])/(dt*STEPS):0
    for(let i=0;i<count;i++){
      const a=i*2,b=a+1,x=p[a],y=p[b],s=this.seed[i]*TAU,size=full[i]
      // Slow water, and a little purpose of their own.
      let fx=.30*(Math.cos(y*1.5+t*.21+Math.sin(x*.8-t*.1)*1.4)+.5*Math.sin(y*2.7-t*.3+x)),fy=.30*(Math.sin(x*1.4-t*.18+Math.cos(y+t*.12)*1.4)+.5*Math.cos(x*2.6+t*.25-y))
      // A worm pulls itself along by bending: each part a little behind the last.
      const lag=team[i]?place_[i]*.85:0,way=s*7+t*(.12+.2*this.seed[i])+Math.sin(t*(team[i]?1.1:.5)+s*3-lag)*(team[i]?1.5:1),go=(.10+.16*Math.max(0,Math.sin(t*1.7+s*5-lag)))/(.6+size*3)*(team[i]?1.7:1);fx+=Math.cos(way)*go*2;fy+=Math.sin(way)*go*2
      if(pull){
        const dx=x-hand[0],dy=y-hand[1],q=dx*dx+dy*dy,k=hand[2]*Math.exp(-q*9),d=Math.sqrt(q)||1
        fx+=(hx*2.4+dx/d*2.2)*k;fy+=(hy*2.4+dy/d*2.2)*k;const much=Math.min(1,k*(.10+Math.hypot(hx,hy)*.5));stir_[i]=Math.max(stir_[i],much);near[i]=Math.max(near[i],much)
      }
      v[a]+=fx*dt*this.live;v[b]+=fy*dt*this.live;was[a]=x;was[b]=y;p[a]+=v[a]*dt;p[b]+=v[b]*dt
      // Swell to full size, or draw in a little where there is no room.
      const free=Math.max(this.deep(x,y)*(give[i]?1.15:1.04),size*(team[i]?.55:.4));r[i]+=(Math.min(size,free)-r[i])*Math.min(1,dt*(r[i]<free?2.6:7))
      press[i*3]*=.4;press[i*3+1]*=.4;press[i*3+2]*=.4
    }
    const cell=SMALL*this.scale*2,wide_=Math.ceil(this.gx/CELLS/cell)+3,high=Math.ceil(this.gy/CELLS/cell)+3
    if(!this.first||this.first.length<wide_*high)this.first=new Int32Array(wide_*high)
    const {first}=this,col=x=>Math.max(1,Math.min(wide_-2,(x+MARGIN)/cell+1|0)),row=y=>Math.max(1,Math.min(high-2,(y+MARGIN)/cell+1|0))
    first.fill(-1);const large=[]
    for(let i=0;i<count;i++){if(r[i]*wide[i]>cell*.5){large.push(i);continue}const n=row(p[i*2+1])*wide_+col(p[i*2]);next[i]=first[n];first[n]=i}
    const meet=(i,j)=>{
      if(team[i]&&team[i]===team[j])return
      const step=Math.abs(tall[i]-tall[j]),under=1-.34*Math.max(0,Math.min(1,(step-.22)*3)),dx=p[j*2]-p[i*2],dy=p[j*2+1]-p[i*2+1],far=(r[i]*wide[i]+r[j]*wide[j])*under,q=dx*dx+dy*dy
      if(q>=far*far||q<1e-12)return
      const d=Math.sqrt(q),soft=give[i]+give[j];let ri=r[i],rj=r[j],turn=0
      if(soft){turn=Math.atan2(dy,dx);ri=this.edge(i,turn);rj=this.edge(j,turn+Math.PI)}
      const over=(ri+rj)*under-d;if(over<=0)return
      // Part of the way they shove each other aside, and part of it they give.
      let hold=1
      if(soft){
        const yield_=Math.min(.72,Math.max(give[i],give[j])*.72);hold=1-yield_
        if(give[i])this.dent(i,turn,over*yield_*give[i]/soft,.30+.55*Math.min(1,rj/ri));if(give[j])this.dent(j,turn+Math.PI,over*yield_*give[j]/soft,.30+.55*Math.min(1,ri/rj))
      }
      const push=over*hold/d*.92,mi=r[i]*r[i],mj=r[j]*r[j],ki=mj/(mi+mj),kj=1-ki
      p[i*2]-=dx*push*ki;p[i*2+1]-=dy*push*ki;p[j*2]+=dx*push*kj;p[j*2+1]+=dy*push*kj
      const xx=dx*dx/q,xy=dx*dy/q,yy=dy*dy/q,ei=over/r[i]*ki,ej=over/r[j]*kj
      press[i*3]+=xx*ei;press[i*3+1]+=xy*ei;press[i*3+2]+=yy*ei;press[j*3]+=xx*ej;press[j*3+1]+=xy*ej;press[j*3+2]+=yy*ej
    }
    const lean=(x,y)=>{const e=.05;return [(this.deep(x+e,y)-this.deep(x-e,y))/(2*e),(this.deep(x,y+e)-this.deep(x,y-e))/(2*e)]}
    for(let turn=0;turn<TURNS;turn++){
      for(let a=0;a<large.length;a++){
        const i=large[a];for(let b=a+1;b<large.length;b++)meet(i,large[b])
        const reach=r[i]*wide[i]+cell*.5,x0=col(p[i*2]-reach),x1=col(p[i*2]+reach),y0=row(p[i*2+1]-reach),y1=row(p[i*2+1]+reach)
        for(let gy=y0;gy<=y1;gy++)for(let gx=x0;gx<=x1;gx++)for(let j=first[gy*wide_+gx];j>=0;j=next[j])meet(i,j)
      }
      for(let gy=1;gy<high-1;gy++)for(let gx=1;gx<wide_-1;gx++)for(let i=first[gy*wide_+gx];i>=0;i=next[i]){
        for(let j=next[i];j>=0;j=next[j])meet(i,j)
        for(let k=0;k<4;k++)for(let j=first[(gy+(k>0?1:0))*wide_+gx+(k===0?1:k-2)];j>=0;j=next[j])meet(i,j)
      }
      for(const o of this.slugs)for(const [m,n,long,firm] of o.ties){
        const i=o.at[m],j=o.at[n],grown=(r[i]+r[j])/(full[i]+full[j]),dx=p[j*2]-p[i*2],dy=p[j*2+1]-p[i*2+1],d=Math.hypot(dx,dy)||1,push=(d-long*grown)/d*.5*firm
        p[i*2]+=dx*push;p[i*2+1]+=dy*push;p[j*2]-=dx*push;p[j*2+1]-=dy*push
      }
      for(let i=0;i<count;i++){
        const x=p[i*2],y=p[i*2+1],d=this.deep(x,y);if(d>=r[i]*wide[i])continue
        if(give[i]){
          // Pressed to the glass, a soft one flattens along it.
          const g=give[i]*.75;let sx=0,sy=0,most=0
          for(let k=0;k<RING;k++){
            const a=angle[i]+k/RING*TAU,l=r[i]*this.ring[i*RING+k],ex=x+Math.cos(a)*l,ey=y+Math.sin(a)*l,o=-this.deep(ex,ey);if(o<=0)continue
            const s=Math.max(.42,this.ring[i*RING+k]-Math.min(o,.1)*g/r[i]);this.rate[i*RING+k]-=(this.ring[i*RING+k]-s)*2;this.ring[i*RING+k]=s
            if(o>most){most=o;const [nx,ny]=lean(ex,ey);sx=nx;sy=ny}
          }
          const l=Math.hypot(sx,sy);if(l>.05){const push=Math.min(most*(1-g*.8),.12)*Math.min(1,l*l)/l;p[i*2]+=sx*push;p[i*2+1]+=sy*push}
          continue
        }
        if(d>=r[i])continue
        // Midway between two walls there is no way to go, so do not fidget.
        const [nx,ny]=lean(x,y),l=Math.hypot(nx,ny);if(l<.05)continue
        const push=Math.min(r[i]-d,.14)*Math.min(1,l*l)/l;p[i*2]+=nx*push;p[i*2+1]+=ny*push
        const k=Math.min(.5,(r[i]-d)/r[i])/(l*l);press[i*3]+=nx*nx*k;press[i*3+1]+=nx*ny*k;press[i*3+2]+=ny*ny*k
      }
    }
    const keep=Math.exp(-2.6*dt),most=5
    // Being squeezed between walls and neighbours can throw a body, or whip a long
    // one round like a propeller. Whatever the squeeze, they go at their own pace.
    for(const o of this.slugs)this.steady(o,dt)
    for(let i=0;i<count;i++){
      const a=i*2,b=a+1,dx=p[a]-was[a],dy=p[b]-was[b],d=Math.hypot(dx,dy),stuck=Math.max(0,r[i]*.3-this.deep(p[a],p[b]))
      const pace=(.30+gust[i]*1.1+near[i]*1.6+stuck*14)*dt;if(d>pace){p[a]=was[a]+dx*pace/d;p[b]=was[b]+dy*pace/d}
      near[i]*=Math.exp(-dt*3)
    }
    for(let i=0;i<count;i++){
      const a=i*2,b=a+1;let vx=(p[a]-was[a])/dt*keep,vy=(p[b]-was[b])/dt*keep;const speed=Math.hypot(vx,vy)
      if(speed>most){vx*=most/speed;vy*=most/speed}
      // Being pushed about by neighbours should not add up to a shiver.
      const calm=speed<.12?.80:1;vx*=calm;vy*=calm
      const top=.30+near[i]*.35,turn=spin[i]*.35*this.live+(vx*Math.sin(angle[i]*.5)-vy*Math.cos(angle[i]*.5))*.35/(.3+full[i]*4);roll[i]+=(Math.max(-top,Math.min(top,turn))-roll[i])*Math.min(1,dt*3);angle[i]+=roll[i]*dt
      v[a]=vx;v[b]=vy;stir_[i]=Math.max(stir_[i]*Math.exp(-dt*1.1),Math.min(1,(speed-.35)*.7))
      if(give[i])this.wobble(i,dt,vx-old[a],vy-old[b])
      else{
        // How hard, and from which side, a firm one is being squeezed.
        const xx=press[i*3],xy=press[i*3+1],yy=press[i*3+2],k=Math.min(1,dt*9)
        let bx=(xx-yy)*1.6,by=2*xy*1.6;const l=Math.hypot(bx,by),top=.17;if(l>top){bx*=top/l;by*=top/l}
        this.bend[a]+=(bx-this.bend[a])*k;this.bend[b]+=(by-this.bend[b])*k
      }
      old[a]=vx;old[b]=vy
    }
    if(pull)this.hand=[hand[0],hand[1]];else this.hand=null
  }
  // Take out of a slug whatever turning is more than it could do by itself.
  steady(o,dt){
    const {p,was,near,gust}=this;let cx=0,cy=0,wx=0,wy=0,hand=0;const n=o.at.length
    for(const i of o.at){cx+=p[i*2]/n;cy+=p[i*2+1]/n;wx+=was[i*2]/n;wy+=was[i*2+1]/n;hand=Math.max(hand,near[i]*.45,Math.min(.45,gust[i]*.25))}
    let cross=0,dot=0;for(const i of o.at){const ax=was[i*2]-wx,ay=was[i*2+1]-wy,bx=p[i*2]-cx,by=p[i*2+1]-cy;cross+=ax*by-ay*bx;dot+=ax*bx+ay*by}
    const turn=Math.atan2(cross,dot),top=(.20+hand)*dt,extra=turn-Math.max(-top,Math.min(top,turn));if(!extra)return
    const c=Math.cos(extra),s=Math.sin(extra);for(const i of o.at){const x=p[i*2]-cx,y=p[i*2+1]-cy;p[i*2]=cx+x*c+y*s;p[i*2+1]=cy-x*s+y*c}
  }
  // Every outline springs back, keeps its volume, and trails behind when it is moved.
  wobble(i,dt,jx,jy){
    const {ring,rest,rate}=this,k=i*RING,g=this.give[i],stiff=260-205*g,skin=520-330*g,keep=Math.exp(-(9-5.5*g)*dt),lag=.75*g/this.r[i];this.shape(i)
    let now=0,want=0;const first=ring[k]-rest[k];let before=ring[k+RING-1]-rest[k+RING-1]
    for(let n=0;n<RING;n++){
      const off=ring[k+n]-rest[k+n],after=n<RING-1?ring[k+n+1]-rest[k+n+1]:first,a=this.angle[i]+n/RING*TAU
      rate[k+n]=(rate[k+n]+(-stiff*off+skin*(before+after-2*off))*dt-(jx*Math.cos(a)+jy*Math.sin(a))*lag*.35)*keep;before=off
    }
    for(let n=0;n<RING;n++){const s=Math.max(.42,Math.min(1.75,ring[k+n]+Math.max(-6,Math.min(6,rate[k+n]))*dt));ring[k+n]=s;now+=s*s;want+=rest[k+n]**2}
    const grow=1+(Math.sqrt(want/now)-1)*.35;let most=1;for(let n=0;n<RING;n++){ring[k+n]*=grow;most=Math.max(most,ring[k+n])}
    this.wide[i]=most*1.04
  }
  // Threads and sinew that grow between neighbours and let go when they drift apart.
  tie(elapsed){
    const {p,r,id,count,where}=this
    const clear=(i,j)=>{for(const t of [.3,.5,.7])if(this.deep(p[i*2]+(p[j*2]-p[i*2])*t,p[i*2+1]+(p[j*2+1]-p[i*2+1])*t)<.03)return false;return true}
    this.links=this.links.filter(o=>{
      const i=where.get(o.a),j=where.get(o.b);if(i===undefined||j===undefined)return false
      o.i=i;o.j=j;const gap=Math.hypot(p[i*2]-p[j*2],p[i*2+1]-p[j*2+1])-r[i]-r[j]
      o.on+=((gap<1&&!o.cut&&clear(i,j)?1:0)-o.on)*Math.min(1,elapsed*2.2);if(gap>1||!clear(i,j))o.cut=true
      return !o.cut||o.on>.04
    })
    for(let tries=0;tries<6&&this.links.length<this.world*7&&count>4;tries++){
      const i=Math.random()*count|0,j=Math.random()*count|0;if(i===j||r[i]<.035||r[j]<.035||this.team[i]&&this.team[i]===this.team[j])continue
      const gap=Math.hypot(p[i*2]-p[j*2],p[i*2+1]-p[j*2+1])-r[i]-r[j];if(gap<.03||gap>.60||!clear(i,j))continue
      if(this.links.some(o=>o.a===id[i]&&o.b===id[j]||o.a===id[j]&&o.b===id[i]))continue
      const sinew=Math.random()<.72;this.links.push({a:id[i],b:id[j],i,j,on:0,seed:Math.random(),sinew,many:sinew?1+Math.random()*2.4|0:2+Math.random()*3|0,wide:between(.010,.026)*this.scale,dress:any(sinew?[13,13,13,11,8]:[0,2,13,11,10])})
    }
  }
  sway(dt){
    const {p,r,angle}=this,t=this.clock
    for(const o of this.ropes){
      const {x,n}=o,turn=angle[n]+o.at,ax=Math.cos(turn),ay=Math.sin(turn),step=o.long/(KNOTS-1)*Math.min(1,r[n]/this.full[n])
      x[0]=p[n*2]+ax*r[n]*.8;x[1]=p[n*2+1]+ay*r[n]*.8
      for(let i=1;i<KNOTS;i++){
        const a=i*4,k=i/KNOTS,wave=Math.sin(t*2.2*this.live-i*.75+o.phase)*.55
        const vx=(x[a]-x[a+2])*.93,vy=(x[a+1]-x[a+3])*.93;x[a+2]=x[a];x[a+3]=x[a+1]
        // Held out in a fan, less and less toward the tip.
        const hold=5*(1-k*.75);x[a]+=vx+(ax*hold-ay*wave)*dt*dt*7;x[a+1]+=vy+(ay*hold+ax*wave)*dt*dt*7
      }
      for(let turnNo=0;turnNo<4;turnNo++)for(let i=1;i<KNOTS;i++){
        const a=i*4,b=a-4,dx=x[a]-x[b],dy=x[a+1]-x[b+1],d=Math.hypot(dx,dy)||1,k=(d-step)/d*(i===1?1:.5)
        x[a]-=dx*k;x[a+1]-=dy*k;if(i>1){x[b]+=dx*k;x[b+1]+=dy*k}
      }
      for(let i=1;i<KNOTS;i++){
        const a=i*4,d=this.deep(x[a],x[a+1]);if(d>=.02)continue
        const e=.05,nx=(this.deep(x[a]+e,x[a+1])-this.deep(x[a]-e,x[a+1]))/(2*e),ny=(this.deep(x[a],x[a+1]+e)-this.deep(x[a],x[a+1]-e))/(2*e)
        const push=Math.min(.2,.02-d);x[a]+=nx*push;x[a+1]+=ny*push
      }
    }
  }
  write(){
    const {out,p,r,count,lines,angle,ring}=this
    // Low ones first. The parts of a slug are drawn as a slug, not one by one.
    const order=this.order=[];for(let i=0;i<count;i++)if(!this.team[i])order.push(i)
    order.sort((a,b)=>this.tall[a]-this.tall[b]||this.id[a]-this.id[b]);this.drawn=order.length;this.low=order.findIndex(i=>this.tall[i]>.3);if(this.low<0)this.low=order.length
    for(let n=0;n<order.length;n++){
      const i=order[n],o=n*CELL
      out[o]=p[i*2];out[o+1]=p[i*2+1];out[o+2]=r[i];out[o+3]=this.dress[i]
      out[o+4]=angle[i];out[o+5]=this.seed[i];out[o+6]=this.kind[i];out[o+7]=this.stir_[i]
      out[o+8]=this.tall[i];out[o+9]=this.clear[i];out[o+10]=this.wide[i]
      if(this.give[i])for(let k=0;k<RING;k++)out[o+16+k]=ring[i*RING+k]
      else{const bx=this.bend[i*2],by=this.bend[i*2+1],b=Math.hypot(bx,by),d=Math.atan2(by,bx);for(let k=0;k<RING;k++)out[o+16+k]=1-b*Math.cos(2*(angle[i]+k/RING*TAU)-d);out[o+10]=1.2}
    }
    let m=0
    if(this.slugs.length)this.seat()
    const ranks=[...this.slugs].sort((a,b)=>a.tall-b.tall||a.team-b.team);this.lowSlugs=ranks.filter(s=>s.tall<.3).length
    for(const s of ranks){
      const o=m++*SLUG,many=s.at.length
      for(let k=0;k<8;k++){const i=s.at[Math.min(k,many-1)];this.skins[o+k*3]=p[i*2];this.skins[o+k*3+1]=p[i*2+1];this.skins[o+k*3+2]=r[i]}
      this.skins[o+24]=s.look;this.skins[o+25]=s.dress;this.skins[o+26]=s.seed;this.skins[o+27]=many+(s.star?16:0);this.skins[o+28]=s.clear;this.skins[o+29]=this.stir_[s.at[0]];this.skins[o+30]=s.tall
    }
    this.slugCount=m
    let n=0
    const put=(ax,ay,bx,by,bow,wide,from,to,dress,look,on,seed=0)=>{if(n<LINES){const o=n++*LINE;lines[o]=ax;lines[o+1]=ay;lines[o+2]=bx;lines[o+3]=by;lines[o+4]=bow;lines[o+5]=wide;lines[o+6]=from;lines[o+7]=to;lines[o+8]=dress;lines[o+9]=look;lines[o+10]=on;lines[o+11]=seed}}
    for(const o of this.links){
      const {i,j}=o,dx=p[j*2]-p[i*2],dy=p[j*2+1]-p[i*2+1],long=Math.hypot(dx,dy)||1,lean=Math.atan2(dy,dx),sunk=o.sinew?.86:.94
      for(let k=0;k<o.many;k++){
        const off=(k-(o.many-1)/2)*.5,ea=this.edge(i,lean+off)*sunk,eb=this.edge(j,lean+Math.PI-off)*sunk,ax=p[i*2]+Math.cos(lean+off)*ea,ay=p[i*2+1]+Math.sin(lean+off)*ea,bx=p[j*2]-Math.cos(lean-off)*eb,by=p[j*2+1]-Math.sin(lean-off)*eb
        put(ax,ay,ax+(bx-ax)*o.on,ay+(by-ay)*o.on,(o.seed-.5+off*.6+.1*Math.sin(this.clock*.9+o.seed*40+k))*long*.32,o.sinew?o.wide*(k?.6:1):.0085,0,long,o.dress,o.sinew?4:o.seed<.72?1:0,o.on,o.seed)
      }
    }
    for(const o of this.ropes)for(let i=1;i<KNOTS;i++){
      const a=i*4,b=a-4,x=o.x,s=o.long/(KNOTS-1);put(x[b],x[b+1],x[a],x[a+1],0,.0105*(1-.7*i/KNOTS),(i-1)*s,i*s,o.dress,2+(i-1)/(KNOTS-1),1-.75*(i-1)/KNOTS)
    }
    this.lineCount=n
  }
}
