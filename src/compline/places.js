import {SAND,Mason} from './mason.js'
import {ease,mix,clamp,field,ridged} from './random.js'

// Every place starts where the last one ended: a ledge at the origin, looking toward -z.
// It hands back a path for the walker, a way out, and somewhere to stand the camera.
export const DEPTH=12           // how thick every threshold is
const F=-.15,Q=Math.PI/2       // the ground sits one step below the ledge
const stone={course:.55},paving={course:.8},rough={course:.25},plain={course:0}

// The wall you leave through.
function gate(m,exit,{x0=-14,x1=14,top,y1=30,y0=-60,holes=[],crumble=.35,look=stone,rim=false}){
  m.at(...exit.p,exit.yaw||0,()=>{
    m.wall({x0,x1,y0,y1,top,z0:-DEPTH,z1:0,crumble,look,back:false,holes:[{x:0,y:0,w:exit.w,h:exit.h,kind:exit.kind||'round',lip:true,chip:.32,rim:.1},...holes]})
    // Orders of moulding, each finer than the last, and two strips that run the height of the wall.
    const kind=exit.kind||'round',fine={...look,course:0},orders=rim?[[.5,.13,.2],[1.15,.09,.13],[1.7,.05,.08]]:[[.5,.09,.12]];for(const [gap,band,out] of orders)m.rim({y:.02,w:exit.w+gap,h:exit.h+gap/2,kind,z:0,band,out,look:fine})
    if(rim){const high=x=>(top?top(x):y1)-.7;for(const k of [-1,1])for(const [off,w,out] of [[1.75,.2,.26],[2.25,.07,.14]]){const x=k*(exit.w/2+off);if(x-w<x0+.3||x+w>x1-.3)continue;const h=Math.min(high(x-w),high(x+w));if(h>exit.h+1.4)m.box(x-w,y0,0,x+w,h,out,fine)}}
  })
}
// Things too far away to ever reach.
function beyond(m,roll,{y=-30,near=130,far=380,n=16,style=roll.pick(['spires','towers','arcades','masses']),clear=0}={}){
  for(let i=0;i<n;i++){
    const z=-roll.range(near,far),x=roll.sign()*roll.range(clear,1)*-z*.95,s=roll.range(.6,1.5)
    if(style==='spires'){m.spire({x,z,y0:y,h:roll.range(60,130)*s,r:roll.range(4,8)*s,sides:roll.pick([4,6,8]),turn:roll()*3});if(roll.chance(.5))m.spire({x:x+roll.range(8,16)*s,z:z+4,y0:y,h:roll.range(40,80)*s,r:4*s})}
    if(style==='towers'){const w=roll.range(5,11)*s,h=roll.range(70,150)*s;m.box(x-w,y,z-w,x+w,y+h,z+w,plain);m.box(x-w*.72,y+h,z-w*.72,x+w*.72,y+h*1.1,z+w*.72,plain);for(const k of [-.45,0,.45])m.box(x+k*w-.35,y+h*.2,z+w,x+k*w+.35,y+h*.93,z+w+.05,{dim:.8})}
    if(style==='masses'){const w=roll.range(14,40)*s,h=roll.range(36,100)*s,k=roll.range(.6,1);m.hexa([[x-w,y,z+w],[x+w,y,z+w],[x+w,y,z-w],[x-w,y,z-w]],[[x-w,y+h,z+w],[x+w,y+h*k,z+w],[x+w,y+h*k,z-w],[x-w,y+h,z-w]],plain)}
    if(style==='arcades'&&i%4===0){const w=roll.range(90,170),h=roll.range(44,80)*s,holes=[];for(let a=-w/2+12;a<w/2-8;a+=17)holes.push({x:a,y:y+2,w:10,h:h*.78});m.at(x,0,z,roll.range(-.5,.5),()=>m.wall({x0:-w/2,x1:w/2,y0:y,y1:y+h,z0:-5,z1:5,holes,crumble:3,look:plain}))}
  }
}
const lawn=(m,x0,x1,z0,z1,y=F,deep=-60)=>m.box(x0,deep,z1,x1,y,z0,paving)

// ── A long climb between two walls, and an arch at the top holding the moon.
function stair(m,roll){
  const hw=roll.range(6,7.6),n=roll.int(38,54),rise=.35,run=.64,H=n*rise,L=n*run,foot=-15,end=foot-L-6,side=roll.sign()
  const exit={p:[0,F+H,end],yaw:0,w:roll.range(6.2,7.8),h:roll.range(12,15.5),kind:'round'}
  lawn(m,-hw-18,hw+18,3,foot)
  m.at(0,F,foot,0,()=>m.stairs({x0:-hw,x1:hw,n,rise,run,base:-60,look:rough}))
  m.box(-hw-.5,-60,end-.5,hw+.5,F+H,foot-L,paving)
  // The tall wall, pierced by slits that keep pace with the steps.
  const near=H+roll.range(15,20),far=H+roll.range(9,13),slits=[],span=-end+2,count=roll.int(2,4)
  for(let i=0;i<count;i++){const at=-foot+3+i*(L/count)+roll.range(0,2),y=F+Math.max(0,(at+foot)*rise/run)+roll.range(1.6,3);slits.push({x:at,y,w:roll.range(1.5,2.4),h:roll.range(8,11),depth:3.4,dark:.7,chip:.15})}
  m.at(-side*hw,0,0,side*Q,()=>{
    const x=v=>side>0?v:-v;m.wall({x0:Math.min(x(-3),x(span)),x1:Math.max(x(-3),x(span)),y0:-60,top:v=>mix(near,far,ease(Math.abs(v)/span*.999,0,1)),z0:-16,z1:0,holes:slits.map(h=>({...h,x:x(h.x)})),crumble:.4,look:stone})
  })
  // Behind it, something taller, turned away.
  const t=roll.range(8,13);m.at(-side*(hw+5+t/2),0,end+8,0,()=>m.wall({x0:-t/2,x1:t/2,y0:-60,top:v=>H+34+side*v*.7,z0:-16,z1:-3,holes:[{x:side*(t/2-2.2),y:H+13,w:1.7,h:7,depth:3}],look:stone}))
  // The other side stays low, so the sky can get in.
  const s=side,x0=s>0?hw:-hw-9,x1=s>0?hw+9:-hw
  m.cheek({x0,x1,z0:foot+2,z1:end+1,y0:F+roll.range(3.4,5),y1:F+H+roll.range(1.6,2.6),base:-60,look:stone})
  const bx=s*(hw+roll.range(2,4)),tall=roll.range(19,26);m.hexa([[Math.min(bx,bx+s*22),-60,-1],[Math.max(bx,bx+s*22),-60,-1],[Math.max(bx,bx+s*22),-60,foot-4],[Math.min(bx,bx+s*22),-60,foot-4]],[[s>0?bx:bx-22,tall+(s>0?0:7),-1],[s>0?bx+22:bx,tall+(s>0?7:0),-1],[s>0?bx+22:bx,tall+(s>0?7:0),foot-4],[s>0?bx:bx-22,tall+(s>0?0:7),foot-4]],stone)
  const lean=roll.range(-.25,.25);gate(m,exit,{x0:-hw-1.2,x1:hw+1.2,top:x=>exit.h+7+x*lean,rim:roll.chance(.5)})
  m.rubble(-side*(hw-1.4),F,foot+3,2.2,9,.5);if(roll.chance(.6))m.at(-side*hw,0,0,side*Q,()=>m.ivy((side>0?1:-1)*roll.range(18,26),near-4,0,7,4,9))
  beyond(m,roll,{y:-40,n:12,clear:.12})
  return {exit,route:[[0,0,-5],[0,F,-12],[0,F,foot],[0,F+H,foot-L,n],[0,F+H,end]],
    cam:{p:[side*1.2,2.3,7.4],look:[-side*.8,9.2,-32],fov:46,out:[[0,H*.62+4,foot-L*.45],[0,F+H+3.4,end+9]]},
    sun:[side*.72,roll.range(.56,.72),.42],disc:roll.chance(.55)?{arch:true,size:.05}:{dir:[side*roll.range(.12,.24),roll.range(.44,.52),-1],size:.06},focus:[0,10,-32],mist:[-6,34],haze:.0036,far:9.5}
}

