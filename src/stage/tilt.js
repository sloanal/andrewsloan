// Which way a phone has been tipped since it settled in the hand, for any background
// that wants it. `at` is how far, from -1 to 1: right is positive, and so is tipping the
// top up, so that things would slide toward the bottom of the screen.
const RANGE=16,SETTLE=14,TURN=180/Math.PI
const hold=(v,a,b)=>Math.max(a,Math.min(b,v)),around=v=>((v+540)%360+360)%360-180
const wanted=matchMedia('(pointer: coarse)').matches&&!matchMedia('(prefers-reduced-motion: reduce)').matches
const Sensor=wanted?window.DeviceOrientationEvent:undefined
// An iPhone hears nothing until its owner agrees, and may only ask them in answer to a touch.
// One answer does for every background.
let answered=!Sensor?.requestPermission,asking=false

export class Tilt{
  constructor(field,changed=()=>{}){
    this.at=[0,0];this.live=this.on=false;this.changed=changed;this.hear=e=>this.read(e)
    for(const type of ['touchend','click'])field.addEventListener(type,()=>void this.ask())
  }
  start(){this.on=true;this.live=false;this.at=[0,0];this.rest=null;this.listen()}
  stop(){this.on=this.live=false;this.at=[0,0];removeEventListener('deviceorientation',this.hear)}
  listen(){if(Sensor&&this.on)addEventListener('deviceorientation',this.hear)}
  async ask(){
    if(!this.on||this.live||answered||asking)return
    asking=true
    // It throws if that touch did not count as one. The next may.
    try{await Sensor.requestPermission();answered=true}catch{}
    asking=false
    // Begin again, for a browser that ignores anyone who was listening too early.
    removeEventListener('deviceorientation',this.hear);this.listen()
  }
  read(e){
    if(e.beta==null||e.gamma==null)return
    // Where down is, seen from the screen whichever way round it is being held.
    const b=e.beta/TURN,g=e.gamma/TURN,turn=screen.orientation?.angle??window.orientation??0,c=Math.cos(turn/TURN),s=Math.sin(turn/TURN)
    const x=Math.cos(b)*Math.sin(g),y=-Math.sin(b),z=Math.cos(b)*Math.cos(g),across=x*c-y*s,up=x*s+y*c
    const now=[Math.asin(hold(across,-1,1))*TURN,Math.atan2(-up,z)*TURN],time=performance.now()
    if(!this.rest||this.turn!==turn){this.rest=now;this.turn=turn;this.time=time}
    // Level is however it is usually being held. That follows slowly, and at once when it is tipped past
    // the end, so coming back is always felt straight away.
    const ease=1-Math.exp(-Math.min(200,time-this.time)/1000/SETTLE);this.time=time;this.live=true
    const at=now.map((v,i)=>{
      // Stood on its edge there is no telling which way the top is tipped.
      if(i&&Math.hypot(up,z)<.25)return this.at[1]
      const off=hold(around(v-this.rest[i])*(1-ease),-RANGE*1.2,RANGE*1.2);this.rest[i]=v-off;return hold(off/RANGE,-1,1)
    })
    // A hand is never quite still.
    if(Math.hypot(at[0]-this.at[0],at[1]-this.at[1])>.015){this.at=at;this.changed()}
  }
}
