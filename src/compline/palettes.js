import {mix} from './random.js'

// Six inks from the posters, then a few more pulled in the same shop.
// lit/tread: stone in light, upright and flat. shade/floor: the same in shadow.
// deep: where light has never been. sky runs top, horizon, underneath.
const INKS={
  crimson:{sky:['#4f8d7a','#3a7060','#234a40'],disc:'#e6ebba',body:'moon',lit:'#ea1408',tread:'#f2341c',shade:'#8a0a06',floor:'#6d0806',deep:'#1a0202',line:'#ff8a5e',ink:.42,cloak:['#3b0d0b','#0a0202'],glow:'#ffb35c',falls:'mote'},
  ultramarine:{sky:['#0819d8','#1a43f2','#0c1f9c'],disc:'#eaf3ea',body:'moon',lit:'#70a8e4',tread:'#dadccd',shade:'#1f43a4',floor:'#17328f',deep:'#04060f',line:'#cfe2f2',ink:.22,cloak:['#1b2a5c','#04050b'],glow:'#ffd58a',falls:'mote'},
  bone:{sky:['#4fa7c0','#8ccad0','#5c93a3'],disc:'#fbf4de',body:'sun',lit:'#d9ceb7',tread:'#e9dfc9',shade:'#59646a',floor:'#2c5671',deep:'#0a0c10',line:'#fff6e0',ink:.18,cloak:['#ee2f16','#77100a'],glow:'#ffc46b',falls:'mote'},
  ember:{sky:['#f4a62e','#ee5414','#b93a60'],disc:'#e20a0a',body:'sun',lit:'#7d828c',tread:'#adb0b6',shade:'#393c44',floor:'#2b2d34',deep:'#060607',line:'#d5d7dc',ink:.2,cloak:['#2c2c31','#060607'],glow:'#ff9a3c',falls:'ash'},
  rust:{sky:['#08080a','#16131a','#24272b'],disc:'#c13d1d',body:'planet',lit:'#8d9f95',tread:'#a5b3a6',shade:'#2a2f37',floor:'#36423e',deep:'#0a0809',line:'#d59a88',ink:.62,cloak:['#45444a','#0b0a0d'],glow:'#ff8b52',falls:'ash',stars:1},
  ochre:{sky:['#0e1c27','#3d8092','#8ea5a4'],disc:'#f6e9bc',body:'crescent',lit:'#cbab5e',tread:'#dfc683',shade:'#4d3c25',floor:'#3b3020',deep:'#110c09',line:'#f1dfa4',ink:.2,cloak:['#5a151b','#14070a'],glow:'#ffc060',falls:'leaf',stars:.4,clouds:1},
  rose:{sky:['#8fc0ca','#f4cdb5','#e6a48f'],disc:'#fff5e2',body:'sun',lit:'#f2a68e',tread:'#fbcfb4',shade:'#9b4b5d',floor:'#7b3b56',deep:'#270f26',line:'#fff0dc',ink:.3,cloak:['#2f4468','#101830'],glow:'#ffd9a0',falls:'petal',clouds:.4},
  saffron:{sky:['#eda92f','#f8d474','#d98a3a'],disc:'#fff8df',body:'sun',lit:'#7f52a6',tread:'#ab81cb',shade:'#3d2367',floor:'#311c56',deep:'#0f0820',line:'#e8c8ff',ink:.26,cloak:['#f6f0e2','#9484b4'],glow:'#ffd06b',falls:'mote'},
  verdigris:{sky:['#e2573f','#f4a274','#c44d49'],disc:'#ffecc8',body:'sun',lit:'#50a78b',tread:'#92cdb0',shade:'#15483f',floor:'#103c38',deep:'#04110f',line:'#d5f2dc',ink:.24,cloak:['#2b211c','#090606'],glow:'#ffc27a',falls:'leaf'},
  snow:{sky:['#bcc4c8','#e5e5df','#d3d6d5'],disc:'#d92f1c',body:'sun',lit:'#efede6',tread:'#fbfaf5',shade:'#8b979f',floor:'#a5b0b6',deep:'#1c2127',line:'#4f5961',ink:.45,cloak:['#30323a','#0a0b0e'],glow:'#ffb45e',falls:'snow'},
  umber:{sky:['#0b1826','#22495c','#1a3442'],disc:'#f5edd2',body:'moon',lit:'#d58a3d',tread:'#e3a85f',shade:'#43210f',floor:'#331a0e',deep:'#0a0403',line:'#ffcf8c',ink:.3,cloak:['#9c2a18','#240806'],glow:'#ffb24a',falls:'mote',stars:.7},
  lagoon:{sky:['#101a3a','#5b4a86','#e58f7a'],disc:'#ffe3c0',body:'moon',lit:'#4f93a8',tread:'#8cc3c6',shade:'#1c3a5c',floor:'#17304f',deep:'#060a18',line:'#ffd2bd',ink:.34,cloak:['#e4643f','#6e1f1c'],glow:'#ffbd7e',falls:'mote',stars:.5}
}
export const NAMES=Object.keys(INKS)
// What the words are printed in: pale and dark for the type, then pale and dark for the wordmark, which can carry more colour.
export const WORDS={
  crimson:['#f8f5d6','#1d0503','#faf0b8','#2a0604'],ultramarine:['#f1efd9','#070d3a','#ffe3a3','#0a1668'],bone:['#fff1d2','#3a0b06','#ffe2ae','#64110a'],
  ember:['#ffedd0','#2a0512','#ffdb9e','#4a0620'],rust:['#e3e9da','#1c0f10','#f7cdb4','#3a120a'],ochre:['#f7e6b4','#20110a','#ffdc8c','#3d1118'],
  rose:['#fff0dd','#1c2347','#ffe0bf','#232f66'],saffron:['#f3e4ff','#231046','#ffe59a','#3a1772'],verdigris:['#e6f7df','#06231f','#ffe6b8','#082b26'],
  snow:['#ffeedd','#1b232b','#ffd9c2','#8c160a'],umber:['#ffe6bc','#1f0d05','#ffcf8c','#3b1407'],lagoon:['#fff3e8','#0b1234','#ffdac4','#1b1650']
}

