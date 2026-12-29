// Two fingers sliding on a trackpad reach the page as scroll events, with no word
// of when they lift. A swipe ends when the scrolling stops, when it starts to
// coast, or when the caller sees the pointer move.
const QUIET=600

// A wheel turns in clicks. Browsers report those in lines, or in steps of 120 that
// aren't the plain three-to-one a trackpad gives.
export function notched(e){
  if(e.deltaMode!==0)return true
  const steps=e.wheelDeltaY
  return !e.deltaX&&!!steps&&steps%120===0&&Math.abs(steps+3*e.deltaY)>1
}

export class Swipe {
  constructor(done){this.done=done;this.active=false;this.last=-Infinity;this.size=0}
  // What is left of the last swipe's coasting doesn't begin another.
  begins(e){
    const size=Math.hypot(e.deltaX,e.deltaY),rest=e.timeStamp-this.last
    // Even after a stutter, coasting goes on fading. Only fingers speed up again.
    const fresh=rest>400||size>this.size*1.6+(rest>140?1:6)
    this.last=e.timeStamp;this.size=size
    if(rest>400)this.dropped=false
    return fresh&&size>0&&!this.dropped
  }
  start(at){this.active=true;this.at={...at};this.peak=this.size=0;this.falling=0}
  move(e,w,h){
    if(!this.active)return null
    // Follow the fingers, whichever way the page would have scrolled.
    const way=e.webkitDirectionInvertedFromDevice===false?1:-1
    const size=Math.hypot(e.deltaX,e.deltaY)
    // Coasting fades smoothly from a brisk start. Fingers slow down less evenly.
    if(size>this.size||size<this.size*.8){this.falling=0;this.peak=size}
    else this.falling++
    this.size=size;this.last=e.timeStamp
    this.at={x:Math.max(0,Math.min(w,this.at.x+way*e.deltaX)),y:Math.max(0,Math.min(h,this.at.y+way*e.deltaY))}
    if(this.peak>=12&&this.falling>=14&&size<this.peak*.85&&size>this.peak*.3){this.finish();return null}
    clearTimeout(this.timer);this.timer=setTimeout(()=>this.finish(),QUIET)
    return this.at
  }
  finish(){
    if(!this.active)return
    this.stop();this.done(this.at)
  }
  // Called off with the fingers still down: nothing more until they have rested.
  cancel(){this.dropped=true;this.stop()}
  stop(){this.active=false;clearTimeout(this.timer)}
}
