import {WIDE,TALL} from './press.js'
import {WORDS,css} from './palettes.js'
import {clamp,damp} from './random.js'

// The words never move, so the picture has to come to them. This looks at a thumbnail of
// what is behind each block of type, picks the scene's dark ink or its pale one, and says how much more of the
// background's own ink it would take to read easily.
const DARKEST=.54,PALEST=.41   // as display values: pale needs it below, dark above
const DARK=.11,PALE=.88   // how far the extra ink goes
// How bright it looks, reds included.
const bright=(r,g,b)=>(.2126*r**2.2+.7152*g**2.2+.0722*b**2.2)**.4545,tone=(px,i)=>bright(px[i]/255,px[i+1]/255,px[i+2]/255)
export class Legible{
  constructor(press){this.press=press;this.blocks=['top','foot','next','tools'].map(name=>({name,rect:null,ink:false,want:0,burn:0,mean:[.1,.1,.1],plate:[.05,.05,.06]}));this.blocks[2].els=[...document.querySelectorAll('#ways button')];this.blocks[3].els=[...document.querySelectorAll('#compline-tools button,#compline-cursor')]}
  place(rects,w,h,tall){
    this.w=w;this.h=h;this.tall=tall;this.blocks.forEach((b,i)=>b.rect=rects[i]);const p=this.press.print.uniforms
    this.blocks.forEach((b,i)=>{const [x0,y0,x1,y1]=b.rect;if(i===2)return p.uWord.value[2].set(x0,h-y1,w*2,h*2);if(i===3)return p.uWord.value[3].set(x0,-h,w*2,h-y0);p.uWord.value[i].set(tall?-9:-w,h-y1,tall?w*2:x1,h-y0)})
    p.uReach.value.set(tall?w*.5:Math.max(100,w*.17),Math.max(80,h*(tall?.16:.22)))
  }
  // How much ink a block would need, dark or pale, to carry the type. Judged by its worst corner.
  weigh(px,{name,rect:[x0,y0,x1,y1]}){
    // Next is small enough for one branch to spoil, so it is held to a harder test.
    const small=name==='next'||name==='tools',fine=name==='next'?1.7:small?.9:.6;if(small){x0-=8;x1+=8;y0-=8;y1+=8}
    const a=clamp(Math.floor(x0/this.w*WIDE),0,WIDE-1),b=clamp(Math.ceil(x1/this.w*WIDE),a+1,WIDE),c=clamp(Math.floor((1-y1/this.h)*TALL),0,TALL-1),d=clamp(Math.ceil((1-y0/this.h)*TALL),c+1,TALL),all=[]
    for(let j=c;j<d;j++)for(let i=a;i<b;i++)all.push((j*WIDE+i)*4)
    // Texture counts: a cell is as dark as its darks and as pale as its pales.
    const rank=k=>all.map(i=>tone(px,i)+k*px[i+3]/255).sort((p,q)=>p-q),at=(list,k)=>list[Math.min(list.length-1,Math.floor(list.length*k))],hi=at(rank(fine),.975),lo=at(rank(-fine),.025)
    // Two colours can be equally bright and still make a mess behind a letter.
    const mean=[0,1,2].map(k=>all.reduce((s,i)=>s+px[i+k],0)/all.length),stir=all.reduce((s,i)=>s+Math.hypot(px[i]-mean[0],px[i+1]-mean[1],px[i+2]-mean[2]),0)/all.length/255
    const spread=(hi-lo)*.5+stir*1.3,calm=clamp((spread-.3)*1.3,0,.7)
    return {cream:Math.max(calm,hi<=PALEST?0:clamp(1.2*(hi-PALEST)/Math.max(.05,hi-DARK))),ink:Math.max(calm,lo>=DARKEST?0:clamp(1.2*(DARKEST-lo)/Math.max(.05,PALE-lo))),spread,all,mid:all.reduce((s,i)=>s+tone(px,i),0)/all.length}
  }
  // One ink for both blocks, unless the picture can carry two. The further the backing is from what is there, the worse.
  settle(px){
    const w=this.blocks.map(b=>this.weigh(px,b)),[t,f]=w,far=(v,ink)=>Math.abs((ink?PALE:DARK)-v.mid),ways=[[false,false],[true,true],[false,true],[true,false]].map(([a,b])=>{const p=a?t.ink:t.cream,q=b?f.ink:f.cream;return {inks:[a,b],needs:[p,q],cost:2.4*(p*far(t,a)+q*far(f,b))+Math.max(p,q)*.8+.3*Math.min(p,q)+(a!==b?.06+p+q:0)}})
    return {w,ways}
  }
  // Lower is calmer. Nothing at all means the picture carries the words by itself.
  score(px){const {w,ways}=this.settle(px),best=ways.reduce((p,q)=>q.cost<p.cost?q:p);this.best=[...best.inks,...[0,1].map(i=>this.tall&&best.needs[i]>.02?best.inks[i]:w[i+2].ink<w[i+2].cream)];return best.cost*1.7+(w[0].spread+w[1].spread)*.42+Math.min(w[2].ink,w[2].cream)*.3}
  // The walker keeps clear of the type, the buttons and the edges.
  crowd({x,y}){const u=(x+1)/2,v=(1-y)/2,l=this.tall?.08:Math.min(.5,(this.blocks[1].rect[2]+40)/this.w);return clamp((l-u)*4,0,.6)+clamp((u-.93)*6,0,.6)+(this.tall?clamp((v-.72)*5,0,.8):clamp((v-.9)*8,0,.6)+(u>.86?clamp((v-.8)*4,0,.5):0))}
  // On the way somewhere, it already knows how that place will want them, so it need only change its mind once.
  look(px,sure=false,moving=false,ahead=null){
    const {w,ways}=this.settle(px),[a,b,next,tools]=this.blocks;if(ahead)for(const v of ways)if(v.inks[0]!==ahead[0]||v.inks[1]!==ahead[1])v.cost+=1.1
    // A colour once chosen is kept a good while.
    const held=k=>moving&&(k.age||0)<7,now=ways.find(v=>v.inks[0]===a.ink&&v.inks[1]===b.ink),best=ways.reduce((p,q)=>q.cost<p.cost?q:p),pick=sure||!held(a)&&!held(b)&&best.cost<now.cost-(moving?.9:.2)?best:now
    a.ink=pick.inks[0];b.ink=pick.inks[1];[a.want,b.want]=pick.needs.map(v=>moving?v*.6:v);[next,tools].forEach((k,i)=>{
      // While everything moves, the buttons stand on a scrap of paper and change ink once at most, for where they are going.
      const n=w[i+2],slack=sure?0:.15;if(moving){if(ahead)k.ink=ahead[i+2]}else if(k.ink?n.cream<n.ink-slack:n.ink<n.cream-slack)k.ink=!k.ink
      k.want=moving?.94:clamp(1.6*(k.ink?n.ink:n.cream))})
    this.blocks.forEach((b,i)=>{b.spread=w[i].spread;const side=w[i].all.sort((p,q)=>tone(px,p)-tone(px,q)),half=side.length>>1,part=b.ink?side.slice(half):side.slice(0,half+1);b.mean=[0,1,2].map(k=>part.reduce((s,i)=>s+px[i+k],0)/part.length/255)})
    // On a narrow page the bands behind the words run the whole way across, buttons included.
    if(this.tall&&!moving)for(const [k,by,n] of [[next,a,w[2]],[tools,b,w[3]]])if(by.want>.02&&k.ink!==by.ink){k.ink=by.ink;k.want=clamp(1.6*(k.ink?n.ink:n.cream))}
  }
  // The same colour that is there already, printed heavier or washed out: never a new one.
  plate({mean:c,ink,els}){const l=bright(...c),k=ink?clamp(((els?.74:PALE)-l)/Math.max(.02,1-l)):Math.min(1,(els?.22:DARK)/Math.max(.01,l));return c.map(v=>ink?v+(1-v)*k:v*k)}
  // The words take their colour from wherever they are.
  dress(name,root){if(this.worn===name)return;this.worn=name;['pale','dark','markpale','markdark'].forEach((k,i)=>root.style.setProperty('--compline-'+k,WORDS[name][i]))}
  step(dt,root){
    const p=this.press.print.uniforms,worn=WORDS[this.worn]
    this.blocks.forEach((b,i)=>{
      const small=i>1,to=this.plate(b),k=b.burn<.02?1:damp(2,dt);b.age=(b.age||0)+dt;b.burn+=(b.want-b.burn)*damp(b.want>b.burn?1.9:.9,dt);b.plate=b.plate.map((v,j)=>v+(to[j]-v)*k);p.uBurn.value.setComponent(i,small?0:b.burn);p.uPlate.value[i].setRGB(...b.plate)
      if(b.shown!==b.ink){b.shown=b.ink;b.age=0;if(!small)root.style.setProperty(`--compline-${b.name}`,`var(--compline-${b.ink?'dark':'pale'})`);if(i===0)root.style.setProperty('--compline-mark',`var(--compline-mark${b.ink?'dark':'pale'})`)}
      if(!small||!worn)return
      const hue=[1,3,5].map(q=>parseInt(worn[b.ink?1:0].slice(q,q+2),16)/255),f=damp(1.8,dt),was=b.style;b.hue=b.hue?b.hue.map((v,j)=>v+(hue[j]-v)*f):hue
      b.style=css(b.hue)+'|'+css(b.plate).replace(')',` / ${b.burn.toFixed(2)})`)+'|'+css(to);if(b.style===was)return
      const [word,paper,under]=b.style.split('|');for(const el of b.els){el.style.setProperty('--compline-word',word);el.style.setProperty('--compline-paper',paper);el.style.setProperty('--compline-under',under)}
    })
  }
}
