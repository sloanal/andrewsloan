// One page, several worlds behind the same words. Each world is a scene that can
// be mounted once, then entered and left as often as anyone likes.
const root=document.documentElement,$=id=>document.getElementById(id)
const WORLDS=[
  {name:'orbit',scene:$('orbit-scene'),load:()=>import('../orbit/main.js')},
  {name:'goo',scene:$('goo-scene'),load:()=>import('../goo/main.js')},
  {name:'glass',scene:$('glass-scene'),load:()=>import('../glass/main.js')},
  {name:'compline',scene:$('compline-scene'),load:()=>import('../compline/main.js')}
]
const next=$('next'),previous=$('previous'),status=$('feedback'),calm=matchMedia('(prefers-reduced-motion: reduce)').matches
const wait=ms=>new Promise(done=>setTimeout(done,ms))
// How many worlds there are to go back through, counted from the one they arrived in.
let here=Math.max(0,WORLDS.findIndex(w=>w.name===root.dataset.scene)),moving=true,behind=0

const mounted=world=>world.live??=world.load().then(module=>module.mount())
async function ready(world){const live=await mounted(world);await live.prepare?.();return live}
const beside=way=>WORLDS[(here+way+WORLDS.length)%WORLDS.length]

function name(){
  const {name}=WORLDS[here];root.dataset.scene=name
  document.querySelector('meta[name=theme-color]').content=getComputedStyle(WORLDS[here].scene).backgroundColor
}

// The address always says which world this is, so it can be copied and sent to someone.
function mark(asked=''){
  const {name}=WORLDS[here],query=new URLSearchParams(asked);query.set('scene',name)
  history.replaceState({scene:name},'',`${location.pathname}?${query}${location.hash}`)
}

// The words settle in: a short pull of focus, line by line.
async function reveal(){
  root.dataset.arrival='profile'
  const words=document.querySelectorAll('.signature,.current-role,.archive-intro,.former,.socials,#compass,#orbit-controls,#switch *,#compline-tools,#next')
  await Promise.allSettled([...words].flatMap(el=>el.getAnimations().map(a=>a.finished)))
}

async function arrive(){
  const live=await ready(WORLDS[here])
  // Slow to load, and the words are already up: skip the approach.
  const late=!root.dataset.arrival
  if(!late){root.dataset.arrival='scene';root.classList.add('scene-ready')}
  name()
  await live.enter(late||undefined);await reveal()
  moving=false
  await wait(1000);if(!moving)live.settled?.()
}

// The lens racks out of one world and into the other, while the new one opens
// from the button like light through an iris. The words never leave.
async function go(button,way){
  if(moving)return
  moving=true;button.setAttribute('aria-busy','true')
  const from=WORLDS[here],to=beside(way),box=button.getBoundingClientRect(),old=await mounted(from)
  // Previous takes its place before the new world measures the page, and is seen once that
  // world is around it. Back where they started there is nothing before, so it goes.
  behind+=way;if(!behind&&document.activeElement===previous)next.focus({preventScroll:true})
  previous.hidden=!behind;if(!behind)previous.classList.remove('up')
  const live=await ready(to)
  button.removeAttribute('aria-busy')
  const x=(box.left+box.right)/2,y=(box.top+box.bottom)/2
  const reach=Math.hypot(Math.max(x,innerWidth-x),Math.max(y,innerHeight-y))
  const lens=who=>who.scene.querySelector('.lens')
  to.scene.style.setProperty('--iris-x',x+4+'px');to.scene.style.setProperty('--iris-y',y+4+'px')
  to.scene.classList.add('entering');root.dataset.swap=to.name
  const landed=live.enter()
  // Two frames, so the new world has drawn itself before it is uncovered.
  await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
  const both={fill:'both'},soft=innerWidth>650?34:20
  const run=calm?[to.scene.animate({opacity:[0,1]},{duration:500,...both})]:[
    to.scene.animate({'--iris':['0px',reach/.5+'px']},{duration:1900,easing:'cubic-bezier(.5,.05,.35,1)',...both}),
    lens(to).animate({filter:[`blur(${soft}px)`,`blur(${soft}px)`,'blur(0px)'],transform:['scale(1.14)','scale(1.09)','scale(1)'],offset:[0,.28,1],easing:['linear','cubic-bezier(.3,.1,.2,1)']},{duration:2300,...both}),
    lens(from).animate({filter:['blur(0px)',`blur(${soft}px)`],transform:['scale(1)','scale(1.07)']},{duration:1100,easing:'cubic-bezier(.4,0,.4,1)',...both})
  ]
  // Hold the old world still once it is too soft to tell.
  const rest=wait(calm?500:700).then(()=>{previous.classList.toggle('up',!!behind);old.leave()})
  await Promise.allSettled([rest,...run.map(a=>a.finished)])
  here=WORLDS.indexOf(to);name();delete root.dataset.swap
  to.scene.classList.remove('entering');for(const a of run)a.cancel()
  mark()
  status.textContent='Background changed'
  moving=false
  await landed;await wait(1000);if(!moving&&WORLDS[here]===to)live.settled?.()
}

for(const [button,way] of [[next,1],[previous,-1]]){
  button.addEventListener('click',()=>go(button,way))
  // Reaching for the button is enough to start getting that world ready.
  for(const hint of ['pointerenter','pointerdown','focus'])button.addEventListener(hint,()=>{if(!moving)void mounted(beside(way))})
}
mark(location.search)
arrive().then(()=>beside(1).load(),error=>{delete root.dataset.arrival;moving=false;console.warn('Background unavailable:',error.message)})