// ── A stair that doubles back on itself, up the outside of a tower.
function tower(m,roll){
  const s=roll.sign(),n1=roll.int(24,30),n2=roll.int(28,36),rise=.36,run=.62,w=2.6,yaw1=-s*.62,yaw2=s*.86,L1=n1*run,L2=n2*run,H1=F+n1*rise,H2=H1+n2*rise
  const dir=a=>[-Math.sin(a),-Math.cos(a)],d1=dir(yaw1),d2=dir(yaw2),a=[s*4,-11],b=[a[0]+d1[0]*L1,a[1]+d1[1]*L1],turn=[b[0]+d1[0]*3,b[1]+d1[1]*3],c=[turn[0]+d2[0]*3.4,turn[1]+d2[1]*3.4],e=[c[0]+d2[0]*L2,c[1]+d2[1]*L2],g=[e[0]+d2[0]*5,e[1]+d2[1]*5]
  const exit={p:[g[0],H2,g[1]],yaw:yaw2,w:5.8,h:roll.range(10,12.5),kind:roll.pick(['round','round','point'])}
  m.hexa([[-9,-70,3],[9,-70,3],[s>0?9:6,-70,-13],[s>0?-6:-9,-70,-13]],[[-9,F,3],[9,F,3],[s>0?9:6,F,-13],[s>0?-6:-9,F,-13]],paving)
  const flight=(p,y,yaw,n,l)=>m.at(p[0],y,p[1],yaw,()=>{
    m.stairs({x0:-w,x1:w,n,rise,run,base:-90-y,look:rough})
    for(const k of [-1,1])m.cheek({x0:k>0?w:-w-.7,x1:k>0?w+.7:-w,z0:.3,z1:-l-.4,y0:1.05,y1:n*rise+1.05,base:-90-y,look:stone})
  })
  flight(a,F,yaw1,n1,L1);flight(c,H1,yaw2,n2,L2)
  // The landing out over nothing.
  m.at(turn[0],0,turn[1],yaw1,()=>{m.box(-4.4,-90,-3.6,4.4,H1,4,paving);m.box(-4.4,H1-.2,-4.3,4.4,H1+1.05,-3.6,stone);const x=s>0?4.4:-5.1;m.box(x,H1-.2,-4.3,x+.7,H1+1.05,3.2,stone);m.beacon(s*3.7,H1,-2.9,3.8)})
  m.at(e[0],0,e[1],yaw2,()=>m.box(-4,-90,-6,4,H2,0,paving))
  const top=H2+roll.range(24,34),wide=s>0?[-9,16]:[-16,9]
  gate(m,exit,{x0:wide[0],x1:wide[1],y0:-90-H2,top:()=>top-H2,crumble:.6,rim:true,holes:[
    {x:s*9.5,y:-1,w:4.6,h:10,depth:4,chip:.2},{x:s*9.5,y:13,w:2.2,h:5,depth:2.4},{x:-s*5.5,y:15.5,w:1.4,h:3.4,depth:2},{x:s*2.4,y:16,w:1.6,h:4,depth:2.4},{x:s*8,y:-16,w:3.4,h:8,depth:3}]})
  m.at(g[0],H2,g[1],yaw2,()=>{const k=s*9.5;m.box(k-3.6,-1.5,0,k+3.6,-.9,1.7,plain);m.box(k-3.6,.15,1.5,k+3.6,.38,1.7,plain);for(let i=0;i<=16;i++)m.box(k-3.43+i*.425,-.9,1.58,k-3.39+i*.425,.15,1.62,plain);m.ivy(s*5.5,top-H2-1,.05,9,5,12);m.ivy(-s*5,9,.05,4,2,7);m.box(wide[0]-.4,12.2,0,wide[1]+.4,12.7,.45,plain)})
  // A smaller tower, further along the same idea.
  m.spire({x:-s*2,z:-78,y0:-90,h:138,r:5.4,sides:4,look:stone,turn:.6});m.spire({x:s*34,z:-92,y0:-90,h:118,r:4,sides:8})
  beyond(m,roll,{y:-70,n:11,style:'spires',clear:.15})
  const n=[Math.sin(yaw2),Math.cos(yaw2)],v=(p,y)=>[p[0],y,p[1]]
  return {exit,route:[[0,0,-5],v([a[0]*.9,-9],F),v(a,F),[b[0],H1,b[1],n1],v(turn,H1),v(c,H1),[e[0],H2,e[1],n2],v(g,H2)],
    cam:{p:[-s*1.6,2.7,6.6],look:[s*3.4,10.5,-28],fov:50,out:[[s*2,H1+7,-20],[g[0]+n[0]*11,H2+4,g[1]+n[1]*11]]},
    sun:[s*.62,.6,.5],disc:{dir:[s*.34,.5,-1],size:.05},focus:[s*4,12,-28],mist:[-6,46],haze:.0044,birds:[s*22,30,-80],far:6}
}

// ── One thin line of stone over a very long drop.
function bridge(m,roll){
  const s=roll.sign(),long=roll.range(58,68),w=2.2,rise=roll.pick([0,0,.24]),n=rise?24:0,H=F+n*rise,z0=-5,z1=z0-long,exit={p:[0,H,z1-8],yaw:0,w:7.6,h:roll.range(15,19),kind:roll.pick(['round','round','point'])}
  m.box(-8,-90,-7.5,8,F,3,paving)
  const bay=roll.pick([14,18,22]),holes=[];for(let x=12+bay/2;x<long-2;x+=bay)holes.push({x:x,y:-84,w:bay*.74,h:84-roll.range(3.4,4.4),dark:.35})
  m.at(w+.5,0,0,Q,()=>m.wall({x0:6,x1:long+8,y0:-90,y1:F,z0:-2*w-1,z1:0,holes,look:stone}))
  if(n){m.at(0,F,z1+n*.62,0,()=>m.stairs({x0:-w,x1:w,n,rise,run:.62,base:-6,look:rough}))}
  m.box(-w-.5,-3,z1-12,w+.5,H,z1,paving)
  for(const k of [-1,1])for(let z=-8;z>z1+(n?n*.62:0);z-=3.2)if(roll.chance(.9))m.box(k>0?w:-w-.5,F-.1,z-3.1,k>0?w+.5:-w,F+roll.range(.62,.74),z,plain)
  // Lamps someone still tends.
  for(let z=-18;z>z1+8;z-=bay){for(const k of [-1,1])m.beacon(k*(w+.25),F+.6,z,3.5)}
  const lean=roll.range(-.5,.5),big=roll.range(17,24);gate(m,exit,{x0:-big*.8,x1:big,y0:-100,top:x=>exit.h+18+x*lean,crumble:.7,rim:roll.chance(.4),holes:[{x:-big*.8+4,y:5,w:1.5,h:9,depth:3},{x:big-4.4,y:-12,w:2.4,h:13,depth:4},{x:big-4.4,y:9,w:1.5,h:7,depth:3}]})
  if(roll.chance(.35)){m.box(big-6.6,H-13.3,z1-8.2,big-2.2,H-12,z1-6.6,plain);m.someone(big-4.4,H-12,z1-7.2,Math.PI)}
  m.hexa([[-s*34-9,-100,-54],[-s*34+9,-100,-54],[-s*34+9,-100,-76],[-s*34-9,-100,-76]],[[-s*34-9,30,-54],[-s*34+9,22,-54],[-s*34+9,22,-76],[-s*34-9,30,-76]],stone)
  m.spire({x:s*38,z:-96,y0:-100,h:150,r:6,sides:8,look:stone});beyond(m,roll,{y:-80,n:16,clear:.14})
  const aside=roll.chance(.55),steps=n?[[0,F,z1+n*.62],[0,H,z1,n]]:[]
  return {exit,route:[[0,0,-5],[0,F,-9],...steps,[0,H,z1-8]],
    cam:aside?{p:[s*15,8.5,-9],look:[-s*3,3.6,-50],fov:44,in:[[s*1,2.8,2],[s*6,5.4,-4.5]],out:[[s*8,8,-36],[s*1.5,H+4.5,z1+6]]}:{p:[0,2.7,7.6],look:[0,8.6,-40],fov:48,out:[[0,5,-25],[0,H+4,z1+4]]},
    sun:[-s*.55,.5,roll.pick([.5,.5,-.45])],disc:aside?{dir:[-s*.3,.3,-1],size:.09}:{dir:[roll.range(-.05,.05),.46,-1],size:.11},focus:[0,0,-38],mist:[-9,44],haze:.0046,birds:[-s*10,14,-60],far:22}
}

// ── A hall with the sun coming in sideways, one bar of light at a time.
function hall(m,roll){
  const s=roll.sign(),hw=roll.range(7.5,9.5),bay=roll.range(7.6,9),nb=roll.int(7,8),L=nb*bay,tall=roll.range(21,26),open=roll.chance(.3),kind=roll.pick(['round','round','point']),end=-7-L
  const exit={p:[0,F,end-1],yaw:0,w:roll.range(5.4,7),h:roll.range(10.5,13.5),kind}
  lawn(m,-hw-4,hw+4,3,end-2)
  const w=bay*roll.range(.5,.62),wh=tall*.66,holes=[],blind=[];for(let i=0;i<nb;i++){const x=7+bay*(i+.5);holes.push({x:s*x,y:F+roll.pick([1.1,0,0]),w,h:wh,kind,dark:.5,chip:.22});blind.push({x:-s*x,y:F+2.2,w:w*.62,h:wh*.72,kind,depth:1.3,dark:.75,back:.7})}
  const x=v=>s>0?[-4,-end+14]:[end-14,4]
  // Open arches toward the light; blind ones across from them.
  m.at(s*hw,0,0,-s*Q,()=>{const [a,b]=x();m.wall({x0:-b,x1:-a,y0:-8,y1:open?tall+4:tall+hw+4,z0:-3,z1:0,holes:holes.map(h=>({...h,x:-h.x})),look:{...stone,dim:.18},crumble:open?1.6:0})})
  m.at(-s*hw,0,0,s*Q,()=>{const [a,b]=x();m.wall({x0:a,x1:b,y0:-8,y1:open?tall+7:tall+hw+4,z0:-3,z1:0,holes:blind.map(h=>({...h,x:-h.x})),look:{...stone,dim:.12},crumble:open?1.6:0})})
  if(!open){
    const seg=16;for(let i=0;i<seg;i++){const a=Math.PI*i/seg,b=Math.PI*(i+1)/seg,p=t=>[Math.cos(t)*hw,tall-1+Math.sin(t)*hw],n=t=>[-Math.cos(t),-Math.sin(t),0],[u,v]=[p(a),p(b)];m.quad([u[0],u[1],4],[v[0],v[1],4],[v[0],v[1],end-2],[u[0],u[1],end-2],{course:0},[n(a),n(b),n(b),n(a)],[.8,.8,.8,.8])}
    m.box(-hw-3,tall+hw,end-2,hw+3,tall+hw+1.5,4,plain)
  }
  for(let i=0;i<=nb;i++){const z=-7-bay*i;if(open&&roll.chance(.3))continue;m.rim({y:F-1,w:hw*2-1.1,h:tall+hw-1.6,kind:'round',z:z-.6,band:.62,out:1.2,look:{dim:open?.1:.35}});for(const k of [-1,1])m.box(k*hw-.95,F,z-.95,k*hw+.95,F+1.3,z+.95,{dim:.25})}
  gate(m,exit,{x0:-hw-3,x1:hw+3,y0:-8,y1:tall+hw+6,look:{...stone,dim:.25},rim:true,crumble:0,holes:[{x:0,y:exit.h+3,w:2.6,h:2.6,depth:2}]})
  for(let i=1;i<nb;i+=2){const z=-7-bay*i;m.stand(-s*(hw-1.7),F,z+1.5,2.3,3)}
  return {exit,route:[[0,0,-5],[0,F,-8],[s*1.1,F,end*.5],[0,F,end-1]],
    cam:{p:[-s*2,2.1,7.2],look:[s*.8,7.4,-34],fov:48,out:[[-s*.6,3.6,end*.45],[0,3.6,end+9]]},
    sun:[s*.82,roll.range(.34,.44),roll.range(-.34,.12)],disc:{arch:true,size:.05},focus:[0,8,end*.5],mist:[-14,30],haze:.0042,shaft:open?.16:.62,inside:!open,gloom:open?0:.2,dim:0,far:18}
}

