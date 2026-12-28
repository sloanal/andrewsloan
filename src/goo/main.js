import {survey} from './page.js'
import {chart} from './words.js'
import {Mechanism,SMALLEST,LARGEST,VOID} from './mechanism.js'
import {Fluid} from './fluid.js'
import {Marbles} from './marbles.js'
import {Pond} from './pond.js'
import {Skin} from './skin.js'
import {MATERIALS} from './materials.js'
import {SHAPES} from './shapes.js'
import {beltPath} from './belt.js'
import {renderer} from './render.js'

const $=id=>document.getElementById(id)
const field=$('goo-field'),scene=$('goo-scene'),page=document.querySelector('main'),canvas=$('goo'),status=$('feedback')
const calm=matchMedia('(prefers-reduced-motion: reduce)').matches
const asked=new URLSearchParams(location.search)
const MADE={marbles:Marbles,pond:Pond,skin:Skin}
const STYLES=MATERIALS.filter(m=>!m.shelved)
const named=(list,key,first)=>{const i=list.findIndex(o=>o.name.toLowerCase()===(asked.get(key)||first).toLowerCase());return Math.max(0,i)}
const limit=v=>Math.max(SMALLEST,Math.min(LARGEST,v))

const texts=()=>document.querySelectorAll('.current-role,.intro,.former h2,.work span,.socials a')
// Every line of small type, in world units.
function lines(sheet){
  const home=field.getBoundingClientRect(),out=[]
  for(const el of texts()){
    const range=document.createRange();range.selectNodeContents(el)
    for(const b of range.getClientRects())out.push({x0:(b.left-home.left-sheet.ox)/sheet.unit,y0:(b.top-home.top-sheet.oy)/sheet.unit,x1:(b.right-home.left-sheet.ox)/sheet.unit,y1:(b.bottom-home.top-sheet.oy)/sheet.unit})
  }
  return out
}

// Read the page: where every line of text sits, and the baselines it hangs from.
function read(){
  const home=field.getBoundingClientRect(),boxes=who=>[...document.querySelectorAll(who)].map(el=>{
    const range=document.createRange();range.selectNodeContents(el);const b=range.getBoundingClientRect()
    return {x0:b.left-home.left,y0:b.top-home.top,x1:b.right-home.left,y1:b.bottom-home.top}
  })
  const mark=boxes('.profile [data-text]'),note=boxes('.profile-archive [data-text],.socials'),intro=document.querySelector('.intro')
  return survey({
    width:field.clientWidth,height:field.clientHeight,left:mark[0].x0,baseline:mark[0].y1,
    second:note[0].y0+parseFloat(getComputedStyle(intro).fontSize)*.97,mark,note
  })
}

