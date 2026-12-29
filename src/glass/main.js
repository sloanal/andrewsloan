import {Bodies} from './bodies.js'
import {renderer} from './render.js'
import {Tilt} from '../stage/tilt.js'

const $=id=>document.getElementById(id)
const field=$('glass-field'),scene=$('glass-scene'),page=document.querySelector('main'),canvas=$('glass'),status=$('feedback'),ring=$('glass-cursor')
const calm=matchMedia('(prefers-reduced-motion: reduce)').matches
const say=text=>{status.textContent=text}

async function start(){
  const bodies=new Bodies(calm),tilt=new Tilt(field,()=>wake()),mark=document.querySelector('.signature img')
  await mark.decode().catch(()=>{})
  let view=renderer(canvas),unit=1,awake=false,paused=false,animation=0,last=0,settling=0
  let pointer=null,press=null,caret=null,rays=innerWidth>650?22:14,most=rays,tries=3,slow=0,frames=0,late=0,still=0,mouse=false,words=[]

  function layout(){
    const width=field.clientWidth,height=field.clientHeight;if(!width||!height)return
    unit=Math.max(78,Math.min(250,Math.sqrt(width*height)*.15))
    const home=page.getBoundingClientRect(),left=mark.getBoundingClientRect().left-home.left,[role]=lines(document.querySelector('.current-role'))
    view.frame({width,height,ratio:Math.min(3,Math.max(1,devicePixelRatio||1)),left,top:(role.top+role.bottom)/2-home.top,size:width>650?11:9,unit})
    bodies.fit(width/unit,height/unit);clear()
  }
  // Measured against the page, which holds still. The scene itself is still zooming
  // when it is first come to with Next.
  function clear(){
    const home=page.getBoundingClientRect()
    view.leave(margins(home))
    words=[...document.querySelectorAll('[data-text],.former h2,.socials a,#ways')].map(el=>{const b=el.getBoundingClientRect();return [b.left-home.left,b.top-home.top,b.right-home.left,b.bottom-home.top].map(v=>v/unit)})
    wake()
  }
  // Where the ink of each line is, underline and all, rather than the taller line box.
  function lines(el){
    const range=document.createRange(),style=getComputedStyle(el),em=parseFloat(style.fontSize),context=lines.context??=document.createElement('canvas').getContext('2d')
    range.selectNodeContents(el);context.font=`${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
    const caps=style.textTransform==='uppercase',ink=context.measureText(caps?'H':'dgpH'),under=el.matches('a')||el.querySelector('a')?em*.3:0
    return [...range.getClientRects()].filter(b=>b.width).map(b=>{
      const base=b.top+b.height*ink.fontBoundingBoxAscent/(ink.fontBoundingBoxAscent+ink.fontBoundingBoxDescent)
      return {left:b.left,right:b.right,top:base-ink.actualBoundingBoxAscent,bottom:base+Math.max(under,ink.actualBoundingBoxDescent)}
    })
  }
  // The words are set in the same sheet of type, so the picture leaves their cells
  // blank: the small lines, and the outline of the wordmark's letters.
  function margins(home){
    const {columns,rows,cw,ch,ox,oy,ratio}=view.sheet,fine=4,sketch=document.createElement('canvas')
    sketch.width=columns*fine;sketch.height=rows*fine
    const context=sketch.getContext('2d',{willReadFrequently:true}),x=v=>((v-home.left)*ratio-ox)/cw*fine,y=v=>((v-home.top)*ratio-oy)/ch*fine
    const m=mark.getBoundingClientRect()
    for(const [dx,dy] of [[0,0],[-3,0],[3,0],[0,-2],[0,2],[-2,-2],[2,2],[2,-2],[-2,2]])context.drawImage(mark,x(m.left)+dx,y(m.top)+dy,x(m.right)-x(m.left),y(m.bottom)-y(m.top))
    const box=b=>context.fillRect(x(b.left)-fine,y(b.top)-1.5,x(b.right)-x(b.left)+fine*2,y(b.bottom)-y(b.top)+3)
    box($('ways').getBoundingClientRect());lines(document.querySelector('.current-role')).forEach(box)
    // The block at the bottom is cleared without gaps, each row as wide as the line nearest it.
    const block=[...document.querySelectorAll('.intro,.former h2,.work span,.socials a')].flatMap(lines),top=Math.min(...block.map(b=>y(b.top)))-1.5,foot=Math.max(...block.map(b=>y(b.bottom)))+1.5
    for(let r=0;r<rows;r++){
      if(Math.min(foot,(r+1)*fine)-Math.max(top,r*fine)<fine*.12)continue
      const off=b=>Math.abs((y(b.top)+y(b.bottom))/2-(r+.5)*fine),near=Math.min(...block.map(off)),row=block.filter(b=>off(b)<near+fine*.3)
      const a=Math.min(...row.map(b=>x(b.left))),z=Math.max(...row.map(b=>x(b.right)));context.fillRect(a-fine,r*fine,z-a+fine*2,fine)
    }
    const drawn=context.getImageData(0,0,sketch.width,sketch.height).data,open=new Uint8Array(columns*rows)
    for(let r=0;r<rows;r++)for(let c=0;c<columns;c++){
      let sum=0;for(let i=0;i<fine*fine;i++)sum+=drawn[((r*fine+Math.floor(i/fine))*sketch.width+c*fine+i%fine)*4+3]
      open[r*columns+c]=sum>fine*fine*255*.12?0:255
    }
    // A cell or two caught between letters would only read as dirt.
    const free=open.slice(),shut=(r,c,way)=>{for(let i=1;i<6;i++)if(!free[r*columns+c+i*way])return true;return false}
    for(let r=0;r<rows;r++)for(let c=6;c<columns-6;c++)if(free[r*columns+c]&&shut(r,c,1)&&shut(r,c,-1))open[r*columns+c]=0
    return open
  }

  // The ring lies on the glass, so it leans with it. It opens over anything that can
  // be picked up, and closes a little around what is held. Near the words and the button
  // the ordinary pointer comes back.
  function point(){
    const p=caret||(mouse?pointer:null),room=18/unit
    const held=!!bodies.held,near=!caret&&!held&&!!p&&words.some(([a,b,c,d])=>p.x>a-room&&p.x<c+room&&p.y>b-room&&p.y<d+room)
    field.classList.toggle('near',near);ring.classList.toggle('up',!!p&&!near)
    ring.classList.toggle('held',held);ring.classList.toggle('over',!held&&!caret&&!!p&&!near&&!paused&&!calm&&!!bodies.pick([p.x,p.y],view.see))
    if(p)ring.style.transform=`translate(${p.x*unit}px,${p.y*unit}px) perspective(90px) rotateX(${bodies.lie[1]*24}deg) rotateY(${-bodies.lie[0]*24}deg)`
  }

  // When nothing moves, a few frames are enough for the picture to gather.
  function wake(){still=0;run()}
  function run(){if(awake&&!animation&&!document.hidden)animation=requestAnimationFrame(tick)}
  function tick(now){
    animation=0
    const delta=last?now-last:16;last=now
    if(!paused){
      // The glass leans the way a phone is tipped, or else toward the pointer, except
      // while a hand is on something.
      bodies.lean(caret||(bodies.held||tilt.live?null:pointer),tilt.at)
      if(bodies.held){const [x,y]=view.see([pointer.x,pointer.y],-bodies.held.z);bodies.pull={x:x+press.dx,y:y+press.dy}}
      bodies.step(Math.min(delta/1000,1/30))
    }
    point();view.draw(bodies.list,{rays,tilt:bodies.lie,sunk:bodies.sunk})
    if(delta<80){slow+=delta;frames++}
    // Fewer rays if frames keep running late. The picture gathers over time anyway.
    // A passing stall gets its sharpness back, a slow machine only a few times.
    if(frames===40){late=slow/frames>20?late+1:0;if(late>1&&rays>6){rays=Math.max(6,Math.round(rays*.7));late=0}else if(rays<most&&tries&&slow/frames<17.5){rays=most;tries--};slow=frames=0}
    // Once everything has come to rest there is nothing new to draw.
    if(!paused&&!calm&&!bodies.asleep||still++<30)run();else last=0
  }

  function add(p){
    paused=false
    const body=bodies.add(...view.onto([p.x,p.y]))
    const n=bodies.list.filter(b=>!b.gone).length
    say(`${body.solid.name[0].toUpperCase()+body.solid.name.slice(1)} dropped. ${n} on the glass.`);wake()
  }
  // Two to begin with, clear of the words: a big one, and then a small one.
  function begin(){
    const {width:w,height:h}=bodies,spots=h>w?[[.62,.44],[.3,.63]]:[[.62,.44],[.86,.7]]
    bodies.list=[];bodies.kinds=[];bodies.sizes=[]
    bodies.add(spots[0][0]*w,spots[0][1]*h,{size:1.28})
    bodies.add(spots[1][0]*w,spots[1][1]*h,{size:.62,height:15})
    view.restart();wake()
  }

  const at=e=>{const box=field.getBoundingClientRect();return {x:(e.clientX-box.left)/unit,y:(e.clientY-box.top)/unit}}
  const release=()=>{bodies.drop();press=null}
  field.addEventListener('pointerdown',e=>{
    if(e.button!==0||!e.isPrimary)return
    e.preventDefault();field.focus({preventScroll:true});field.setPointerCapture(e.pointerId)
    caret=null;pointer=at(e);mouse=e.pointerType==='mouse';press={from:pointer,body:paused||calm?null:bodies.pick([pointer.x,pointer.y],view.see),moved:false}
    // With a mouse on bare glass there is nothing to wait for, so it drops at once.
    if(e.pointerType==='mouse'&&!press.body){press.spent=true;add(pointer)}
    wake()
  })
  page.addEventListener('pointermove',e=>{
    if(!awake||!e.isPrimary)return
    if(!press&&e.pointerType!=='mouse')return
    pointer=at(e);mouse=e.pointerType==='mouse';if(mouse)caret=null;point();wake()
    if(press&&!press.moved&&Math.hypot(pointer.x-press.from.x,pointer.y-press.from.y)*unit>7){
      press.moved=true
      const b=press.body
      if(b&&bodies.list.includes(b)&&!b.gone){const [x,y]=view.see([press.from.x,press.from.y],-b.z);press.dx=b.x-x;press.dy=b.y-y;bodies.grab(b)}
    }
  })
  field.addEventListener('pointerup',e=>{
    if(!press||!e.isPrimary)return
    const clicked=!press.moved&&!press.spent;release()
    if(clicked)add(at(e))
    if(e.pointerType!=='mouse')pointer=null
    wake()
  })
  field.addEventListener('pointercancel',()=>{release();pointer=null;wake()})
  page.addEventListener('pointerleave',()=>{if(!press){pointer=null;wake()}})

  const arrows={ArrowRight:[1,0],ArrowLeft:[-1,0],ArrowDown:[0,1],ArrowUp:[0,-1]}
  document.addEventListener('keydown',e=>{
    if(!awake||e.metaKey||e.ctrlKey||e.altKey||e.target.closest?.('a')||[' ','Enter'].includes(e.key)&&e.target.closest?.('button'))return
    if(e.key===' '){e.preventDefault();if(!e.repeat){paused=!paused;say(paused?'Paused':'Running');wake()}return}
    if(e.key.toLowerCase()==='r'&&!e.repeat){release();begin();say('Started again');return}
    if(['Delete','Backspace'].includes(e.key)){e.preventDefault();const b=bodies.list.filter(b=>!b.gone).pop();if(b){bodies.dismiss(b);say(`${b.solid.name} let go`);wake()}return}
    if(e.target!==field)return
    if(arrows[e.key]){
      e.preventDefault();const [x,y]=arrows[e.key],{cw,ch}=view.sheet,k=view.sheet.unit,{x:cx,y:cy}=caret||{x:bodies.width/2,y:bodies.height/2}
      caret={x:Math.max(0,Math.min(bodies.width,cx+x*cw*2/k)),y:Math.max(0,Math.min(bodies.height,cy+y*ch/k))};wake()
    }else if(e.key==='Enter'){e.preventDefault();caret??={x:bodies.width/2,y:bodies.height/2};add(caret)}
    else if(e.key==='Escape'){release();caret=null;wake()}
  })
  field.addEventListener('blur',()=>{caret=null;wake()})
  document.addEventListener('visibilitychange',()=>{cancelAnimationFrame(animation);animation=0;last=0;wake()})
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();cancelAnimationFrame(animation);animation=-1})
  canvas.addEventListener('webglcontextrestored',()=>{animation=0;view=renderer(canvas);layout()})
  layout();begin();view.draw(bodies.list,{rays,tilt:bodies.lie,sunk:bodies.sunk})
  const watch=new ResizeObserver(()=>{clearTimeout(settling);settling=setTimeout(layout,60)})
  for(const el of [field,...document.querySelectorAll('[data-text]')])watch.observe(el)
  if(import.meta.env.DEV)window.glass={bodies,tilt,get view(){return view},get rays(){return rays},add,begin}
  let met=false
  return {
    // Whatever was left here is still here, and falls again.
    enter(){
      awake=true;last=0;tilt.start()
      if(met&&!calm)bodies.again()
      met=true;view.restart();wake()
      return new Promise(done=>setTimeout(done,calm?0:900))
    },
    // Previous may have come or gone since.
    prepare(){clear()},
    // The words have stopped moving by now, so this is where they really are.
    settled(){clear();wake()},
    leave(){release();tilt.stop();pointer=caret=null;point();awake=false;cancelAnimationFrame(animation);animation=0}
  }
}

export async function mount(){
  await Promise.race([document.fonts.ready,new Promise(done=>setTimeout(done,1200))])
  try{return await start()}
  catch(error){
    console.warn('Glass rendering unavailable:',error.message)
    scene.classList.add('failed');return {enter(){},leave(){}}
  }
}
