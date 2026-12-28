import {approachTravel,gestureHints} from './arrival.js'
import {System,radius,FIXED_STEP} from './physics.js'
import {lightLayer} from './light.js'
import {Plate} from './plate.js'
import {APPROACH_PITCH,OPEN_PITCH,OPEN_YAW} from './optics.js'

const $=id=>document.getElementById(id)
const field=$('field'),compass=$('compass')
let bodyCount=5,massSetting=75
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
const system=new System()
system.reset(bodyCount)
async function start(){
  const lighting=await lightLayer($('light'))
  const hints=gestureHints(lighting.exposeCue,reduced)
  const plate=new Plate(field,lighting.render)
  compass.hidden=false
  let paused=false,mass,cursor=null,gesture=null,dirty=true
  let last=0,animation=0,ready=false
  let desiredPitch=OPEN_PITCH,desiredYaw=OPEN_YAW,accumulator=0
  const pointers=new Map()
  let pair=null,dialDrag=null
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
    mass=.002*10000**(massSetting/100);invalidate()
  }
  function pause(value){
    if(value)takeCamera()
    paused=value
    $('feedback').textContent=value?'Simulation paused':'Simulation running'
    invalidate()
  }
  function clearGesture(){
    for(const id of pointers.keys())if(field.hasPointerCapture(id))field.releasePointerCapture(id)
    pointers.clear();pair=null;gesture=null;cursor=null;invalidate();dropPreview()
    field.classList.remove('rotating')
  }
  function flatten(){takeCamera();desiredPitch=0;desiredYaw=0;invalidate()}
  function reset(){
    takeCamera();clearGesture();desiredPitch=OPEN_PITCH;desiredYaw=OPEN_YAW;system.reset(bodyCount)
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
  function updatePreview(now){
    if(!gesture||gesture.rotate||pair||!cursor){dropPreview();return}
    const aim=[gesture.start.x,gesture.start.y,cursor.x,cursor.y,mass,plate.pitch.toFixed(4),plate.yaw.toFixed(4)].join('/')
    if(now-lastRequest<60||(aim===lastAim&&(forecastBusy||system.time-lastForecastTime<.04)))return
    if(!forecastWorker){
      forecastWorker=new Worker(new URL('./forecast.js',import.meta.url),{type:'module'})
      forecastWorker.onmessage=({data})=>{
        if(data.id!==forecastId||!gesture||gesture.rotate||pair)return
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
  function launchArgs(start,end){
    const [x,y]=plate.world(start.x,start.y)
    let velocity
    if(Math.hypot(end.x-start.x,end.y-start.y)>5){
      const [ex,ey]=plate.world(end.x,end.y)
      velocity=[(x-ex)*3.4+system.primary.vx,(y-ey)*3.4+system.primary.vy]
    }
    return [x,y,mass,velocity]
  }
  function add(start,end){
    const added=system.add(...launchArgs(start,end))
    if(added&&Math.hypot(end.x-start.x,end.y-start.y)>5)hints.complete('drag')
    $('feedback').textContent=system.event;system.event='';invalidate()
  }
  field.addEventListener('contextmenu',e=>e.preventDefault())
  field.addEventListener('pointerdown',e=>{
    if(e.button<0||e.button>2)return
    takeCamera();e.preventDefault();field.focus({preventScroll:true})
    const pos=local(e);pointers.set(e.pointerId,pos);field.setPointerCapture(e.pointerId)
    if(pointers.size>1){
      dropPreview();gesture=null;cursor=null;pair=centerPair();field.classList.add('rotating');invalidate();return
    }
    cursor=pos
    gesture={start:pos,last:pos,id:e.pointerId,rotate:e.shiftKey||e.button!==0}
    field.classList.toggle('rotating',gesture.rotate);invalidate()
  })
  field.addEventListener('pointermove',e=>{
    const pos=local(e)
    if(pointers.has(e.pointerId))pointers.set(e.pointerId,pos)
    if(pointers.size>1){
      const next=centerPair()
      if(pair)turn(next.x-pair.x,next.y-pair.y)
      pair=next;return
    }
    if(gesture?.rotate){turn(pos.x-gesture.last.x,pos.y-gesture.last.y);gesture.last=pos}
    else if(e.pointerType!=='touch'||gesture)cursor=pos
    invalidate()
  })
  function release(e){
    pointers.delete(e.pointerId)
    pair=pointers.size>1?centerPair():null
    if(gesture?.id===e.pointerId){dropPreview();gesture=null}
    field.classList.toggle('rotating',!!pair||!!gesture?.rotate)
    invalidate()
  }
  field.addEventListener('pointerup',e=>{
    const pos=local(e)
    if(gesture?.id===e.pointerId&&!gesture.rotate)add(gesture.start,pos)
    release(e);cursor=e.pointerType==='touch'?null:pos
  })
  field.addEventListener('lostpointercapture',release)
  field.addEventListener('pointercancel',clearGesture)
  field.addEventListener('pointerleave',()=>{if(!gesture){cursor=null;invalidate()}})
  function resizeWithWheel(e){
    e.preventDefault()
    const units=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?field.clientHeight:1)
    if(!units)return
    hints.complete('scroll')
    weight(massSetting-Math.sign(units)*Math.max(1,Math.min(6,Math.round(Math.abs(units)*.05))))
    if(e.currentTarget===field)cursor=local(e)
  }
  for(const target of [field,compass])target.addEventListener('wheel',resizeWithWheel,{passive:false})

  const arrows={ArrowRight:[1,0],ArrowLeft:[-1,0],ArrowDown:[0,1],ArrowUp:[0,-1]}
  document.addEventListener('keydown',e=>{
    if(!awake||e.defaultPrevented||e.key===' '&&e.target.closest?.('button')||e.metaKey||e.ctrlKey||e.altKey||e.repeat&&e.key===' ')return
    if(e.key==='Escape'){clearGesture();flatten();return}
    if(e.key.toLowerCase()==='r'){reset();return}
    if(['2','3','4','5'].includes(e.key)){bodyCount=Number(e.key);reset();return}
    if(['+','=','-'].includes(e.key)){weight(massSetting+(e.key==='-'?-3:3));hints.complete('scroll');return}
    if(e.key===' '){e.preventDefault();pause(!paused);return}
    if(e.target!==field||e.key!=='Enter'&&!arrows[e.key])return
    e.preventDefault()
    if(!cursor)cursor={x:plate.ox-plate.scale*.68,y:plate.oy+plate.scale*.32}
    if(e.key==='Enter')add(cursor,cursor)
    else{const [x,y]=arrows[e.key];if(e.shiftKey)turn(x*14,y*14)
      else cursor={x:Math.max(4,Math.min(plate.w-4,cursor.x+x*12)),y:Math.max(4,Math.min(plate.h-4,cursor.y+y*12))}}
    invalidate()
  })
  field.addEventListener('blur',()=>{if(!gesture)cursor=null;invalidate()})
  compass.addEventListener('click',()=>hints.complete('axis'))
  let holdTimer
  compass.onpointerdown=e=>{
    if(e.button!==0)return
    takeCamera();compass.setPointerCapture(e.pointerId);dialDrag={x:e.clientX,y:e.clientY,distance:0}
    holdTimer=setTimeout(()=>{if(dialDrag)pause(!paused)},500)
  }
  compass.onpointermove=e=>{
    if(!dialDrag)return
    const dx=e.clientX-dialDrag.x,dy=e.clientY-dialDrag.y
    dialDrag.distance+=Math.hypot(dx,dy);dialDrag.x=e.clientX;dialDrag.y=e.clientY;if(dialDrag.distance>=4)clearTimeout(holdTimer);turn(dx,dy)
  }
  compass.onpointerup=()=>{if(dialDrag)hints.complete('axis');clearTimeout(holdTimer);dialDrag=null}
  compass.onpointercancel=()=>{clearTimeout(holdTimer);dialDrag=null}
  compass.onkeydown=e=>{
    if(e.key===' '||e.key==='Enter'||arrows[e.key])hints.complete('axis')
    if(e.key===' '||e.key==='Enter'){e.preventDefault();pause(!paused);return}
    const delta=arrows[e.key]
    if(delta){e.preventDefault();turn(delta[0]*14,delta[1]*14)}
    if(e.key==='Escape')flatten()
  }
  function compassView(){
    // The square grid is rotated in world space. Project its two basis vectors
    // with the same handedness and camera roll as the orbital scene.
    const gridYaw=plate.yaw+Math.atan2(.392,.92)
    const c=Math.cos(gridYaw),s=Math.sin(gridYaw),f=Math.cos(plate.pitch)
    const roll=-.26*Math.sin(plate.pitch),sin=Math.sin(roll),cos=Math.cos(roll)
    const dialExtent=15*Math.hypot(sin,f*cos)
    const ends=[dialExtent,-dialExtent,16*(c*sin+s*f*cos),16*(-s*sin+c*f*cos),-18*Math.sin(plate.pitch)*cos]
    const center=(Math.max(...ends)+Math.min(...ends))/2
    compass.style.setProperty('--axis-ink-offset',center*55/44+'px')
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
    if(!paused){
      accumulator+=elapsed*(reduced?.035:.122)
      while(accumulator>=FIXED_STEP){system.step(FIXED_STEP);accumulator-=FIXED_STEP}
      if(system.event){$('feedback').textContent=system.event;system.event=''}
    }
    const onApproach=arriving
    if(onApproach){
      arrivalTime+=delta
      const t=Math.min(1,arrivalTime/arrivalDuration)
      plate.pitch=desiredPitch=APPROACH_PITCH+(OPEN_PITCH-APPROACH_PITCH)*approachTravel(t)
      if(t===1)arriving=false
    }
    if(!arriving&&landed){landed();landed=null}
    const moving=onApproach||Math.abs(plate.pitch-desiredPitch)+Math.abs(plate.yaw-desiredYaw)>.0001
    updatePreview(now)
    if(paused&&!dirty&&!moving&&!gesture){last=0;return}
    const ease=reduced?1:1-Math.exp(-Math.max(elapsed,.016)*14)
    if(!onApproach)plate.pitch+=(desiredPitch-plate.pitch)*ease
    plate.yaw+=(desiredYaw-plate.yaw)*ease
    if(moving||dirty)compassView()
    plate.render(system,gesture?.rotate||pair?null:cursor,mass,radius(mass),gesture,accumulator)
    dirty=false
    // While paused, input, resize and forecast replies schedule their own frames.
    if(!paused||moving||gesture&&!gesture.rotate)animation=requestAnimationFrame(tick)
    else last=0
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
      clearGesture();takeCamera();hints.hide()
      awake=false;cancelAnimationFrame(animation);animation=0
      landed?.();landed=null
    }
  }
}
export async function mount(){
  try{return await start()}
  catch(error){
    compass.hidden=true;$('orbit-scene').classList.add('failed')
    console.warn('Orbital rendering unavailable:',error.message)
    return {enter(){},leave(){}}
  }
}
