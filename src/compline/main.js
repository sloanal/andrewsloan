import {Press,WIDE,TALL} from './press.js'
import {Journey} from './journey.js'
import {Sound} from './sound.js'
import {Legible} from './legible.js'
import {css} from './palettes.js'
import {Tilt} from '../stage/tilt.js'

const $=id=>document.getElementById(id)
const field=$('compline-field'),scene=$('compline-scene'),page=document.querySelector('main'),canvas=$('compline'),ring=$('compline-cursor'),arc=ring.querySelector('.arc'),status=$('feedback')
const calm=matchMedia('(prefers-reduced-motion: reduce)').matches,touch=matchMedia('(pointer: coarse)').matches
const corners=[$('ways'),$('compline-tools')],asked=new URLSearchParams(location.search),wait=ms=>new Promise(done=>setTimeout(done,ms))

// Sixteen pictures a second, each one held. Anything smoother stops looking like paper.
const BEAT=1000/16

// Where the type is. The picture fills the page, but it is composed for the part that is left:
// to the right of the words, or on a phone between them.
function read(){
  const home=field.getBoundingClientRect(),w=field.clientWidth,h=field.clientHeight,range=document.createRange(),box=el=>{const b=el.getBoundingClientRect();return [b.left-home.left-4,b.top-home.top-4,b.right-home.left+4,b.bottom-home.top+4]}
  const block=(who,pad)=>{const all=[...document.querySelectorAll(who)].map(el=>{range.selectNodeContents(el);return range.getBoundingClientRect()});return [Math.min(...all.map(b=>b.left))-home.left-pad,Math.min(...all.map(b=>b.top))-home.top-pad,Math.max(...all.map(b=>b.right))-home.left+pad,Math.max(...all.map(b=>b.bottom))-home.top+pad]}
  const words=[block('.profile [data-text]',10),block('.profile-archive [data-text],.former h2,.socials a',10),block('#ways button:not([hidden])',4),box($('compline-tools'))],[top,foot]=words
  if(w<=650&&h>w)return {w,h,tall:true,words,x0:0,x1:w,y0:top[3],y1:foot[1]}
  return {w,h,tall:false,words,x0:Math.min(w*.52,Math.max(top[2],foot[2])),x1:w,y0:0,y1:h}
}