// ── Under everything: a field of columns, a thousand small lights, one hole in the roof.
function crypt(m,roll){
  const c=8,bays=9,spring=roll.range(7.4,8.8),rise=roll.range(3.6,4.2),end=-c*bays-6,off=-6,r=.44,hole=[roll.range(-1,1),off-c*(roll.int(1,2)+.5)]
  const fold=v=>{const f=((v/c)%1+1)%1*2-1;return Math.sqrt(Math.max(0,1-f*f))}
  const roof=(x,z)=>Math.hypot(x-hole[0],z-hole[1])<2.5?NaN:spring+rise*Math.max(fold(x+c/2),fold(z-off))
  const exit={p:[0,F,end],yaw:0,w:5.2,h:7.4,kind:'round'}
  lawn(m,-46,46,3,end-1);const from=m.n.length;m.ground(roof,-44,44,end,2,.8,{dim:.25});for(let i=from;i<m.n.length;i++)m.n[i]*=-1
  // Light well: the thickness of the ground above.
  m.lathe([[2.75,spring+rise-.6],[2.7,spring+rise+2.4]],hole[0],hole[1],18,{dim:.1})
  const slab=[[-50,hole[0]-2.6,-90,6],[hole[0]+2.6,50,-90,6],[hole[0]-2.6,hole[0]+2.6,-90,hole[1]-2.6],[hole[0]-2.6,hole[0]+2.6,hole[1]+2.6,6]];for(const [a,b,p,q] of slab)m.box(a,spring+rise+.6,p,b,spring+rise+2,q,plain)
  const lamps=[],cluster=(x,z,n,s=1)=>{for(let i=0;i<n;i++)m.candle(x+roll.range(-.45,.45),F,z+roll.range(-.45,.45),s*roll.range(.8,1.3));lamps.push([x,F+.95,z,roll.range(7,10)])}
  for(let i=-5;i<=4;i++)for(let k=0;k<=bays;k++){
    const x=c*(i+.5),z=off-c*k;if(k===bays&&Math.abs(x)<5)continue;m.column({x,z,y0:F,y1:spring+.1,r,look:{dim:.05},plainly:Math.abs(i+.5)>2||k>6})
    const inner=i===-1||i===0;if(inner&&(k===0&&i===0||roll.chance(.68))){cluster(x+(i<0?1.3:-1.3),z+roll.range(-.4,.9),roll.int(4,9),1.5);if(roll.chance(.4))m.stand(x+(i<0?1.9:-1.9),F,z+.2,roll.range(1.9,2.6),3)}else if(!inner&&roll.chance(.42))for(let q=roll.int(1,4);q--;)m.candle(x+roll.range(-1.6,1.6),F,z+roll.range(1.1,1.7),1.1)
    if(!inner&&Math.abs(i+.5)<2&&roll.chance(.55)){const tx=x-Math.sign(x)*c/2;m.box(tx-.95,F,z-c/2-1.6,tx+.95,F+.95,z-c/2+1.6,rough);m.box(tx-1.12,F+.95,z-c/2-1.78,tx+1.12,F+1.2,z-c/2+1.78,plain);if(roll.chance(.5)){m.candle(tx+.5,F+1.2,z-c/2+1.3,1);m.candle(tx-.4,F+1.2,z-c/2+1.4,1)}}
  }
  for(const k of [-1,1])m.box(k>0?43.4:-45,F,end-1,k>0?45:-43.4,18,4,{...stone,dim:.4});m.box(-45,F,1.6,-5,18,3,{dim:.5});m.box(5,F,1.6,45,18,3,{dim:.5})
  gate(m,exit,{x0:-46,x1:46,y0:-6,y1:18,crumble:0,look:{...stone,dim:.1},rim:true});cluster(-3.7,end+1,6,1.3);cluster(3.7,end+1,5,1.3)
  m.rubble(hole[0]+1.5,F,hole[1]+1,2.2,8,.5)
  return {exit,route:[[0,0,-5],[0,F,-9],[hole[0]-.4,F,hole[1]-1],[0,F,end]],
    cam:{p:[1.1,1.9,6.6],look:[-.5,4.9,-26],fov:50,out:[[.8,2.6,end*.42],[0,2.9,end+8]]},
    sun:[.13,.97,.1],disc:{arch:true,size:.045},focus:[0,2,-38],mist:[-14,30],haze:.0125,shaft:4.6,inside:true,gloom:1,dim:.2,lamps,damp:true,far:13}
}

// ── A nave with the tide in.
function drowned(m,roll){
  const s=roll.sign(),wx=roll.range(11,14),bay=roll.range(11,13.5),tall=roll.range(24,31),long=130,W=-.72,end=-70,up=8,H=F+up*.3
  const exit={p:[0,H,end],yaw:0,w:7,h:roll.range(13,17),kind:'round'}
  m.box(-6,-9,-7,6,F,3,paving)
  for(const k of [-1,1]){
    const holes=[],broken=roll.range(60,150),low=roll.range(.35,.7);for(let i=0;i<9;i++)holes.push({x:-k*(12+bay*(i+.5)),y:-5,w:bay*.66,h:tall*.74,dark:.4,chip:.25})
    m.at(k*wx,0,0,-k*Q,()=>m.wall({x0:k>0?-long:3,x1:k>0?-3:long,y0:-7,top:x=>tall+(Math.abs(x)>broken?-tall*.2:0)+Math.sin(x*.16+k)*1.4*low,z0:-4.4,z1:0,holes,crumble:1.6,look:stone}))
    if(roll.chance(.75))m.at(k*(wx+26),0,0,-k*Q,()=>m.wall({x0:k>0?-170:30,x1:k>0?-30:170,y0:-7,y1:tall*1.3,z0:-6,z1:0,holes:Array.from({length:8},(_,i)=>({x:-k*(40+16*i),y:-5,w:10,h:tall*.9})),crumble:2,look:plain}))
  }
  const stops=[];let z=-6.9;while(z>end+up*.62+5){const l=roll.range(3.2,5.2),t=roll.range(-.05,.03),x=roll.range(-.22,.22);m.box(x-2,-6,Math.max(z-l,end+up*.62+3),x+2,F+t,z,paving);stops.push(z-l/2);z-=l+roll.range(.18,.42)}
  m.at(0,F,end+up*.62+4,0,()=>m.stairs({x0:-4.4,x1:4.4,n:up,rise:.3,run:.62,base:-6,look:rough}));m.box(-4.4,-6,end-1,4.4,H,end+4,paving)
  const lean=roll.range(-.6,.6);gate(m,exit,{x0:-roll.range(8.5,10),x1:roll.range(8.5,10),y0:-10,top:x=>exit.h+roll.range(9,9.3)+x*lean,crumble:.5,rim:true})
  for(let i=0;i<7;i++){const k=roll.sign(),x=k*roll.range(4,wx-2),q=-roll.range(14,64);if(roll.chance(.5))m.rock(x,W-.1,q,roll.range(.4,1.3),plain);else m.at(x,W,q,roll()*3,()=>m.column({x:0,z:0,y0:-4,y1:roll.range(1.2,7),r:.52,look:plain,plinth:false,broken:true}))}
  beyond(m,roll,{y:-6,n:14,clear:.1,near:150})
  const back=roll.chance(.65)
  return {exit,route:[[0,0,-5],[0,F,-9],[0,F,end+up*.62+4],[0,H,end+4,up],[0,H,end]],water:W,
    cam:{p:[-s*1.5,1.9,6.2],look:[s*2.2,5.6,-36],fov:48,out:[[-s*.8,3.4,-28],[0,H+3.2,end+11]]},
    sun:back?[s*.42,.36,-.62]:[s*.7,.52,.42],disc:{dir:[s*roll.range(.03,.07),.345,-1],size:.125},focus:[0,6,-34],mist:[-20,20],haze:.0062,birds:[-s*6,30,-60],damp:true,far:18,stops}
}

