// The five regular solids and four round ones, each inside a unit sphere: corners to
// rest on, planes to trace.
const g=(1+Math.sqrt(5))/2,signs=[-1,1]
const each=make=>signs.flatMap(a=>signs.flatMap(b=>make(a,b)))
const round=(a,b)=>[[0,a,b],[a,b,0],[b,0,a]]
const cube=each((a,b)=>signs.map(c=>[a,b,c]))
const CORNERS={
  tetrahedron:[[1,1,1],[1,-1,-1],[-1,1,-1],[-1,-1,1]],
  cube,
  octahedron:signs.flatMap(s=>[[s,0,0],[0,s,0],[0,0,s]]),
  dodecahedron:[...cube,...each((a,b)=>round(a/g,b*g))],
  icosahedron:each((a,b)=>round(a,b*g))
}
// The same sphere flatters some of them more than others.
const SIZES={tetrahedron:1.24,cube:1.04,octahedron:1.1,dodecahedron:.98,icosahedron:1}

const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const less=(a,b)=>a.map((v,i)=>v-b[i])
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const unit=a=>{const l=Math.hypot(...a);return a.map(v=>v/l)}

// A face is any plane through three corners with every other corner behind it.
function faces(corners){
  const found=[]
  for(let i=0;i<corners.length;i++)for(let j=i+1;j<corners.length;j++)for(let k=j+1;k<corners.length;k++){
    let n=cross(less(corners[j],corners[i]),less(corners[k],corners[i]))
    if(Math.hypot(...n)<1e-6)continue
    n=unit(n);let h=dot(n,corners[i]);if(h<0){n=n.map(v=>-v);h=-h}
    if(corners.every(c=>dot(n,c)<h+1e-6)&&!found.some(f=>dot(f,n)>1-1e-6))found.push([...n,h])
  }
  return found
}
// Volume and moment of inertia of each, for a radius and a density of one. All five
// are even enough to turn as easily about any axis, so one number does.
const HEFT={tetrahedron:[.5132,.1333],cube:[1.5396,.2222],octahedron:[1.3333,.2],dodecahedron:[2.7852,.3093],icosahedron:[2.5362,.2894]}
// The round ones. They are drawn exactly, but a cylinder and a cone knock into other
// things as many-sided prisms. `hoops` are their true rims, [height, radius], so that
// they still roll smoothly. Each stands along z, balanced on the middle.
export const BARREL=[.72,.694],HORN=[.75,1.3333],RING=[.69,.31]
const about=(n,r,z)=>Array.from({length:n},(_,i)=>[r*Math.cos(i/n*Math.PI*2),r*Math.sin(i/n*Math.PI*2),z])
const [ba,bb]=BARREL,[ha,hh]=HORN,[ra,rt]=RING
const ROUND=[
  {name:'sphere',form:1,size:.84,corners:[],hoops:[],volume:4.1888,inertia:[.4,.4]},
  {name:'cylinder',form:2,size:.98,corners:[...about(20,ba,bb),...about(20,ba,-bb)],hoops:[[bb,ba],[-bb,ba]],volume:2*Math.PI*ba*ba*bb,inertia:[ba*ba/4+bb*bb/3,ba*ba/2]},
  {name:'cone',form:3,size:1.06,corners:[...about(14,ha,-hh/4),[0,0,hh*.75]],hoops:[[-hh/4,ha]],volume:Math.PI*ha*ha*hh/3,inertia:[.15*ha*ha+.0375*hh*hh,.3*ha*ha]},
  {name:'torus',form:4,size:1.16,corners:[],hoops:[],volume:2*Math.PI**2*ra*rt*rt,inertia:[ra*ra/2+.625*rt*rt,ra*ra+.75*rt*rt]}
]
// The corners of one face, in order round its edge.
function outline(corners,[x,y,z,h]){
  const n=[x,y,z],on=corners.map((_,i)=>i).filter(i=>dot(n,corners[i])>h-1e-6)
  const middle=[0,1,2].map(k=>on.reduce((sum,i)=>sum+corners[i][k],0)/on.length),u=unit(less(corners[on[0]],middle)),v=cross(n,u)
  const turn=i=>{const d=less(corners[i],middle);return Math.atan2(dot(d,v),dot(d,u))}
  return on.sort((i,j)=>turn(i)-turn(j))
}
function build(name,corners){
  const planes=corners.length?faces(corners):[],loops=planes.map(p=>outline(corners,p)),edges=[],ways=[]
  for(const loop of loops)loop.forEach((a,i)=>{const b=loop[(i+1)%loop.length];if(a<b)edges.push([a,b])})
  // Opposite edges run the same way, so there are half as many directions to try.
  for(const [a,b] of edges){const w=unit(less(corners[b],corners[a]));if(!ways.some(o=>Math.abs(dot(o,w))>1-1e-6))ways.push(w)}
  return {name,corners,planes,loops,edges,ways}
}
let start=0
// `inertia` is across the axis, then about it. `form` tells the shader what to draw.
const FLAT=Object.entries(CORNERS).map(([name,list])=>{
  const [volume,i]=HEFT[name],solid={...build(name,list.map(unit)),form:0,hoops:[],start,size:SIZES[name],volume,inertia:[i,i]}
  start+=solid.planes.length
  return solid
})
export const SOLIDS=[...FLAT,...ROUND.map(r=>({...build(r.name,r.corners),...r,start:0}))]
export const PLANES=FLAT.flatMap(s=>s.planes)