function start(){
  const press=new Press(canvas,{phone:touch}),sound=new Sound,words=new Legible(press),root=document.documentElement;sound.on=false
  let quality=1,heavy=0,last=0,shown=0,awake=false,animation=0,stale=false,entered=false,due=0,painted=0,drop=0,swatch=null,spot=null,drew=0,held=0,hold=null,aside=[0,0],sheet
  function size(){
    sheet=read();const most=Math.sqrt((touch?1.5e6:3.1e6)/(sheet.w*sheet.h));press.resize(sheet.w,sheet.h,Math.max(.6,Math.min(devicePixelRatio||1,most)*quality));press.window(sheet);words.place(sheet.words,sheet.w,sheet.h,sheet.tall)
  }
  size()
  const say=text=>{status.textContent=text}
  const journey=new Journey(press,{words,seed:asked.get('seed')||Math.random().toString(36).slice(2,8),step:Math.max(0,Number(asked.get('step'))||0),calm,force:{place:asked.get('place'),ink:asked.get('ink')},on:{
    rest:s=>{if(awake&&entered)say(s.leg.name);clearTimeout(due);due=setTimeout(()=>(window.requestIdleCallback||setTimeout)(()=>journey.prepare()),700)},
    cross:s=>{sound.place(s.leg.kind,s.i);sound.arrive(s.i)},step:()=>sound.step(),startle:()=>sound.startle()
  }})
  // The outer ring of the cursor is the walk: it empties as they set off and closes when they arrive.
  function phase(k){
    const walking=journey.state==='walk'&&!journey.ready;arc.style.strokeDashoffset=(1-k).toFixed(3);ring.classList.toggle('busy',walking);ring.classList.toggle('open',!!journey.pointed);if(touch)ring.classList.toggle('up',walking)
    // Ink over the pale parts, cream over the dark, like the words.
    if(swatch&&spot){const x=Math.min(WIDE-1,Math.max(0,Math.floor(spot[0]/sheet.w*WIDE))),y=Math.min(TALL-1,Math.max(0,Math.floor((1-spot[1]/sheet.h)*TALL))),l=(o=>(.2126*swatch[o]+.7152*swatch[o+1]+.0722*swatch[o+2])/255)((y*WIDE+x)*4),dark=ring.classList.contains('ink');if(dark?l<.42:l>.52)ring.classList.toggle('ink')}
  }
  function paint(){const c=journey.colour;if(!c.deep)return;scene.style.setProperty('--deep',css(c.deep.map(v=>v*.6)));scene.style.setProperty('--disc',css(c.disc));if(document.documentElement.dataset.scene==='compline')document.querySelector('meta[name=theme-color]').content=css(c.deep.map(v=>v*.6))}
  function ripple(){const w=journey.walker.position,side=Math.random()<.5?-1:1;press.u.uRing.value[drop++%6].set(w.x+side*(3.5+Math.random()*5),w.z-4-Math.random()*16,journey.time,.09)}
  function wake(){if(awake&&!animation&&!document.hidden)animation=requestAnimationFrame(tick)}
  const dress=()=>words.dress((journey.p<.5||journey.state!=='walk'?journey.moodNow:journey.moodNext).ink.name,root);let settled=false,calmly=0
  function tick(now){
    animation=requestAnimationFrame(tick)
    // If the machine is labouring, print a little smaller.
    if(drew){const late=now-drew;drew=0;if(late>42&&late<300)heavy++;else heavy=Math.max(0,heavy-.6);if(heavy>12&&quality>.5){quality=Math.max(.5,quality*.84);heavy=0;size()}}
    const raw=last?now-last:BEAT;if(raw<BEAT-4)return
    last=raw>BEAT*3?now:last+BEAT;drew=now;const beat=Math.min(raw,BEAT*2)/1000;step();journey.update(beat)
    const still=journey.state==='rest'&&journey.clock>1.5,px=still&&settled&&journey.beat%8?null:press.glimpse();if(px){swatch=px;words.look(px,still&&!settled,journey.state==='walk',journey.state==='walk'&&journey.p>.45?journey.stages.get(journey.step+1)?.take.inks:null);settled=still}dress();words.step(beat,root)
    shown+=(journey.progress()-shown)*Math.min(1,raw/160);phase(shown)
    if(now-painted>250){painted=now;paint()}
    if(sound.tick(journey.now.def.damp)&&journey.wet()!==null)ripple()
  }
  // Where to stand: aside with the pointer or a drag, and round the other way from a tipped
  // phone, as if looking in through a window.
  const tilt=new Tilt(field),within=v=>Math.max(-1,Math.min(1,v)),step=()=>{journey.pointer=aside.map((v,i)=>within(v-tilt.at[i]))}
  function walk(){
    if(!awake)return
    if(journey.state==='opening')journey.settle()
    if(journey.go()){say('Walking on');sound.place(journey.now.leg.kind,journey.now.i)}
  }
  const release=()=>{hold=null;clearTimeout(held);journey.hurry=false}
  field.addEventListener('pointerdown',e=>{if(e.button||!e.isPrimary)return;e.preventDefault();field.focus({preventScroll:true});
    // A finger may be about to drag, so it only walks on once it lifts or stays put.
    const finger=e.pointerType!=='mouse',on=()=>{if(finger)aside=[0,0];walk()};hold={x:e.clientX,y:e.clientY,aside,finger,on};if(!finger)on()
    clearTimeout(held);held=setTimeout(()=>{if(!hold||hold.moved)return;if(finger){on();hold.aside=aside;hold.spent=true}journey.hurry=true},420)
  })
  field.addEventListener('pointerup',e=>{if(e.isPrimary&&hold?.finger&&!hold.moved&&!hold.spent)hold.on()})
  for(const n of ['pointerup','pointercancel','blur'])addEventListener(n,release)
  field.addEventListener('contextmenu',e=>e.preventDefault())
  let from=[-1,-1]
  // Listen on the whole page, so the hood still turns while someone reads.
  page.addEventListener('pointermove',e=>{
    if(!awake)return
    if(e.pointerType!=='mouse'){
      if(!hold?.finger||!e.isPrimary)return
      const dx=e.clientX-hold.x,dy=e.clientY-hold.y;if(Math.hypot(dx,dy)>8)hold.moved=true
      // Less than half the page is all the way.
      if(hold.moved)aside=[within(hold.aside[0]+dx/sheet.w*2.4),within(hold.aside[1]+dy/sheet.h*2.4)]
      return
    }
    const home=field.getBoundingClientRect(),x=e.clientX-home.left,y=e.clientY-home.top;aside=[x/sheet.w*2-1,y/sheet.h*2-1]
    // Near the words and the buttons the ordinary pointer comes back.
    if(e.pointerType==='mouse'){
      const near=!!e.target.closest?.('a,button')||sheet.words.some(([a,b,c,d])=>x>a-20&&x<c+20&&y>b-20&&y<d+20)||corners.some(el=>{const b=el.getBoundingClientRect();return e.clientX>b.left-28&&e.clientY>b.top-28&&e.clientY<b.bottom+28})
      ring.style.translate=`${x}px ${y}px`;spot=[x,y];if(e.clientX!==from[0]||e.clientY!==from[1]){journey.hand=near?null:spot;journey.stirred=journey.time}from=[e.clientX,e.clientY];ring.classList.toggle('up',!near);field.classList.toggle('near',near)
    }
  },{passive:true})
  page.addEventListener('pointerleave',()=>{journey.hand=null;if(!touch)ring.classList.remove('up')})
  document.addEventListener('keydown',e=>{
    if(!awake||e.metaKey||e.ctrlKey||e.altKey||e.target.closest?.('a,button'))return
    if([' ','Enter','ArrowUp','ArrowRight'].includes(e.key)){e.preventDefault();if(e.repeat)journey.hurry=true;else walk()}
    else if(e.repeat)return
    else if(e.key.toLowerCase()==='m')hush()
    else if(e.key.toLowerCase()==='p')snapshot()
  })
  document.addEventListener('keyup',release)
  // Quiet until somebody asks.
  function label(){const b=$('compline-sound');b.querySelector('span').textContent=sound.on?'Sound is on':'Sound is off';b.classList.toggle('on',sound.on)}
  function hush(){sound.on=!sound.on;sound.start();sound.set(sound.on);if(sound.on)sound.place(journey.now.leg.kind,journey.now.i);label()}
  // A print of right here, tall like a poster, with nothing to make room for.
  let busy=false;async function snapshot(){
    const button=$('compline-snapshot').querySelector('span');if(busy)return;busy=true
    try{
      const w=1200,h=1800;press.resize(w,h,1.5/1.5);press.use(press.page,1.5);press.window({w,h,x0:0,x1:w,y0:0,y1:h});press.print.uniforms.uBurn.value.set(0,0,0,0);journey.update(0)
      const print=new Promise(done=>canvas.toBlob(done,'image/png'));size();words.step(0,root);journey.update(0);const blob=await print
      const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=journey.now.leg.name.toLowerCase().replace(/[^a-z]+/g,'-')+'.png';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000);button.textContent='Saved'
    }catch{size();button.textContent='Couldn’t save'}
    await wait(1600);button.textContent='Snapshot';busy=false
  }
  $('compline-sound').addEventListener('click',hush);$('compline-snapshot').addEventListener('click',snapshot);label()
  const watch=new ResizeObserver(()=>{if(!awake){stale=true;return}const now=read();if(JSON.stringify(now)!==JSON.stringify(sheet)){size();journey.relay();journey.update(0)}})
  for(const el of [field,...document.querySelectorAll('[data-text]')])watch.observe(el)
  document.addEventListener('visibilitychange',()=>{cancelAnimationFrame(animation);animation=0;last=0;if(sound.ready&&sound.on)document.hidden?sound.c.suspend():awake&&sound.c.resume();wake()})
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();cancelAnimationFrame(animation);animation=-1;scene.classList.add('failed')})
  if(import.meta.env.DEV)window.compline={journey,tilt,press,sound,words,size,frame(dt){journey.update(dt);words.look(press.glimpse(true));words.step(dt,root)},stop(){cancelAnimationFrame(animation);animation=-1}}
  return {
    prepare(){if(stale||JSON.stringify(read())!==JSON.stringify(sheet)){stale=false;size();journey.relay()}journey.update(0);const px=press.glimpse(true);words.look(px,true);dress();words.step(9,root);journey.update(0);paint()},
    // Resolves when the words may come in.
    enter(){awake=true;last=0;tilt.start();clearTimeout(calmly);calmly=setTimeout(()=>root.style.setProperty('--compline-fade','2.4s'),3200);if(sound.ready&&sound.on)sound.c.resume();wake();return wait(calm?0:900).then(()=>{entered=true})},
    // They wait wherever they were.
    leave(){release();tilt.stop();awake=false;clearTimeout(calmly);root.style.removeProperty('--compline-fade');cancelAnimationFrame(animation);animation=0;journey.hand=null;ring.classList.remove('up');if(sound.ready)sound.c.suspend()}
  }
}

export async function mount(){
  // The wall is built around the type, so the type has to be in place first.
  await Promise.race([document.fonts.ready,wait(1200)])
  try{return start()}
  catch(error){console.warn('Compline rendering unavailable:',error.message);scene.classList.add('failed');return {enter(){},leave(){}}}
}