// ── A well as wide as a village. The stair goes round it.
function well(m,roll){
  const s=roll.sign(),R=roll.range(20,23),K=16,cz=-(R+3),n=roll.int(76,92),out=roll.pick([9,10]),fe=out/K*Math.PI*2,H=n*.19,inner=R-4.4,mid=R-2.2,f0=.34,f1=fe-.24,top=roll.range(40,48)
  const at=(f,r)=>[Math.sin(f)*r*s,cz+Math.cos(f)*r],wide=2*R*Math.tan(Math.PI/K),g=at(fe,R),yaw=s*fe+Math.PI,exit={p:[g[0],F+H,g[1]],yaw,w:5.4,h:9,kind:'round'}
  for(let i=0;i<K;i++){
    const f=i/K*Math.PI*2,p=at(f,R),near=i===0||i===1||i===K-1,holes=[]
    for(let y=near?20:-50;y<top-9;y+=11.5){if(i===out&&Math.abs(y-(F+H)-1)<11)continue;holes.push({x:0,y,w:3.5,h:7.4,depth:1.8,dark:.72,back:.85,chip:.16})}
    if(i===out)holes.push({x:0,y:F+H,w:exit.w,h:exit.h,lip:true,chip:.25,rim:.1})
    m.at(p[0],0,p[1],s*f+Math.PI,()=>{m.wall({x0:-wide/2-.05,x1:wide/2+.05,y0:near?17:-64,y1:top,z0:-DEPTH,z1:0,holes,look:stone,back:false,ends:false});if(i===out)m.rim({y:F+H+.02,w:exit.w+.8,h:exit.h+.4,z:0,band:.4,out:.16,look:plain});for(let y=near?31:-52;y<top;y+=23)m.box(-wide/2,y-.4,0,wide/2,y+.2,.32,plain)})
  }
  const slab=(a,b,ya,yb,deep,look)=>{const o=R*1.03,[p,q,u,v]=[at(a,inner),at(a,o),at(b,o),at(b,inner)],P=(p,y)=>[p[0],y,p[1]];m.quad(P(p,yb),P(q,yb),P(u,yb),P(v,yb),look,[0,1,0]);m.quad(P(p,ya-deep),P(p,yb),P(v,yb),P(v,yb-deep),{...look,course:0,dim:.08},[-Math.sin((a+b)/2)*s,0,-Math.cos((a+b)/2)]);m.quad(P(p,ya),P(q,ya),P(q,yb),P(p,yb),{...rough,dim:.32},[-Math.cos(a)*s,0,Math.sin(a)]);m.quad(P(p,ya-deep),P(q,ya-deep),P(u,yb-deep),P(v,yb-deep),{...look,dim:.6},[0,-1,0])}
  for(let i=-4;i<4;i++)slab(i*f0/4,(i+1)*f0/4,F,F,1.8,paving)
  for(let i=0;i<n;i++)slab(mix(f0,f1,i/n),mix(f0,f1,(i+1)/n),F+i*.19,F+(i+1)*.19,1.6,rough)
  for(let i=0;i<6;i++)slab(f1+i*.08,f1+(i+1)*.08,F+H,F+H,1.6,paving)
  // Two bridges nobody has found the way onto.
  for(const [y,a] of [[top-13,roll.range(-.7,.7)],[-19,roll.range(-.7,.7)]])m.at(0,0,cz,a,()=>m.at(0,0,1.5,0,()=>{m.wall({x0:-R-2,x1:R+2,y0:y-7,y1:y,z0:-3,z1:0,holes:[{x:0,y:y-6.99,w:R*1.72,h:5.6,kind:'low',dark:.3}],look:stone});if(y>0&&roll.chance(.5))m.someone(roll.range(-7,7),y,-1.2,roll.pick([0,Math.PI]))}))
  for(const f of [.9,1.7,2.6]){const p=at(f,inner+.5),y=F+Math.max(0,(f-f0)/(f1-f0))*H;m.candle(p[0],y+.2,p[1],1.8)}
  const arc=[];for(let i=1;i<=22;i++){const f=mix(f0,f1,i/22),p=at(f,mid);arc.push([p[0],F+H*i/22,p[1],n/22])}
  const q=at(f0,mid),land=at(fe,mid)
  return {exit,route:[[0,0,-5],[q[0],F,q[1]],...arc,[land[0],F+H,land[1]],[...exit.p]],
    cam:{p:[-s*1.4,2.6,5.4],look:[s*.8,9.4,-2*R],fov:50,out:[[-s*2,H*.5+4,cz+4],[mix(g[0],0,.5),F+H+3.2,mix(g[1],cz,.5)]]},
    sun:[s*roll.range(.25,.5),.8,.42],disc:{arch:true,size:.05},focus:[0,8,cz],mist:[-12,40],haze:.006,shaft:.2,birds:[0,18,cz],round:true,far:1.4}
}

// ── Open ground, and a door a long way off.
function minster(m,roll){
  const s=roll.sign(),a=roll()*6,b=roll()*6,gx=s*roll.range(-2,6),gz=-70,gy=roll.range(1.5,4.5),kind=roll.pick(['point','point','round']),high=roll.range(1.6,2.8)
  const swell=(x,z)=>{const u=x*.052+z*.021+Math.sin(z*.04+a)*.9,v=x*.03-z*.055+b;return (1-Math.abs(Math.sin(u)))**1.6*high+Math.sin(v)*high*.55+Math.sin(x*.19+z*.13+a)*.18}
  const land=(x,z)=>{const near=ease(-z,5,24),d=Math.hypot(x-gx,z-gz),far=ease(d,9,26);return mix(gy,mix(F,F+swell(x,z)-.6,Math.max(near,ease(Math.abs(x),10,30))),far)-ease(-z,90,150)*4}
  m.ground(land,-120,120,-160,1,2.1,{kind:SAND});m.ground((x,z)=>land(x,z)-.02,-10,10,-8,3,1.5,{kind:SAND})
  const exit={p:[gx,gy,gz],yaw:0,w:roll.range(6.4,7.6),h:roll.range(13,16),kind},wide=9.5,eaves=exit.h+6
  gate(m,exit,{x0:-wide,x1:wide,y0:-12,top:x=>eaves+Math.max(0,wide-Math.abs(x))*1.25,crumble:.4,rim:true,holes:[{x:0,y:exit.h+2.6,w:4.4,h:5.6,kind,depth:2.2}]})
  m.at(gx,gy,gz,0,()=>{
    for(const k of [-1,1]){
      const w=4.2,x=k*(wide+w),h=eaves+roll.range(6,16);m.wall({x0:x-w,x1:x+w,y0:-12,y1:h,z0:-14,z1:1.4,look:stone,crumble:.3,holes:[{x,y:4,w:2,h:9,kind,depth:2},{x,y:17,w:1.8,h:7,kind,depth:2}]});m.spire({x,z:-6,y0:h,h:roll.range(24,40),r:w*1.1,sides:8})
      for(const q of [-1,1])m.spire({x:x+q*w*.82,z:.4,y0:h-3,h:10,r:.8,sides:4,turn:.785});m.spire({x:k*(wide-.6),z:1.2,y0:-6,h:eaves+12,r:1.3,sides:4,turn:.785})
      m.spire({x:k*26,z:-20,y0:-12,h:roll.range(46,74),r:4,sides:8});m.spire({x:k*38,z:-34,y0:-12,h:roll.range(36,60),r:4.6,sides:6})
    }
    m.spire({x:roll.range(-4,4),z:-30,y0:0,h:roll.range(66,84),r:5.6,sides:8})
  })
  for(const k of [-1,1]){const x=k*roll.range(10,13.5),z=-roll.range(15,24),y=land(x,z);m.at(x,y,z,roll.range(-.1,.1),()=>m.column({x:0,z:0,y0:-1,y1:roll.range(11,19),r:.86,look:plain,broken:true}));m.rubble(x-k*1.9,y,z+2,3.4,10,.9)}
  for(let i=0;i<8;i++){const x=roll.sign()*roll.range(12,46),z=-roll.range(18,72);m.at(x,land(x,z)-1.2,z,roll()*6,()=>m.column({x:0,z:0,y0:0,y1:roll.range(5,15),r:.8,look:plain,broken:true}))}
  beyond(m,roll,{y:-20,n:16,style:roll.pick(['spires','masses'])})
  const pts=[];for(let i=1;i<=16;i++){const t=i/16,z=mix(-9,gz+4,t),x=Math.sin(t*Math.PI*1.7)*s*5*(1-t*.4)+gx*ease(t);pts.push([x,land(x,z),z])}
  const planet=roll.chance(.8);return {exit,route:[[0,0,-5],[0,F,-7.4],...pts,[gx,gy,gz]],soft:true,
    cam:{p:[s*.9,2.4,7],look:[gx*.35,11.4,-36],fov:50,out:[[gx*.5,7.6,-30],[gx,gy+4.4,gz+10]]},
    sun:[-s*.68,roll.range(.3,.46),roll.pick([.45,-.2])],disc:{dir:[-s*roll.range(.18,.3),roll.range(.4,.5),-1],size:planet?.11:.07},focus:[0,6,-38],mist:[-9,20],haze:.0056,wind:2,birds:[s*16,30,-90],far:18}
}

