import {approachTravel,gestureHints} from './arrival.js'
import {System,radius,FIXED_STEP} from './physics.js'
import {Swipe,notched} from './swipe.js'
import {speed,TWANG} from './sling.js'
import {lit} from './appearance.js'
import {lightLayer} from './light.js'
import {Plate} from './plate.js'
import {APPROACH_PITCH,OPEN_PITCH,OPEN_YAW,sphereFrame} from './optics.js'

const $=id=>document.getElementById(id)
const field=$('field'),compass=$('compass'),help=$('orbit-help'),controls=$('orbit-controls'),guide=$('orbit-guide')
let bodyCount=5,massSetting=75
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
// A press this still for this long starts to swell. It reaches full size in SWELL ms.
const HOLD=320,SWELL=2300,SETTLE=160
// Let go sooner than this after it starts to swell and it was only a slow tap.
const SLOW=260
const LIGHTEST=.002,SPAN=10000
const apart=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
const system=new System()
system.reset(bodyCount)
async function start(){
  const lighting=await lightLayer($('light'))
  const hints=gestureHints()
  const plate=new Plate(field,lighting.render,lighting.glow)
  compass.hidden=help.hidden=false
  let paused=false,mass,cursor=null,gesture=null,dirty=true
  let last=0,animation=0,ready=false
  let desiredPitch=OPEN_PITCH,desiredYaw=OPEN_YAW,accumulator=0
  const pointers=new Map()
  const swipe=new Swipe(launchSwipe)
  let dialDrag=null,slings=[]
  const arrivalDuration=3600
  let arriving=false,arrivalTime=0,awake=false,landed=null
  plate.pitch=reduced?OPEN_PITCH:APPROACH_PITCH
  function invalidate(){
    dirty=true
    if(awake&&ready&&!animation&&!document.hidden)animation=requestAnimationFrame(tick)
  }
  function takeCamera(){
    if(arriving){arriving=false;desiredPitch=plate.pitch}
  }
  function weight(value){
    massSetting=Math.max(0,Math.min(100,value))
    mass=LIGHTEST*SPAN**(massSetting/100);invalidate()
  }
  function pause(value){
    if(value)takeCamera()
    paused=value
    $('feedback').textContent=value?'Simulation paused':'Simulation running'
    invalidate()
  }
  // The radius grows evenly with time, then eases back down if held for longer.
  function swell(now){
    const held=now-gesture.since-HOLD
    if(gesture.mode==='press'&&held>=0){gesture.mode='grow';gesture.from=massSetting}
    if(gesture.mode!=='grow')return
    const most=Math.cbrt(SPAN),opening=Math.max(0,1-held/SETTLE)
    const turn=Math.max(0,held-SETTLE)/SWELL%2,part=turn>1?2-turn:turn
    const size=1+part*(most-1),before=SPAN**(gesture.from/300)
    gesture.gauge=gesture.touch?part:undefined
    weight(100*Math.log(size+(before-size)*opening*opening)/Math.log(most))
  }
  function clearGesture(){
    if(gesture?.from!==undefined)weight(gesture.from)
    swipe.stop()
    for(const id of pointers.keys())if(field.hasPointerCapture(id))field.releasePointerCapture(id)
    pointers.clear();gesture=null;cursor=null;invalidate();dropPreview()
    field.classList.remove('rotating')
  }
  // Escape lets go of a pull or a hold, leaving the size, the camera and the pointer
  // as they were. With neither under way it returns to the ecliptic.
  function escape(){
    if(!guide.hidden){explain(false);return}
    if(!gesture||gesture.mode==='turn'){clearGesture();flatten();return}
    const at=gesture.swipe?gesture.start:gesture.touch||pointers.size>1?null:cursor
    if(gesture.swipe)swipe.cancel()
    clearGesture();cursor=at
  }
  // Back to the opening view, the short way round. The planets carry on.
  function recenter(){
    takeCamera();desiredPitch=OPEN_PITCH
    desiredYaw=OPEN_YAW+Math.PI*2*Math.round((plate.yaw-OPEN_YAW)/(Math.PI*2));invalidate()
  }
  function flatten(){takeCamera();desiredPitch=0;desiredYaw=0;invalidate()}
  function reset(){
    takeCamera();clearGesture();desiredPitch=OPEN_PITCH;desiredYaw=OPEN_YAW;system.reset(bodyCount);slings=[]
    framePreset()
    accumulator=0;pause(false);$('feedback').textContent='System restored'
  }
  weight(massSetting)

  let forecastWorker,forecastId=0,lastAim='',lastRequest=-Infinity,lastForecastTime=-Infinity,forecastBusy=false
  function dropPreview(){
    if(!lastAim)return
    forecastId++;lastAim='';lastRequest=-Infinity;forecastBusy=false
    forecastWorker?.postMessage(null)
  }
  const aiming=()=>gesture&&cursor&&(gesture.mode==='grow'||gesture.mode==='pull'&&apart(gesture.start,cursor)>5)
  function updatePreview(now){
    if(!aiming()){dropPreview();if(gesture)gesture.preview=null;return}
    const aim=[gesture.start.x,gesture.start.y,cursor.x,cursor.y,Math.round(massSetting/4),plate.pitch.toFixed(4),plate.yaw.toFixed(4)].join('/')
    if(now-lastRequest<60||(aim===lastAim&&(forecastBusy||system.time-lastForecastTime<.04)))return
    if(!forecastWorker){
      forecastWorker=new Worker(new URL('./forecast.js',import.meta.url),{type:'module'})
      forecastWorker.onmessage=({data})=>{
        if(data.id!==forecastId||!aiming())return
        gesture.preview=data.points;forecastBusy=!data.done;invalidate()
      }
    }
    lastAim=aim;lastRequest=now;lastForecastTime=system.time;forecastBusy=true
    forecastWorker.postMessage({id:++forecastId,...system.forecastState(),args:launchArgs(gesture.start,cursor)})
  }

  function local(e){const rect=field.getBoundingClientRect();return {x:e.clientX-rect.left,y:e.clientY-rect.top}}
  function centerPair(){
    const [a,b]=pointers.values()
    return {x:(a.x+b.x)/2,y:(a.y+b.y)/2}
  }
  function turn(dx,dy){
    takeCamera()
    desiredYaw+=dx*.006;desiredPitch=Math.max(-Math.PI,Math.min(Math.PI,desiredPitch+dy*.007));invalidate()
  }
  function launchArgs(start,end,look){
    if(apart(start,end)<=5)return [...plate.world(start.x,start.y),mass,undefined]
    const {x,y,tx,ty,ux,uy,length}=plate.pull(start,end),v=speed(length),{vx,vy}=system.primary
    const velocity=[ux*v+vx,uy*v+vy]
    if(reduced)return [x,y,mass,velocity,look]
    // The star's own drift is slight, so the planet passes between the posts.
    return [tx,ty,mass,velocity,look,length/v]
  }
  function add(start,end){
    system.add(...launchArgs(start,end))
    $('feedback').textContent=system.event;system.event='';invalidate()
  }
  const freshLook=()=>lit(sphereFrame(plate.yaw,plate.pitch,system.time*.58+system.next*.79,system.next%3))
  // The planet in the sling, as the plate draws it.
  function sling(pull,{x,y},mass,look){
    return {pull,body:{id:system.next,kind:system.next%3,x,y,vx:0,vy:0,ax:0,ay:0,mass,r:radius(mass),appearance:look}}
  }
  // A pull that comes back to where it began is a change of mind.
  function launch(){
    const {start}=gesture
    if(apart(start,cursor)>5){
      if(system.add(...launchArgs(start,cursor,gesture.look??freshLook()))){
        const body=system.bodies.at(-1)
        hints.did('pull')
        if(!reduced)slings.push({pull:plate.pull(start,cursor),body,r:body.r})
      }
      $('feedback').textContent=system.event;system.event='';invalidate()
    }
    dropPreview();gesture=null
  }
  function launchSwipe(end){
    if(!gesture?.swipe)return
    const {start}=gesture
    cursor=end;launch();cursor=start;invalidate()
  }
  // One finger or the left button never launches: still, it places a planet, held it
  // sizes one, and moving it turns the camera. Only two fingers or another button pull
  // back to launch, and not until the camera has been turned once, so that whatever
  // someone drags first doesn't fling a planet.
  function press(e){
    if(e.button<0||e.button>2||pointers.size>1)return
    swipe.finish()
    const pos=local(e),second=pointers.size===1,pull=second||e.button!==0||e.ctrlKey
    // A finger that joins once the camera is turning is only resting there.
    if(second&&gesture?.mode==='turn'&&performance.now()-gesture.since>250)return
    takeCamera();e.preventDefault();field.focus({preventScroll:true})
    if(pull&&hints.opening()){
      if(second)clearGesture()
      hints.nudge();return
    }
    pointers.set(e.pointerId,pos);field.setPointerCapture(e.pointerId)
    if(second){
      dropPreview();cursor=centerPair();gesture={mode:'pull',start:cursor}
    }else{
      // Beside the words a click does nothing, but a drag still turns the camera.
      const mode=pull?'pull':e.currentTarget===field?'press':'turn'
      cursor=pos;gesture={mode,start:pos,last:pos,since:performance.now(),travel:0,touch:e.pointerType==='touch'}
    }
    field.classList.toggle('rotating',gesture.mode==='turn');invalidate()
  }
  const margins=document.querySelectorAll('#orbit-scene :is(.profile-cursor-area,.next-cursor-area)')
  for(const target of [field,...margins]){
    target.addEventListener('contextmenu',e=>e.preventDefault())
    target.addEventListener('pointerdown',press)
  }
  field.addEventListener('pointermove',e=>{
    const pos=local(e)
    if(pointers.has(e.pointerId))pointers.set(e.pointerId,pos)
    if(gesture?.swipe){
      // The pointer only moves again once the fingers have lifted.
      if(apart(pos,gesture.start)>3){swipe.finish();cursor=pos}
      return
    }
    if(!gesture){if(e.pointerType!=='touch')cursor=pos;invalidate();return}
    if(!pointers.has(e.pointerId))return
    // A finger held still wanders more than one that has just come down.
    const still=(gesture.touch?9:5)*(gesture.mode==='grow'?2:1)
    if((gesture.mode==='press'||gesture.mode==='grow')&&apart(pos,gesture.start)>still){
      if(gesture.mode==='grow')weight(gesture.from)
      Object.assign(gesture,{mode:'turn',last:pos,from:undefined,gauge:undefined,travel:still})
      field.classList.add('rotating')
    }
    if(gesture.mode==='turn'){
      turn(pos.x-gesture.last.x,pos.y-gesture.last.y)
      gesture.travel+=apart(pos,gesture.last);gesture.last=pos
    }
    else if(gesture.mode==='pull')cursor=pointers.size>1?centerPair():pos
    invalidate()
  })
  field.addEventListener('pointerup',e=>{
    if(!pointers.delete(e.pointerId))return
    const pos=local(e)
    if(gesture){
      const {mode,start,since,from,travel}=gesture
      if(mode==='pull')launch()
      else if(mode==='turn'){if(travel>30)hints.did('turn')}
      else{
        const sized=mode==='grow'&&performance.now()-since>HOLD+SLOW
        if(mode==='grow'&&!sized)weight(from)
        add(start,start);hints.did(sized?'size':'create')
      }
    }
    dropPreview();gesture=null
    field.classList.remove('rotating')
    cursor=e.pointerType==='touch'?null:pos;invalidate()
  })
  field.addEventListener('lostpointercapture',e=>{if(pointers.has(e.pointerId))clearGesture()})
  field.addEventListener('pointercancel',clearGesture)
  field.addEventListener('pointerleave',()=>{if(!gesture){cursor=null;invalidate()}})
  // A mouse wheel or a trackpad pinch changes the size. Two fingers sliding on a
  // trackpad arrive as scrolling too, and pull back from the pointer to launch.
  function wheel(e){
    e.preventDefault()
    const notch=notched(e)
    if(e.ctrlKey||notch){
      const change=e.ctrlKey&&!notch?Math.max(-6,Math.min(6,e.deltaY*.7)):Math.sign(e.deltaY)*3
      if(change&&gesture?.mode!=='grow')weight(massSetting-change)
      return
    }
    if(e.currentTarget===compass||pointers.size)return
    if(!gesture){
      if(!swipe.begins(e))return
      if(hints.opening()){hints.nudge();return}
      takeCamera();cursor=local(e);gesture={mode:'pull',start:cursor,swipe:true}
      swipe.start(cursor)
    }
    const end=swipe.move(e,plate.w,plate.h)
    if(end&&gesture)cursor=end
    invalidate()
  }
  for(const target of [field,compass,...margins])target.addEventListener('wheel',wheel,{passive:false})

  const arrows={ArrowRight:[1,0],ArrowLeft:[-1,0],ArrowDown:[0,1],ArrowUp:[0,-1]}
  document.addEventListener('keydown',e=>{
    if(!awake||e.defaultPrevented||e.key===' '&&e.target.closest?.('button')||e.metaKey||e.ctrlKey||e.altKey||e.repeat&&e.key===' ')return
    if(e.key==='Escape'){if(!e.repeat)escape();return}
    if(e.key.toLowerCase()==='r'){reset();return}
    if(['2','3','4','5'].includes(e.key)){bodyCount=Number(e.key);reset();return}
    if(['+','=','-'].includes(e.key)){weight(massSetting+(e.key==='-'?-3:3));return}
    if(e.key===' '){e.preventDefault();pause(!paused);return}
    if(e.target!==field||e.key!=='Enter'&&!arrows[e.key])return
    e.preventDefault()
    if(!cursor)cursor={x:plate.ox-plate.scale*.68,y:plate.oy+plate.scale*.32}
    if(e.key==='Enter'){add(cursor,cursor);hints.did('create')}
    else{const [x,y]=arrows[e.key];if(e.shiftKey){turn(x*14,y*14);hints.did('turn')}
      else cursor={x:Math.max(4,Math.min(plate.w-4,cursor.x+x*12)),y:Math.max(4,Math.min(plate.h-4,cursor.y+y*12))}}
    invalidate()
  })
  field.addEventListener('blur',()=>{if(!gesture)cursor=null;invalidate()})
  // Every control in one place. It opens over the button, or over the words where the
  // two would meet, and the next press anywhere else only closes it.
  function explain(open){
    if(guide.hidden!==open)return
    guide.hidden=!open;controls.setAttribute('aria-expanded',open)
    guide.style.bottom=''
    if(open){
      const words=document.querySelector('.profile-archive').getBoundingClientRect(),box=guide.getBoundingClientRect()
      if(box.left<words.right+12&&box.bottom>words.top-12)guide.style.bottom=plate.h-words.top+16+'px'
    }
    invalidate()
  }
  controls.addEventListener('click',()=>explain(guide.hidden))
  document.addEventListener('pointerdown',e=>{
    if(guide.hidden||guide.contains(e.target)||controls.contains(e.target))return
    explain(false)
    if(e.target===field||[...margins].includes(e.target)){e.preventDefault();e.stopPropagation()}
  },true)
  // A press that dragged or paused isn't also a click.
  let holdTimer,spent=false
  compass.addEventListener('click',()=>{if(!spent)recenter();spent=false})
  compass.onpointerdown=e=>{
    if(e.button!==0)return
    takeCamera();compass.setPointerCapture(e.pointerId);dialDrag={x:e.clientX,y:e.clientY,distance:0};spent=false
    holdTimer=setTimeout(()=>{if(dialDrag){spent=true;pause(!paused)}},500)
  }
  compass.onpointermove=e=>{
    if(!dialDrag)return
    const dx=e.clientX-dialDrag.x,dy=e.clientY-dialDrag.y
    dialDrag.distance+=Math.hypot(dx,dy);dialDrag.x=e.clientX;dialDrag.y=e.clientY;if(dialDrag.distance>=4){spent=true;clearTimeout(holdTimer)}
    turn(dx,dy)
  }
  compass.onpointerup=()=>{if(dialDrag?.distance>30)hints.did('turn');clearTimeout(holdTimer);dialDrag=null}
  compass.onpointercancel=()=>{clearTimeout(holdTimer);dialDrag=null}
  compass.onkeydown=e=>{
    spent=false
    if(arrows[e.key])hints.did('turn')
    if(e.key===' '){e.preventDefault();pause(!paused);return}
    const delta=arrows[e.key]
    if(delta){e.preventDefault();turn(delta[0]*14,delta[1]*14)}
    if(e.key==='Escape'&&!gesture&&!e.repeat&&guide.hidden)flatten()
  }
  function compassView(){
    // The square grid is rotated in world space. Project its two basis vectors
    // with the same handedness and camera roll as the orbital scene.
    const gridYaw=plate.yaw+Math.atan2(.392,.92)
    const c=Math.cos(gridYaw),s=Math.sin(gridYaw),f=Math.cos(plate.pitch)
    const roll=-.26*Math.sin(plate.pitch)
    compass.querySelector('svg').style.transform='rotate('+roll+'rad)'
    $('dial').setAttribute('ry',15*Math.abs(f))
    $('axis-x').setAttribute('d',`M0 0L${16*c} ${16*s*f}`)
    $('axis-y').setAttribute('d',`M0 0L${-16*s} ${16*c*f}`)
    $('axis-z').setAttribute('d',`M0 0v${-18*Math.sin(plate.pitch)}`)
  }
  function framePreset(){
    plate.zoom=1
    if(bodyCount>=4)plate.zoom=plate.mobile?.78:.93
    if(bodyCount===5&&plate.mobile)plate.zoom=.67
  }
  new ResizeObserver(()=>{plate.resize();framePreset();invalidate()}).observe(field)
  function tick(now){
    animation=0
    const delta=last?Math.max(0,now-last):0;last=now
    const elapsed=Math.min(delta/1000,.09)
    const pulling=gesture?.mode==='pull'&&aiming()
    if(!paused){
      accumulator+=elapsed*(reduced?.035:.122)
      while(accumulator>=FIXED_STEP){system.step(FIXED_STEP);accumulator-=FIXED_STEP}
      if(system.event){$('feedback').textContent=system.event;system.event=''}
    }
    // The band is left swinging once its planet has gone.
    for(const sling of slings)if(!sling.since&&!(sling.body.carried>0))sling.since=now
    slings=slings.filter(({since})=>!since||now-since<TWANG)
    const onApproach=arriving
    if(onApproach){
      arrivalTime+=delta
      const t=Math.min(1,arrivalTime/arrivalDuration)
      plate.pitch=desiredPitch=APPROACH_PITCH+(OPEN_PITCH-APPROACH_PITCH)*approachTravel(t)
      if(t===1)arriving=false
    }
    if(!arriving&&landed){landed();landed=null}
    const moving=onApproach||Math.abs(plate.pitch-desiredPitch)+Math.abs(plate.yaw-desiredYaw)>.0001
    if(gesture)swell(now)
    updatePreview(now)
    if(paused&&!dirty&&!moving&&!gesture&&!slings.some(s=>s.since)){last=0;return}
    const ease=reduced?1:1-Math.exp(-Math.max(elapsed,.016)*14)
    if(!onApproach)plate.pitch+=(desiredPitch-plate.pitch)*ease
    plate.yaw+=(desiredYaw-plate.yaw)*ease
    if(moving||dirty)compassView()
    let held=null
    if(pulling){
      const pull=plate.pull(gesture.start,cursor)
      held=sling(pull,{x:pull.tx,y:pull.ty},mass,gesture.look??=freshLook())
    }
    const outline=held||gesture?.mode==='turn'||slings.some(s=>!s.since)?null:cursor
    plate.render(system,outline,mass,radius(mass),gesture,accumulator,{held,preview:gesture?.preview,slings,now})
    hints.place(outline,!guide.hidden||gesture&&gesture.mode!=='press',plate)
    dirty=false
    // While paused, input, resize and forecast replies schedule their own frames.
    // A hold changes the size during the frame, which has asked for the next already.
    if(!paused||moving||slings.some(s=>s.since)||gesture&&gesture.mode!=='turn')animation||=requestAnimationFrame(tick)
    else if(!animation)last=0
  }
  // Compile and draw the first frame behind black. Loading time never consumes
  // the visible camera move, even when the GPU has to compile its shaders.
  framePreset()
  plate.render(system,null,mass,radius(mass),null,0)
  await Promise.allSettled([document.fonts.ready,$('title').querySelector('img').decode()])
  document.addEventListener('visibilitychange',()=>{
    cancelAnimationFrame(animation);animation=0;last=0
    if(!document.hidden)invalidate()
  })
  ready=true
  return {
    // The camera swings down onto the system. Resolves once it has settled.
    enter(still=reduced){
      awake=true;last=0;arriving=!still;arrivalTime=0
      plate.pitch=desiredPitch=still?OPEN_PITCH:APPROACH_PITCH
      return new Promise(done=>{landed=done;invalidate()})
    },
    settled(){if(awake)hints.show()},
    leave(){
      clearGesture();takeCamera();hints.hide();explain(false)
      awake=false;cancelAnimationFrame(animation);animation=0
      landed?.();landed=null
    }
  }
}
export async function mount(){
  try{return await start()}
  catch(error){
    compass.hidden=help.hidden=true;$('orbit-scene').classList.add('failed')
    console.warn('Orbital rendering unavailable:',error.message)
    return {enter(){},leave(){}}
  }
}
