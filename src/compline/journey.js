import * as THREE from 'three'
import {Mason} from './mason.js'
import {PLACES,BUILT,WILD,OPENING,DEPTH} from './places.js'
import {NAMES,pull,blend} from './palettes.js'
import {Pilgrim} from './pilgrim.js'
import {dice,clamp,mix,ease,gentle,damp} from './random.js'

const {Vector3,Vector4,Matrix4,Quaternion}=THREE,UP=new Vector3(0,1,0)
const BODIES={moon:0,sun:1,crescent:2,planet:3},BIG={moon:1,sun:1.05,crescent:.95,planet:2.35}
const EVERY=.25,LEDGE=6.6,STAND=5,PACE=3.25,FAR=1e3,ROOM=.4,REACH=.85
const V=a=>new Vector3(a[0],a[1],a[2])
const aim=(from,to)=>{const m=new Matrix4().lookAt(from,to,UP);return new Quaternion().setFromRotationMatrix(m)}
const turnOf=m=>{const e=m.elements;return Math.atan2(e[8],e[10])}

// What comes when. Every kind of place turns up before any repeats, and no two neighbours share an ink.
export class Itinerary{
  constructor(seed,force={}){this.seed=seed;this.force=force;this.bags=[]}
  bag(list,n,name){
    const roll=dice(`${this.seed}/${name}/${n}`);let out=roll.shuffle(list);if(n>0){const last=this.bag(list,n-1,name).at(-1);if(out[0]===last)out=[...out.slice(1),out[0]]}return out
  }
  at(i){
    // Two buildings to every stretch of open country, near enough. Neither repeats until its kind has run out.
    const p=NAMES.length,first=dice(`${this.seed}/first`).pick(OPENING),start=WILD.includes(first[0])?1:0,beat=[0,1,0,1,0],wild=k=>beat[(k+start)%5];let turn=0;for(let k=0;k<i;k++)if(wild(k)===wild(i))turn++
    const list=wild(i)?WILD:BUILT,n=list.length,name=wild(i)?'wild':'built';let kind=this.bag(list,Math.floor(turn/n),name)[turn%n],ink=this.bag(NAMES,Math.floor(i/p),'ink')[i%p]
    const lead=(bag,want,at)=>{bag=[...bag];const k=bag.indexOf(want);if(k>=0)[bag[0],bag[k]]=[bag[k],bag[0]];return bag[at]}
    if(turn<n&&list.includes(first[0]))kind=lead(this.bag(list,0,name),first[0],turn)
    // Nobody should have to walk an hour to see the sea, or the top of a mountain.
    if(wild(i)&&turn<n){const soon=dice(`${this.seed}/soon`),lead=[...new Set([...(start?[first[0]]:[]),...soon.shuffle([soon.pick(['ocean','shore']),'summit']),...this.bag(list,0,name)])];kind=lead[turn]}
    if(i<p)ink=lead(this.bag(NAMES,0,'ink'),first[1],i)
    if(this.force.place&&PLACES[this.force.place]&&i===(this.force.step||0))kind=this.force.place
    if(this.force.ink&&NAMES.includes(this.force.ink)&&i===(this.force.step||0))ink=this.force.ink
    const roll=dice(`${this.seed}/leg/${i}`);return {kind,ink:pull(ink,roll),name:roll.pick(PLACES[kind].names),sheet:Math.floor(dice(`${this.seed}/sheet/${i}`)()*90),roll}
  }
}

const Curve=class{
  // Straight legs with their corners taken off, travelled by distance.
  constructor(points){this.c=new THREE.CatmullRomCurve3(points,false,'centripetal');this.c.arcLengthDivisions=600;this.length=this.c.getLength()}
  at(u,out){return this.c.getPointAt(clamp(u),out)}
}
class Road{
  constructor(points){this.p=points;this.s=[0];for(let i=1;i<points.length;i++)this.s.push(this.s[i-1]+Math.hypot(points[i].v.x-points[i-1].v.x,points[i].v.z-points[i-1].v.z)+.001);this.length=this.s.at(-1)}
  find(d){d=clamp(d,0,this.length);let i=1;while(i<this.p.length-1&&this.s[i]<d)i++;return [this.p[i-1],this.p[i],(d-this.s[i-1])/(this.s[i]-this.s[i-1])]}
  // What the hem lies on: the edges of the steps, sagging only a little between them.
  ground(d){const [a,b,t]=this.find(d);if(!b.n)return mix(a.v.y,b.v.y,t);const k=t*b.n,all=b.v.y-a.v.y,rise=all/b.n,up=rise>0,edge=up?Math.min(all,rise*(k+1)):rise*k,step=rise*Math.min(b.n,Math.floor(k)+1);return a.v.y+mix(edge,step,.2)+.02}
  // The body goes up the slope as if there were no steps, and slows for it.
  grade(){
    if(this.slope)return;const n=this.n=Math.max(2,Math.ceil(this.length/EVERY)+1);let y=Float32Array.from({length:n},(_,i)=>{const [a,b,t]=this.find(i*EVERY);if(!b.n)return mix(a.v.y,b.v.y,t);const rise=(b.v.y-a.v.y)/b.n,h=(b.v.y-a.v.y)*t+rise*.5;return a.v.y+(rise>0?Math.min(b.v.y-a.v.y,h):Math.max(b.v.y-a.v.y,h))})
    for(let k=0;k<2;k++)y=y.map((_,i)=>{let s=0;for(let o=-5;o<=5;o++)s+=y[clamp(i+o,0,n-1)];return s/11})
    this.y=y;this.slope=y.map((_,i)=>(y[Math.min(n-1,i+2)]-y[Math.max(0,i-2)])/((Math.min(n-1,i+2)-Math.max(0,i-2))*EVERY));this.time=[0];for(let i=1;i<n;i++)this.time.push(this.time[i-1]+EVERY/this.ease(i*EVERY))
  }
  read(list,d){const k=clamp(d/EVERY,0,this.n-1.001),i=Math.floor(k);return mix(list[i],list[i+1],k-i)}
  steep(d){this.grade();return clamp(this.read(this.slope,d)/.5,-1,1)}
  ease(d){return 1-.36*Math.abs(clamp(this.read(this.slope,d)/.5,-1,1))}
  until(d){this.grade();return this.read(this.time,d)}
  at(d,out){this.grade();const [a,b,t]=this.find(d);out.lerpVectors(a.v,b.v,t);out.y=this.read(this.y,d);return out}
}

