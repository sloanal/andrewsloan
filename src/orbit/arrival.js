// Constant angular speed through the fade, followed by a smooth stop.
// Integrating the speed curve keeps both velocity and acceleration continuous.
export function approachTravel(t){
  const cruise=.4
  const u=Math.max(0,(t-cruise)/(1-cruise))
  return (Math.min(t,cruise)+(1-cruise)*(u-u**3+.5*u**4))/((1+cruise)*.5)
}

function arrowhead(ctx,x,y,direction,size){
  ctx.save();ctx.translate(x,y);ctx.rotate(direction)
  ctx.beginPath();ctx.moveTo(-4.6*size,-2.6*size);ctx.lineTo(0,0)
  ctx.lineTo(-4.6*size,2.6*size);ctx.stroke();ctx.restore()
}

function drawCue(ink,stage,progress,touch,strokeWidth){
  const dpr=Math.min(devicePixelRatio||1,2),w=Math.round(36*dpr),h=Math.round(60*dpr)
  if(ink.width!==w||ink.height!==h){ink.width=w;ink.height=h}
  const ctx=ink.getContext('2d')
  ctx.setTransform(w/36,0,0,h/60,0,0);ctx.clearRect(0,0,36,60)
  ctx.strokeStyle='white';ctx.lineWidth=strokeWidth;ctx.lineCap='round';ctx.lineJoin='round'
  const head=Math.min(1,progress*10)
  if(stage==='axis'){
    const angle=-Math.PI/2+progress*Math.PI,radius=27.5,cx=4.8,cy=30
    ctx.beginPath();ctx.arc(cx,cy,radius,-Math.PI/2,angle);ctx.stroke()
    arrowhead(ctx,cx+radius*Math.cos(angle),cy+radius*Math.sin(angle),angle+Math.PI/2,head)
  }else if(stage==='scroll'){
    for(const x of [12,24]){
      const up=touch&&x===12,start=touch?30:13
      const y=start+(up?-1:1)*(touch?18:32)*progress
      ctx.beginPath();ctx.moveTo(x,start);ctx.lineTo(x,y);ctx.stroke()
      arrowhead(ctx,x,y,up?-Math.PI/2:Math.PI/2,head)
    }
  }else{
    const pull=Math.min(1,Math.max(0,(progress-.25)/.75)),x=7+21*pull,y=17+22*pull
    ctx.beginPath();ctx.arc(7,17,3.6,0,Math.PI*2* Math.min(1,progress*4));ctx.stroke()
    if(pull>0){
      ctx.setLineDash([1,3]);ctx.beginPath();ctx.moveTo(7,17);ctx.lineTo(x,y);ctx.stroke();ctx.setLineDash([])
    }
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+2,y+10);ctx.lineTo(x+5,y+7)
    ctx.lineTo(x+9,y+6);ctx.closePath();ctx.stroke()
  }
}

export function gestureHints(exposeCue,reduced){
  const ink=document.querySelector('#cue-ink'),cue=ink.parentElement,label=cue.querySelector('.cue-caption')
  const axis=document.querySelector('#axis-x'),svg=axis.ownerSVGElement
  const strokeWidth=parseFloat(getComputedStyle(axis).strokeWidth)*svg.clientWidth/svg.viewBox.baseVal.width
  const touch=matchMedia('(pointer: coarse)').matches
  let stage='axis',shown=false,animation=0,elapsed=0,previous=0
  function render(now){
    elapsed+=previous?now-previous:0;previous=now
    const cycle=1650,drawTime=1100
    const phase=elapsed%cycle
    const progress=reduced?1:Math.min(1,phase/drawTime)
    drawCue(ink,stage,progress,touch,strokeWidth);exposeCue?.(ink)
    const opacity=reduced?1:Math.min(1,phase/65,(cycle-phase)/180)
    ink.style.opacity=String(opacity)
    const hdr=cue.querySelector('#cue-light')
    if(hdr)hdr.style.opacity=ink.style.opacity
    label.hidden=stage==='axis'||(!reduced&&elapsed<drawTime)
    if(!reduced)animation=requestAnimationFrame(render)
  }
  function show(){
    shown=true;cancelAnimationFrame(animation)
    cue.dataset.step=stage;cue.hidden=stage==='done'
    if(cue.hidden)return
    label.textContent=stage==='scroll'?(touch?'pinch':'scroll'):(touch?'touch + drag':'click + drag')
    label.hidden=true;elapsed=0;previous=0;render(performance.now())
  }
  document.addEventListener('visibilitychange',()=>{previous=0})
  return {show,complete(action){
    if(action!==stage)return
    stage=stage==='axis'?'scroll':stage==='scroll'?'drag':'done'
    if(shown)show()
  }}
}

export async function revealProfile(hints){
  const root=document.documentElement
  root.dataset.arrival='profile'
  const elements=document.querySelectorAll('.signature,.current-role,.archive-intro,.former,.socials,#compass')
  // Wait for the text's actual final frame, including its stagger.
  await Promise.allSettled(Array.from(elements).flatMap(el=>el.getAnimations().map(a=>a.finished)))
  await new Promise(resolve=>setTimeout(resolve,1000))
  hints.show()
}
