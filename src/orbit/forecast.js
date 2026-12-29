// Advance an isolated copy with the same launch, gravity and contact code as the scene.
import {System,FIXED_STEP} from './physics.js'

let generation=0
self.onmessage=({data})=>{
  const token=++generation
  if(!data)return
  const {id,bodies,time,next,args}=data
  const sim=Object.assign(new System(),{bodies,time,next,stepCount:0,oldTrails:[],waves:[],impacts:[]})
  if(!sim.add(...args)){self.postMessage({id,points:[],done:true});return}
  const probe=sim.bodies.at(-1),mass=probe.mass
  // The path begins where the planet leaves the sling.
  while(probe.carried>0)sim.step(FIXED_STEP)
  const points=[[probe.x,probe.y,0]]
  let steps=0,lastPost=0,lastSample=0,vx=probe.vx,vy=probe.vy
  function batch(){
    if(token!==generation)return
    const start=performance.now()
    let done=false
    do{
      sim.step(FIXED_STEP);steps++
      done=steps>=2880||probe.mass!==mass||!sim.bodies.includes(probe)
      // Keep tight moon orbits and close slingshots round, even when the
      // direction changes significantly within one ordinary sample interval.
      const dot=vx*probe.vx+vy*probe.vy,cross=vx*probe.vy-vy*probe.vx
      if(steps-lastSample>=12||Math.abs(cross)>.11*dot||done){
        points.push([probe.x,probe.y,steps])
        vx=probe.vx;vy=probe.vy;lastSample=steps
      }
    }while(!done&&performance.now()-start<7)
    if(done||performance.now()-lastPost>45){
      self.postMessage({id,points,done});lastPost=performance.now()
    }
    if(!done)setTimeout(batch,0)
  }
  batch()
}