// A ribbon standing just outside the edge of an opening, from sill to sill.
function edging(shape,wide=1.1){
  const p=shape.map(([x,y])=>[x,y]).filter((a,i,l)=>!i||Math.hypot(a[0]-l[i-1][0],a[1]-l[i-1][1])>1e-3),way=[0];for(let i=1;i<p.length;i++)way.push(way[i-1]+Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]))
  const all=way.at(-1),mid=Math.max(...p.map(a=>a[1]))*.45,pos=[],rim=[],index=[],side=(a,b)=>{let n=[b[1]-a[1],a[0]-b[0]];const l=Math.hypot(...n)||1;n=n.map(v=>v/l);return n[0]*(a[0]+b[0])/2+n[1]*((a[1]+b[1])/2-mid)<0?n.map(v=>-v):n}
  // Long straight sides are cut up, so the light can climb them.
  const q=[];for(let i=1;i<p.length;i++){const k=Math.max(1,Math.ceil((way[i]-way[i-1])/.6));for(let j=i>1?1:0;j<=k;j++){const t=j/k;q.push({x:mix(p[i-1][0],p[i][0],t),y:mix(p[i-1][1],p[i][1],t),s:mix(way[i-1],way[i],t),a:side(p[i-1],p[i]),b:j===k&&i<p.length-1?side(p[i],p[i+1]):null})}}
  q.forEach(({x,y,s,a,b},i)=>{let n=a;if(b){const m=[a[0]+b[0],a[1]+b[1]],l=m[0]*a[0]+m[1]*a[1]||1;n=m.map(v=>v/Math.max(.5,l))}for(const o of [-.12,wide]){pos.push(x+n[0]*o,y+n[1]*o,DEPTH+.05);rim.push(1-Math.abs(s/all*2-1),o)}if(i)index.push(i*2-2,i*2-1,i*2,i*2-1,i*2+1,i*2)})
  const g=new THREE.BufferGeometry;g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(pos),3));g.setAttribute('rim',new THREE.BufferAttribute(new Float32Array(rim),2));g.setIndex(index);return g
}

