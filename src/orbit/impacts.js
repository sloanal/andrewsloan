// Ballistic ejecta occupy the same world coordinates as the contact. A fixed
// spray per impact keeps the grain still when paused or viewed from a new angle.
import {defocus,NEAR_CLIP} from './optics.js'

const sprays=new WeakMap()
const colors=['204,238,214','118,228,172','153,180,249','244,155,112']
const motes=[]

function mote(index){
  if(motes[index])return motes[index]
  const tile=document.createElement('canvas')
  tile.width=tile.height=48
  const ctx=tile.getContext('2d'),g=ctx.createRadialGradient(24,24,0,24,24,24)
  for(const [stop,alpha] of [[0,.94],[.18,.77],[.46,.30],[.76,.055],[1,0]]){
    g.addColorStop(stop,'rgba('+colors[index]+','+alpha+')')
  }
  ctx.fillStyle=g;ctx.fillRect(0,0,48,48)
  // Grain lives inside the veil even after the larger specks lose focus.
  const pixels=ctx.getImageData(0,0,48,48)
  let grain=9271
  for(let i=3;i<pixels.data.length;i+=4){
    grain=(Math.imul(grain,1664525)+1013904223)>>>0
    pixels.data[i]*=.46+.67*grain/4294967296
  }
  ctx.putImageData(pixels,0,0)
  motes[index]=tile
  return tile
}

function makeSpray(hit){
  let seed=hit.seed
  function random(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
  const palette=1+Math.floor(random()*3), fan=.42+.86*random()
  const spread=Math.max(.034,hit.radius)*(.95+.58*hit.energy)
  const jets=Array.from({length:2+Math.floor(random()*3)},()=>({
    angle:hit.angle+hit.obliquity*.95+(random()-.5)*2.8,
    lift:(random()-.5)*2.3, speed:.65+random()
  }))
  const grains=[]
  const count=Math.round(85+28*hit.energy+(hit.fragment?30:0))
  for(let i=0;i<count;i++){
    const jet=jets[i%jets.length], mist=i%4===0
    const theta=jet.angle+(random()+random()-1)*fan
    const speed=spread*(.45+random()**1.5*4)*jet.speed
    const phi=random()*Math.PI*2,r=Math.sqrt(random())*hit.radius
    grains.push({
      x:r*Math.cos(phi), y:r*Math.sin(phi), z:(random()-.5)*hit.radius,
      dx:Math.cos(theta)*speed,dy:Math.sin(theta)*speed,dz:(jet.lift+(random()-.5)*fan)*speed,
      size:spread*(mist?.36+random()*.65:.018+random()*.085),
      color:random()<.36?0:palette, mist, life:.47+.53*random(),opacity:mist?.27:.57+.43*random()
    })
  }
  sprays.set(hit,grains)
  return grains
}

export function drawImpacts(ctx,plate,system,dt){
  if(!system.impacts.length)return
  ctx.save();ctx.globalCompositeOperation='lighter'
  for(const hit of system.impacts){
    const age=system.time+dt-hit.time,t=age/hit.life
    if(t>=1)continue
    const originX=hit.x+hit.vx*age,originY=hit.y+hit.vy*age
    const travel=1-Math.exp(-3.4*t)
    for(const grain of sprays.get(hit)??makeSpray(hit)){
      const fade=1-t/grain.life
      if(fade<=0)continue
      const x=originX+grain.x+grain.dx*travel,y=originY+grain.y+grain.dy*travel
      const z=grain.z+grain.dz*travel
      const depth=(x*plate.si+y*plate.co)*plate.sp+z*plate.fo
      if(depth>plate.eye-NEAR_CLIP)continue
      const [px,py]=plate.project(x,y,z),scale=plate.pixelScale(depth)
      const radius=Math.max(.85,grain.size*scale*(grain.mist?1+2*travel:1))
      const blur=.44*defocus(depth-plate.focusDepth,scale)
      const size=Math.hypot(radius,blur)
      ctx.globalAlpha=fade**1.35*grain.opacity*radius*radius/(size*size)
      ctx.drawImage(mote(grain.color),px-size,py-size,size*2,size*2)
    }
  }
  ctx.restore()
}
