// Pulling back to launch: the planet sits in an elastic band strung either side of
// the point it will leave from. All of it lies on the orbital plane, in the same
// units as the planets, and is seen through the same camera. Let go and the planet
// rides the band at the very speed it will have in orbit, never faster or slower.
export const TWANG=520
// The furthest the band will stretch. The outer seed orbit is about 3 across.
export const STRETCH=.9
const TAU=Math.PI*2,mix=(a,b,t)=>a+(b-a)*t

// A longer pull is worth more than its length: gentle near the start, fierce at the end.
export const speed=length=>length*(3+5.5*length)

// A single white pixel, however far it stretches.
function ink(ctx,alpha=1){ctx.lineWidth=1;ctx.strokeStyle=`rgb(255 255 255/${alpha})`}
function posts(ctx,plate,{x,y},nx,ny,reach,alpha=1,behind){
  ctx.fillStyle=`rgb(255 255 255/${alpha})`
  for(const s of [-1,1]){
    const [px,py,near,z]=plate.sight(x+s*nx*reach,y+s*ny*reach)
    if(behind?.(px,py,z))continue
    ctx.beginPath();ctx.arc(px,py,1.6*Math.max(.7,Math.min(1.35,near)),0,TAU);ctx.fill()
  }
}
const reachOf=r=>Math.max(.045,r+.02)

export function drawSling(ctx,notes,plate,pull,at,r){
  const [cx,cy,near,depth]=plate.sight(at.x,at.y),disc=r*near*plate.scale
  const behind=(x,y,z)=>z<depth-1e-4&&Math.hypot(x-cx,y-cy)<disc
  // Where it will leave from: the outline it had before it was picked up.
  notes.beginPath()
  for(let i=0,pen=false;i<=64;i++){
    const a=TAU*i/64,[x,y,,z]=plate.sight(pull.x+r*Math.cos(a),pull.y+r*Math.sin(a))
    if(behind(x,y,z)){pen=false;continue}
    pen?notes.lineTo(x,y):notes.moveTo(x,y);pen=true
  }
  notes.strokeStyle='#ffffff4d';notes.lineWidth=.8;notes.stroke()
  const {ux,uy}=pull,nx=-uy,ny=ux,reach=reachOf(r),grip=r*1.05,back=Math.atan2(-uy,-ux)
  const band=[]
  const strand=side=>{for(let i=0;i<=14;i++){const t=i/14;band.push([mix(pull.x+side*nx*reach,at.x+side*nx*grip,t),mix(pull.y+side*ny*reach,at.y+side*ny*grip,t)])}}
  strand(1)
  // Round the back of the planet, from one side to the other.
  for(let i=1;i<24;i++){const a=back-Math.PI/2+Math.PI*i/24;band.push([at.x+grip*Math.cos(a),at.y+grip*Math.sin(a)])}
  const tail=band.length;strand(-1);band.push(...band.splice(tail).reverse())
  // One line throughout, broken where the far side passes behind the planet.
  ctx.save();ctx.lineCap=ctx.lineJoin='round';ink(ctx);ctx.beginPath()
  let last=null,pen=false
  for(const [x,y] of band){
    const [px,py,,z]=plate.sight(x,y)
    if(last){
      if(behind((px+last[0])/2,(py+last[1])/2,z))pen=false
      else{if(!pen)ctx.moveTo(...last);ctx.lineTo(px,py);pen=true}
    }
    last=[px,py]
  }
  ctx.stroke()
  posts(ctx,plate,pull,nx,ny,reach,1,behind);ctx.restore()
}

// The empty band, swinging to rest.
export function drawTwang(ctx,plate,{pull,r,since},now){
  const t=Math.max(0,now-since)/TWANG
  if(t>=1)return
  const {x,y,ux,uy,force}=pull,nx=-uy,ny=ux,reach=reachOf(r)
  const swing=2*(.03+.1*force)*Math.exp(-t*4.2)*Math.sin(t*TAU*4.5),fade=(1-t)**1.5
  const [ax,ay]=plate.sight(x+nx*reach,y+ny*reach),[bx,by]=plate.sight(x-nx*reach,y-ny*reach)
  const [mx,my]=plate.sight(x+ux*swing,y+uy*swing)
  ctx.save();ctx.lineCap='round';ink(ctx,fade)
  ctx.beginPath();ctx.moveTo(ax,ay);ctx.quadraticCurveTo(mx,my,bx,by);ctx.stroke()
  posts(ctx,plate,pull,nx,ny,reach,fade);ctx.restore()
}

// One dot for each beat of time, so they spread out as the planet will be moving
// faster, and shrink with distance from the eye. Points are [x, y, nearness, step].
const BEAT=13,REACH=570,GAP=8
export function drawFlight(ctx,runs,phase){
  // A slow launch takes a longer beat, or its dots would run together.
  const first=runs[0],next=first?.[1]
  const pace=next?Math.hypot(next[0]-first[0][0],next[1]-first[0][1])/(next[3]-first[0][3]):1
  const beat=Math.max(BEAT,GAP/Math.max(pace,.05))
  ctx.save();ctx.fillStyle='#fff'
  for(const run of runs)for(let i=1;i<run.length;i++){
    const [x,y,near,from]=run[i-1],[xx,yy,nearer,to]=run[i]
    for(let k=Math.max(0,Math.ceil(from/beat-phase));(k+phase)*beat<to&&(k+phase)*beat<REACH;k++){
      const at=(k+phase)*beat,t=(at-from)/(to-from),left=1-at/REACH
      ctx.globalAlpha=.95*left*Math.min(1,k+phase)
      ctx.beginPath();ctx.arc(mix(x,xx,t),mix(y,yy,t),(.7+1.5*left)*Math.max(.5,Math.min(1.25,mix(near,nearer,t))),0,TAU);ctx.fill()
    }
  }
  ctx.restore()
}
