import {TRAIL_LIFE} from './physics.js'
import {drawImpacts} from './impacts.js'
import {drawSling,drawTwang,drawFlight,STRETCH} from './sling.js'
import {GasField} from './gas.js'
import {sphereFrame,OPEN_PITCH,OPEN_YAW,defocus,eyeDistance,NEAR_CLIP,eclipticStrength,transitLenses} from './optics.js'
const TAU=Math.PI*2
// Render the remainder of the fixed time step without altering the simulation.
function drift(body,dt) {
  return [body.x+dt*(body.vx+.5*dt*body.ax),body.y+dt*(body.vy+.5*dt*body.ay)]
}
function stroke(ctx,color,width=1,dash=[]) {
  ctx.strokeStyle=color;ctx.lineWidth=width;ctx.setLineDash(dash);ctx.stroke();ctx.setLineDash([])
}
function line(ctx,x,y,xx,yy,color,width=1) {
  ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(xx,yy);stroke(ctx,color,width)
}
export class Plate {
  constructor(field,light,glow) {
    this.field=field;this.light=light;this.glow=glow
    this.notes=field.querySelector('#notes').getContext('2d')
    this.cursorMark=field.querySelector('#creation-cursor')
    this.gas=new GasField()
    this.yaw=OPEN_YAW;this.pitch=OPEN_PITCH;this.zoom=1
    this.resize()
  }
  resize() {
    this.w=this.field.clientWidth;this.h=this.field.clientHeight
    this.mobile=this.w<=650
    this.dpr=Math.min(devicePixelRatio||1,this.mobile?1.65:1.6,Math.sqrt(3600000/Math.max(1,this.w*this.h)))
    this.notes.canvas.width=Math.round(this.w*this.dpr);this.notes.canvas.height=Math.round(this.h*this.dpr)
    const {w,h,mobile}=this
    this.ox=w*(mobile?.68:.721);this.oy=h*(mobile?.546:.515)
    this.baseScale=mobile?Math.min(w*.61,h*.38):Math.min(w*.279,h*.49)
  }
  project(x,y,z=0) {
    const north=x*this.si+y*this.co,u=x*this.co-y*this.si,v=north*this.fo-z*this.sp
    const scale=this.pixelScale(north*this.sp+z*this.fo)
    return [this.ox+(u*this.cr-v*this.sr)*scale,this.oy+(u*this.sr+v*this.cr)*scale]
  }
  pixelScale(depth){
    return this.scale*this.eye/Math.max(NEAR_CLIP,this.eye-depth)
  }
  world(x,y) {
    const sx=(x-this.ox)/this.scale,sy=(y-this.oy)/this.scale
    const u=sx*this.cr+sy*this.sr,v=-sx*this.sr+sy*this.cr
    const incidence=this.fo+v*this.sp/this.eye
    // Regularize picking on the horizon where the ray is parallel to the plane.
    const north=this.fo*incidence>0?v*incidence/Math.max(.025**2,incidence*incidence):v*this.fo
    const east=u*Math.max(NEAR_CLIP/this.eye,1-north*this.sp/this.eye)
    return [east*this.co+north*this.si,-east*this.si+north*this.co]
  }
  trajectories(system,primary,dt=0) {
    const paths=[]
    const projectTrace=(history,body)=>{
      let path=[]
      const append=(x,y,time)=>{
        const life=1-(system.time+dt-time)/TRAIL_LIFE
        if(life<=0)return
        const z=(x*this.si+y*this.co)*this.sp
        if(this.eye-z<NEAR_CLIP){
          if(path.length>1)paths.push(path)
          path=[]
          return
        }
        const [px,py]=this.project(x,y)
        const depth=((x-primary.x)*this.si+(y-primary.y)*this.co)*this.sp
        path.push({x:px,y:py,depth,sigma:.37+.43*defocus(depth,this.pixelScale(z)),life})
      }
      for(const [x,y,time] of history)append(x,y,time)
      // Bridge the gap between stored samples without moving any older ink.
      if(body&&(dt>0||history.at(-1)?.[2]!==system.time))append(...drift(body,dt),system.time+dt)
      if(path.length>1)paths.push(path)
    }
    for(const history of system.oldTrails)projectTrace(history)
    for(const body of system.bodies)if(body.kind>=0)projectTrace(body.history,body)
    return paths
  }
  rulings(ctx,items) {
    ctx.save()
    for(const it of items){
      if(!it.body||it.r<2||!it.appearance.rings.length)continue
      ctx.filter=it.blur>.8?`blur(${it.blur*.60*this.dpr}px)`:'none'
      const width=.75
      ctx.lineWidth=width
      for(const ring of it.appearance.rings){
        const {u,v,start}=ring
        // Project both axes once. Each sample has a screen position and true camera depth.
        const projectAxis=([x,y,z])=>{
          const east=x*this.co-y*this.si,north=x*this.si+y*this.co
          const up=north*this.fo-z*this.sp
          return [east*this.cr-up*this.sr,east*this.sr+up*this.cr,north*this.sp+z*this.fo]
        }
        const a=ring.perimeter?[1,0,0]:projectAxis(u),b=ring.perimeter?[0,1,0]:projectAxis(v)
        const radius=it.r*ring.radius
        const steps=Math.max(32,Math.min(180,Math.ceil(TAU*radius/2.5)))
        const nearby=items.filter(other=>Math.hypot(other.x-it.x,other.y-it.y)<=radius+other.r)
        const front=new Path2D(),back=new Path2D()
        let previous=null
        for(let i=0;i<=steps;i++){
          const t=start+TAU*i/steps,co=Math.cos(t),si=Math.sin(t)
          const dz=radius*(a[2]*co+b[2]*si)/it.scale,z=it.depth+dz
          if(this.eye-this.focusDepth-z<NEAR_CLIP){previous=null;continue}
          const perspective=(this.eye-this.focusDepth-it.depth)/(this.eye-this.focusDepth-z)
          const dx=radius*(a[0]*co+b[0]*si),dy=radius*(a[1]*co+b[1]*si)
          const x=this.ox+(it.x-this.ox+dx)*perspective,y=this.oy+(it.y-this.oy+dy)*perspective
          if(previous){
            const mx=(previous.x+x)*.5,my=(previous.y+y)*.5,mz=(previous.z+z)*.5
            let path=front
            for(const other of nearby){
              const h=other.r**2-(mx-other.x)**2-(my-other.y)**2
              if(h>0&&other.depth+Math.sqrt(h)/other.scale>mz){
                if(other!==it){path=null;break}
                path=back
              }
            }
            if(path){
              path.moveTo(previous.x,previous.y);path.lineTo(x,y)
              if(ring.ticks&&i%12===0)path.lineTo(x+dx*.044,y+dy*.044)
            }
          }
          previous={x,y,z}
        }
        ctx.lineCap='round'
        ctx.strokeStyle='rgba(239,239,242,'+ring.opacity*.32/width+')';ctx.stroke(back)
        ctx.strokeStyle='rgba(239,239,242,'+ring.opacity*.68/width+')';ctx.stroke(front)
      }
    }
    ctx.restore()
  }
  // `held` is the planet in the sling, not yet part of the simulation.
  lighting(system,p,dt,held) {
    const s=this.scale
    const items=(held?[...system.bodies,held.body]:system.bodies).map(b=>{
      const [bx,by]=drift(b,dt),[x,y]=this.project(bx,by)
      const depth=((bx-p.x)*this.si+(by-p.y)*this.co)*this.sp
      const born=b.born===undefined?1:Math.min(1,.08+(system.time-b.born)/.065)
      const scale=this.pixelScale((bx*this.si+by*this.co)*this.sp)
      // The focus stays with a planet as it is aimed, and lets it go soon after.
      const gone=b===held?.body?0:b.launched===undefined?1:Math.max(0,Math.min(1,(system.time-b.launched)/.9)),follow=gone*gone*(3-2*gone)
      const r=scale*b.r*born,phase=system.time*(b.kind<0?.34:.58)+Math.max(0,b.id)*.79
      return {body:b,appearance:b.appearance,x,y,r,scale,frame:sphereFrame(this.yaw,this.pitch,phase,b.kind),depth,
        blur:.18+(defocus(depth,scale)-.18)*follow}
    }).filter(it=>it.depth+this.focusDepth<this.eye-NEAR_CLIP)
    for(const it of items){
      const {material,axis}=it.appearance,f=it.frame
      const phase=material[0]===0?0:material[1]
      const gleam=.5+.5*Math.cos(system.time*(3.3+material[2])+phase)
      it.glint=gleam**5
      it.limbX=f[0]*axis[0]+f[1]*axis[1]+f[2]*axis[2]
      it.limbY=f[3]*axis[0]+f[4]*axis[1]+f[5]*axis[2]
    }
    items.sort((a,b)=>a.depth-b.depth)
    transitLenses(items,this)
    this.gas.update(system,p)
    const [ox,oy]=this.project(p.x,p.y)
    const alignment=Math.cos(this.yaw-OPEN_YAW)*Math.cos(this.pitch-OPEN_PITCH)
    const t=Math.max(0,Math.min(1,(alignment-.84)/.12))
    const openingShade=.48*t*t*(3-2*t)
    this.light(items,this.w,this.h,this.dpr,this.gas,{ox,oy,openingShade,planeStrength:eclipticStrength(this.fo),eye:this.eye,focusDepth:this.focusDepth,axisX:this.ox,axisY:this.oy,trails:this.trajectories(system,p,dt),scale:s,co:this.co,si:this.si,fo:this.fo,sp:this.sp,cr:this.cr,sr:this.sr})
    return items
  }
  reticle(ctx,cursor,radius,gesture) {
    const mark=this.cursorMark
    if(!cursor){
      if(mark.getAttribute('visibility')!=='hidden')mark.setAttribute('visibility','hidden')
      return
    }
    mark.setAttribute('visibility','visible')
    const anchor=gesture?.start??cursor,[wx,wy]=this.world(anchor.x,anchor.y)
    const [x,y]=this.project(wx,wy)
    const r=radius*this.pixelScale((wx*this.si+wy*this.co)*this.sp)
    const cursorKey=[anchor.x,anchor.y,radius,this.pitch,this.yaw,this.scale,this.w,this.h].join('/')
    if(cursorKey!==this.cursorKey){
      this.cursorKey=cursorKey
      const point=(dx,dy)=>{
        const [px,py]=this.project(wx+dx,wy+dy)
        return px.toFixed(2)+' '+py.toFixed(2)
      }
      let rim='',top=Infinity,foot=-Infinity
      for(let i=0;i<64;i++){
        const angle=TAU*i/64
        const spot=point(Math.cos(angle)*radius,Math.sin(angle)*radius),py=Number(spot.split(' ')[1])
        rim+=(i?'L':'M')+spot;top=Math.min(top,py);foot=Math.max(foot,py)
      }
      this.rimTop=top;this.rimFoot=foot
      const tick=radius*.23
      mark.children[0].setAttribute('d',rim+'Z')
      mark.children[1].setAttribute('d','M'+point(-tick,0)+'L'+point(tick,0)+'M'+point(0,-tick)+'L'+point(0,tick))
    }
    if(gesture){
      // Round a fingertip, which hides the body itself, a rim shows how large it is.
      if(gesture.gauge!==undefined){
        ctx.beginPath();ctx.arc(x,y,46,0,TAU);stroke(ctx,'#ffffff30',1)
        ctx.beginPath();ctx.arc(x,y,46,-TAU/4,TAU*(gesture.gauge-.25));stroke(ctx,'#fffffff0',2)
      }
    }
  }
  // The forecast on screen, broken wherever it passes behind the eye.
  flight(points){
    const runs=[]
    let run=null
    for(const [x,y,step] of points){
      if((x*this.si+y*this.co)*this.sp>=this.eye-NEAR_CLIP){run=null;continue}
      if(!run)runs.push(run=[])
      const [px,py,near]=this.sight(x,y)
      run.push([px,py,near,step])
    }
    return runs
  }
  // A point on the orbital plane: where it is on screen, how large things look there
  // beside the focal plane, and how close to the eye it is.
  sight(x,y){
    const depth=(x*this.si+y*this.co)*this.sp
    return [...this.project(x,y),this.pixelScale(depth)/this.scale,depth]
  }
  // A drag on screen, as a pull across the orbital plane.
  pull(from,to){
    const [x,y]=this.world(from.x,from.y)
    // The plane runs out at the horizon, so a drag that crosses it stops just short.
    const side=Math.sign(this.fo)||1,above=p=>side*(this.fo+((p.y-this.oy)*this.cr-(p.x-this.ox)*this.sr)/this.scale*this.sp/this.eye)
    const a=above(from),b=above(to),t=a>0&&b<a*.25?a*.75/(a-b):1
    const [ex,ey]=this.world(from.x+(to.x-from.x)*t,from.y+(to.y-from.y)*t)
    const dx=x-ex,dy=y-ey,far=Math.hypot(dx,dy)||1e-6,length=Math.min(STRETCH,far),ux=dx/far,uy=dy/far
    return {x,y,ux,uy,length,force:length/STRETCH,tx:x-ux*length,ty:y-uy*length}
  }
  render(system,cursor,mass,radius,gesture,dt=0,{held,preview,slings=[],now}={}) {
    this.scale=this.baseScale*this.zoom
    this.co=Math.cos(this.yaw);this.si=Math.sin(this.yaw);this.fo=Math.cos(this.pitch);this.sp=Math.sin(this.pitch)
    this.cr=Math.cos(-.26*this.sp);this.sr=Math.sin(-.26*this.sp)
    const p=system.primary
    this.eye=eyeDistance(this.fo);this.focusDepth=(p.x*this.si+p.y*this.co)*this.sp
    const notes=this.notes,d=this.dpr
    const items=this.lighting(system,p,dt,held)
    notes.setTransform(d,0,0,d,0,0);notes.clearRect(0,0,this.w,this.h)
    this.rulings(notes,items);drawImpacts(notes,this,system,dt)
    // The path ahead looks the same whether a planet is being pulled or held to size.
    const ahead=preview?.length>1
    this.glow(held||ahead||slings.length,this.w,this.h,notes,ctx=>{
      if(ahead){
        const runs=this.flight(preview)
        notes.beginPath()
        for(const run of runs)run.forEach(([x,y],i)=>i?notes.lineTo(x,y):notes.moveTo(x,y))
        stroke(notes,'rgba(255,255,255,.24)',.8);drawFlight(ctx,runs,now/420%1)
      }
      if(held)drawSling(ctx,notes,this,held.pull,held.body,held.body.r)
      for(const {pull,body,r,since} of slings){
        if(since)drawTwang(ctx,this,{pull,r,since},now)
        else{const [x,y]=drift(body,dt);drawSling(ctx,notes,this,pull,{x,y},r)}
      }
    })
    this.reticle(notes,cursor,radius,gesture)
  }
}