export class Journey{
  constructor(press,{words,seed,step=0,force={},calm=false,on={}}){
    this.press=press;this.words=words;this.beat=0;this.seed=seed;this.step=step;this.calm=calm;this.on=on;this.list=new Itinerary(seed,{...force,step});this.time=0;this.stages=new Map;this.state='opening';this.clock=0;this.haste=1;this.pointer=[0,0];this.lean=[0,0];this.give=[ROOM,ROOM];this.fade=0
    this.walker=new Pilgrim(press);press.scene.add(this.walker.mesh);this.position=new Vector3;this.turn=new Quaternion;this.focus=new Vector3;this.sun=new Vector3;this.reveal=0;this.colour={}
    this.air();this.soles();this.begin()
  }
  // ── Building
  raise(i){
    if(this.stages.has(i))return this.stages.get(i)
    const {press}=this,leg=this.list.at(i),before=i>this.step?this.raise(i-1):null,roll=dice(`${this.seed}/stone/${i}`),m=new Mason(roll),def=PLACES[leg.kind].build(m,roll)
    const sheet=leg.sheet,veil={uSheet:{value:sheet},uVeil:{value:FAR},uVeilDark:{value:0},uVeilO:{value:new Vector3}},frame=before?before.frame.clone().multiply(before.way):new Matrix4
    const body=new THREE.Group,flames=m.flames,mesh=new THREE.Mesh(m.geometry(),press.material('stone',{...veil,uDim:{value:def.dim||0}}));mesh.layers.enable(1);mesh.frustumCulled=false;body.add(mesh)
    if(flames.length){const g=new THREE.BufferGeometry;g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(flames),4));const p=new THREE.Points(g,press.material('flame',veil));p.frustumCulled=false;body.add(p)}
    if(def.water!==undefined){const g=new THREE.PlaneGeometry(def.sea?1700:700,def.sea?1700:700);g.rotateX(-Math.PI/2);const w=new THREE.Mesh(g,press.material('water',{...veil,uSea:{value:def.sea?1:0},uShore:{value:new Vector4(...def.shore||[0,0,0,0])}}));w.position.set(0,def.water,-150);w.isWater=true;w.renderOrder=3;w.frustumCulled=false;body.add(w)}
    // Clouds are only laid over things: they throw no shadow, and hide nothing until they are drawn.
    if(def.clouds){const c=new THREE.Mesh(def.clouds.geometry(),press.material('stone',{...veil,uDim:{value:0}}));c.renderOrder=2;c.frustumCulled=false;body.add(c)}
    const birds=[];if(def.birds)birds.push(this.flock(def.birds,roll.int(7,13),false,roll));if(def.crows)birds.push(this.flock(def.crows,roll.int(4,6),true,roll));for(const b of birds)body.add(b)
    // The threshold itself: a dark passage, a ledge, and the sky of wherever it leads.
    const way=before?before.def.exit:{w:7.4,h:13,kind:'round'},t=new Mason(dice(`${this.seed}/way/${i}`)),shape=t.arch({x:0,y:0,w:way.w-.04,h:way.h-.02,kind:way.kind||'round',grain:0}),L=DEPTH
    for(let k=0;k<shape.length-1;k++){const a=shape[k],b=shape[k+1],na=[a[2],a[3],0],nb=[b[2],b[3],0];for(const [z0,z1,d0,d1] of [[L-.33,L*.55,.4,.82],[L*.55,0,.82,.4]])t.quad([a[0],a[1],z0],[b[0],b[1],z0],[b[0],b[1],z1],[a[0],a[1],z1],{course:0},[na,nb,nb,na],[d0,d0,d1,d1])}
    const h=way.w/2;t.quad([-h,0,L],[h,0,L],[h,0,L*.5],[-h,0,L*.5],{course:.6},[0,1,0],[.05,.05,.6,.6]);t.quad([-h,0,L*.5],[h,0,L*.5],[h,0,0],[-h,0,0],{course:.6},[0,1,0],[.6,.6,.1,.1])
    const l=new Mason(dice(`${this.seed}/ledge/${i}`)),e=h+1.3;l.box(-e,-1.3,-LEDGE,e,0,0,{course:.7});for(const k of [-1,1])l.hexa([[k*e-.4,-2.6,-LEDGE+.4],[k*e+.4,-2.6,-LEDGE+.4],[k*e+.4,-2.6,0],[k*e-.4,-2.6,0]],[[k*e-.4,-1.2,-LEDGE+.4],[k*e+.4,-1.2,-LEDGE+.4],[k*e+.4,-1.2,0],[k*e-.4,-1.2,0]],{},'')
    const gate=new THREE.Group,plain={uSheet:{value:sheet},uVeil:{value:FAR},uVeilDark:{value:0},uVeilO:{value:new Vector3},uDim:{value:0}},gm=press.material('stone',before?{...before.veil,uDim:{value:0}}:plain),tunnel=new THREE.Mesh(t.geometry(),gm),ledge=new THREE.Mesh(l.geometry(),gm);for(const o of [tunnel,ledge]){o.frustumCulled=false;o.layers.enable(1);gate.add(o)}
    ledge.renderOrder=6
    const dark={value:def.inside?1:0},p=new Mason(roll),centre=[0,way.h*.4,0];for(let k=0;k<shape.length;k++){const a=shape[k],b=shape[(k+1)%shape.length];p.tri(centre,[a[0],a[1],0],[b[0],b[1],0],{},[0,0,1])}
    const portal=new THREE.Mesh(p.geometry(),press.material('portal',{uDark:dark,...(before?before.veil:plain)}));portal.renderOrder=5;portal.frustumCulled=false;gate.add(portal)
    const rim=new THREE.Mesh(edging(shape),press.material('rim',{}));rim.renderOrder=8;rim.frustumCulled=false;rim.visible=false;gate.add(rim)
    body.visible=gate.visible=false;press.scene.add(body,gate)
    const exit=def.exit,out=new Matrix4().makeTranslation(...exit.p).multiply(new Matrix4().makeRotationY(exit.yaw||0)).multiply(new Matrix4().makeTranslation(0,0,-DEPTH))
    // Where they stop, and all the places we might stand to watch. The one that suits the words is chosen later.
    const shots=dice(`${this.seed}/shot/${i}`),room=def.far||0,half=way.w/2-.9,c=def.cam;let stand=room*shots.range(.72,1)
    for(const p of c.alt||[])def.alts=[...(def.alts||[]),{p}];const step=[c.p[0]*.9,Math.min(way.h*.5,shots.range(2.6,4.6)),shots.range(.4,1.8)],from=c.in?c.p:step,takes=[{p:from}]
    if(!c.in)takes.push({p:[-step[0],step[1],step[2]]},{p:[-half*.8,step[1],step[2]*.6]},{p:[half*.8,step[1]+.8,step[2]*.6]})
    takes.push(...def.alts||[]);for(const [pan,lift] of [[.09,0],[-.09,0],[.2,0],[-.18,0],[0,.09],[0,-.09],[.1,.16],[-.1,.16],[.1,-.07],[-.1,-.07]])takes.push({p:from,pan,lift})
    // Failing all those, keep to the side of the arch we came in by, and let the words lie on that.
    const jamb={jamb:shots.range(2.5,3.6),p:[0,shots.range(1.9,3.2),0]};takes.push(jamb)
    const path=new Road(def.route.map(([x,y,z,n])=>({v:new Vector3(x,y,z),n:n?Math.max(1,Math.round(n)):0})))
    // Never stop between two stones.
    if(def.stops){const v=new Vector3,z=path.at(stand,v).z,to=def.stops.reduce((a,b)=>Math.abs(b-z)<Math.abs(a-z)?b:a);let best=0,miss=99;for(let d=0;d<path.length;d+=.05){const k=Math.abs(path.at(d,v).z-to);if(k<miss){miss=k;best=d}}stand=best}
    const stage={rim,takes,take:takes[0],hall:way.w/2,stand,path,i,leg,def,body,gate,portal,dark,veil,birds,way:out,frame,plain,gateMaterial:gm};this.stages.set(i,stage);this.pose(stage);return stage
  }
  pose(s){for(const g of [s.body,s.gate]){g.matrixAutoUpdate=false;g.matrix.copy(s.frame);g.matrixWorldNeedsUpdate=true}}
  drop(i){const s=this.stages.get(i);if(!s)return;for(const g of [s.body,s.gate]){g.traverse(o=>{o.geometry?.dispose();o.material?.dispose()});this.press.scene.remove(g)}this.stages.delete(i)}
  // ── Reading a stage in the current frame of the world
  view(s){
    const c=s.def.cam,take=s.take,aspect=this.press.camera.aspect,half=(c.fov+(aspect<1?(1-aspect)*34:0))/2*Math.PI/180;let from=take.p
    if(take.jamb){const z=take.jamb,open=Math.atan(Math.tan(half)*aspect*.88);let x=0;for(let k=0;k<4;k++)x=clamp(-s.hall+z*Math.tan(open+Math.atan2(c.look[0]*.6-x,z-c.look[2])*-1+.02),-s.hall+.7,s.hall-.9);from=[x,take.p[1],z]}
    const q=p=>V(p).applyMatrix4(s.frame),p=q(from),look=q(take.jamb?[c.look[0]*.6,c.look[1],c.look[2]]:c.look)
    if(take.lift)look.y+=take.lift*look.distanceTo(p)
    if(take.pan)look.sub(p).applyAxisAngle(UP,take.pan).add(p)
    // Keep their feet in the picture.
    const back=c.in&&!take.jamb||aspect>=.8?0:2.6;if(back)p.add(new Vector3(0,0,back).applyQuaternion(new Quaternion().setFromRotationMatrix(s.frame)))
    const feet=this.spot(s),flat=Math.hypot(look.x-p.x,look.z-p.z),low=Math.atan2(feet.y-p.y,Math.hypot(feet.x-p.x,feet.z-p.z)),most=low+half-.05;if(Math.atan2(look.y-p.y,flat)>most)look.y=p.y+Math.tan(most)*flat
    const wide=Math.atan(Math.tan(half)*aspect)*.74,off=Math.atan2(feet.x-p.x,feet.z-p.z),to=Math.atan2(look.x-p.x,look.z-p.z),miss=((off-to+Math.PI*3)%(Math.PI*2))-Math.PI;if(Math.abs(miss)>wide){const a=off-Math.sign(miss)*wide;look.x=p.x+Math.sin(a)*flat;look.z=p.z+Math.cos(a)*flat}
    return {p,look,fov:c.fov,in:(!take.jamb&&c.in||[]).map(q),out:(c.out||[]).map(q)}
  }
  // How far there is to step aside, left and right, before the stone.
  room(s){
    if(s.room?.take===s.take&&s.room.aspect===this.press.camera.aspect)return s.room.ways
    const v=this.view(s),side=new Vector3(1,0,0).applyQuaternion(aim(v.p,v.look)),ray=new THREE.Raycaster;ray.far=REACH+1;for(const g of [s.body,s.gate])g.updateMatrixWorld(true)
    const ways=[-1,1].map(k=>{ray.set(v.p,side.clone().multiplyScalar(k));const hit=ray.intersectObjects([s.body.children[0],s.gate.children[0]],false)[0];return clamp((hit?.distance??FAR)-.45,Math.min(ROOM,(hit?.distance??FAR)*.6),REACH)})
    s.room={take:s.take,aspect:this.press.camera.aspect,ways};return ways
  }
  spot(s){return s.path.at(s.stand,new Vector3).applyMatrix4(s.frame)}
  facing(s){const a=s.path.at(s.stand-.5,new Vector3),b=s.path.at(s.stand+.5,new Vector3);return Math.atan2(a.x-b.x,a.z-b.z)+turnOf(s.frame)}
  mood(s){
    const d=s.def,r=new Quaternion().setFromRotationMatrix(s.frame),turn=v=>V(v).applyQuaternion(r),base=new Vector3().setFromMatrixPosition(s.frame),body=s.leg.ink.body
    return {sheet:s.leg.sheet,yaw:turnOf(s.frame),ink:s.leg.ink,sun:turn(d.sun).normalize(),disc:d.disc.dir?turn(body==='crescent'&&!d.disc.halo?[d.disc.dir[0]*.3,clamp(d.disc.dir[1],.24,.3),-1]:d.disc.dir).normalize():turn([.25,.75,-.5]).normalize(),size:body==='crescent'&&d.disc.dir?.28*clamp(this.press.camera.aspect*1.4,.7,1):(d.disc.dir?d.disc.size:.05)*(d.disc.halo&&body==='planet'?1.35:BIG[body]),show:d.disc.dir?1:0,body,mist:[base.y+d.mist[0],d.mist[1]],haze:d.haze,gloom:d.gloom||0,shaft:d.shaft||0,focus:V(d.focus).applyMatrix4(s.frame)}
  }
  // The next sky as seen from here, with its moon hung inside the arch.
  peek(s,n){
    const eye=this.view(s).p,e=s.def.exit,at=V(e.p).add(new Vector3(0,e.h*(s.def.disc.arch?.56:.6),0)).applyMatrix4(s.frame),dir=at.sub(eye).normalize(),there=this.mood(n);dir.x+=.012;return {dir:dir.normalize(),size:n.def.inside?.03:Math.min(there.size,e.w*.29/Math.max(20,V(e.p).applyMatrix4(s.frame).distanceTo(eye))),show:s.def.disc.arch&&!n.def.inside?1:0}
  }
  // Try every framing of a place in miniature, and keep the first that carries the words, or else the best.
  scout(s,after){
    const {press,words}=this,key=words.w+'x'+words.h;if(s.scouted===key)return;s.scouted=key
    const names=['now','nextUp','step','state','moodNow','moodNext','p','lit','peeking','after','afterMood','swapped','lantern'],kept=names.map(n=>this[n]),sun=this.sun.clone(),focus=this.focus.clone(),flat=this.flat,shown=[...this.stages.values()].map(o=>[o,o.body.visible,o.gate.visible,o.portal.visible]),cam=press.camera,at=cam.position.clone(),turn=cam.quaternion.clone(),fov=cam.fov
    for(const o of this.stages.values())o.body.visible=o.gate.visible=false
    s.body.visible=s.gate.visible=after.gate.visible=true;s.portal.visible=false;after.portal.visible=true;const veil=s.veil.uVeil.value;s.veil.uVeil.value=FAR;this.walker.mesh.visible=this.dust.visible=false
    this.now=s;this.nextUp=after;this.step=s.i;this.state='rest';this.moodNow=this.mood(s);this.moodNext=this.mood(after);this.p=this.lit=0;this.swapped=false;this.after=null;this.flat=null
    let best=null,first=true;for(const take of s.takes){
      s.take=take;const v=this.view(s);this.peeking=this.peek(s,after);cam.position.copy(v.p);this.level(cam,aim(v.p,v.look));cam.fov=this.lensOf(v.fov);if(first)this.atmosphere();press.light(this.focus,this.sun)
      const score=words.score(press.proof({water:this.wet(),portal:true,shaft:0,shadows:first}))+words.crowd(this.spot(s).add(UP).project(cam))+(take.jamb?s.def.cam.in?1.1:.8:0);first=false;take.score=score;take.inks=words.best;if(!best||score<best.score-.015)best=take;if(score<.2){best=take;break}
    }
    s.take=best;s.veil.uVeil.value=veil;names.forEach((n,i)=>this[n]=kept[i]);this.sun.copy(sun);this.focus.copy(focus);this.flat=flat;for(const [o,a,b,c] of shown){o.body.visible=a;o.gate.visible=b;o.portal.visible=c}this.walker.mesh.visible=this.dust.visible=true;cam.position.copy(at);cam.quaternion.copy(turn);cam.fov=fov
  }
  // Most of any looking up is done by the lens, not the neck.
  level(cam,q){const f=new Vector3(0,0,-1).applyQuaternion(q),rise=Math.asin(clamp(f.y,-1,1)),k=.86*(1-ease(Math.abs(rise),.45,.9));this.press.shift=Math.tan(rise*k);cam.quaternion.copy(q);const side=new Vector3(1,0,0).applyQuaternion(q);cam.quaternion.premultiply(new Quaternion().setFromAxisAngle(side,-rise*k))}
  lensOf(fov){const a=this.press.camera.aspect;return fov+(a<1?(1-a)*34:0)-(a>1.9?(a-1.9)*6:0)}
  // The page changed shape: look again.
  relay(){if(this.state==='walk')return;this.scout(this.now,this.nextUp);const v=this.view(this.now);this.position.copy(v.p);this.turn.copy(aim(v.p,v.look));this.from=v.p.clone();this.fov=v.fov}
  begin(){
    const s=this.raise(this.step),n=this.raise(this.step+1);this.now=s;this.nextUp=n;this.scout(s,n);const v=this.view(s)
    s.body.visible=s.gate.visible=n.gate.visible=true;s.portal.visible=false;s.veil.uVeil.value=FAR
    this.position.copy(v.p).add(new Vector3(0,-.25,4.2).applyQuaternion(new Quaternion().setFromRotationMatrix(s.frame)));this.turn.copy(aim(v.p,v.look));this.fov=v.fov;this.from=this.position.clone();this.moodNow=this.mood(s);this.moodNext=this.mood(n);this.walker.place(this.spot(s),this.facing(s));{const at=this.walker.position.y-new Vector3().setFromMatrixPosition(s.frame).y;this.walker.tread(f=>s.path.ground(s.stand+f)-at)}this.p=0;this.lit=0;this.clock=0;this.state='opening'
    this.focus.copy(this.moodNow.focus);this.sun.copy(this.moodNow.sun);this.first=true
  }
  settle(){this.state='rest';this.clock=0;this.on.rest?.(this.now)}
  prepare(){this.scout(this.raise(this.step+1),this.raise(this.step+2))}
  // ── Setting off
  go(){
    if(this.state==='walk'&&this.ready)this.arrive()
    if(this.state!=='rest')return false
    const s=this.now,n=this.raise(this.step+1);this.scout(n,this.raise(this.step+2))
    const f=s.frame,g=n.frame,road=[{v:this.walker.position.clone()},...s.path.p.filter((_,i)=>s.path.s[i]>s.stand+.4).map(p=>({v:p.v.clone().applyMatrix4(f),n:p.n}))]
    road.push({v:new Vector3(0,0,DEPTH-.4).applyMatrix4(g)},{v:new Vector3(0,0,0).applyMatrix4(g)},...n.path.p.filter((_,i)=>n.path.s[i]<n.stand-.4).map(p=>({v:p.v.clone().applyMatrix4(g),n:p.n})),{v:this.spot(n)})
    this.road=new Road(road);const gateAt=this.road.length-DEPTH-STAND-n.stand,pace=clamp(this.road.length/27,PACE,4.4);this.pace=pace;this.gateAt=gateAt
    const v=this.view(s),w=this.view(n),mid=[new Vector3(0,Math.min(3.4,s.def.exit.h*.42),DEPTH+5),new Vector3(0,Math.min(3,s.def.exit.h*.4),DEPTH-1)].map(p=>p.applyMatrix4(g)),inward=w.in.length?[new Vector3(0,2.7,6).applyMatrix4(g),...w.in]:[]
    const points=[this.position.clone(),...v.out,...mid,...inward,w.p];this.flight=new Curve(points)
    // Where to look at each bend: always at whatever comes next, never back.
    const ahead=new Vector3(0,3.6,-26).applyMatrix4(g),arch=new Vector3(0,s.def.exit.h*.42,DEPTH).applyMatrix4(g),nodes=[],d=this.flight.c.getLengths(600),per=600/(points.length-1),share=i=>d[Math.round(per*i)]/d[600]
    points.forEach((p,i)=>{const last=points.length-1,k=v.out.length;let q;if(i===0)q=this.turn.clone();else if(i===last)q=aim(w.p,w.look);else if(i<=k)q=aim(p,arch);else if(i<=k+2)q=aim(p,ahead.clone().setY(ahead.y+(i===k+2?1.6:0)));else q=aim(p,w.look);nodes.push({u:share(i),q})});this.nodes=nodes
    this.fovs=[this.fov,w.fov];this.walk=0;this.speed=0;this.clock=0;this.total=this.road.until(this.road.length)/pace+2;const figure=this.road.until(gateAt)/pace+1
    this.leave=figure*.36;this.land=this.total+3.2
    // The camera is polite: it never goes through a door before the walker has.
    const gateU=nodes[v.out.length+1].u;for(let k=0;k<60;k++){let t=this.leave;while(t<this.land&&this.glide(t)<gateU)t+=.1;this.through=t;if(t>=figure+2.6)break;this.leave+=.22;this.land+=.3}
    this.figure=figure;this.settles=Math.max(this.land-1.6,this.through+7.6);this.moodNow=this.mood(s);this.moodNext=this.mood(n);this.peeking=this.peek(s,n);this.swapped=false;this.state='walk';this.walker.rest=0;this.on.leave?.(s,n);return true
  }
  glide(t){const u=clamp((t-this.leave)/(this.land-this.leave));return mix(gentle(u),u*u*(3-2*u),.45)}
  // Crossing over: the old place goes, the new one starts to come out of the mist.
  swap(){
    const s=this.now,n=this.stages.get(this.step+1),after=this.raise(this.step+2);this.swapped=true;s.body.visible=s.gate.visible=false;n.body.visible=after.gate.visible=true;n.portal.visible=false;after.portal.visible=true
    n.veil.uVeilO.value.set(0,0,0).applyMatrix4(n.frame);n.veil.uVeilDark.value=n.def.inside?1:0;n.veil.uVeil.value=18;this.revealAt=this.clock;this.peeking2=this.peek(n,after);this.on.cross?.(n)
  }
  arrive(){
    const n=this.stages.get(this.step+1),back=n.frame.clone().invert(),yaw=turnOf(back);this.drop(this.step);this.step++
    // Renumber the world so that here is always the origin. It can go on for ever this way.
    for(const s of this.stages.values()){s.frame.premultiply(back);this.pose(s)}
    this.position.applyMatrix4(back);this.turn.premultiply(new Quaternion().setFromRotationMatrix(back));this.walker.carry(back,yaw);const r=new Quaternion().setFromRotationMatrix(back);this.sun.applyQuaternion(r);this.focus.applyMatrix4(back)
    this.now=n;this.after=null;const tracks=this.feet.g.attributes.position;tracks.applyMatrix4(back);tracks.needsUpdate=true;this.moodNow=this.mood(n);this.p=0;this.lit=0;n.veil.uVeilO.value.set(0,0,0);this.state='rest';this.clock=0;this.nextUp=this.stages.get(this.step+1);this.moodNext=this.mood(this.nextUp);this.peeking=this.peek(n,this.nextUp);this.on.rest?.(n)
  }
  // ── Air and animals
  air(){
    const n=900,a=new Float32Array(n*4),roll=dice('air');for(let i=0;i<a.length;i++)a[i]=roll();const g=new THREE.BufferGeometry;g.setAttribute('position',new THREE.BufferAttribute(a,4))
    this.fall={uBox:{value:new Vector3(34,20,34)},uDrift:{value:new Vector3(.06,-.05,.03)},uGrain:{value:.02},uSway:{value:.5},uColour:{value:new Vector4(1,1,1,.5)},uLeaf:{value:0}};this.dust=new THREE.Points(g,this.press.material('fall',this.fall));this.dust.frustumCulled=false;this.dust.renderOrder=9;this.press.scene.add(this.dust)
  }
  soles(){
    const max=140,g=new THREE.BufferGeometry,uv=[],index=[];for(let i=0;i<max;i++){uv.push(-1,-1,1,-1,1,1,-1,1);const a=i*4;index.push(a,a+1,a+2,a,a+2,a+3)}g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(max*12),3));g.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(uv),2));g.setIndex(index)
    const mesh=new THREE.Mesh(g,this.press.material('sole',{}));mesh.frustumCulled=false;mesh.renderOrder=4;this.press.scene.add(mesh);this.feet={g,max,n:0}
  }
  flock(at,n,perched,roll){
    const pos=[],seed=[],perch=[],wing=[[0,0,.34],[0,0,-.26],[.55,.02,-.02],[.55,.02,-.02],[0,0,-.26],[1.12,.0,-.3]]
    for(let i=0;i<n;i++){const s=[roll(),roll(),roll(),roll()],p=[at[0]+roll.range(-2.4,2.4),at[1]+.1,at[2]+roll.range(-2.4,2.4)];for(const k of [-1,1])for(const [x,y,z] of [...wing])  {pos.push(x*k,y,-z*-1);seed.push(...s);perch.push(...p)}for(const [x,y,z] of [[-.09,.03,.3],[.09,.03,.3],[0,.02,-.5]]){pos.push(x,y,z);seed.push(...s);perch.push(...p)}}
    const g=new THREE.BufferGeometry;g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(pos),3));g.setAttribute('seed',new THREE.BufferAttribute(new Float32Array(seed),4));g.setAttribute('perch',new THREE.BufferAttribute(new Float32Array(perch),3))
    const own={uFly:{value:perched?-1:-2},uSize:{value:perched?.36:.62},uCentre:{value:V(at)},uShow:{value:1}},b=new THREE.Mesh(g,this.press.material('bird',own));b.frustumCulled=false;b.renderOrder=7;b.crows=perched&&V(at);b.own=own;return b
  }
  // Footprints, wherever the ground is soft enough to keep them.
  print(){
    const s=this.swapped&&this.state==='walk'?this.stages.get(this.step+1):this.now,w=this.walker,soft=s.def.soft||s.leg.ink.name==='snow'&&!s.def.inside&&s.def.water===undefined;if(!soft||this.tunnelness()>.02)return
    const f=this.feet,i=f.n++%f.max,side=f.n%2?1:-1,h=w.heading,c=Math.cos(h),n=Math.sin(h),at=f.g.attributes,put=(k,x,z)=>{const wx=w.position.x+x*c+z*n,wz=w.position.z-x*n+z*c;at.position.setXYZ(i*4+k,wx,w.position.y+w.under(0)+.035,wz)};[[-1,-1],[1,-1],[1,1],[-1,1]].forEach(([x,z],k)=>put(k,side*.13+x*.085,z*.19));at.position.needsUpdate=true
  }
  // ── Every frame
  update(real){
    this.beat++;    const {press,walker}=this,u=press.u;this.haste=mix(this.haste,this.state==='walk'&&this.hurry?2.6:1,damp(2.4,real));const dt=real*this.haste;this.time+=real*(1+(this.haste-1)*.3);this.clock+=dt
    let heading=walker.heading,target=null,rate=damp(3.4,dt)
    if(this.state==='opening'){
      const v=this.view(this.now),t=gentle(this.clock/7);this.position.lerpVectors(this.from,v.p,t);this.fade=0;if(this.clock>7)this.settle()
    }else if(this.state==='walk'){
      // They stop at the edge until there is somewhere to go.
      const t=this.clock,edge=this.gateAt+DEPTH+STAND,open=this.swapped&&t>this.revealAt+2.7,until=open?this.road.length:Math.min(edge,this.road.length),left=Math.max(0,until-this.walk),pull=this.pace/1.5
      this.speed=Math.min(this.speed+pull*dt,this.pace*this.road.ease(this.walk)*walker.heave,Math.sqrt(2*pull*left)+.02);this.walk=Math.min(until,this.walk+this.speed*dt)
      const p=this.road.at(this.walk,walker.position);walker.climb=this.road.steep(this.walk);walker.tread(f=>this.road.ground(this.walk+f)-p.y);const q=this.road.at(this.walk+.9,new Vector3);if(this.walk<edge-.6&&!open||open&&this.walk<this.road.length-.5)heading=Math.atan2(-(q.x-p.x),-(q.z-p.z));else heading=this.facing(this.stages.get(this.step+1))
      if(this.calm){
        // No flying for those who asked for none: go dark, open somewhere else.
        const cut=this.figure+1.4;this.fade=t<cut?ease(t,cut-1.3,cut):1-ease(t,cut+.2,cut+1.8);if(!this.swapped&&t>=cut){this.swap();const w=this.view(this.stages.get(this.step+1));this.position.copy(w.p);this.turn.copy(aim(w.p,w.look));this.p=this.lit=1;this.fov=w.fov;this.stages.get(this.step+1).veil.uVeil.value=FAR}
        if(t>cut+2.4&&this.walk>this.road.length-.06)this.arrive()
      }else{
        const g=this.glide(t);this.flight.at(g,this.position);let i=1;while(i<this.nodes.length-1&&this.nodes[i].u<g)i++;const a=this.nodes[i-1],b=this.nodes[i];target=a.q.clone().slerp(b.q,ease((g-a.u)/Math.max(1e-4,b.u-a.u)))
        // Until the camera leaves, it only watches them go.
        if(t<this.leave+3){const see=aim(this.position,walker.position.clone().setY(walker.position.y+4.5));target.slerp(see,.2*ease(t,0,3)*(1-ease(t,this.leave-1,this.leave+3)))}
        this.fade=mix(this.fade,0,damp(1.4,dt));this.fov=mix(...this.fovs,ease(g,.3,1));this.p=ease(t,Math.max(this.leave+1,this.figure-1.8),this.through-.15);this.lit=ease(t,this.leave,this.land+1)
        if(!this.swapped&&t>=this.through)this.swap()
        if(this.swapped){const n=this.stages.get(this.step+1),k=(t-this.revealAt)/7.5;n.veil.uVeil.value=k>=1?FAR:18+k*k*270}
        if(t>this.land+1.6&&this.walk>this.road.length-.06)this.arrive()
      }
    }else{
      const v=this.view(this.now);target=aim(v.p,v.look);rate=damp(1.2,dt);this.position.lerp(v.p,damp(.8,dt));this.fade=mix(this.fade,0,damp(2,dt))
      heading=this.facing(this.now);walker.rest=this.clock>38?1:0
    }
    if(target)this.turn.slerp(target,rate)
    this.atmosphere();this.creatures()
    // Where the hood points: at the pointer if you're moving it, otherwise at the way out.
    const wander=Math.sin(this.time*.13)*.35;walker.gaze=this.state==='walk'?[-walker.turning*.25,.04]:[-this.lean[0]*.75+wander*.4,this.lean[1]*.2-.04];walker.update(dt,this.time,{heading,lamp:this.lantern,wind:(this.now.def.wind||1)*(1-(this.colour.gloom||0)*.85)})
    if(walker.stepped){this.on.step?.(this.now);this.print(heading)}
    const inside=clamp(this.tunnelness());walker.dim.value=inside*.75
    // Camera: a little give toward the pointer, and otherwise perfectly still. Less of it on the move.
    for(let i=0;i<2;i++)this.lean[i]=mix(this.lean[i],this.pointer[i],damp(2,real));const c=press.camera,quiet=this.calm?0:1
    const aside=this.state==='walk'?[ROOM,ROOM]:this.room(this.now);for(let i=0;i<2;i++)this.give[i]=mix(this.give[i],aside[i],damp(1,real))
    const ox=this.lean[0]*this.give[this.lean[0]<0?0:1]*quiet,oy=-this.lean[1]*.24*quiet;this.level(c,this.turn);c.position.copy(this.position).add(new Vector3(ox,oy,0).applyQuaternion(this.turn));c.quaternion.multiply(new Quaternion().setFromAxisAngle(UP,-this.lean[0]*.02*quiet))
    c.fov=this.lensOf(this.fov);const near=c.position.distanceTo(walker.position);this.near=mix(this.near??near,Math.max(6,Math.min(20,near)),damp(2,real||1));u.uFocus.value=this.near
    press.light(this.focus,this.sun);press.print.uniforms.uFade.value=this.fade
    this.beckon(real);const wet=this.wet();press.draw({water:wet,portal:true,shaft:this.colour.shaft})
  }
  // Whether there is a way out to point at: from the first look at a place until they set off from it.
  // The eye is satisfied a few seconds before the camera has quite stopped, so it begins there.
  get ready(){return this.state==='rest'||this.state==='opening'&&this.clock>1||this.state==='walk'&&!this.calm&&this.swapped&&this.clock>this.settles}
  // Bring the pointer near the way out and a line of light runs round it. Never by itself: a pointer that was
  // already lying there has to stir first. Set off, and it is gone, so the doorway can be seen for what it is.
  beckon(real){
    const {press,words,ready}=this,c=press.camera,on=this.step+(this.state==='walk'&&this.swapped?1:0),n=this.stages.get(on+1),e=this.stages.get(on).def.exit,p=new Vector3,box=[9,9,-9,-9];let want=0
    if(ready&&!this.wasReady&&this.time-(this.stirred??-9)>1.5)this.hand=null
    this.wasReady=ready
    if(ready&&this.hand){
      for(const [x,y] of [[-1,0],[1,0],[-1,1],[1,1]]){p.set(x*e.w/2,y*e.h,DEPTH).applyMatrix4(n.frame).project(c);box[0]=Math.min(box[0],p.x);box[1]=Math.min(box[1],p.y);box[2]=Math.max(box[2],p.x);box[3]=Math.max(box[3],p.y)}
      const [x0,y0,x1,y1]=box.map(v=>v*.5+.5),x=this.hand[0]/words.w,y=1-this.hand[1]/words.h;if(p.z<1)want=1-ease(Math.hypot(Math.max(x0-x,x-x1,0)*words.w,Math.max(y0-y,y-y1,0)*words.h),0,120)
    }
    this.pointed=want>.55;this.call=mix(this.call||0,want,damp(!ready?7:want>(this.call||0)?3.2:2.4,real));if(this.call<.004)this.call=0
    press.u.uCall.value=this.call;for(const s of this.stages.values())s.rim.visible=s===n&&this.call>0
  }
  // How much of the crossing is done.
  progress(){return this.state!=='walk'?1:clamp(this.clock/(this.calm?Math.max(this.total,this.figure+3.8):this.settles))}
  wet(){for(const s of this.stages.values())if(s.body.visible&&s.def.water!==undefined)return new Vector3(0,s.def.water,0).applyMatrix4(s.frame).y;return null}
  // How deep inside a threshold the walker is.
  tunnelness(){let k=0;for(const s of this.stages.values())if(s.gate.visible){const p=this.walker.position.clone().applyMatrix4(s.frame.clone().invert());if(Math.abs(p.x)<5&&Math.abs(p.y)<4)k=Math.max(k,ease(p.z,-.5,3)*(1-ease(p.z,DEPTH-3,DEPTH+.5)))}return k}
  atmosphere(){
    const {press}=this,u=press.u,a=this.moodNow,b=this.moodNext,p=this.p,col=blend(a.ink,b.ink,p,this.colour),h=press.here,set=(o,c)=>o.value.setRGB(c[0],c[1],c[2])
    for(const [k,name] of [['uSky0','sky0'],['uSky1','sky1'],['uSky2','sky2'],['uDeep','deep'],['uDisc','disc']])set(h[k],col[name])
    for(const [k,name] of [['uLit','lit'],['uTread','tread'],['uShade','shade'],['uFloor','floor'],['uCloak0','cloak0'],['uCloak1','cloak1'],['uGlow','glow'],['uLine','line']])set(u[k],col[name])
    // Time passes on the way through: the sun swings from one place's hour to the next.
    this.sun.copy(a.sun).lerp(b.sun,this.lit);if(this.sun.lengthSq()<.05)this.sun.y+=.3;this.sun.normalize();if(this.sun.y<.22){this.sun.y=.22;this.sun.normalize()}u.uSun.value.copy(this.sun)
    this.focus.copy(a.focus).lerp(b.focus,this.state==='walk'?(this.swapped?1:0):0)
    const shown=Math.abs(2*p-1),near=p<.5?a:b;h.uDiscDir.value.copy(p<.5?a.disc:b.disc);h.uDiscSize.value=near.size;h.uDiscShow.value=near.show*ease(shown,.05,.6);h.uBody.value=BODIES[near.body];h.uStars.value=col.stars;h.uClouds.value=col.clouds;h.uTime.value=this.time;h.uYaw.value=near.yaw;h.uSheet.value=near.sheet;h.uFold.value=ease(shown,.05,.6)*(1-near.gloom*.5)
    u.uMist.value.set(mix(a.mist[0],b.mist[0],p),mix(a.mist[1],b.mist[1],p));u.uHaze.value=mix(a.haze,b.haze,p);u.uGloom.value=col.gloom=mix(a.gloom,b.gloom,p);col.shaft=mix(a.shaft,b.shaft,p);press.print.uniforms.uInk.value=col.ink*(1-col.gloom*.6)
    const beam=press.print.uniforms.uBeam.value;beam.setRGB(...[0,1,2].map(i=>mix(col.tread[i],col.glow[i],.45)))
    // Light stops at the next doorway; whatever is past it keeps its own.
    const stop=this.stages.get(this.step+(this.swapped&&this.state==='walk'?2:1)).frame,nz=new Vector3(0,0,1).transformDirection(stop),o=new Vector3(0,0,DEPTH).applyMatrix4(stop);press.shaft.uniforms.uStop.value.set(nz.x,nz.y,nz.z,-nz.dot(o))
    // The far side of the arch.
    const n=press.next,after=this.state==='walk'&&this.swapped?this.stages.get(this.step+2):this.stages.get(this.step+1),peek=this.state==='walk'&&this.swapped?this.peeking2:(this.peeking||(this.peeking=this.peek(this.now,this.nextUp))),there=this.after===after?this.afterMood:(this.after=after,this.afterMood=this.mood(after)),flat=blend(there.ink,there.ink,0,this.flat||(this.flat={}))
    for(const [k,name] of [['uSky0','sky0'],['uSky1','sky1'],['uSky2','sky2'],['uDeep','deep'],['uDisc','disc']])set(n[k],flat[name])
    const q=this.state==='walk'&&!this.swapped?ease(this.p,.1,1):0;n.uDiscDir.value.copy(peek.dir).lerp(b.disc,q).normalize();n.uDiscSize.value=mix(peek.size,there.size,q);n.uDiscShow.value=mix(peek.show,there.show,q);n.uYaw.value=there.yaw;n.uSheet.value=there.sheet;n.uBody.value=BODIES[there.body];n.uStars.value=there.ink.stars;n.uClouds.value=there.ink.clouds
    // Small fires. The walker carries one when it is dark enough to need it.
    const dark=(p<.5?a:b).gloom;this.lantern=dark>.6||(this.state==='walk'&&b.gloom>.6&&this.clock>this.figure-5)?1:col.stars>.8?.8:0
    const lamps=u.uLamp.value,w=this.walker;lamps.forEach(l=>l.w=0);const wick=(i,k)=>k*(1+.012*Math.sin(this.time*.9+i*5));if(w.lamp>.02)lamps[0].set(w.light.x,w.light.y,w.light.z,wick(0,mix(4.6,8.6,col.gloom)*w.lamp))
    let i=1;for(const s of this.stages.values())if(s.body.visible&&s.def.lamps){const eye=press.camera.position,list=s.def.lamps.map(l=>[V(l).applyMatrix4(s.frame),l[3]]).sort((a,b)=>a[0].distanceToSquared(eye)-b[0].distanceToSquared(eye)),grown=s.veil.uVeil.value>400?1:ease(s.veil.uVeil.value,8,90);for(const [v,r] of list){if(i>=lamps.length)break;lamps[i].set(v.x,v.y,v.z,wick(i,r*grown*(i>lamps.length-3?.8:1)));i++}}
    this.weather(p<.5?a:b,Math.abs(2*p-1),col)
  }
  weather(m,k,col){
    const f=this.fall,kind=m.gloom>.5?'mote':m.ink.falls,c=f.uColour.value,t=(rgb,a)=>c.set(rgb[0],rgb[1],rgb[2],a*k);f.uLeaf.value=kind==='leaf'||kind==='petal'?1:0
    if(kind==='mote'){f.uDrift.value.set(.07,-.03,.04);f.uGrain.value=.022;f.uSway.value=.6;t(col.tread,.42);this.dust.geometry.setDrawRange(0,420)}
    if(kind==='ash'){f.uDrift.value.set(.35,-.28,.12);f.uGrain.value=.035;f.uSway.value=.7;t(col.disc,.5);this.dust.geometry.setDrawRange(0,240)}
    if(kind==='snow'){f.uDrift.value.set(.3,-.95,.16);f.uGrain.value=.045;f.uSway.value=.45;t([1,1,1],.95);this.dust.geometry.setDrawRange(0,900)}
    if(kind==='petal'){f.uDrift.value.set(.55,-.5,.2);f.uGrain.value=.1;f.uSway.value=.9;t(col.tread,.95);this.dust.geometry.setDrawRange(0,130)}
    if(kind==='leaf'){f.uDrift.value.set(.7,-.6,.25);f.uGrain.value=.11;f.uSway.value=.9;t(col.shade,.95);this.dust.geometry.setDrawRange(0,60)}
  }
  creatures(){
    for(const s of this.stages.values())if(s.body.visible)for(const b of s.birds){
      const veil=s.veil.uVeil.value;b.own.uShow.value=veil>400?1:ease(veil,60,200)
      if(b.crows){if(b.up===undefined&&V([b.crows.x,b.crows.y,b.crows.z]).applyMatrix4(s.frame).distanceTo(this.walker.position)<8.5){b.up=this.time;this.on.startle?.()}b.own.uFly.value=b.up===undefined?-1:this.time-b.up}
    }
  }
}