// ── Whoever this was, they are remembered. The way through is the hem of the robe.
function colossus(m,roll){
  const s=roll.sign(),h=roll.range(31,36),pz=-56,ph=roll.range(12.5,14.5),pw=roll.range(12,15),up=9,H=F+up*.3,seed=roll.range(1,9)
  const exit={p:[0,H,pz],yaw:0,w:roll.range(5.8,6.8),h:roll.range(8.6,9.8),kind:roll.pick(['round','flat','round'])}
  lawn(m,-70,70,3,pz-34)
  m.at(0,F,pz+up*.7+3,0,()=>m.stairs({x0:-9,x1:9,n:up,rise:.3,run:.7,base:-2,look:rough}));m.box(-9,-2,pz-1,9,H,pz+3,paving)
  gate(m,exit,{x0:-pw,x1:pw,y0:-8,y1:ph,crumble:.3,rim:true});m.at(0,H,pz,0,()=>{m.box(-pw,-6,-28,pw,ph,-DEPTH+.01,stone);m.box(-pw-.6,ph-.1,-28,pw+.6,ph+.9,.6,plain);m.colossus({y:ph+.9,z:-11,h,look:{course:.16},seed})})
  // Their company, waiting on either side.
  const kind=roll.pick(['robes','robes','needles','columns']),count=3;for(let i=0;i<count;i++)for(const k of [-1,1]){
    const x=k*roll.range(14.5,16),z=-15-i*13.5
    if(kind==='robes'){if(roll.chance(.12)){m.rubble(x,F,z,3,9,1.3);m.box(x-2.6,F,z-2.6,x+2.6,F+2.2,z+2.6,stone);continue}m.box(x-2.6,F,z-2.6,x+2.6,F+2.2,z+2.6,stone);m.colossus({x,y:F+2.2,z,h:roll.range(10.5,12),yaw:-k*Q+k*.25,look:{course:.1},seed:seed+i+k*3})}
    if(kind==='needles')m.stele({x,z,y0:F,h:roll.range(21,27),w:1.15,d:1.15,look:plain})
    if(kind==='columns'){const b=roll.chance(.25);m.column({x,z,y0:F,y1:b?roll.range(8,13):21,r:.98,look:plain,broken:b})}
  }
  for(const k of [-1,1]){m.at(k*42,0,-70,-k*.3,()=>m.wall({x0:k>0?-35:-24,x1:k>0?24:35,y0:-8,top:x=>17-k*x*.22,z0:-9,z1:0,holes:[-14,-5,4,13].map(x=>({x,y:F,w:5,h:11.5,depth:5,chip:.3})),crumble:.8,look:stone}));m.stand(k*5,H,pz+1.3,2.4,3);m.stand(k*6.6,H,pz+1.7,1.8,3);for(let i=0;i<4;i++)m.candle(k*(4.9+roll()*2.6),H,pz+.6+roll()*1.6,1.8)}
  beyond(m,roll,{y:-10,n:12,near:170,clear:.34})
  const head=[0,H+ph+h*.86,pz-11],c=[-s*1.1,2.3,8.4]
  return {exit,route:[[0,0,-5],[0,F,-9],[0,F,pz+up*.7+3],[0,H,pz+3,up],[0,H,pz]],
    cam:{p:c,look:[0,14,-38],fov:53,out:[[-s*1,6,-26],[0,H+3.4,pz+10]]},
    sun:[s*.62,.56,.44],disc:{dir:[head[0]-c[0],head[1]-c[1],head[2]-c[2]],size:.105,halo:true},focus:[0,14,-40],mist:[-12,30],haze:.0044,birds:[s*12,34,-70],crows:[s*3.4,F,-27],far:19}
}

// ── A cliff of arches. The way up crosses its whole face.
function arcades(m,roll){
  const s=roll.sign(),z=-46,n=26,rise=.42,run=.54,L=n*run,H=n*rise,tier=11,rows=5,gx=-s*18,kind=roll.pick(['round','round','low']),exit={p:[gx,F+2*H,z],yaw:0,w:5.4,h:8.9,kind:'round'}
  lawn(m,-70,70,3,z-1)
  const holes=[],step=roll.range(7.2,8.6);for(let r=0;r<rows;r++)for(let i=-6;i<=6;i++){const x=i*step,y=F+r*tier+(r?.9:0);if(r===2&&Math.abs(x-gx)<6.2)continue;if(roll.chance(.05))continue;holes.push({x:x-gx,y:y-(F+2*H),w:step*.6,h:r===rows-1?6:8.3,kind,depth:roll.chance(.12)?1:4.6,dark:.8,chip:.18})}
  m.at(...exit.p,0,()=>{
    m.wall({x0:-64-gx,x1:64-gx,y0:-30-2*H,top:x=>rows*tier-2*H+Math.sin(x*.11)*1.4+(x*s>30?-6:0),z0:-DEPTH,z1:0,holes:[{x:0,y:0,w:exit.w,h:exit.h,lip:true,chip:.25,rim:.1},...holes],crumble:1.1,look:stone,back:false});m.rim({y:.02,w:exit.w+.8,h:exit.h+.4,z:0,band:.4,out:.18,look:plain})
    for(let r=1;r<rows;r++){const y=F+r*tier-(F+2*H);if(r===2){m.box(-64-gx,y-.5,0,-4,y,.5,plain);m.box(4,y-.5,0,64-gx,y,.5,plain)}else m.box(-64-gx,y-.5,0,64-gx,y,.5,plain)}
  })
  const flight=(x,y,q,dir)=>m.at(x,y,q,-dir*Q,()=>{m.stairs({x0:-2,x1:2,n,rise,run,base:-20-y,look:{course:.3,tone:.16}})})
  flight(-s*14,F,z+6,s);flight(0,F+H,z+2,-s)
  // Both flights ride on arches of their own, each a little taller than the last.
  const ride=(from,to,y0,q,look)=>{const lo=Math.min(from,to),hi=Math.max(from,to),up=x=>y0+(x-from)/(to-from)*H,holes=[];for(let i=0;i<4;i++){const x=mix(from,to,(i+.62)/4),h=up(x)-F-1.7;if(h>2.4)holes.push({x,y:F,w:2.5,h,depth:.4,dark:.9,back:1,chip:.12})}m.at(0,0,q,0,()=>m.wall({x0:lo,x1:hi,y0:-20,top:x=>up(x)+.95,z0:-.5,z1:0,holes,look,crumble:.12}))}
  ride(-s*14,0,F,z+8.5,{course:.5,tone:.1});ride(0,-s*L,F+H,z+4.5,{course:.5,tone:.05})
  if(roll.chance(.4))m.someone(-s*4.6,F+tier*3+.9,z-1,Math.PI)
  const span=(a,b)=>[Math.min(a,b),Math.max(a,b)],[l0,l1]=span(-s*.01,s*5.4),[u0,u1]=span(-s*(L-.01),-s*22)
  m.box(l0,-20,z,l1,F+H,z+8.5,paving);m.box(l0,F+H,z+8,l1,F+H+.9,z+8.5,stone);m.box(s>0?l1-.5:l0,F+H,z,s>0?l1:l0+.5,F+H+.9,z+8,stone)
  m.box(u0,-20,z,u1,F+2*H,z+4.4,paving);m.box(u0,F+2*H,z+3.9,u1,F+2*H+.9,z+4.4,stone)
  for(const k of [s*4,-s*20.5]){const hi=k===s*4?F+H:F+2*H;m.beacon(k,hi+.9,k===s*4?z+8.2:z+4.1,1.7)}
  // Foreground: what is left of the court.
  for(const k of [-1,1])for(let i=0;i<2;i++){const x=k*roll.range(13,20),q=-14-i*12;const tall=roll.pick([9,13,19,19]);m.column({x,z:q,y0:F,y1:tall,r:.9,look:plain,broken:tall<19});if(tall<19)m.rubble(x-k*2,F,q+1,2.6,6,.8)}
  m.at(-s*30,0,z+4,0,()=>m.ivy(0,F+tier*3,-3.8,11,8,16));beyond(m,roll,{y:0,n:8,near:180,clear:.3,style:'towers'})
  const v=[[-s*8,F,-24],[-s*15.4,F,z+8],[-s*15,F,z+6],[-s*14,F,z+6]]
  return {exit,route:[[0,0,-5],[0,F,-9],...v,[-s*14+s*L,F+H,z+6,n],[s*2.6,F+H,z+5.4],[s*2.4,F+H,z+2],[0,F+H,z+2],[-s*L,F+2*H,z+2,n],[gx,F+2*H,z+2],[...exit.p]],
    cam:{p:[s*1,2.5,6.8],look:[-s*2.6,12.4,-36],fov:52,out:[[-s*5,17,-22],[gx,F+2*H+3.2,z+10]]},
    sun:[s*.8,.55,.27],disc:{dir:[s*.3,.62,-1],size:.055},focus:[0,14,-34],mist:[-14,30],haze:.0038,birds:[s*10,40,-40],crows:[-s*4,F,-26],far:18}
}

