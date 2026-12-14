// Transform a visible hemisphere's normals into a spinning, body-fixed frame.
// The axis stays fixed in the system as the camera moves above or below the ecliptic.
export const APPROACH_PITCH=1.19
export const OPEN_PITCH=APPROACH_PITCH+14*Math.PI/180
export const OPEN_YAW=-.32
export const EXTENT=1.57
export function sphereFrame(yaw,pitch,spin,kind){
  const tilt=.38+(kind+1)*.13,lean=-.18+(kind+1)*.075
  const c=Math.cos(tilt),s=Math.sin(tilt),cl=Math.cos(lean),sl=Math.sin(lean)
  const cp=Math.cos(APPROACH_PITCH),sp=Math.sin(APPROACH_PITCH)
  const cy=Math.cos(yaw-OPEN_YAW),sy=Math.sin(yaw-OPEN_YAW)
  const pitchCos=Math.cos(pitch),pitchSin=Math.sin(pitch)
  const ca=Math.cos(spin),sa=Math.sin(spin)
  const east=[c,s,0],north=[s*cl,-c*cl,sl],front=[-s*sl,c*sl,cl]
  const result=new Float32Array(9)
  for(let i=0;i<3;i++){
    const v=i===0?east:i===1?north:front
    const x=v[0],y=cp*v[1]+sp*v[2],z=-sp*v[1]+cp*v[2]
    const u=x*cy-y*sy,vv=x*sy+y*cy
    result[i]=u;result[3+i]=vv*pitchCos-z*pitchSin;result[6+i]=vv*pitchSin+z*pitchCos
  }
  for(let k=0;k<9;k+=3){
    const x=result[k],z=result[k+2]
    result[k]=ca*x+sa*z;result[k+2]=ca*z-sa*x
  }
  return result
}
// Positive camera Z is toward the eye. Focus is on the primary. The near
// plane leaves focus faster than the far plane, as in a close-focus lens.
export function defocus(depth,scale){
  const near=Math.max(0,depth-.065),far=Math.max(0,-depth-.23)
  return .18+scale*Math.min(.078,(.028+.033*smooth(.85,1.65,near))*near**1.65+.006*far**1.18)
}

// Keep the focal plane framed while moving the eye in for a grazing pass.
export function eyeDistance(cosine){
  const grazing=1-smooth(.045,.70,Math.abs(cosine))
  return 1/(1/14+grazing*(1/2.62-1/14))
}
export const NEAR_CLIP=.16
// Incidence is symmetric above and below the plane and independent of time.
export function eclipticStrength(normalCosine){
  const t=Math.max(0,Math.min(1,(.48-Math.abs(normalCosine))/.44))
  return t*t*(3-2*t)
}

export const CRESCENT_SAMPLES=192
const rimDirections=Array.from({length:CRESCENT_SAMPLES},(_,i)=>{
  const angle=(i+.5)*2*Math.PI/CRESCENT_SAMPLES
  return [Math.cos(angle),Math.sin(angle)]
})
function smooth(a,b,x){
  const t=Math.max(0,Math.min(1,(x-a)/(b-a)))
  return t*t*(3-2*t)
}

// Measure the light presented by the rear hemisphere around the occulting
// limb. The visible hot patch determines the arc direction in a central transit.
function illuminateLimb(front,source,dx,dy,alignment){
  const flux=front.crescent??(front.crescent=new Uint8Array(CRESCENT_SAMPLES))
  const pigment=source.appearance.pigment
  const tint=.25*pigment[0]+.56*pigment[1]+.19*pigment[2]
  const lz=source.frame[6]*source.appearance.axis[0]+source.frame[7]*source.appearance.axis[1]+source.frame[8]*source.appearance.axis[2]
  const hotX=source.r*.84*source.limbX-dx,hotY=source.r*.84*source.limbY-dy
  const hotLength=Math.max(.1,Math.hypot(hotX,hotY))
  for(let i=0;i<flux.length;i++){
    const [nx,ny]=rimDirections[i],x=(dx+front.r*nx)/source.r,y=(dy+front.r*ny)/source.r
    const r=Math.hypot(x,y),coverage=1-smooth(.96,1.14,r)
    if(!coverage)continue
    const facing=source.limbX*x+source.limbY*y+lz*Math.sqrt(Math.max(0,1-r*r))
    const local=tint*smooth(-.08,.91,facing)+.7*smooth(.78,1,facing)+
      (source.appearance.material[0]===0?.32*smooth(.5,.95,-facing):0)
    const toward=(nx*hotX+ny*hotY)/hotLength
    const arc=smooth(.12,.96,toward)
    const spill=(.13+.33*source.glint)*Math.exp(-.75*(hotLength/source.r)**2)
    const facingFront=front.limbX*nx+front.limbY*ny
    const shade=1-.91*smooth(-.12,.79,facingFront)
    const energy=alignment*coverage*arc*shade*(1.55*local+spill)
    flux[i]=Math.max(flux[i],Math.round(255*Math.min(1,energy)))
  }
}

// Items are sorted from far to near. Trace each source through foreground
// discs in lens-to-source order, in units of the source's projected radius.
export function transitLenses(items,c){
  for(const it of items)it.crescent=null
  for(let i=0;i<items.length;i++){
    const source=items[i],lenses=[]
    let padding=0
    for(let j=items.length-1;j>i;j--){
      const front=items[j],dz=front.depth-source.depth
      if(!source.body||!front.body||dz<=0||Math.min(source.r,front.r)<.5)continue
      const dx=front.x-source.x,dy=front.y-source.y,d=Math.hypot(dx,dy)
      const smaller=Math.min(source.r,front.r)
      const proximity=Math.max(0,Math.min(1,(source.r+front.r+.10*smaller-d)/smaller))
      if(proximity===0)continue
      const radius=front.r/source.r
      const alignment=proximity*proximity*(3-2*proximity)*dz/(dz+.14)
      const ux=dx*c.cr+dy*c.sr,uy=dy*c.cr-dx*c.sr
      illuminateLimb(front,source,ux,uy,alignment)
      // A ball magnifies through its clear aperture. Its radius sets the
      // displacement budget, including when the background object is tiny.
      const strength=.88*alignment
      lenses.push(ux/source.r,uy/source.r,radius,strength)
      padding+=.66*strength*radius
    }
    source.lenses=new Float32Array(lenses)
    source.lensPadding=padding
  }
}

// Software equivalent of the inverse lens map in the sphere shader.
export function traceTransit(x,y,lenses,out){
  let gain=1
  for(let j=0;j<lenses.length;j+=4){
    const radius=lenses[j+2],power=lenses[j+3]
    const dx=(x-lenses[j])/radius,dy=(y-lenses[j+1])/radius
    const q=dx*dx+dy*dy
    if(q>=6.25)continue
    const r=Math.sqrt(q),aperture=1-smooth(.70,1.025,r)
    const bend=power*(aperture*(1-.32*Math.min(q,1))+.024*(1-smooth(1.,1.5,r)))
    x-=dx*radius*bend;y-=dy*radius*bend
    gain+=.28*power*Math.exp(-7*(q-1.24)**2)
  }
  out[0]=x;out[1]=y;out[2]=gain
}