const toLinear=v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4,toDisplay=v=>v<=.0031308?v*12.92:1.055*Math.max(0,v)**(1/2.4)-.055
function lab(hex){
  const [r,g,b]=[1,3,5].map(i=>toLinear(parseInt(hex.slice(i,i+2),16)/255))
  const l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b),m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b),s=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b)
  return [.2104542553*l+.793617785*m-.0040720468*s,1.9779984951*l-2.428592205*m+.4505937099*s,.0259040371*l+.7827717662*m-.808675766*s]
}
export function display([L,A,B],out=[]){
  const l=(L+.3963377774*A+.2158037573*B)**3,m=(L-.1055613458*A-.0638541728*B)**3,s=(L-.0894841775*A-1.291485548*B)**3
  out[0]=toDisplay(4.0767416621*l-3.3077115913*m+.2309699292*s);out[1]=toDisplay(-1.2684380046*l+2.6097574011*m-.3413193965*s);out[2]=toDisplay(-.0041960863*l-.7034186147*m+1.707614701*s)
  return out
}
const turn=([L,A,B],angle,light)=>[L*light,A*Math.cos(angle)-B*Math.sin(angle),A*Math.sin(angle)+B*Math.cos(angle)]

const COLOURS=['sky0','sky1','sky2','disc','lit','tread','shade','floor','deep','line','cloak0','cloak1','glow']
// A pull is one printing of an ink: never quite the same mix twice.
export function pull(name,roll){
  const ink=INKS[name],drift=roll?roll.range(-.07,.07):0,light=roll?roll.range(.97,1.03):1
  const flat={sky0:ink.sky[0],sky1:ink.sky[1],sky2:ink.sky[2],cloak0:ink.cloak[0],cloak1:ink.cloak[1],...ink},lab_={}
  for(const key of COLOURS)lab_[key]=turn(lab(flat[key]),/disc|cloak|glow/.test(key)?drift*.3:drift,/sky|lit/.test(key)?light:1)
  return {name,lab:lab_,ink:ink.ink,body:ink.body,stars:ink.stars||0,clouds:ink.clouds||0,falls:ink.falls}
}
// Halfway between two inks, mixed so the middle stays clean instead of going grey.
export function blend(a,b,t,out={}){
  for(const key of COLOURS){const p=a.lab[key],q=b.lab[key];out[key]=display([mix(p[0],q[0],t),mix(p[1],q[1],t),mix(p[2],q[2],t)],out[key])}
  for(const key of ['ink','stars','clouds'])out[key]=mix(a[key],b[key],t)
  return out
}
export const css=rgb=>'rgb('+rgb.map(v=>Math.round(Math.max(0,Math.min(1,v))*255)).join(' ')+')'
