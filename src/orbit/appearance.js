import {OPEN_YAW,OPEN_PITCH,sphereFrame} from './optics.js'
// One broad wash per surface, with an opposing ember on the primary.
const pigments=[
  [.085,.30,.99], [.61,.73,.65], [.86,.135,.042], [.09,.31,.79], [.15,.79,.42]
]
// Turn a planet's lit shoulder toward the eye, for the way it is facing now.
function light(material,axis,frame){
  for(let j=0;j<3;j++)axis[j]=-.38*frame[j]-.53*frame[3+j]+.758*frame[6+j]
  material[3]=1.12
}
// The planet in the sling is lit so it can be seen, and never the blue of the haze.
export function lit(frame){
  const look=appearance([1,2,4][Math.floor(Math.random()*3)])
  light(look.material,look.axis,frame)
  return look
}
// Continuous pigment parameters and body-fixed orbital rulings are chosen once at birth.
export function appearance(family){
  const random=Math.random,phase=random()*Math.PI*2
  const material=[family??1+Math.floor(random()*4),phase,.12+random()*.80,.26+random()*.52]
  const rings=[]
  const count=random()<.10?1+Math.floor(random()**1.55*4):0
  const node=random()*Math.PI*2,tilt=.22+random()*1.42
  for(let i=0;i<count;i++){
    const a=node+(random()-.5)*(i?.95:.12),b=tilt+(random()-.5)*(i?1.45:.14)
    const start=random()*Math.PI*2
    const perimeter=i===0&&(family===0||family===1||random()<.28)
    rings.push({
      perimeter,
      radius:perimeter?1.035+random()*.046:1.13+.20*i+random()*.28,
      u:[Math.cos(a),Math.sin(a),0],v:[-Math.sin(a)*Math.cos(b),Math.cos(a)*Math.cos(b),Math.sin(b)],
      start,ticks:i===count-1&&random()>.43,
      opacity:material[0]===0?.25:.35+random()*.27
    })
  }
  const azimuth=material[0]===0?1.34:phase,elevation=material[0]===0?.16:(random()-.5)*.96
  const axis=[Math.cos(azimuth)*Math.cos(elevation),Math.sin(azimuth)*Math.cos(elevation),Math.sin(elevation)]
  if(family>0){
    // Aim the opening planets’ lit shoulders into the first shot in body space.
    // Their own rotation subsequently carries each reflection out of view.
    light(material,axis,sphereFrame(OPEN_YAW,OPEN_PITCH,family*.79,family-1))
  }
  const pigment=family===3?[.67,.77,1.]:pigments[material[0]]
  return {material,rings,axis,pigment}
}