// ── The road came apart and nobody told it to fall.
function stepping(m,roll){
  const s=roll.sign(),count=roll.int(10,12),gz=-60,exit={p:[0,0,gz],yaw:0,w:roll.range(5.6,6.6),h:roll.range(12,14.5),kind:'round'},route=[[0,0,-5]],raft=(x,y,z,r,deep)=>m.raft(x,y,z,r,deep*1.5,rough)
  let y=F,z=-9.4;m.box(-5,-3,-7.2,5,F,3,paving);m.hexa([[-1.6,-22,-3],[1.6,-22,-3],[1.6,-22,-4],[-1.6,-22,-4]],[[-5,-3,3],[5,-3,3],[5,-3,-7.2],[-5,-3,-7.2]],rough,'ud')
  const stops=[],reach=(gz+7.5-z)/(count-1),swing=roll.range(3.4,5.4);for(let i=0;i<count;i++){const t=i/(count-1),x=Math.sin(t*Math.PI*1.55)*s*swing*Math.min(1,(1-t)*3);raft(x,y,z,roll.range(2.35,2.75),roll.range(2.6,7));route.push([x,y,z+1.6],[x,y,z-1.6]);stops.push(z);y+=i<count-1?roll.range(.3,.62):0;z+=reach}
  exit.p=[0,y,gz];const h=exit.h+roll.range(8,13),w=roll.range(6.4,8.4);gate(m,exit,{x0:-w,x1:w,y0:-3,y1:h,crumble:.45,rim:roll.chance(.5)})
  m.at(0,y,gz,0,()=>{m.box(-w,-3,-DEPTH,w,0,5.6,paving);m.hexa([[-1.4,-34,-3],[1.4,-34,-3],[1.4,-34,-6],[-1.4,-34,-6]],[[-w,-3,5.6],[w,-3,5.6],[w,-3,-DEPTH],[-w,-3,-DEPTH]],rough,'ud');for(let i=0;i<4;i++){if(i<2)m.stand((i%2?1:-1)*(exit.w/2+1.5),0,1.2,2.2,3)}})
  route.push([0,y,gz+4],[0,y,gz])
  {const x=-s*roll.range(12,15),b=y+roll.range(3,7),q=gz+roll.range(10,20);raft(x,b,q,2.4,5);if(roll.chance(.45)){m.someone(x,b,q,roll.pick([Math.PI,0]));m.beacon(x+.8,b,q+.4,2.4)}}
  for(let i=0;i<22;i++){const k=roll.sign(),x=k*roll.range(13,60),q=-roll.range(24,130),b=roll.range(-16,26),r=roll.range(1.2,6);raft(x,b,q,r,r*roll.range(1.4,3));if(r>3.4&&roll.chance(.7))m.at(x,b-.1,q,roll.range(-.5,.5),()=>roll.chance(.55)?m.wall({x0:-r*.62,x1:r*.62,y0:0,y1:r*2.7,z0:-1,z1:1,holes:[{x:0,y:.02,w:r*.66,h:r*1.9}],look:plain,crumble:.4}):m.column({x:0,z:0,y0:0,y1:r*2.4,r:r*.11,broken:true}));if(roll.chance(.2))m.ivy(x,b,q+r*.8,r*1.2,r,5)}
  beyond(m,roll,{y:-90,n:10,style:'spires',clear:.2,near:170})
  return {exit,route,cam:{p:[s*1.1,2.7,7],look:[-s*.6,8.4,-38],fov:48,out:[[s*1.6,y*.6+5,-28],[0,y+3.6,gz+9]]},
    sun:[-s*.6,.55,.5],disc:{dir:[s*roll.range(.02,.06),.37,-1],size:.13},focus:[0,2,-34],mist:[-14,40],haze:.0042,birds:[-s*14,16,-60],far:13.5,stops}
}

// ── Country. Less of everything: a ground, a sky, one door, and the light doing the work.

