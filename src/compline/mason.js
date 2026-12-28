import {BufferGeometry,BufferAttribute,Matrix4,Vector3,ShapeUtils,Vector2} from 'three'
import {robe,cape,hood,face,STATURE} from './cloth.js'

// Stone kinds, read by the shader.
export const STONE=0,GLOW=1,LEAF=2,SAND=3,CLOUD=4,CLOTH=5,VOID=6,BLADE=7
const A=new Vector3,B=new Vector3,C=new Vector3,step=new Matrix4,flip=new Matrix4
const PLAIN={dim:0,course:0,tone:0,kind:STONE}

// Lays one scene's worth of masonry into a single block. Front is +z, a figure walks toward -z.
export class Mason{
  constructor(roll){this.roll=roll;this.p=[];this.n=[];this.a=[];this.m=new Matrix4;this.flames=[]}
  at(x,y,z,yaw,work){
    const kept=this.m.clone();this.m.multiply(step.makeTranslation(x,y,z)).multiply(flip.makeRotationY(yaw||0));work(this);this.m.copy(kept);return this
  }
  spot(x,y,z){return new Vector3(x,y,z).applyMatrix4(this.m)}
  vertex(p,n,look,dim){
    A.set(p[0],p[1],p[2]).applyMatrix4(this.m);B.set(n[0],n[1],n[2]).transformDirection(this.m)
    this.p.push(A.x,A.y,A.z);this.n.push(B.x,B.y,B.z);this.a.push(dim??look.dim??0,look.course??0,look.tone??0,look.kind??STONE)
  }
  tri(a,b,c,look=PLAIN,n,dims){
    if(!n){A.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]);B.set(c[0]-a[0],c[1]-a[1],c[2]-a[2]);C.crossVectors(A,B);if(C.lengthSq()<1e-10)return;C.normalize();n=[C.x,C.y,C.z]}
    const each=Array.isArray(n[0])
    this.vertex(a,each?n[0]:n,look,dims?.[0]);this.vertex(b,each?n[1]:n,look,dims?.[1]);this.vertex(c,each?n[2]:n,look,dims?.[2])
  }
  quad(a,b,c,d,look=PLAIN,n,dims){
    if(!n){A.set(c[0]-a[0],c[1]-a[1],c[2]-a[2]);B.set(d[0]-b[0],d[1]-b[1],d[2]-b[2]);C.crossVectors(A,B);if(C.lengthSq()<1e-10)return;C.normalize();n=[C.x,C.y,C.z]}
    const each=Array.isArray(n[0])
    this.tri(a,b,c,look,each?[n[0],n[1],n[2]]:n,dims&&[dims[0],dims[1],dims[2]]);this.tri(a,c,d,look,each?[n[0],n[2],n[3]]:n,dims&&[dims[0],dims[2],dims[3]])
  }
  // Six faces from four corners below and four above, both counter-clockwise from the front left.
  hexa(b,t,look=PLAIN,skip=''){
    if(!skip.includes('u'))this.quad(t[0],t[1],t[2],t[3],look)
    if(!skip.includes('d'))this.quad(b[3],b[2],b[1],b[0],look)
    for(let i=0;i<4;i++)if(!skip.includes(i))this.quad(b[i],b[(i+1)%4],t[(i+1)%4],t[i],look)
  }
  box(x0,y0,z0,x1,y1,z1,look,skip){
    this.hexa([[x0,y0,z1],[x1,y0,z1],[x1,y0,z0],[x0,y0,z0]],[[x0,y1,z1],[x1,y1,z1],[x1,y1,z0],[x0,y1,z0]],look,skip)
  }
  // Damage along an edge: long quiet stretches, then a bite.
  bites(n,amount){
    const out=[];let left=0,size=0
    for(let i=0;i<n;i++){if(left--<=0&&this.roll()<.2){left=this.roll.int(1,3);size=this.roll.range(.3,1)*amount}out.push(left>0?size*this.roll.range(.5,1):this.roll()*.05*amount)}
    return out
  }
  arch({x=0,y=0,w,h,kind='round',grain=0}){
    const r=w/2,pts=[],spring=kind==='flat'?y+h:kind==='point'?y+h-w*.866:kind==='low'?y+h-w*.28:y+h-r,rows=grain?Math.max(1,Math.round((spring-y)/grain)):1
    const jamb=(side,i)=>pts.push([x+side*r,y+(spring-y)*i/rows,-side,0])
    for(let i=0;i<=rows;i++)jamb(-1,i)
    if(kind==='round'){const n=26;for(let i=1;i<n;i++){const a=Math.PI*(1-i/n);pts.push([x+Math.cos(a)*r,spring+Math.sin(a)*r,-Math.cos(a),-Math.sin(a)])}}
    if(kind==='low'){const rise=w*.28,big=(r*r+rise*rise)/(2*rise),half=Math.asin(r/big),n=18;for(let i=1;i<n;i++){const a=-half+2*half*i/n;pts.push([x+Math.sin(a)*big,spring+rise-big+Math.cos(a)*big,-Math.sin(a),-Math.cos(a)])}}
    if(kind==='point'){const n=12;for(let i=1;i<=n;i++){const a=Math.PI-i/n*Math.PI/3;pts.push([x+r+Math.cos(a)*w,spring+Math.sin(a)*w,-Math.cos(a),-Math.sin(a)])}for(let i=n-1;i>0;i--){const a=i/n*Math.PI/3;pts.push([x-r+Math.cos(a)*w,spring+Math.sin(a)*w,-Math.cos(a),-Math.sin(a)])}}
    for(let i=rows;i>=0;i--)jamb(1,i)
    return pts
  }
  // An upright slab standing in the xy plane, with any number of arches through or into it.
  wall({x0,x1,y0,y1,top,z0,z1,holes=[],crumble=0,look=PLAIN,back=true,ends=true}){
    crumble*=.55;holes=holes.map(h=>({...h,chip:0}))
    const contour=[[x0,y0],[x1,y0]],height=top||(()=>y1),span=x1-x0,n=crumble?Math.max(2,Math.round(span/3.4)):top?Math.max(1,Math.round(span/4)):1,bites=this.bites(n+1,crumble)
    for(let i=0;i<=n;i++){const x=x1-span*i/n;contour.push([x,height(x)-(i&&i<n?bites[i]:0)])}
    const fronts=[],backs=[],arches=holes.map(h=>{
      const clean=this.arch({...h,grain:h.chip?.75:0}),cut=this.bites(clean.length,h.chip||0),front=h.chip?clean.map((p,i)=>i&&i<clean.length-1?[p[0]-p[2]*cut[i],p[1]-p[3]*cut[i],p[2],p[3]]:p):clean
      fronts.push(front);if(!h.depth)backs.push(clean);return {h,clean,front}
    })
    const face=(contour,holes,z,sign)=>{
      const v=p=>new Vector2(p[0],p[1]),rings=[contour,...holes],points=rings.flat(),n=[0,0,sign]
      for(const t of ShapeUtils.triangulateShape(contour.map(v),holes.map(h=>h.map(v)))){const [a,b,c]=t.map(i=>[points[i][0],points[i][1],z]);this.tri(a,b,c,look,n)}
    }
    face(contour,fronts,z1,1);if(back)face(contour,backs,z0,-1)
    for(let i=0;i<contour.length;i++){
      const a=contour[i],b=contour[(i+1)%contour.length];if(i===0||(!ends&&(i===1||i===contour.length-1)))continue
      this.quad([a[0],a[1],z1],[a[0],a[1],z0],[b[0],b[1],z0],[b[0],b[1],z1],{...look,course:i===1||i===contour.length-1?look.course:0})
    }
    for(const {h,clean,front} of arches){
      const deep=h.depth?z1-h.depth:z0,lip=Math.min(.35,(z1-deep)*.4),dark=h.dark??(h.depth?.75:.3),rim=h.rim??.06
      for(let i=0;i<clean.length-1;i++){
        const a=clean[i],b=clean[i+1],f=front[i],g=front[i+1],na=[a[2],a[3],0],nb=[b[2],b[3],0]
        if(h.chip)this.quad([f[0],f[1],z1],[g[0],g[1],z1],[b[0],b[1],z1-lip],[a[0],a[1],z1-lip],{...look,course:0,dim:rim})
        if(h.lip)continue
        const s=h.chip?z1-lip:z1
        this.quad([a[0],a[1],s],[b[0],b[1],s],[b[0],b[1],deep],[a[0],a[1],deep],{...look,course:0},[na,nb,nb,na],[rim,rim,dark,dark])
      }
      const [l,r]=[clean[0],clean.at(-1)]
      if(!h.lip&&h.y>y0+.01)this.quad([l[0],l[1],z1],[r[0],r[1],z1],[r[0],r[1],deep],[l[0],l[1],deep],{...look,course:0},[0,1,0],[rim,rim,dark,dark])
      if(h.depth){const points=clean;for(const t of ShapeUtils.triangulateShape(points.map(p=>new Vector2(p[0],p[1])),[])){const [a,b,c]=t.map(i=>[points[i][0],points[i][1],deep]);this.tri(a,b,c,{...look,course:0,dim:h.back??.95},[0,0,1])}}
    }
  }
  // A raised band of stone around an opening.
  rim({x=0,y,w,h,kind,z,band=.5,out=.18,look=PLAIN}){
    const inner=this.arch({x,y,w,h,kind}),outer=inner.map(p=>[p[0]-p[2]*band,p[1]-p[3]*band])
    for(let i=0;i<inner.length-1;i++){
      const a=inner[i],b=inner[i+1],c=outer[i+1],d=outer[i]
      this.quad([a[0],a[1],z+out],[b[0],b[1],z+out],[c[0],c[1],z+out],[d[0],d[1],z+out],look,[0,0,1])
      this.quad([d[0],d[1],z+out],[c[0],c[1],z+out],[c[0],c[1],z],[d[0],d[1],z],look,[[-a[2],-a[3],0],[-b[2],-b[3],0],[-b[2],-b[3],0],[-a[2],-a[3],0]])
      this.quad([b[0],b[1],z+out],[a[0],a[1],z+out],[a[0],a[1],z],[b[0],b[1],z],look,[[b[2],b[3],0],[a[2],a[3],0],[a[2],a[3],0],[b[2],b[3],0]])
    }
  }
  // Steps climbing (or falling, with a negative rise) toward -z from the origin of the flight.
  stairs({x0,x1,n,rise,run,base,look=PLAIN,worn=.03,sides=true}){
    const cut=Math.max(1,Math.round((x1-x0)/2.6)),edge=()=>Array.from({length:cut+1},(_,i)=>i&&i<cut?(this.roll()-.5)*worn*2:0);let near=edge()
    for(let i=0;i<n;i++){
      const y=i*rise,up=y+rise,z=-i*run,far=edge(),tone=(this.roll()-.5)*.1
      for(let k=0;k<cut;k++){
        const l=x0+(x1-x0)*k/cut,r=x0+(x1-x0)*(k+1)/cut
        this.quad([l,up,z+near[k]],[r,up,z+near[k+1]],[r,up,z-run+far[k+1]],[l,up,z-run+far[k]],{...look,tone:(look.tone||0)+tone},[0,1,0])
        // A worn, pale lip on every step, so a flight still reads in the dark.
        if(rise>0){const e=.055;this.quad([l,up-e,z+near[k]+.012],[r,up-e,z+near[k+1]+.012],[r,up+.004,z+near[k+1]+.012],[l,up+.004,z+near[k]+.012],{course:0,tone:.75+tone},[0,.3,.95])}
        this.quad([l,Math.min(y,up),z+near[k]],[r,Math.min(y,up),z+near[k+1]],[r,Math.max(y,up),z+near[k+1]],[l,Math.max(y,up),z+near[k]],{...look,dim:(look.dim||0)+(rise>0?.42:0),tone},[0,0,rise>0?1:-1])
      }
      if(sides){this.quad([x0,base,z-run],[x0,base,z],[x0,up,z],[x0,up,z-run],look,[-1,0,0]);this.quad([x1,base,z],[x1,base,z-run],[x1,up,z-run],[x1,up,z],look,[1,0,0])}
      near=far
    }
  }
  // A low wall that follows a flight: heights are its top at each end.
  cheek({x0,x1,z0,z1,y0,y1,base,look=PLAIN}){this.hexa([[x0,base,z0],[x1,base,z0],[x1,base,z1],[x0,base,z1]],[[x0,y0,z0],[x1,y0,z0],[x1,y1,z1],[x0,y1,z1]],look)}
  lathe(profile,x,z,seg=16,look=PLAIN,{turn=0,flat=false,arc=Math.PI*2,squash=1}={}){
    for(let i=0;i<profile.length-1;i++){
      const [r0,y0]=profile[i],[r1,y1]=profile[i+1],ny=(r0-r1),nr=(y1-y0),l=Math.hypot(ny,nr)||1
      for(let s=0;s<seg;s++){
        const a=turn+s/seg*arc,b=turn+(s+1)/seg*arc,p=(r,t,y)=>[x+Math.sin(t)*r,y,z+Math.cos(t)*r*squash],n=t=>[Math.sin(t)*nr/l,ny/l,Math.cos(t)*nr/l],m=(a+b)/2
        this.quad(p(r0,a,y0),p(r0,b,y0),p(r1,b,y1),p(r1,a,y1),look,flat?n(m):[n(a),n(b),n(b),n(a)])
      }
    }
  }
  // A column in the old proportions: a square foot, two rolled mouldings, twenty flutes, a spreading cap.
  column({x,z,y0,y1,r,look=PLAIN,plinth=true,broken=false,plainly=false}){
    const h=y1-y0,o={...look,course:0};if(plinth)this.box(x-r*1.42,y0,z-r*1.42,x+r*1.42,y0+r*.34,z+r*1.42,o)
    this.lathe([[r*1.36,y0+r*.34],[r*1.42,y0+r*.48],[r*1.34,y0+r*.64],[r*1.14,y0+r*.7],[r*1.1,y0+r*.84],[r*1.22,y0+r*.94],[r*1.2,y0+r*1.06],[r*1.02,y0+r*1.12]],x,z,plainly?14:28,o)
    const foot=y0+r*1.12,head=broken?y1:y1-r*1.3,rows=plainly?2:7,girth=y=>r*(1-.17*Math.max(0,(y-y0)/Math.max(h,r*14))**1.5)
    if(plainly)this.lathe(Array.from({length:rows+1},(_,i)=>{const y=foot+(head-foot)*i/rows;return [girth(y),y]}),x,z,12,o,{flat:true})
    else{
      const slope=broken?this.roll.range(.5,1.3):0,lean=this.roll()*6.28,F=20,ring=y=>{const g=girth(y),out=[];for(let i=0;i<F;i++)for(const [t,k] of [[0,1],[.08,1],[.3,.915],[.54,.885],[.78,.915]]){const a=(i+t)/F*Math.PI*2;out.push([x+Math.sin(a)*g*k,y+(y>=head-1e-6?Math.cos(a-lean)*slope*g:0),z+Math.cos(a)*g*k])}return out}
      const rings=Array.from({length:rows+1},(_,i)=>ring(foot+(head-foot)*i/rows)),n=rings[0].length
      for(let i=0;i<rows;i++)for(let k=0;k<n;k++){const q=(k+1)%n;this.quad(rings[i][k],rings[i][q],rings[i+1][q],rings[i+1][k],o)}
      if(broken){const c=[x,head,z],t=rings[rows];for(let k=0;k<n;k++)this.tri(c,t[k],t[(k+1)%n],o,[0,1,0])}
    }
    if(broken)return
    const g=girth(head);this.lathe([[g*1.03,head],[g*1.08,head+r*.08],[g*1.0,head+r*.12],[g*1.02,head+r*.3],[g*1.2,head+r*.5],[g*1.46,head+r*.78],[g*1.52,head+r*.9]],x,z,plainly?14:28,o);const b=g*1.62;this.box(x-b,head+r*.9,z-b,x+b,y1,z+b,o)
  }
  // A shaft of stone with nothing on it but its own taper.
  stele({x,z,y0,h,w,d=w*.4,yaw=0,look=PLAIN,cut=0}){this.at(x,y0,z,yaw,()=>{const k=.78;this.hexa([[-w,0,d],[w,0,d],[w,0,-d],[-w,0,-d]],[[-w*k,h-cut,d*k],[w*k,h,d*k],[w*k,h,-d*k],[-w*k,h-cut,-d*k]],look)})}
  spire({x,z,y0,h,r,sides=8,look=PLAIN,turn=0}){
    r*=.74;h*=1.12;this.lathe([[r,y0],[r*.95,y0+h*.4],[r*1.05,y0+h*.404],[r*1.05,y0+h*.412],[r*.74,y0+h*.418],[r*.68,y0+h*.6],[r*.74,y0+h*.603],[r*.74,y0+h*.608],[r*.46,y0+h*.612],[.02,y0+h]],x,z,sides,look,{flat:true,turn})
  }
  // Stone split along planes. Starts as a block and loses a piece at a time.
  split(size,planes,look=PLAIN,skip){
    const [X,Y,Z]=size,b=[[-X,-Y,Z],[X,-Y,Z],[X,-Y,-Z],[-X,-Y,-Z]],t=b.map(p=>[p[0],Y,p[2]]);let faces=[[t[0],t[1],t[2],t[3]],[b[3],b[2],b[1],b[0]],...[0,1,2,3].map(i=>[b[i],b[(i+1)%4],t[(i+1)%4],t[i]])]
    for(const {n,d} of planes){
      const side=p=>p[0]*n[0]+p[1]*n[1]+p[2]*n[2]-d,cut=[];faces=faces.map(f=>{const out=[];for(let i=0;i<f.length;i++){const a=f[i],c=f[(i+1)%f.length],u=side(a),v=side(c);if(u<=0)out.push(a);if(u*v<0){const k=u/(u-v),m=[0,1,2].map(q=>a[q]+(c[q]-a[q])*k);out.push(m);cut.push(m)}}return out}).filter(f=>f.length>2)
      if(cut.length<3)continue
      const mid=[0,1,2].map(q=>cut.reduce((e,p)=>e+p[q],0)/cut.length),w=Math.hypot(...n),e=n.map(v=>v/w),u=Math.abs(e[1])<.9?[e[2],0,-e[0]]:[1,0,0],ul=Math.hypot(...u),U=u.map(v=>v/ul),V=[e[1]*U[2]-e[2]*U[1],e[2]*U[0]-e[0]*U[2],e[0]*U[1]-e[1]*U[0]],angle=p=>{const q=p.map((v,i)=>v-mid[i]);return Math.atan2(q[0]*V[0]+q[1]*V[1]+q[2]*V[2],q[0]*U[0]+q[1]*U[1]+q[2]*U[2])}
      faces.push(cut.sort((a,b)=>angle(a)-angle(b)))
    }
    const heart=[0,1,2].map(q=>{let sum=0,n=0;for(const f of faces)for(const p of f){sum+=p[q];n++}return sum/n})
    for(const f of faces){
      let n=null;for(let i=1;i<f.length-1&&!n;i++){A.set(f[i][0]-f[0][0],f[i][1]-f[0][1],f[i][2]-f[0][2]);B.set(f[i+1][0]-f[0][0],f[i+1][1]-f[0][1],f[i+1][2]-f[0][2]);C.crossVectors(A,B);if(C.lengthSq()>1e-8){C.normalize();n=[C.x,C.y,C.z]}}if(!n)continue
      const m=[0,1,2].map(q=>f.reduce((e,p)=>e+p[q],0)/f.length);if(n[0]*(m[0]-heart[0])+n[1]*(m[1]-heart[1])+n[2]*(m[2]-heart[2])<0)n=n.map(v=>-v);if(skip?.(n))continue
      for(let i=1;i<f.length-1;i++)this.tri(f[0],f[i],f[i+1],look,n)
    }
  }
  // Rock the sea has been at: slivers standing against each other, the tallest in the middle.
  stack(x,y,z,s,h,look=PLAIN){
    const roll=this.roll,n=roll.int(5,8);this.at(x,y,z,roll()*3,()=>{for(let i=0;i<n;i++){const a=i*2.4+roll(),d=i?s*roll.range(.35,.85):0,k=i?roll.range(.22,.85)*(1-d/s*.35):1,w=s*(i?roll.range(.28,.5):.55),t=h*k,cuts=[];for(let c=0;c<6;c++){const b=roll()*6.28;cuts.push({n:[Math.cos(b),roll.range(.02,.13),Math.sin(b)],d:w*roll.range(.62,.95)})}const b=roll()*6.28;cuts.push({n:[Math.cos(b)*.9,roll.range(.5,1),Math.sin(b)*.9],d:t*roll.range(.4,.48)});this.at(Math.cos(a)*d,t/2-1,Math.sin(a)*d*.7,roll()*3,()=>this.split([w,t/2,w*.8],cuts,{...look,course:0}))}})
  }
  rock(x,y,z,s,look=PLAIN,{tall=.6,cuts=8}={}){
    const roll=this.roll,size=[s*roll.range(.75,1.1),s*tall,s*roll.range(.6,.95)],planes=[];for(let i=0;i<cuts;i++){const a=roll()*6.28,up=roll.range(-.15,tall>1?.35:1.1),n=[Math.cos(a),up,Math.sin(a)],l=Math.hypot(...n),far=(Math.abs(n[0])*size[0]+Math.abs(n[1])*size[1]+Math.abs(n[2])*size[2])/l;planes.push({n:n.map(v=>v/l),d:far*roll.range(.52,.8)})}
    this.at(x,y,z,roll()*6.28,()=>this.split(size,planes,{...look,course:0}))
  }
  // A few pieces, one of them large, lying where they came down.
  rubble(x,y,z,spread,n,size=.4,look=PLAIN){const k=Math.max(2,Math.round(n*.3));for(let i=0;i<k;i++){const a=this.roll()*6.28,d=i?this.roll.range(.35,1)*spread:0,s=size*(i?this.roll.range(.3,.7):1.25);this.rock(x+Math.cos(a)*d,y+s*.18,z+Math.sin(a)*d,s,look,{tall:this.roll.range(.3,.5),cuts:6})}}
  // A slab that broke off something, flat on top, long and ragged underneath.
  raft(x,y,z,r,deep,look=PLAIN){
    const roll=this.roll,planes=[],n=roll.int(7,9),off=roll()*6.28;for(let i=0;i<n;i++){const a=off+(i+roll.range(-.2,.2))/n*6.28;planes.push({n:[Math.cos(a),-r/deep*roll.range(.5,1.05),Math.sin(a)],d:r*roll.range(.9,1.04)+r/deep*0})}
    this.at(x,y-deep*.75,z,0,()=>this.split([r*1.3,deep*.75,r*1.3],planes.map(p=>({n:p.n,d:p.d+p.n[1]*deep*.75})),look))
  }
  // Rolling ground. The height function is shared with whoever has to walk on it.
  ground(height,x0,x1,z0,z1,cell,look={kind:SAND}){
    const nx=Math.round((x1-x0)/cell),nz=Math.round((z1-z0)/cell),at=(i,j)=>{const x=x0+(x1-x0)*i/nx,z=z0+(z1-z0)*j/nz;return [x,height(x,z),z]},e=.4
    const normal=p=>{const a=height(p[0]-e,p[2])-height(p[0]+e,p[2]),b=height(p[0],p[2]-e)-height(p[0],p[2]+e),l=Math.hypot(a,2*e,b);return [a/l,2*e/l,b/l]}
    const grid=[];for(let j=0;j<=nz;j++){const row=[];for(let i=0;i<=nx;i++){const p=at(i,j);row.push([p,normal(p)])}grid.push(row)}
    for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){const q=[grid[j+1][i],grid[j+1][i+1],grid[j][i+1],grid[j][i]];if(q.some(v=>Number.isNaN(v[0][1])||Number.isNaN(v[1][1])))continue;this.quad(q[0][0],q[1][0],q[2][0],q[3][0],look,q.map(v=>v[1]))}
  }
  sheet(rows,look,scale,shift=[0,0,0]){
    const put=p=>[p[0]*scale+shift[0],p[1]*scale+shift[1],p[2]*scale+shift[2]],R=rows.length,W=rows[0].length
    const normal=(r,c)=>{
      const a=rows[Math.max(0,r-1)][c],b=rows[Math.min(R-1,r+1)][c],l=rows[r][c?c-1:W-2],m=rows[r][c<W-1?c+1:1]
      const u=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],v=[m[0]-l[0],m[1]-l[1],m[2]-l[2]],n=[v[1]*u[2]-v[2]*u[1],v[2]*u[0]-v[0]*u[2],v[0]*u[1]-v[1]*u[0]],k=Math.hypot(...n)||1;return n.map(q=>q/k)
    }
    const normals=rows.map((row,r)=>row.map((_,c)=>normal(r,c)))
    for(let r=0;r<R-1;r++)for(let c=0;c<W-1;c++)this.quad(put(rows[r][c]),put(rows[r][c+1]),put(rows[r+1][c+1]),put(rows[r+1][c]),look,[normals[r][c],normals[r][c+1],normals[r+1][c+1],normals[r+1][c]])
  }
  // Somebody carved the walker, a long time before the walker came. Faces +z.
  colossus({x=0,y=0,z=0,h,yaw=0,look=PLAIN,seed=1}){
    this.at(x,y,z,yaw+Math.PI,()=>{const s=h/STATURE;this.sheet(robe({rows:34,cols:96,seed,folds:1.15,sleeves:1}),look,s);this.sheet(cape({rows:12,cols:96,seed}),look,s);this.sheet(hood({rows:22,cols:52,seed}),look,s);this.sheet(face({rows:10,cols:18}),{kind:VOID},s)})
  }
  // Somebody else, out for the same reason. They never come any nearer.
  someone(x,y,z,yaw=0){this.at(x,y,z,yaw,()=>{const seed=this.roll.range(1,9);this.sheet(robe({rows:12,cols:36,seed,sleeves:1}),{kind:CLOTH},1);this.sheet(cape({rows:5,cols:36,seed}),{kind:CLOTH},1);this.sheet(hood({rows:10,cols:24,seed}),{kind:CLOTH},1);this.sheet(face(),{kind:VOID},1)})}
  candle(x,y,z,size=1){
    const h=this.roll.range(.3,1.25)*size**.7,r=.017*size**.5;this.lathe([[r*1.12,y],[r,y+h*.5],[r*.94,y+h],[.001,y+h-.004]],x,z,9,{tone:.35});this.box(x-.003,y+h,z-.003,x+.003,y+h+.03,z+.003,{dim:1});this.fire(x,y+h+.085,z,.34)
  }
  fire(x,y,z,size){const p=this.spot(x,y,z);this.flames.push(p.x,p.y,p.z,size)}
  // A stand of wrought iron: three feet, one long stem, a shallow dish, tapers.
  stand(x,y,z,h=2,n=3){
    const iron={dim:.7};this.lathe([[.017,y+.16],[.014,y+h*.55],[.03,y+h*.555],[.014,y+h*.565],[.013,y+h]],x,z,7,iron);for(let i=0;i<3;i++)this.at(x,y,z,i*2.094,()=>this.hexa([[-.011,0,.36],[.011,0,.36],[.011,0,.34],[-.011,0,.34]],[[-.011,.03,.36],[.011,.03,.36],[.011,.24,0],[-.011,.24,0]],iron))
    this.lathe([[.02,y+h-.03],[.16,y+h],[.17,y+h+.02],[.001,y+h+.015]],x,z,18,iron);for(let i=0;i<n;i++){const a=i/n*6.28+.4,d=n>1?.1:0;this.candle(x+Math.cos(a)*d,y+h+.015,z+Math.sin(a)*d,1)}
  }
  // A tall thin post with a bowl of fire.
  beacon(x,y,z,h=3.4){this.lathe([[.17,y],[.15,y+.1],[.1,y+.12],[.062,y+h]],x,z,4,PLAIN,{flat:true,turn:.785});this.lathe([[.03,y+h],[.15,y+h+.1],[.2,y+h+.2],[.19,y+h+.2],[.001,y+h+.12]],x,z,18);this.fire(x,y+h+.3,z,.95)}
  // Long hanging growth, a leaf at a time.
  ivy(x,y,z,length,spread,n=7){
    const roll=this.roll;for(let s=0;s<n;s++){let px=x+(roll()-.5)*spread,py=y;const reach=length*roll.range(.2,1)**1.4,steps=reach/.26;for(let i=0;i<steps;i++){py-=.26;px+=(roll()-.5)*.09;const k=roll.range(.12,.2)*(1-i/steps*.5),w=(i%2?1:-1)*roll.range(.5,1.1),q=z+.04+roll()*.08,c=Math.cos(w)*k,d=-Math.sin(Math.abs(w))*k;this.tri([px,py,q],[px+c*.55+d*.2,py+d*.55+c*.2,q+.04],[px+c,py+d,q],{kind:LEAF,tone:roll()-.5});this.tri([px,py,q],[px+c*.55-d*.2,py+d*.55-c*.2,q],[px+c,py+d,q],{kind:LEAF,tone:roll()-.5})}}
  }
  // ── Country
  skin(rows,look){
    const R=rows.length,W=rows[0].length,normal=(r,c)=>{const a=rows[Math.max(0,r-1)][c],b=rows[Math.min(R-1,r+1)][c],l=rows[r][Math.max(0,c-1)],m=rows[r][Math.min(W-1,c+1)],u=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],v=[m[0]-l[0],m[1]-l[1],m[2]-l[2]],n=[v[1]*u[2]-v[2]*u[1],v[2]*u[0]-v[0]*u[2],v[0]*u[1]-v[1]*u[0]],k=(Math.hypot(...n)||1)*(n[1]<0?-1:1);return n.map(q=>q/k)},N=rows.map((row,r)=>row.map((_,c)=>normal(r,c)))
    for(let r=0;r<R-1;r++)for(let c=0;c<W-1;c++)this.quad(rows[r][c],rows[r][c+1],rows[r+1][c+1],rows[r+1][c],look,[N[r][c],N[r][c+1],N[r+1][c+1],N[r+1][c]])
  }
  // One dune, made of its two sides, so the crest between them is always a knife edge.
  // crest(z) gives [x,y]. The slip face falls away on the `lee` side.
  dune({z0,z1,step=1.4,crest,lee=1,base,flat=()=>0,wind=.24,slip=.62,wide=46}){
    const near=[0,.5,1.2,2.2,3.6,5.5,8,11,15,20,26,34,wide],n=Math.ceil(Math.abs(z1-z0)/step),look={kind:SAND}
    for(const side of [-1,1]){
      const rows=[];for(let i=0;i<=n;i++){const z=z0+(z1-z0)*i/n,[x,y]=crest(z),f=flat(z),drop=Math.max(.01,y-base),row=[];for(const d of near){const e=Math.max(0,d-f),fall=side===lee?drop*(1-Math.exp(-((e*slip/drop)**1.25)*1.25)):drop*(1-Math.exp(-e*wind/drop*1.1));row.push([x+side*d,y-fall,z])}rows.push(side<0?row.reverse():row)}
      this.skin(rows,look)
    }
  }
  // A skyline, cut from one sheet and stood a long way off.
  ridge(z,y0,h,{x0=-420,x1=420,rough=1,n=70,look={dim:.2},fall=0}={}){
    const roll=this.roll,a=roll()*9,b=roll()*9,top=x=>y0+h*(.45+.3*Math.sin(x*.009+a)+.17*Math.sin(x*.023+b)+.08*Math.sin(x*.061*rough+a*2))+roll.range(-.02,.02)*h*rough,p=[],down=t=>fall?Math.max(0,Math.min(1,(fall>0?1-t:t)*2.6))**.7:1;for(let i=0;i<=n;i++){const x=x0+(x1-x0)*i/n;p.push([x,y0+(top(x)-y0)*down(i/n)])}
    for(let i=0;i<n;i++)this.quad([p[i][0],y0,z],[p[i+1][0],y0,z],[p[i+1][0],p[i+1][1],z],[p[i][0],p[i][1],z],look,[0,.2,.98])
  }
  // One bank of cloud, cut from a sheet: round shoulders above, nothing much below. Tone is how near the top.
  cloud({x0,x1,z,y,r,deep=r*2.2,taper=0}){
    const roll=this.roll,puffs=[];for(let x=x0;x<x1;x+=r*roll.range(.5,1.15)){const t=(x-x0)/(x1-x0),end=taper?Math.min(1,Math.min(t,1-t)*taper):1,s=r*roll.range(.45,1.25)*Math.sqrt(Math.max(.02,end));puffs.push([x,y+roll.range(-.25,.2)*r-(1-end)*r*.4,s])}
    const top=x=>{let h=-1e3;for(const [a,b,s] of puffs){const d=x-a;if(Math.abs(d)<s)h=Math.max(h,b+Math.sqrt(s*s-d*d)*.72)}return h},n=Math.ceil((x1-x0)/(r*.11)),p=[],normal=[0,.3,.95]
    for(let i=0;i<=n;i++){const x=x0+(x1-x0)*i/n;p.push([x,Math.max(y-deep*.9,top(x))])}
    for(let i=0;i<n;i++){const [a,h]=p[i],[b,k]=p[i+1];if(h<=y-deep*.89&&k<=y-deep*.89)continue;const at=(x,q,t)=>this.vertex([x,q,z],normal,{kind:CLOUD,tone:t}),lo=y-deep,m=r*.75,ha=Math.max(lo+.01,h-m),kb=Math.max(lo+.01,k-m);at(a,lo,0);at(b,lo,0);at(b,kb,.6);at(a,lo,0);at(b,kb,.6);at(a,ha,.6);at(a,ha,.6);at(b,kb,.6);at(b,k,1);at(a,ha,.6);at(b,k,1);at(a,h,1)}
  }
  // Ground laid so far, darkened by what has been over it.
  stain(from,how){for(let i=from;i<this.p.length/3;i++)this.a[i*4+2]=how(this.p[i*3],this.p[i*3+2])}
  // A tall conifer: a long bare trunk, then thin drooping boughs.
  pine(x,y,z,h,r,{bare=.34,look={dim:.12}}={}){
    const roll=this.roll,bx=roll.range(-.5,.5),bz=roll.range(-.5,.5),at=t=>[x+bx*t*t,y+h*t,z+bz*t*t],rows=5,ring=(t,k)=>{const c=at(t),g=r*(1-t*.86)*(t<.02?1.5:1);return [c[0]+Math.sin(k/8*6.283)*g,c[1],c[2]+Math.cos(k/8*6.283)*g]},stops=[0,.018,.2,.5,.8,1]
    for(let i=0;i<rows;i++)for(let k=0;k<8;k++)this.quad(ring(stops[i],k),ring(stops[i],k+1),ring(stops[i+1],k+1),ring(stops[i+1],k),look)
    for(let t=bare+roll()*.05;t<.97;t+=roll.range(.013,.024)){const c=at(t),reach=h*.115*(1-(t-bare)/(1-bare))**.8+.5,n=roll.int(2,4),o=roll()*6.28;for(let i=0;i<n;i++){const a=o+i/n*6.28+roll.range(-.4,.4),l=reach*roll.range(.45,1.1),d=l*roll.range(.4,.75),w=l*.04,sx=Math.sin(a),cx=Math.cos(a),m=[c[0]+sx*l*.5,c[1]-d*.32,c[2]+cx*l*.5],e=[c[0]+sx*l,c[1]-d,c[2]+cx*l];this.tri(c,[m[0]+cx*w,m[1]-w*.8,m[2]-sx*w],e,{...look,dim:.35});this.tri(c,e,[m[0]-cx*w,m[1]-w*.8,m[2]+sx*w],{...look,dim:.35})}}
  }
  // One old tree, bare. Every branch splits until it is too thin to.
  tree(x,y,z,h,lean=0){
    const roll=this.roll,look={dim:.45},limb=(a,b,r0,r1)=>{A.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]).normalize();const n=[A.x,A.y,A.z],u=Math.abs(n[1])>.9?[1,0,0]:[-n[2],0,n[0]],l=Math.hypot(...u),U=u.map(v=>v/l),V=[n[1]*U[2]-n[2]*U[1],n[2]*U[0]-n[0]*U[2],n[0]*U[1]-n[1]*U[0]],k=r0>.12?7:r0>.04?4:3,P=(c,r,i)=>{const t=i/k*6.283;return c.map((v,q)=>v+(U[q]*Math.cos(t)+V[q]*Math.sin(t))*r)};for(let i=0;i<k;i++)this.quad(P(a,r0,i),P(a,r0,i+1),P(b,r1,i+1),P(b,r1,i),look)}
    const grow=(p,yaw,pitch,l,r,depth)=>{
      const bits=depth>4?4:3;let q=p,g=r;for(let i=0;i<bits;i++){yaw+=roll.range(-.22,.22);pitch+=roll.range(-.14,.14)+(depth<4?.05:0);const e=[q[0]+Math.cos(yaw)*Math.cos(pitch)*l/bits,q[1]+Math.sin(pitch)*l/bits,q[2]+Math.sin(yaw)*Math.cos(pitch)*l/bits],n=g*.88;limb(q,e,g,n);q=e;g=n}
      if(depth<=0)return;const n=depth>2?2:roll.int(2,3),o=roll()*6.28;for(let i=0;i<n;i++){const big=i===0;grow(q,yaw+(big?roll.range(-.35,.35):roll.sign()*roll.range(.6,1.5)),Math.max(-.1,pitch*(big?.92:.62)+roll.range(-.2,.18)),l*(big?.82:.7)*roll.range(.85,1.1),g*(big?.8:.6),depth-1)}
    }
    limb([x,y-.5,z],[x,y+.4,z],h*.052,h*.036);grow([x,y+.4,z],lean>0?0:Math.PI,1.32,h*.27,h*.034,6)
  }
  // Grass, a blade to a stroke.
  blades(land,n,where,tall=[.35,1]){
    const roll=this.roll,normal=[0,1,0];for(let i=0;i<n;i++){const [x,z,thin=1]=where(roll),y=land(x,z)-.03,h=roll.range(...tall)*thin,w=.012+h*.017,a=roll()*3.14,c=Math.cos(a)*w,s=Math.sin(a)*w,b=h*roll.range(.08,.5),d=.5+roll.range(-.5,.5),p=[x+Math.cos(d)*b*.35,y+h*.6,z+Math.sin(d)*b*.35],e=[x+Math.cos(d)*b,y+h,z+Math.sin(d)*b],A0=[x-c,y,z-s],B0=[x+c,y,z+s],P=[p[0]-c*.7,p[1],p[2]-s*.7],Q=[p[0]+c*.7,p[1],p[2]+s*.7];const lo={kind:BLADE,tone:.12},hi={kind:BLADE,tone:.75};this.quad(A0,B0,Q,P,lo,normal);this.tri(P,Q,e,hi,normal)}
  }
  geometry(){
    const g=new BufferGeometry;g.setAttribute('position',new BufferAttribute(new Float32Array(this.p),3));g.setAttribute('normal',new BufferAttribute(new Float32Array(this.n),3));g.setAttribute('aux',new BufferAttribute(new Float32Array(this.a),4));this.p=this.n=this.a=null;return g
  }
}
