// Constant angular speed through the fade, followed by a smooth stop.
// Integrating the speed curve keeps both velocity and acceleration continuous.
export function approachTravel(t){
  const cruise=.4
  const u=Math.max(0,(t-cruise)/(1-cruise))
  return (Math.min(t,cruise)+(1-cruise)*(u-u**3+.5*u**4))/((1+cruise)*.5)
}

// One thing to try at a time, by mouse or by touch. Each says which button or how
// many fingers, since nearly all of them could be called a drag or a hold.
const TIPS={
  turn:['click and drag to rotate','drag with one finger to rotate'],
  create:['click to add a planet','tap to add a planet'],
  size:['click and hold to set a planet’s size','touch and hold to set a planet’s size'],
  pull:['right-click and drag, or slide two fingers, to slingshot','pull back with two fingers to slingshot']
}
// A tip waits this long after the last, and must be up for this long to have been read.
const PAUSE=450,READ=350
export function gestureHints(){
  const tip=document.querySelector('#orbit-tip'),intro=document.querySelector('.intro')
  const touch=matchMedia('(pointer: coarse)').matches,queue=Object.keys(TIPS),deferred=new Set()
  let shown=false,from=0,raised=0,seen=0,others=0
  function lower(){
    if(!raised)return
    seen+=performance.now()-raised;raised=0;tip.classList.remove('up')
  }
  function next(){lower();seen=others=0;from=performance.now()+PAUSE}
  function show(){shown=true}
  function hide(){shown=false;lower()}
  // A mouse carries the tip under the outline of the next planet, or over it at the
  // foot of the page. A finger has nothing to carry it, so it waits in the open space
  // below the star, clear of the words.
  function place(cursor,busy,plate){
    const now=performance.now()
    if(!shown||!queue.length||busy||now<from||!touch&&!cursor){lower();return}
    if(!raised){raised=now;tip.textContent=TIPS[queue[0]][+touch];tip.classList.add('up')}
    const half=tip.offsetWidth/2+12,x=Math.max(half,Math.min(plate.w-half,touch?plate.ox:cursor.x))
    let y
    if(touch){
      const words=intro.getBoundingClientRect()
      // Allow for the longest tip, so that they all wait in the same place.
      y=plate.ox-150<words.right?words.top-38:plate.h*.84
    }else y=plate.rimFoot+34<plate.h?plate.rimFoot+12:plate.rimTop-26
    tip.style.transform=`translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translateX(-50%)`
  }
  // Something was done on purpose. Only the tip on show is ticked off by it, so trying
  // things in another order still leaves every tip to come. Turning is the exception,
  // as it opens up the rest.
  function did(action){
    const read=seen+(raised?performance.now()-raised:0)>=READ
    if(action===queue[0]&&(read||action==='turn')){queue.shift();next()}
    else if(action==='turn'&&queue.includes('turn'))queue.splice(queue.indexOf('turn'),1)
    else if(shown&&queue.length&&action!==queue[0]&&++others>=3){
      // Busy with other things: let it wait its turn again, once.
      const tired=queue.shift()
      if(!deferred.has(tired)){deferred.add(tired);queue.push(tired)}
      next()
    }
  }
  // A small shake, for something that can't be done yet.
  function nudge(){
    tip.classList.remove('nudge');void tip.offsetWidth;tip.classList.add('nudge')
  }
  return {show,hide,place,did,nudge,opening:()=>queue[0]==='turn'&&!deferred.has('turn')}
}
