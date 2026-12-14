import {softwareTrails} from './trails.js'
import {EXTENT,defocus,NEAR_CLIP,traceTransit} from './optics.js'
import {sampleVolume} from './volume.js'

function layer(w,h=w){
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h
  return canvas
}
function smooth(a,b,x){
  const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)
}
function darkReflection(primary,facing,lx,ly,lip){
  const band=1-smooth(.12,.54,Math.abs(facing+.20-.15*lx))
  return primary*band*(.68+.32*smooth(-.5,.5,ly))*(1-.72*lip)
}
function shoulder(value){
  const excess=Math.max(0,value-.76)
  return value-.42*excess*excess/(.16+excess)
}
function paintSphere(canvas,it,extent){
  const ctx=canvas.getContext('2d'),w=canvas.width,image=ctx.createImageData(w,w),data=image.data
  const traced=[0,0,1]
  const f=it.frame,{axis,pigment,material}=it.appearance,primary=Number(material[0]===0)
  for(let y=0;y<w;y++)for(let x=0;x<w;x++){
    let nx=((x+.5)/w*2-1)*extent,ny=((y+.5)/w*2-1)*extent
    if(it.lenses.length){
      traceTransit(nx,ny,it.lenses,traced)
      nx=traced[0];ny=traced[1]
    }
    const r=Math.hypot(nx,ny)
    if(r>1.50)continue
    const z=Math.sqrt(Math.max(0,1-r*r)),length=Math.max(1,r),sx=nx/length,sy=ny/length
    const lx=f[0]*sx+f[3]*sy+f[6]*z,ly=f[1]*sx+f[4]*sy+f[7]*z,lz=f[2]*sx+f[5]*sy+f[8]*z
    const facing=lx*axis[0]+ly*axis[1]+lz*axis[2],wash=smooth(.08,.97,facing)
    const tip=smooth(.81,1,facing)*(.31+.69*primary),ember=primary*smooth(.57,1,-facing)
    const light=Math.max(wash,ember*.8),width=.006+material[2]*(.012+.138*light)
    const lip=Math.exp(-(((r-.973)/(.028+.034*material[2]))**2)),inner=Math.exp(-(((r-.89)/.105)**2))
    const facet=smooth(.17,.92,facing),flare=(.32+2.43*it.glint)*facet*lip
    const foil=inner*facet*(.42+.58*it.glint)*.98,hue=smooth(-.06,.58,lx),gold=lip*Math.max(ember,facet*.33)*(.26+.60*it.glint)
    const value=wash*(.63+material[3]*.62)
    const cover=1-smooth(1-width,1+width,r),veil=smooth(.71,1.09,r)*light*(.10+.28*material[2])
    const obsidian=darkReflection(primary,facing,lx,ly,lip)
    const i=(y*w+x)*4
    data[i]=255*traced[2]*shoulder((.022+pigment[0]*value+.44*tip+.99*ember)*(1-foil)+(.12+.88*hue)*foil+.96*flare+.99*gold)
    data[i+1]=255*traced[2]*shoulder((.023+pigment[1]*value+.35*tip+.16*ember)*(1-foil)+(.99-.09*hue)*foil+.99*flare+.83*gold)
    data[i+2]=255*traced[2]*shoulder((.034+pigment[2]*value+.24*tip+.034*ember)*(1-foil)+(.48-.32*hue)*foil+flare+.07*gold)
    data[i]=data[i]*(1-obsidian)+255*.004*obsidian
    data[i+1]=data[i+1]*(1-obsidian)+255*.006*obsidian
    data[i+2]=data[i+2]*(1-obsidian)+255*.011*obsidian
    const coating=Math.min(1,.20+.14*material[2]+.30*wash+.19*ember+.35*(1-z)**3+.45*lip*facet)
    data[i+3]=255*cover*(1-veil)*(coating*(1-obsidian)+.985*obsidian)
  }
  ctx.putImageData(image,0,0)
}
function drawCrescent(ctx,it){
  const flux=it.crescent,step=2*Math.PI/flux.length
  ctx.filter='none';ctx.globalCompositeOperation='lighter'
  for(let i=0;i<flux.length;i++){
    if(!flux[i])continue
    ctx.globalAlpha=flux[i]/255
    const a=i*step
    for(const [offset,color] of [[-.31,'#70ff69'],[.31,'#ffed47']]){
      ctx.strokeStyle=color;ctx.lineWidth=.88
      ctx.beginPath();ctx.arc(0,0,Math.max(.1,it.r+offset),a,a+step+.001);ctx.stroke()
    }
  }
}
function paintFog(layers,field,medium,items,w,h,c){
  const fw=layers[0].width,fh=layers[0].height,images=layers.map(l=>l.getContext('2d').createImageData(fw,fh))
  const ink=[0,0,0],light=new Float32Array(8),turn=field.time*.066,cs=Math.cos(turn),sn=Math.sin(turn)
  const blue=[0,0,0],traced=[0,0,1]
  const toEye=c.eye-c.focusDepth,centerScale=toEye/c.eye
  const sx0=(c.ox-c.axisX)/c.scale,sy0=(c.oy-c.axisY)/c.scale
  const east=sx0*c.cr+sy0*c.sr,up=-sx0*c.sr+sy0*c.cr
  const dir=[0,0,0],half=[5.6,4.2,2.15],origin=[0,0,0]
  for(let y=0;y<fh;y++)for(let x=0;x<fw;x++){
    const px=(x+.5)*w/fw,py=(y+.5)*h/fh
    const sx=(px-c.ox)/c.scale,sy=(py-c.oy)/c.scale,u=sx*c.cr+sy*c.sr,v=-sx*c.sr+sy*c.cr
    const bx=(c.co*u+c.si*c.fo*v)*centerScale,by=(-c.si*u+c.co*c.fo*v)*centerScale
    const ex=c.si*c.sp-(c.co*(u+east)+c.si*c.fo*(v+up))/c.eye
    const ey=c.co*c.sp-(-c.si*(u+east)+c.co*c.fo*(v+up))/c.eye,ez=c.fo+c.sp*(v+up)/c.eye
    dir[0]=cs*ex-sn*ey;dir[1]=sn*ex+cs*ey;dir[2]=ez
    origin[0]=cs*bx-sn*by;origin[1]=sn*bx+cs*by;origin[2]=-c.sp*v*centerScale
    let start=-Infinity,end=toEye-NEAR_CLIP,solid=-Infinity,shade=0
    for(let i=0;i<3;i++){
      const inv=1/(dir[i]+.000001),a=(-half[i]-origin[i])*inv,b=(half[i]-origin[i])*inv
      start=Math.max(start,Math.min(a,b));end=Math.min(end,Math.max(a,b))
    }
    if(start>=end)continue
    let bendX=0,bendY=0,depthSum=0,weightSum=0
    for(const it of items){
      const dx=px-it.x,dy=py-it.y,dist2=dx*dx+dy*dy,g=it.r*it.r-dist2
      if(it.r>.05&&dist2>0&&dist2<2.44*it.r**2){
        const dist=Math.sqrt(dist2),r=dist/it.r,nx=(dx*c.cr+dy*c.sr)/dist,ny=(-dx*c.sr+dy*c.cr)/dist
        const facing=it.limbX*nx+it.limbY*ny,ember=it.appearance.material[0]===0?smooth(.5,.97,-facing)*.93:0
        const rho=Math.min(r,1),eta=.72
        const snell=rho*(Math.sqrt(1-eta*eta*rho*rho)-eta*Math.sqrt(1-rho*rho))
        const halo=(.34+.66*(1-smooth(0,.72,facing))*(1-ember))*Math.exp(-(((r-1.065)/.195)**2))
        const aperture=1-smooth(.78,1.04,r),weight=aperture*Math.min(1,3.8*snell)+(1-aperture)*halo
        const radius=it.r/it.scale,entry=it.depth+radius*Math.sqrt(Math.max(0,1-r*r))
        const bend=((1-aperture)*Math.min(.37,radius*1.38)+aperture*Math.min(.86,radius*3.25))*weight
        bendX=bendX*(1-weight)-nx*bend;bendY=bendY*(1-weight)-ny*bend
        depthSum=depthSum*(1-weight)+weight*entry;weightSum=weightSum*(1-weight)+weight
      }
      let surface=g
      if(it.lenses.length&&it.r>.05&&dist2<(it.r*(EXTENT+it.lensPadding))**2){
        traceTransit((dx*c.cr+dy*c.sr)/it.r,(dy*c.cr-dx*c.sr)/it.r,it.lenses,traced)
        surface=it.r**2*(1-traced[0]**2-traced[1]**2)
      }
      if(surface>0&&it.depth+Math.sqrt(surface)/it.scale>solid){
        solid=it.depth+Math.sqrt(surface)/it.scale;shade=0
        if(it.appearance.material[0]===0){
          const nx=it.lenses.length?traced[0]:(dx*c.cr+dy*c.sr)/it.r
          const ny=it.lenses.length?traced[1]:(dy*c.cr-dx*c.sr)/it.r,z=Math.sqrt(surface)/it.r
          const f=it.frame,axis=it.appearance.axis
          const lx=f[0]*nx+f[3]*ny+f[6]*z,ly=f[1]*nx+f[4]*ny+f[7]*z,lz=f[2]*nx+f[5]*ny+f[8]*z
          const lip=Math.exp(-(((Math.hypot(nx,ny)-.973)/(.022+.029*it.appearance.material[2]))**2))
          shade=darkReflection(1,lx*axis[0]+ly*axis[1]+lz*axis[2],lx,ly,lip)
        }
      }
    }
    const hit=-origin[2]/(Math.abs(ez)<.0001?(ez<0?-.0001:.0001):ez)
    if(solid===-Infinity)solid=(1-c.planeStrength)*Math.max(start,Math.min(end,hit))
    const limbDepth=weightSum>.001?depthSum/weightSum:0
    const wx=c.co*bendX+c.si*c.fo*bendY,wy=-c.si*bendX+c.co*c.fo*bendY
    const kickX=(cs*wx-sn*wy)/11.2,kickY=(sn*wx+cs*wy)/8.4,kickZ=-c.sp*bendY
    const cameraZ=origin[2]+ez*toEye,thickness2=.0009,cameraR=Math.sqrt(cameraZ*cameraZ+thickness2)
    light.fill(0)
    const step=(end-start)/28,pathLength=Math.hypot(ex,ey,ez)
    for(let j=0;j<28;j++){
      const t=start+(j+.5)*step,z=origin[2]+dir[2]*t
      const travel=Math.max(0,Math.min(1.8,limbDepth-t))
      let sheet=0
      if(c.planeStrength>0){
        const r=Math.sqrt(z*z+thickness2)
        const integral=thickness2*(toEye-t)*(cameraZ+z)/(r*cameraR*(r+cameraR))
        sheet=-.64*c.planeStrength*integral/(1+Math.abs(integral))
      }
      const u=(origin[0]+dir[0]*t)/11.2+.5+kickX*travel
      const v=(origin[1]+dir[1]*t)/8.4+.5+kickY*travel,wz=(z+kickZ*travel+sheet)/4.3+.5
      sampleVolume(medium,u,v,wz,ink)
      if(Math.abs(sheet)+travel*(Math.abs(kickX)+Math.abs(kickY)+Math.abs(kickZ))>.002){
        sampleVolume(medium,u+.16*kickX*travel,v+.16*kickY*travel,wz+(sheet*.32+.16*kickZ*travel)/4.3,blue);ink[2]=blue[2]
      }
      const peak=Math.max(ink[0],ink[1],ink[2])
      if(peak<.002)continue
      const ix=Math.min(field.n-1,Math.max(0,Math.floor(((bx+ex*t)/5.4+.5)*field.n)))
      const iy=Math.min(field.n-1,Math.max(0,Math.floor(((by+ey*t)/5.4+.5)*field.n)))
      const pressure=(field.pixels[iy*field.n+ix]-128)/127
      const density=-Math.log(Math.max(.01,1-peak))*2.65*(1+pressure*Math.exp(-z*z/.032))
      const a=1-Math.exp(-density*step*pathLength),k=t>=solid?4:0
      const bounce=k===4&&shade>0?1-.94*shade*Math.exp(-.78*Math.max(0,t-solid)):1
      for(let ch=0;ch<3;ch++)light[k+ch]=ink[ch]/peak*a*bounce+light[k+ch]*(1-a)
      light[k+3]=a+light[k+3]*(1-a)
    }
    const corner=c.openingShade*(1-smooth(.12,.49,px/w))*(1-smooth(.10,.47,1-py/h))
    for(let i=0;i<2;i++){
      const a=light[i*4+3],p=(y*fw+x)*4,data=images[i].data
      if(a<.001)continue
      const blue=light[i*4+2]-Math.max(light[i*4],light[i*4+1])
      const gain=1-corner*smooth(0,.14,blue/a)
      for(let k=0;k<3;k++)data[p+k]=255*gain*light[i*4+k]/a
      data[p+3]=255*a
    }
  }
  for(let i=0;i<2;i++)layers[i].getContext('2d').putImageData(images[i],0,0)
}
function drawPlane(ctx,c,w){
  if(Math.abs(c.fo)<.0001)return
  // Ignore geometry once extinction is below an 8-bit exposure step. The
  // projected gradient gives the infinite plane a continuous distance falloff.
  const reach=Math.sqrt(Math.log(1024)/.060)
  const bins=Array.from({length:6},()=>new Path2D())
  function segment(x,y,xx,yy){
    const u=x*c.co-y*c.si,v=(x*c.si+y*c.co)*c.fo
    const uu=xx*c.co-yy*c.si,vv=(xx*c.si+yy*c.co)*c.fo
    const za=(x*c.si+y*c.co)*c.sp,zb=(xx*c.si+yy*c.co)*c.sp
    const toEye=c.eye-c.focusDepth
    if(Math.max(za,zb)>toEye-NEAR_CLIP)return
    const sa=c.scale*c.eye/(toEye-za),sb=c.scale*c.eye/(toEye-zb)
    const ax=c.axisX+(c.ox-c.axisX)*toEye/(toEye-za)+(c.cr*u-c.sr*v)*sa
    const ay=c.axisY+(c.oy-c.axisY)*toEye/(toEye-za)+(c.sr*u+c.cr*v)*sa
    const bx=c.axisX+(c.ox-c.axisX)*toEye/(toEye-zb)+(c.cr*uu-c.sr*vv)*sb
    const by=c.axisY+(c.oy-c.axisY)*toEye/(toEye-zb)+(c.sr*uu+c.cr*vv)*sb
    const blur=defocus(za,sa),left=1-smooth(.14,.49,ax/w)
    const path=bins[Math.min(5,Math.floor(blur*.30+left*2.4))]
    path.moveTo(ax,ay);path.lineTo(bx,by)
  }
  for(const r of [.65,.96,1.53,2.08,2.86,3.68])for(let i=0;i<128;i++){
    const a=i*Math.PI/64,b=(i+1)*Math.PI/64;segment(r*Math.cos(a),r*Math.sin(a),r*Math.cos(b),r*Math.sin(b))
  }
  function expose(alpha){
    ctx.save();ctx.translate(c.ox,c.oy);ctx.rotate(Math.atan2(c.sr,c.cr));ctx.scale(c.scale,c.scale*c.fo)
    const fog=ctx.createRadialGradient(0,0,0,0,0,reach)
    for(let j=0;j<=12;j++){
      const t=j/12
      fog.addColorStop(t,'rgba(224,225,237,'+alpha*Math.exp(-.060*(t*reach)**2)+')')
    }
    ctx.restore();ctx.strokeStyle=fog;ctx.lineWidth=.65
    for(let i=0;i<bins.length;i++){ctx.filter=i?`blur(${i}px)`:'none';ctx.stroke(bins[i]);bins[i]=new Path2D()}
  }
  expose(.23)
  function ruled(x,y,xx,yy){segment(.92*x-.392*y,.392*x+.92*y,.92*xx-.392*yy,.392*xx+.92*yy)}
  const lines=Math.ceil(reach/.27)
  for(let i=-lines;i<=lines;i++){
    const x=i*.27,half=Math.sqrt(Math.max(0,reach*reach-x*x))
    for(let y=-half;y<half;y+=.31){
      const end=Math.min(y+.31,half)
      ruled(x,y,x,end);ruled(y,x,end,x)
    }
  }
  expose(.10*smooth(.008,.12,Math.abs(c.fo)))
  ctx.filter='none'
}
function exposeLens(ctx,c,dpr){
  if(c.planeStrength<.001||Math.abs(c.sp)<.001)return
  const offset=-c.eye*c.fo/c.sp*c.scale
  const span=Math.hypot(ctx.canvas.width,ctx.canvas.height)/dpr
  ctx.save();ctx.translate(c.axisX-offset*c.sr,c.axisY+offset*c.cr);ctx.rotate(Math.atan2(c.sr,c.cr))
  ctx.globalAlpha=c.planeStrength*.8;ctx.globalCompositeOperation='multiply';ctx.fillStyle='black'
  ctx.fillRect(-span,-.5/dpr,span*2,1/dpr)
  ctx.globalCompositeOperation='soft-light';ctx.fillStyle='white';ctx.fillRect(-span,.5/dpr,span*2,1/dpr)
  ctx.restore()
}
function filmGrain(w,h){
  const film=layer(w,h),ctx=film.getContext('2d'),image=ctx.createImageData(w,h)
  const pixels=new Uint32Array(image.data.buffer)
  let state=29531
  for(let i=0;i<pixels.length;i++){
    state=(Math.imul(state,1664525)+1013904223)>>>0
    pixels[i]=0xff000000|(state>>>24)*0x010101
  }
  ctx.putImageData(image,0,0);return film
}
export function softwareLight(surface,medium){
  const ctx=surface.getContext('2d'),cache=new Map(),layers=[layer(1),layer(1)]
  let film,grid,gridKey
  let last='',time=-1
  return (items,w,h,dpr,field,c)=>{
    const ratio=Math.min(.47,235/Math.max(w,h)),fw=Math.max(1,Math.round(w*ratio)),fh=Math.max(1,Math.round(h*ratio))
    const key=[w,h,c.co.toFixed(3),c.si.toFixed(3),c.fo.toFixed(3),c.sp.toFixed(3),c.scale,c.planeStrength.toFixed(3),items.length].join('/')
    if(key!==last||field.time<time||field.time-time>.012){
      for(const l of layers)if(l.width!==fw||l.height!==fh){l.width=fw;l.height=fh}
      paintFog(layers,field,medium,items,w,h,c);last=key;time=field.time
    }
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.fillStyle='#040405';ctx.fillRect(0,0,w,h)
    ctx.drawImage(layers[0],0,0,w,h);exposeLens(ctx,c,dpr)
    const projection=[surface.width,surface.height,c.ox.toFixed(1),c.oy.toFixed(1),c.scale,c.co.toFixed(4),c.si.toFixed(4),c.fo.toFixed(4),c.sp.toFixed(4)].join('/')
    if(projection!==gridKey){
      if(!grid||grid.width!==surface.width||grid.height!==surface.height)grid=layer(surface.width,surface.height)
      const plane=grid.getContext('2d')
      plane.setTransform(dpr,0,0,dpr,0,0);plane.clearRect(0,0,w,h);drawPlane(plane,c,w);gridKey=projection
    }
    ctx.drawImage(grid,0,0,w,h)
    for(const it of items){
      if(it.r<.06)continue
      const extent=EXTENT+it.lensPadding
      const n=Math.min(352,Math.ceil((it.r>40?224:48)*extent/EXTENT))
      const key=it.appearance.material.join(',')+':'+Math.round(it.glint*40)+':'+n+':'+Array.from(it.frame,v=>Math.round(v*27)).join(',')
      const transit=it.lenses.length>0||!!it.crescent
      let source=transit?null:cache.get(key)
      if(!source){
        source=layer(n);paintSphere(source,it,extent)
        if(!transit){
          cache.set(key,source)
          if(cache.size>32)cache.delete(cache.keys().next().value)
        }
      }
      const r=it.r*extent
      if(it.crescent){
        const sprite=source.getContext('2d')
        sprite.save();sprite.translate(n/2,n/2);sprite.scale(n/(2*r),n/(2*r))
        drawCrescent(sprite,it);sprite.restore()
      }
      ctx.save();ctx.translate(it.x,it.y);ctx.transform(c.cr,c.sr,-c.sr,c.cr,0,0)
      ctx.filter=it.blur>.5?`blur(${(it.blur*.60*dpr).toFixed(2)}px)`:'none'
      ctx.drawImage(source,-r,-r,2*r,2*r)
      ctx.restore()
    }
    softwareTrails(ctx,c.trails,items,dpr)
    ctx.drawImage(layers[1],0,0,w,h)
    ctx.setTransform(1,0,0,1,0,0)
    ctx.save();ctx.filter='brightness(1.14) contrast(1.13)';ctx.globalCompositeOperation='copy'
    ctx.drawImage(surface,0,0);ctx.restore()
    if(!film||film.width!==surface.width||film.height!==surface.height)film=filmGrain(surface.width,surface.height)
    ctx.globalCompositeOperation='soft-light';ctx.globalAlpha=.39;ctx.drawImage(film,0,0)
    ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1
  }
}