// A door with nothing behind it, standing by itself.
function monolith(m,exit,{w,over,taper=0,y0=-14}){
  gate(m,exit,{x0:-w,x1:w,y0,top:x=>exit.h+over-Math.abs(x)*taper,crumble:0,look:plain,rim:false})
}
// One long crest, and the only way is along it.
function dunes(m,roll){
  const s=roll.sign(),long=roll.range(80,96),high=roll.range(6,9.5),swing=roll.range(9,13),turns=roll.range(1.15,1.45),base=-7,t=z=>clamp((-z-7)/(long-7)),lee=roll.sign()
  const crest=z=>{const k=t(z),past=Math.max(0,-z-long);return [s*Math.sin(k*Math.PI*turns)*swing*(.35+k*.65)+past*s*.25,F+high*ease(k)+Math.sin(k*9)*.35*k-past*.05]},[gx,gy]=crest(-long)
  const exit={p:[gx,gy,-long],yaw:0,w:roll.range(5.4,6.4),h:roll.range(12,15),kind:roll.pick(['round','flat','round'])}
  m.dune({z0:-4.5,z1:-long-70,crest,lee,base,flat:z=>.35+6.5*ease(-z,long-15,long-2)*(1-ease(-z,long+12,long+30)),wide:52})
  m.skin(Array.from({length:12},(_,j)=>Array.from({length:12},(_,i)=>[-420+i*76,base-.3,14-j*42])),{kind:SAND})
  // The rest of the sea of sand, one ridge behind another.
  for(let i=0;i<7;i++){const far=150+i*i*9+roll.range(0,16),h=roll.range(11,17)+i*4.5,a=roll()*6,b=roll.range(.016,.026),k=roll.sign();m.at(roll.range(-60,60),0,-far,Q+roll.range(-.22,.22),()=>m.dune({z0:-210,z1:210,step:4,lee:k,base,wide:80,wind:.3,slip:.6,crest:z=>[Math.sin(z*b+a)*14,base+h*(.5+.32*Math.sin(z*.013+a*2)+.18*Math.sin(z*.031+a))]}))}
  for(const k of [-1,1]){const h=roll.range(7,11),a=roll()*6;m.at(k*roll.range(58,72),0,-20,k*.3,()=>m.dune({z0:30,z1:-150,step:3,lee,base,wide:40,crest:z=>[Math.sin(z*.03+a)*9,base+h*(.6+.4*Math.sin(z*.021+a))]}))}
  monolith(m,exit,{w:exit.w/2+roll.range(1.6,2.6),over:roll.range(3,8)})
  const pts=[];for(let i=1;i<=26;i++){const z=mix(-7.4,-long+3,i/26),[x,y]=crest(z);pts.push([x,y,z])}const [mx,my]=crest(-long*.5)
  return {exit,route:[[0,0,-5],[0,F,-7],...pts,[gx,gy,-long]],soft:true,
    cam:{p:[-s*.4,4.4,-1.2],alt:[[-s*2.6,3.6,-2],[s*2.4,4,-1.6]],look:[gx*.5,6.4,-long*.6],fov:47,in:[[0,3,1.5]],out:[[mx-s*2,my+6,-long*.5],[gx,gy+4,-long+11]]},
    sun:[-lee*.86,roll.range(.27,.38),roll.range(-.3,.12)],disc:{dir:[s*roll.range(.12,.3),roll.range(.3,.44),-1],size:roll.range(.06,.085)},focus:[gx*.4,2,-44],mist:[-9,10],haze:.0036,wind:2.2,far:roll.range(17,24)}
}
// The road goes out to sea, and so do they.
function ocean(m,roll){
  const s=roll.sign(),long=roll.range(82,98),w=roll.range(1.5,1.9),W=-1.55,up=roll.pick([8,12]),H=F+up*.28,exit={p:[0,H,-long],yaw:0,w:5.2,h:roll.range(10,12.5),kind:roll.pick(['round','round','point'])},stops=[]
  // Long stones, set close.
  let z=-6.4;while(z>-long+up*.6+7){const l=roll.range(6.4,9.6),e=Math.max(z-l,-long+up*.6+5);m.box(-w,-7,e,w,F+roll.range(-.04,.02),z,paving);m.box(-w-.35,-7,e+.5,w+.35,W+.25,z-.4,plain);stops.push(z-l/2);z=e-.09}
  m.box(-w-1.4,-8,-long-13,w+1.4,F,-long+up*.6+5,paving);m.at(0,F,-long+up*.6+3,0,()=>m.stairs({x0:-w,x1:w,n:up,rise:.28,run:.6,base:-7,look:plain}));m.box(-w-1.4,-7,-long-1,w+1.4,H,-long+3,paving)
  // A tower with a light in it, or a plain door on a rock.
  const tower=roll.chance(.55),tw=exit.w/2+roll.range(1.4,2.2),th=tower?roll.range(24,34):roll.range(4,7);monolith(m,exit,{w:tw,over:th,y0:-12});if(tower){m.at(0,H+exit.h+th,-long,0,()=>{m.box(-tw-.5,0,-DEPTH,tw+.5,.35,.5,plain);for(const [x,q] of [[-tw,0],[tw,0],[-tw,-DEPTH+.6],[tw,-DEPTH+.6]])m.box(x-.22,.35,q-.5,x+.22,4,q-.06,plain);m.box(-tw-.5,4,-DEPTH,tw+.5,4.4,.5,plain);m.fire(0,1.6,-4,1.5)})}
  for(let i=0;i<5;i++)m.rock((i%2?1:-1)*(tw+roll.range(.6,3)),W-.6,-long-roll.range(0,9),roll.range(1.6,3.4),plain,{tall:roll.range(.5,1.1),cuts:9})
  // Stacks: what the sea has left of the land.
  const n=roll.int(2,4);for(let i=0;i<n;i++){const q=-roll.range(70,210),x=s*(24+i*16+roll.range(0,10))*(1-q/320);m.stack(x,W,q,roll.range(6,10),roll.range(20,44),{dim:.05})}
  if(roll.chance(.6))m.ridge(-430,W-3,roll.range(30,60),{x0:s>0?40:-700,x1:s>0?700:-40,rough:.7})
  const low=roll.chance(.6),dx=s*roll.range(.1,.22)
  return {exit,route:[[0,0,-5],[0,F,-6.8],[0,F,-long+up*.6+3],[0,H,-long+3,up],[0,H,-long]],water:W,sea:true,stops,
    cam:{p:[-s*2.6,3.3,-1.4],look:[s*1.6,6.4,-54],fov:46,in:[[0,3,1.5]],out:[[-s*1.4,4.6,-long*.45],[0,H+3.4,-long+11]]},
    sun:low?[dx*1.4,.33,-.8]:[-s*.7,.42,.3],disc:{dir:[dx,low?roll.range(.12,.17):roll.range(.3,.4),-1],size:low?roll.range(.09,.13):.06},focus:[0,4,-46],mist:[-30,10],haze:.0021,birds:[s*14,12,-70],damp:true,wind:2.4,far:roll.range(17,24)}
}
// Where the land gives up. The tide is on its way out, and there is a door at the edge of it.
function shore(m,roll){
  const s=roll.sign(),long=roll.range(84,98),W=-.72,swing=roll.range(3.5,6),k=roll.range(.034,.046),a=roll()*6,f=field(`${roll()}`)
  // The waterline, and a path that keeps just clear of it.
  const edge=z=>s*4.4+Math.sin(z*k+a)*swing*ease(-z,6,40),way=z=>(edge(z)-s*3.9)*ease(-z,5,22),land=(x,z)=>{const d=(x-edge(z))*s;if(d>0)return W-d*.075;const u=-d;return W+(F-W)*ease(u,0,4.6)+ease(u,13,38)*(1.6+3.4*f(x*.05,z*.045))+ease(u,34,90)*(4+5*f(x*.022+9,z*.02))+(f(x*.3,z*.3)-.5)*.1*ease(u,6,12)}
  const gz=-long,gx=way(gz),gy=land(gx,gz),exit={p:[gx,gy,gz],yaw:0,w:roll.range(5.2,6.2),h:roll.range(11,14),kind:roll.pick(['round','flat','round','point'])}
  // Sand the last wave reached is darker, and shines a little.
  const wet=(x,z)=>{const u=-(x-edge(z))*s,h=(f(z*.13,3.3)-.5)*2.2;return -.95*(1-ease(u,1.1+h,2.6+h))};let from=m.p.length/3
  m.ground(land,-150,150,-330,16,6,{kind:SAND});m.ground((x,z)=>land(x,z)+.02,-17,17,-116,-1,1.15,{kind:SAND});m.stain(from,wet)
  monolith(m,exit,{w:exit.w/2+roll.range(1.2,2),over:roll.range(3,9)})
  // Old groynes, walking into the sea one post at a time.
  for(const z0 of [-24-roll.range(0,5),-52-roll.range(0,6)]){const n=roll.int(13,17),lean=roll.range(-.12,.12);for(let i=0;i<n;i++){const x=edge(z0)+s*(i*1.35-2.4),y=land(x,z0),h=roll.range(1.5,2.1)-i*.045,w=roll.range(.1,.15),t=roll.range(-.1,.1);if(roll.chance(.09))continue;m.hexa([[x-w,y-1,z0+w+i*lean],[x+w,y-1,z0+w+i*lean],[x+w,y-1,z0-w+i*lean],[x-w,y-1,z0-w+i*lean]],[[x-w*.8+t,y+h,z0+w*.8+i*lean],[x+w*.8+t,y+h-.06,z0+w*.8+i*lean],[x+w*.8+t,y+h-.06,z0-w*.8+i*lean],[x-w*.8+t,y+h,z0-w*.8+i*lean]],{dim:.45})}}
  // The coast goes on, headland after headland, and leaves pieces of itself behind.
  const n=roll.int(2,3);for(let i=0;i<n;i++)m.stack(edge(-130)+s*(34+i*34+roll.range(0,12)),W,-roll.range(125,210)-i*22,roll.range(7,11),roll.range(20,40),{dim:.05})
  for(let i=0;i<3;i++)m.ridge(-250-i*75,W-3,roll.range(34,48)+i*16,{x0:s>0?-700:-30+i*46,x1:s>0?30-i*46:700,rough:.8,n:90,fall:s})
  // Marram grass along the foot of the dunes.
  for(let i=0;i<9;i++){const z=-roll.range(4,60),x=way(z)-s*roll.range(9,19),wide=roll.range(.8,2.4);m.blades(land,110,q=>{const b=q()*6.28,d=q()**.8;return [x+Math.cos(b)*d*wide*1.6,z+Math.sin(b)*d*wide,(1-d*d)*.8+.2]},[.4,1.25])}
  if(roll.chance(.4)){const z=-roll.range(120,150);m.someone(edge(z)-s*4,land(edge(z)-s*4,z),z,Math.PI)}
  const pts=[];for(let i=1;i<=22;i++){const z=mix(-7.4,-long+2,i/22),x=way(z);pts.push([x,land(x,z),z])}
  return {exit,route:[[0,0,-5],[0,F,-7],...pts,[gx,gy,gz]],soft:true,water:W,sea:true,shore:[s,swing,k,a],
    cam:{p:[-s*2.4,4.1,-1.5],alt:[[s*1.6,3.8,-1.2],[-s*2.7,5.2,-1.8]],look:[gx*.5+s*15,5.4,-60],fov:50,in:[[0,3,1.5]],out:[[way(-long*.5)-s*1.5,5.4,-long*.46],[gx,gy+4,-long+11]]},
    sun:[s*roll.range(.45,.75),roll.range(.3,.4),-roll.range(.3,.6)],disc:{dir:[s*roll.range(.3,.46),roll.range(.15,.24),-1],size:roll.range(.085,.12)},focus:[gx*.4,2,-44],mist:[-30,10],haze:.0024,birds:[s*18,13,-60],damp:true,wind:2.2,far:roll.range(17,24)}
}
// The path goes over the top of the weather.
function summit(m,roll){
  const s=roll.sign(),long=roll.range(78,92),H=roll.range(11,17),f=field(`${roll()}`),a=roll()*6,crest=z=>F+H*ease(-z,9,long-3)**.92+Math.sin(z*.13+a)*.28*ease(-z,10,24)*(1-ease(-z,long-14,long-4))
  const way=z=>s*Math.sin(ease(-z,7,long)*Math.PI*1.25)*7*ease(-z,7,26),gx=way(-long),gy=crest(-long),exit={p:[gx,gy,-long],yaw:0,w:roll.range(5,6),h:roll.range(10.5,13.5),kind:roll.pick(['round','flat','point'])}
  // One narrow back of rock, and everything either side of it is air.
  const spine=(x,z)=>{const d=Math.abs(x-way(z)),flat=1.7+3.4*(1-ease(-z,5,16))+4.2*ease(-z,long-10,long-3),e=Math.max(0,d-flat);return crest(Math.max(z,-long-6))-e*(.62+.95*ridged(f,x*.06+4,z*.05,3))-e*e*.012-Math.max(0,-z-long-12)*.9+(f(x*.7,z*.7)-.5)*.16*ease(d,1,3)}
  m.ground(spine,-38,38,-long-44,4,1.9,{course:0});
  // Its elders. Always further, always higher.
  const peaks=[[s*roll.range(58,84),-roll.range(165,200),roll.range(74,96),roll.range(84,104)],[-s*roll.range(48,90),-roll.range(270,330),roll.range(80,112),roll.range(110,130)],[s*roll.range(150,190),-roll.range(260,310),roll.range(84,110),110]],base=-46
  for(const [x,z,h,r] of peaks){const top=h-base,mount=(u,v)=>{const d=Math.hypot(u-x,(v-z)*1.1)/r,c=Math.max(0,1-d);return base+top*c**1.18*(.74+.26*ridged(f,u*.021,v*.021,4))+top*.2*c*(ridged(f,u*.05+3,v*.05,3)-.5)*Math.min(1,d*5)};m.ground(mount,x-r*.94,x+r*.94,z-r*.5,z+r*.92,r/23,{course:0,tone:.05})}
  for(let i=0;i<2;i++)m.ridge(-430-i*70,-30,roll.range(60,84)+i*22,{rough:2.4,n:150,x0:-560,x1:560})
  monolith(m,exit,{w:exit.w/2+roll.range(1.2,2),over:roll.range(2.4,6),y0:-26})
  // Thin iron posts, for when the path can't be seen.
  for(let z=-15;z>-long+9;z-=roll.range(10.5,13)){const k=roll.sign(),x=way(z)+k*1.75,y=spine(x,z),w=.045,h=roll.range(2.1,2.7),t=roll.range(-.16,.16);m.hexa([[x-w,y-.6,z+w],[x+w,y-.6,z+w],[x+w,y-.6,z-w],[x-w,y-.6,z-w]],[[x-w+t,y+h,z+w],[x+w+t,y+h,z+w],[x+w+t,y+h,z-w],[x-w+t,y+h,z-w]],{dim:.7})}
  // The weather, a sheet at a time.
  const c=new Mason(roll);for(let i=0;i<13;i++){const t=i/12,z=-mix(26,400,t**1.6)-roll.range(0,6),r=mix(3.6,19,t**.8);c.cloud({x0:-60-520*t,x1:60+520*t,z,y:-10.5+roll.range(-1.4,1.2)+t*2,r,deep:r*2.4+8})}
  for(let i=0;i<3;i++){const z=-roll.range(135,250),x=s*roll.range(-40,120),w=roll.range(38,74);c.cloud({x0:x-w,x1:x+w,z,y:roll.range(12,36),r:roll.range(5,8),deep:roll.range(5,7),taper:roll.range(2.4,4)})}
  const pts=[];for(let i=1;i<=22;i++){const z=mix(-7.4,-long+2,i/22),x=way(z);pts.push([x,spine(x,z),z])}
  return {exit,route:[[0,0,-5],[0,F,-7],...pts,[gx,gy,-long]],soft:true,clouds:c,
    cam:{p:[-s*1.5,2.9,-1.3],alt:[[s*1.9,3.2,-1.2],[-s*2.4,4.6,-2]],look:[s*3.4,13.5,-62],fov:50,in:[[0,2.9,1.5]],out:[[way(-long*.5)-s*1,crest(-long*.5)+4.6,-long*.46],[gx,gy+4,-long+11]]},
    sun:[-s*.72,roll.range(.36,.5),roll.range(.05,.4)],disc:{dir:[-s*roll.range(.02,.12),roll.range(.3,.42),-1],size:roll.range(.06,.1)},focus:[0,5,-40],mist:[-7,15],haze:.0026,wind:2.6,birds:[-s*16,20,-70],far:roll.range(15,22)}
}
// Trees older than the doors. The light comes from behind them.
function forest(m,roll){
  const s=roll.sign(),long=roll.range(66,80),a=roll()*6,b=roll()*6,land=(x,z)=>F+ease(-z,8,26)*(Math.sin(x*.07+a)*.55+Math.sin(z*.06+b)*.5+Math.sin(x*.021+z*.03)*1.1),way=z=>Math.sin(ease(-z,6,long)*Math.PI*1.3)*s*5.5*ease(-z,6,24)*(1-ease(-z,long-22,long))
  const gy=land(0,-long),exit={p:[0,gy,-long],yaw:0,w:roll.range(4.6,5.6),h:roll.range(9.5,12),kind:roll.pick(['point','round','flat'])}
  m.ground(land,-120,120,-190,-3,3,{kind:SAND});m.ground((x,z)=>land(x,z)-.03,-12,12,-8,2,2.5,{kind:SAND})
  const spots=[];for(let i=0;i<1400&&spots.length<150;i++){const z=-roll.range(9,170),x=roll.range(-1,1)*(26+-z*.62);if(z>-long-4&&Math.abs(x-way(z))<3.1+roll()*1.2||Math.abs(x)<exit.w/2+3.4&&z<-long+13&&z>-long-15)continue;if(spots.some(([u,v,g])=>Math.hypot(u-x,v-z)<g))continue;spots.push([x,z,roll.range(3.2,8.5)])}
  for(const [x,z] of spots){const h=roll.range(34,56);m.pine(x,land(x,z)-.3,z,h,roll.range(.24,.62)*(h/44),{bare:roll.range(.24,.46),look:{dim:.1+roll()*.12}})}
  // Two giants by the way in.
  m.pine(-roll.range(4.4,5.2),F-.6,-roll.range(6.4,7.6),64,1.25,{bare:.5,look:{dim:.35}});m.pine(roll.range(8.5,10.5),F-.6,-roll.range(9,12),60,1.0,{bare:.45,look:{dim:.3}})
  m.at(way(-26)+s*12,land(way(-26)+s*12,-26),-26,roll()*3,()=>m.hexa([[-7,-.1,.42],[7,-.1,.34],[7,-.1,-.34],[-7,-.1,-.42]],[[-7,.62,.3],[7,.5,.24],[7,.5,-.24],[-7,.62,-.3]],{dim:.2}))
  m.blades(land,900,q=>{const z=-q.range(5,34),x=(q.chance(.8)?1:-1)*(1.6+q()**1.6*15);return [x+way(z),z]},[.25,.75])
  monolith(m,exit,{w:exit.w/2+roll.range(1.3,2),over:roll.range(2.4,4.5)});m.stand(exit.w/2+1.1,gy,-long+1.5,2.1,3)
  const pts=[];for(let i=1;i<=20;i++){const z=mix(-7.4,-long+3,i/20),x=way(z);pts.push([x,land(x,z),z])}
  return {exit,route:[[0,0,-5],[0,F,-7],...pts,[0,gy,-long]],soft:true,
    cam:{p:[-s*.8,2.5,-1.2],look:[s*1.2,7.4,-44],fov:50,in:[[0,2.9,1.5]],out:[[way(-long*.5)*.8,5,-long*.48],[0,gy+3.4,-long+10]]},
    sun:[s*roll.range(.3,.5),roll.range(.36,.48),-.78],disc:{dir:[s*roll.range(.05,.16),roll.range(.24,.34),-1],size:.085},focus:[0,8,-38],mist:[-9,20],haze:roll.range(.0098,.0125),shaft:.7,wind:.6,far:roll.range(15,20)}
}
// Flat to the edge of the world. One tall thing, and the length of its shadow.
function steppe(m,roll){
  const s=roll.sign(),long=roll.range(92,108),a=roll()*6,company=roll.pick(['steles','tree','steles','tree','none']),bend=roll.range(3,7),land=(x,z)=>F-.05+ease(-z,8,40)*(Math.sin(x*.018+a)*.7+Math.sin(z*.024+a*2)*.6),way=z=>Math.sin(ease(-z,6,long)*Math.PI)*s*bend
  const gy=land(0,-long),exit={p:[0,gy,-long],yaw:0,w:roll.range(5.4,6.6),h:roll.range(13,16),kind:roll.pick(['flat','round','round'])}
  m.ground(land,-460,460,-520,-2,14,{kind:SAND});m.ground((x,z)=>land(x,z)+.015,-26,26,-120,-1,3.2,{kind:SAND})
  monolith(m,exit,{w:exit.w/2+roll.range(1,1.7),over:roll.range(14,24)})
  if(company==='steles')for(let i=0;i<9;i++){const z=-24-i*roll.range(15,17),x=-s*(15+i*1.2);m.stele({x,z,y0:land(x,z)-.5,h:roll.range(11,19),w:roll.range(.9,1.3),d:.42,yaw:roll.range(-.25,.25),look:plain,cut:roll.range(0,1.6)})}
  if(company==='tree'){const z=-roll.range(40,52),x=s*roll.range(13,17);m.tree(x,land(x,z),z,roll.range(19,25),-s)}
  for(let i=0;i<3;i++)m.ridge(-300-i*62,-6,roll.range(12,20)+i*13,{rough:.6,n:90})
  // A few stands of long grass, off to the side the words are not.
  for(let i=0;i<5;i++){const z=-roll.range(5,34),x=way(z)+roll.range(2.6,5)+roll()*-z*.35,wide=roll.range(.7,2.2);m.blades(land,170,q=>{const a=q()*6.28,d=q()**.8;return [x+Math.cos(a)*d*wide*1.7,z+Math.sin(a)*d*wide,(1-d*d)*.85+.15]},[.5,1.8])}
  const pts=[];for(let i=1;i<=18;i++){const z=mix(-7.4,-long+2,i/18),x=way(z);pts.push([x,land(x,z),z])}
  return {exit,route:[[0,0,-5],[0,F,-7],...pts,[0,gy,-long]],soft:true,
    cam:{p:[-s*1.6,2.1,-1.6],look:[s*1.4,14.5,-60],fov:49,in:[[0,2.8,1.5]],out:[[way(-long*.5)*.6,6,-long*.46],[0,gy+4.4,-long+12]]},
    sun:[-s*.9,roll.range(.2,.3),roll.range(-.45,-.1)],disc:{dir:[s*roll.range(-.06,.2),roll.range(.17,.36),-1],size:roll.range(.11,.17)},focus:[0,4,-44],mist:[-9,8],haze:.0028,wind:2.6,birds:[-s*14,22,-80],far:roll.range(18,26)}
}

