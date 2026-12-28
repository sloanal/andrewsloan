import {dice} from './random.js'

// What happens to a print: carried about, pinned up, rubbed. Its folds are not here: those belong to the world.
// Red is ink lost, green is grime. Drawn once for each size of page.
export function wear(canvas,w,h,ratio){
  const roll=dice('wear'),c=canvas.getContext('2d'),W=canvas.width=Math.round(w*ratio),H=canvas.height=Math.round(h*ratio),area=w*h
  c.setTransform(1,0,0,1,0,0);c.globalCompositeOperation='source-over';c.fillStyle='#000';c.fillRect(0,0,W,H);c.scale(W/w,H/h);c.globalCompositeOperation='lighter';c.lineCap='round'
  const bell=()=>(roll()+roll()+roll()-1.5)/1.5,red=a=>`rgba(255,0,0,${a})`,green=a=>`rgba(0,255,0,${a})`
  // A flake is never round.
  const flake=(x,y,r,ink)=>{c.fillStyle=ink;c.beginPath();const n=4+Math.floor(roll()*3),o=roll()*6.28;for(let i=0;i<n;i++){const a=o+i/n*6.28,d=r*roll.range(.45,1.25);c.lineTo(x+Math.cos(a)*d,y+Math.sin(a)*d*.8)}c.fill()}
  // Rubbed patches, all dragged one way.
  for(let i=0;i<Math.round(area/82000)+4;i++){const x=roll()*w,y=roll()*h,a=roll.range(-.5,.3),long=roll.range(26,120),thick=roll.range(5,24),n=roll.int(40,150);for(let k=0;k<n;k++){const u=bell()*long,v=bell()*thick,px=x+u*Math.cos(a)-v*Math.sin(a),py=y+u*Math.sin(a)+v*Math.cos(a);if(roll.chance(.75))flake(px,py,roll.range(.2,.95),red(roll.range(.15,.6)));else{c.strokeStyle=red(roll.range(.1,.35));c.lineWidth=.45;c.beginPath();c.moveTo(px,py);c.lineTo(px+Math.cos(a)*roll.range(3,16),py+Math.sin(a)*roll.range(3,16));c.stroke()}}}
  // Scratches, and a few stray hairs.
  for(let i=0;i<Math.round(area/110000)+5;i++){let x=roll()*w,y=roll()*h,a=roll.range(-1,1)+(roll.chance(.5)?1.57:0);const n=roll.int(8,40);for(let k=0;k<n;k++){const l=roll.range(4,13),u=x+Math.cos(a)*l,v=y+Math.sin(a)*l;if(roll.chance(.72)){c.strokeStyle=red(roll.range(.08,.4));c.lineWidth=roll.range(.3,.7);c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke()}x=u;y=v;a+=roll.range(-.03,.03)}}
  for(let i=0;i<Math.round(area/260000)+2;i++){let x=roll()*w,y=roll()*h,a=roll()*6.28,b=roll.range(-.3,.3);c.strokeStyle=roll.chance(.5)?red(.4):green(.7);c.lineWidth=.6;c.beginPath();c.moveTo(x,y);for(let k=0;k<14;k++){a+=b+roll.range(-.2,.2);x+=Math.cos(a)*2.4;y+=Math.sin(a)*2.4;c.lineTo(x,y)}c.stroke()}
  // Dust, everywhere, pale and dark.
  for(let i=0;i<area/620;i++)flake(roll()*w,roll()*h,.22+roll()**5*1.35,roll.chance(.68)?red(roll.range(.12,.62)):green(roll.range(.3,.9)))
  // The edges are handled most.
  for(let i=0;i<(w+h)*1.1;i++){const t=roll(),d=roll()**4*15,side=roll.int(0,3),[x,y]=side===0?[t*w,d]:side===1?[t*w,h-d]:side===2?[d,t*h]:[w-d,t*h];flake(x,y,roll.range(.3,1.7),red(roll.range(.2,.85)*(1-d/19)))}
  return canvas
}