function start(){
  let shape=named(SHAPES,'shape','tangent'),matter=MATERIALS[named(MATERIALS,'goo','haze')],magnet=[0,0,0]
  let mechanism,fluid,view,sheet,settling=0,pointer=null,paused=false,animation=0,last=0,clock=0
  let focus=null,rim=false,brush=VOID,draft=null,press=null,pinch=null,hovering=false,waiting=null,taken=[]
  let drawn=false,ready=false,asking=null,awake=false,stale=false,away=false,opened=()=>{}
  const fingers=new Map()
  // Resolution follows what the machine can hold, never above two pixels per point.
  let quality=1,slow=0,frames=0,late=0,before=0,settled=false
  const ratio=()=>Math.max(.75,Math.min(devicePixelRatio||1,2)*quality),held=new Map()
  const say=text=>{status.textContent=text}
  function frame(){view.frame(field.clientWidth,field.clientHeight,ratio(),sheet)}
  // Empty the chambers and let the goo well up again.
  function fill(){
    fluid=new (MADE[matter.made]||Fluid)(mechanism.columns,mechanism.rows,matter);fluid.measure(mechanism.belt,mechanism.discs,mechanism.morph)
    // Every solid circle is a spring, so links too thin to flow through still fill.
    fluid.fill(calm?null:mechanism.discs.filter(d=>d.side>0).map(({x,y,r})=>({x,y,r:matter.made==='pond'?r:Math.max(.12,r*.42)})),mechanism.discs.filter(d=>d.side>0));fluid.advance(1/60,0);view.restart(matter)
  }
  // The page behind the canvas, and the browser around it, take the same colour.
  function colour(){
    document.documentElement.style.setProperty('--page',matter.page||'#dedbd3')
    if(awake)document.querySelector('meta[name=theme-color]').content=getComputedStyle(scene).backgroundColor
  }
  colour()
  function build(){
    view?.dispose()
    mechanism=new Mechanism(sheet,calm,shape)
    view=renderer(canvas,mechanism);ready=false;frame();fill();focus=draft=press=waiting=null
    // Nothing shows until its room has loaded and the type has been mapped.
    const mine=view;Promise.all([mine.furnish(matter),stamp()]).then(()=>{
      if(mine!==view)return
      // One frame ahead of time, so the first one anybody sees costs nothing.
      ready=true;fill();view.draw(mechanism,fluid,{focus:-1},clock,null);wake()
    }).finally(()=>opened())
  }
  function layout(){
    sheet=read()
    if(!mechanism||!mechanism.adopt(sheet))build()
    else{frame();stamp();fluid.measure(mechanism.belt,mechanism.discs,mechanism.morph)}
    wake()
  }
  // Chart where the type sits, for the shader to work around.
  async function stamp(){
    const target=view,map=await chart(document.querySelector('.signature img'),sheet.text[0],lines(sheet),texts(),sheet)
    if(map&&target===view)view.print(map)
  }
  // The scene follows the page straight away and is rebuilt once it stops moving.
  function resized(){
    clearTimeout(settling);const now=read()
    if(Math.abs(now.unit-sheet.unit)+Math.abs(now.ox-sheet.ox)+Math.abs(now.oy-sheet.oy)+Math.abs(now.page.x1-sheet.page.x1)+Math.abs(now.page.y1-sheet.page.y1)<.05)return
    if(!awake){stale=true;return}
    view.frame(field.clientWidth,field.clientHeight,ratio(),{...now,text:sheet.text});settling=setTimeout(layout,140);wake()
  }
  function wake(){if(awake&&ready&&!animation&&!document.hidden)animation=requestAnimationFrame(tick)}
  function tick(now){
    animation=0
    const delta=last?now-last:16;last=now
    const elapsed=Math.min(delta/1000,1/30)
    if(!paused){
      clock+=calm?0:elapsed;mechanism.step(elapsed,pointer,!!press||!!pinch)
      if(mechanism.news){say(mechanism.news);mechanism.news=''}
      if(mechanism.moved)fluid.measure(mechanism.belt,mechanism.discs,mechanism.morph)
      fluid.nudge=calm?null:magnet;fluid.advance(elapsed,calm?0:matter.stir)
      // The magnet trails the pointer and fades when it leaves.
      const k=1-Math.exp(-elapsed*9),on=pointer?1:0
      if(pointer){if(magnet[2]<.02){magnet[0]=pointer.x;magnet[1]=pointer.y}magnet[0]+=(pointer.x-magnet[0])*k;magnet[1]+=(pointer.y-magnet[1])*k}
      magnet[2]+=(on-magnet[2])*k*.6
      aim()
    }
    view.draw(mechanism,fluid,{focus:mechanism.discs.indexOf(focus),rim,draft},clock,calm?null:magnet)
    if(!drawn){drawn=true;scene.classList.add('drawn')}
    if(delta<60){slow+=delta;frames++}
    if(frames===45){tune(slow/frames);slow=frames=0}
    if(!paused)animation=requestAnimationFrame(tick);else last=0
  }
  // Give up some sharpness if frames keep running late, but only where that buys
  // speed. When something else is the holdup, take the sharpness back and stop.
  function tune(mean){
    if(settled)return
    if(before){
      if(mean>before*.93){quality/=.85;settled=true;frame()}
      before=0;held.set(matter,[quality,settled]);return
    }
    late=mean>21?late+1:0
    if(late>1&&quality>.5){late=0;before=mean;quality*=.85;frame()}
  }
  // Decide what the pointer would do here: take a disc, resize it, or add one.
  function aim(){
    if(waiting&&!mechanism.slide&&!mechanism.morph){const w=waiting;waiting=null;place(mechanism.plan(w,w.r))}
    if(mechanism.held>=0){focus=mechanism.discs[mechanism.held];draft=null}
    else if(press){
      focus=null;draft={x:press.x,y:press.y,r:press.r,plan:mechanism.plan(press,press.r)}
      if(draft.plan)Object.assign(draft,{x:draft.plan.x,y:draft.plan.y,r:draft.plan.r})
    }else if(pointer&&!away){
      const i=mechanism.pick(pointer);focus=mechanism.discs[i]||null
      rim=i>=0&&hovering&&mechanism.onRim(i,pointer)
      draft=null
      if(i<0&&hovering&&!mechanism.slide&&mechanism.covers(pointer)){
        const plan=mechanism.plan(pointer,brush);draft={x:pointer.x,y:pointer.y,r:brush,plan}
        if(plan)Object.assign(draft,{x:plan.x,y:plan.y,r:plan.r})
      }
    }else{focus=null;draft=null;rim=false}
    field.dataset.hand=mechanism.held>=0?(mechanism.mode==='rim'?'size':'holding'):focus?(rim?'size':'ready'):draft?'add':''
  }
  function place(plan){
    if(!plan){say('No room for a circle there');return}
    mechanism.add(plan);say(plan.alone?'A new blob is welling up':plan.side>0?'Circle added. The goo is flowing in.':'Circle pressed into the goo')
  }
  function scale(disc,size){
    const i=mechanism.discs.indexOf(disc);if(i<0)return
    if(size<SMALLEST*.9)take(disc)
    else mechanism.resize(i,size)
  }
  function take(disc){
    // Let whatever is still moving arrive, or it would block the removal.
    if(mechanism.slide)mechanism.land()
    if(mechanism.morph)mechanism.set()
    const i=mechanism.discs.indexOf(disc);if(i<0)return
    if(mechanism.remove(i)){say('Circle removed');focus=null}
    else{mechanism.resize(i,SMALLEST);say('That circle is holding the shape, so it was made small instead')}
  }
  const at=e=>{const box=field.getBoundingClientRect();return view.world(e.clientX-box.left,e.clientY-box.top)}
  const spread=()=>{const [a,b]=fingers.values();return Math.hypot(a.x-b.x,a.y-b.y)}
  function let_go(){if(mechanism.held>=0)mechanism.drop();press=pinch=null}

  field.addEventListener('pointerdown',e=>{
    if(e.button!==0||paused)return
    e.preventDefault();field.focus({preventScroll:true});away=false
    const p=at(e);fingers.set(e.pointerId,p);field.setPointerCapture(e.pointerId)
    hovering=e.pointerType==='mouse'
    if(fingers.size===2){
      // Two fingers size the circle under the first, or the one between them.
      const [a,b]=fingers.values(),i=mechanism.pick({x:(a.x+b.x)/2,y:(a.y+b.y)/2},.5)
      const disc=mechanism.discs[mechanism.held]||mechanism.discs[i]
      let_go()
      if(mechanism.slide&&mechanism.slide.disc===disc)mechanism.land()
      if(disc)pinch={disc,from:spread(),size:disc.r}
      return
    }
    if(fingers.size>2)return
    pointer=p
    const i=mechanism.pick(p,hovering?.12:.2)
    taken=[taken[1],mechanism.discs[i]]
    // Hold a drifting circle still as soon as someone reaches in.
    if(mechanism.slide&&!mechanism.slide.adding&&!mechanism.slide.leaving)mechanism.land()
    if(i>=0){mechanism.grab(i,p,hovering&&mechanism.onRim(i,p)?'rim':'move');return}
    if(mechanism.covers(p))press={x:p.x,y:p.y,r:brush}
  })
  // Listen on the whole page, so the goo still leans in while someone reads or aims at a link.
  page.addEventListener('pointermove',e=>{
    if(!awake)return
    const p=at(e);if(fingers.has(e.pointerId))fingers.set(e.pointerId,p)
    if(pinch){if(fingers.size===2)scale(pinch.disc,pinch.size*spread()/pinch.from);return}
    if(!e.isPrimary)return
    hovering=e.pointerType==='mouse';pointer=p;mechanism.pause(2.5)
    // Over a control the pointer belongs to the control, so no circle is offered.
    away=!press&&mechanism.held<0&&!!e.target.closest?.('a,button,#switch')
    if(press){
      // Pull outward to draw the circle at a chosen size.
      const pull=Math.hypot(p.x-press.x,p.y-press.y)
      if(pull>.12||press.pulled){press.pulled=true;press.r=limit(pull)}
    }
  })
  field.addEventListener('pointerup',e=>{
    fingers.delete(e.pointerId)
    if(pinch){if(!fingers.size)pinch=null;pointer=null;return}
    if(press){
      // A circle placed while another is still moving waits its turn.
      const next=press;press=null;if(next.pulled)brush=next.r
      if(mechanism.slide||mechanism.morph)waiting=next;else place(mechanism.plan(next,next.r))
    }
    let_go()
    if(e.pointerType!=='mouse')pointer=null
    aim();wake()
  })
  field.addEventListener('pointercancel',e=>{fingers.delete(e.pointerId);let_go();pointer=null})
  page.addEventListener('pointerleave',()=>{if(mechanism.held<0&&!press)pointer=null})
  field.addEventListener('dblclick',()=>{if(taken[1]&&taken[0]===taken[1])take(taken[1])})
  field.addEventListener('wheel',e=>{
    e.preventDefault();if(paused)return
    const units=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?field.clientHeight:1)
    if(!units)return
    const step=Math.exp(-Math.sign(units)*Math.min(.12,Math.max(.012,Math.abs(units)*.0016)))
    if(focus)scale(focus,focus.size*step)
    else if(press){press.pulled=true;press.r=limit(press.r*step)}
    else brush=limit(brush*step)
  },{passive:false})

  function choose(next){
    let_go();shape=next;mechanism.reset(shape);fill();focus=draft=waiting=null;brush=VOID
    say(`Shape ${shape+1} of ${SHAPES.length}`);wake()
  }
  // The old style stays up until the new one is ready to draw.
  async function become(next){
    const wanted=STYLES[next],mine=view;asking=wanted
    await mine.furnish(wanted);if(asking!==wanted||mine!==view)return
    // One liquid can turn into another where it lies, so they are easy to compare.
    const same=!matter.made&&!wanted.made;matter=wanted;colour()
    // Some styles are harder to draw than others, so each keeps its own resolution.
    ;[quality,settled]=held.get(matter)||[1,false];slow=frames=late=before=0;frame()
    if(same){fluid.matter=matter;view.restart(matter)}else fill()
    say(`Style: ${matter.name}`);wake();prime()
  }
  // Get the following style ready while this one is being looked at.
  const following=(step=1)=>(STYLES.indexOf(asking||matter)+step+STYLES.length)%STYLES.length
  function prime(){void view.furnish(STYLES[following()]).catch(()=>{})}
  // One button deals the next shape, the other the next style.
  const spin=button=>{const n=button.turns=(button.turns||0)+1;button.querySelector('.turn').style.rotate=`${n}turn`}
  $('shape').addEventListener('click',()=>{choose((shape+1)%SHAPES.length);spin($('shape'))})
  $('style').addEventListener('click',()=>{become(following());spin($('style'))})

  const arrows={ArrowRight:[1,0],ArrowLeft:[-1,0],ArrowDown:[0,1],ArrowUp:[0,-1]}
  document.addEventListener('keydown',e=>{
    if(!awake||e.metaKey||e.ctrlKey||e.altKey||e.target.closest?.('a')||e.key===' '&&e.target.closest?.('button'))return
    if(e.key===' '&&!e.repeat){e.preventDefault();paused=!paused;say(paused?'Paused':'Running');wake();return}
    if(e.key.toLowerCase()==='r'&&!e.repeat){choose(shape);return}
    if(e.key>='1'&&e.key<=String(SHAPES.length)&&!e.repeat){choose(+e.key-1);return}
    if(e.key.toLowerCase()==='g'&&!e.repeat){become(following(e.shiftKey?-1:1));return}
    if(paused||!ready)return
    if(['+','=','-'].includes(e.key)){
      const step=e.key==='-'?1/1.1:1.1
      if(focus)scale(focus,focus.size*step);else brush=limit(brush*step)
      return
    }
    if(['Delete','Backspace'].includes(e.key)&&focus){e.preventDefault();take(focus);return}
    if(e.target!==field)return
    if(arrows[e.key]){
      e.preventDefault();hovering=true;away=false;mechanism.pause(2.5)
      const [x,y]=arrows[e.key],from=pointer||{x:(mechanism.columns-1)/2,y:(mechanism.rows-1)/2}
      pointer={x:Math.max(sheet.page.x0,Math.min(sheet.page.x1,from.x+x*.12)),y:Math.max(sheet.page.y0,Math.min(sheet.page.y1,from.y+y*.12))}
    }else if(e.key==='Enter'&&!e.repeat&&draft){e.preventDefault();place(draft.plan)}
    else if(e.key==='Escape'){let_go();pointer=null}
  })
  field.addEventListener('blur',()=>{if(mechanism.held<0&&!press)pointer=null})
  document.addEventListener('visibilitychange',()=>{cancelAnimationFrame(animation);animation=0;last=0;wake()})
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();cancelAnimationFrame(animation);animation=-1})
  canvas.addEventListener('webglcontextrestored',()=>{animation=0;view=null;build();wake()})
  const open=new Promise(done=>{opened=done})
  layout()
  const watch=new ResizeObserver(resized)
  for(const el of [field,...document.querySelectorAll('[data-text]')])watch.observe(el)
  if(import.meta.env.DEV)window.goo={get mechanism(){return mechanism},get fluid(){return fluid},get view(){return view},get quality(){return quality},get matter(){return matter},get sheet(){return sheet},get draft(){return draft}}
  return {
    // Resolves once there is something to show, at the page's present size.
    async prepare(){
      if(stale){stale=false;const again=new Promise(done=>{opened=done});layout();if(!ready)await again}
      await open
    },
    // Starts the chambers empty. Resolves when the words may come in.
    enter(){
      awake=true;last=0;if(ready)fill();wake();setTimeout(prime,2500)
      return new Promise(done=>setTimeout(done,calm?0:900))
    },
    leave(){
      let_go();fingers.clear();pointer=focus=draft=waiting=null
      awake=false;cancelAnimationFrame(animation);animation=0
    }
  }
}

export async function mount(){
  // Type has to be in place before anything can be fitted around it.
  await Promise.race([document.fonts.ready,new Promise(done=>setTimeout(done,1200))])
  try{return start()}
  catch(error){
    // Without float textures, show the composition itself as a flat print.
    console.warn('Goo rendering unavailable:',error.message)
    const sheet=read(),m=new Mechanism(sheet,true),{x0,y0,x1,y1}=sheet.page
    $('switch').hidden=true;scene.classList.add('drawn')
    canvas.outerHTML=`<svg viewBox="${x0} ${y0} ${x1-x0} ${y1-y0}" aria-hidden="true"><path d="${beltPath(m.belt)}" fill="#ff3b4e"/></svg>`
    return {enter(){},leave(){}}
  }
}