const of=(build,...names)=>({build,names})
export const PLACES={
  stair:of(stair,'The patient stair','Stair of the ninth hour','The long way up','Moonward steps','The stair that waits'),
  tower:of(tower,'The leeward tower','Tower of second thoughts','The switchback','A tower for swallows','The keeper’s climb'),
  bridge:of(bridge,'The thin bridge','Bridge of held breath','The crossing at dusk','Span over nothing','The lamplighter’s bridge'),
  hall:of(hall,'Hall of eight noons','The striped hall','The hall of afternoons','A room for the sun','The unhurried hall'),
  crypt:of(crypt,'The kept lights','Under the hill','The thousand candles','The quiet below','Where the roof gave in'),
  drowned:of(drowned,'The drowned nave','High tide, no sea','The still court','Causeway of slow water','The mirror road'),
  well:of(well,'The turning well','The well with no water','Around, and around','The listening shaft','The deep round'),
  minster:of(minster,'The far door','Ash meadow','The cathedral of wind','A long field','The door in the dunes'),
  colossus:of(colossus,'The one who stayed','The sleeper upright','Keeper of the hem','The tall quiet','Someone was loved here'),
  arcades:of(arcades,'The hundred arches','Cliff of doorways','The empty city','The many windows','Every door but one'),
  stepping:of(stepping,'The loosened road','Stones that forgot to fall','The drifting steps','The light path','Unmoored'),
  dunes:of(dunes,'The knife edge','Along the crest','A slow sea','Where the wind keeps house','Sand, and then a door'),
  ocean:of(ocean,'The road out to sea','The last light but one','A long low tide','Nine fathoms of evening','The door in the weather'),
  shore:of(shore,'What the tide kept','The long low beach','Where the land gives up','Tideline','A walk before the weather'),
  summit:of(summit,'Over the top of the weather','The roof of the rain','The high back','Where the air runs out','A path above the clouds'),
  forest:of(forest,'The old standing dark','Between the trunks','The patient wood','What the light found','A clearing, eventually'),
  steppe:of(steppe,'The wide open','The length of a shadow','Nothing for miles','The lone door','A field with no fence')
}
export const WILD=['dunes','ocean','shore','summit','forest','steppe'],BUILT=Object.keys(PLACES).filter(k=>!WILD.includes(k))
// The pairings that make a strong first page.
export const OPENING=[['stair','crimson'],['stair','ultramarine'],['bridge','rust'],['colossus','bone'],['colossus','saffron'],['drowned','ember'],['stepping','ember'],['dunes','crimson'],['dunes','rose'],['dunes','ember'],['ocean','ultramarine'],['ocean','lagoon'],['shore','rose'],['shore','ultramarine'],['shore','ember'],['summit','lagoon'],['summit','rose'],['summit','ochre'],['forest','verdigris'],['forest','umber'],['steppe','saffron'],['steppe','bone']]
