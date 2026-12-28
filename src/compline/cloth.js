// One robe, cut twice: small for whoever is walking, enormous for the statues.
const TAU=Math.PI*2
// height, half-width, half-depth, set back. Eight heads tall, and most of it cloth.
export const STATURE=2.42
const ROBE=[[0,.45,.47,.09],[.1,.392,.42,.075],[.34,.345,.365,.05],[.75,.305,.31,.028],[1.2,.272,.258,.012],[1.5,.25,.22,.006],[1.72,.222,.188,.006],[1.88,.172,.16,.01],[2,.12,.13,.014]]
const HOOD=[[1.86,.196,.19,.022],[1.94,.152,.158,.024],[2.03,.127,.145,.014],[2.13,.117,.15,.002],[2.22,.107,.146,.004],[2.3,.086,.123,.018],[2.37,.052,.08,.04],[2.405,.026,.042,.056],[2.42,.001,.001,.066]]
const CAPE=[[0,.128,.14,.014],[.14,.176,.168,.014],[.32,.224,.202,.014],[.62,.262,.238,.02],[1,.283,.268,.032]]
function along(table,y){
  let i=1;while(i<table.length-1&&table[i][0]<y)i++
  const a=table[Math.max(0,i-2)],b=table[i-1],c=table[i],d=table[Math.min(table.length-1,i+1)],t=(y-b[0])/(c[0]-b[0])
  return [1,2,3].map(k=>{const v=.5*(2*b[k]+(c[k]-a[k])*t+(2*a[k]-5*b[k]+4*c[k]-d[k])*t*t+(3*b[k]-a[k]-3*c[k]+d[k])*t*t*t);return v})
}
// Heavy cloth hangs in broad rounds with sharp valleys between, no two the same width.
const fold=(angle,y,s)=>{
  const w=angle+.3*Math.sin(angle*2+s)+.17*Math.sin(angle*3-s*1.7)+Math.sin(y*1.5+s)*.09,deep=k=>2*Math.abs(Math.sin(w*k+s))-1
  return .5*deep(3.5)+.32*deep(6)+.18*Math.cos(w*13+s*2.3+y)
}
const rag=(angle,s)=>Math.max(0,.5*Math.sin(angle*3+s)+.35*Math.sin(angle*7+s*2)+.3*Math.sin(angle*17+s*3))
// Rows of points from hem to shoulder. Forward is -z.
export function robe({rows=28,cols=72,seed=1,folds=1,sleeves=0}={}){
  const out=[]
  for(let r=0;r<=rows;r++){
    const y=2*(r/rows)**.94,[rx,rz,back]=along(ROBE,y),deepness=.165*folds*(1-y/2.1)**.6+.004,low=Math.max(0,1-y/.5),ring=[]
    for(let c=0;c<=cols;c++){
      const angle=c/cols*TAU,front=Math.max(0,-Math.cos(angle)),behind=Math.max(0,Math.cos(angle)),crest=fold(angle,y,seed),grow=1+crest*deepness
      // The arms are folded somewhere inside. It drags a little behind.
      const sleeve=sleeves*Math.exp(-(((y-1.33)/.17)**2))*front**1.5*.1,train=behind**2*low**2*.3
      ring.push([Math.sin(angle)*(rx*grow+sleeve),y+rag(angle,seed)*.05*low**3,Math.cos(angle)*(rz*grow+sleeve)+back+train,Math.max(0,-crest)*Math.min(1,.35+(2-y)*.6)])
    }
    out.push(ring)
  }
  return out
}
// A short cape under the hood, worn at its edge.
export function cape({rows=9,cols=72,seed=1}={}){
  const out=[]
  for(let r=rows;r>=0;r--){
    const t=r/rows,[rx,rz,back]=along(CAPE,t),ring=[]
    for(let c=0;c<=cols;c++){
      const angle=c/cols*TAU,behind=.5+.5*Math.cos(angle),drop=.5+.17*behind+.07*Math.sin(angle*3+seed*2)+rag(angle,seed+2)*.07,crest=fold(angle,.6*t,seed+3),grow=1+crest*.075*t**1.3
      ring.push([Math.sin(angle)*rx*grow,2.03-drop*t**1.25,Math.cos(angle)*rz*grow+back,Math.max(0,-crest)*t*.8])
    }
    out.push(ring)
  }
  return out
}
export function hood({rows=18,cols=40,seed=1}={}){
  const out=[]
  for(let r=0;r<=rows;r++){
    const y=1.86+(STATURE-1.86)*(r/rows)**.9,[rx,rz,back]=along(HOOD,y),ring=[]
    for(let c=0;c<=cols;c++){
      // Open at the front, deep enough that there is nothing to see. Slack at the nape.
      const angle=c/cols*TAU,front=Math.max(0,-Math.cos(angle)),open=Math.min(1,Math.max(0,(front-.74)/.12))*Math.exp(-(((y-2.13)/.115)**4)),slack=Math.max(0,Math.cos(angle))*Math.exp(-(((y-2.02)/.07)**2))*.03,crease=.045*Math.sin(angle*4+seed+y*17)*(1-front)*(1-(r/rows)**3)
      ring.push([Math.sin(angle)*rx*(1+crease),y,Math.cos(angle)*(rz*(1-.5*open)+slack+front**6*(1-open)*.016)+back])
    }
    out.push(ring)
  }
  return out
}
// The dark where a face would be.
export function face({rows=8,cols=14}={}){
  const out=[]
  for(let r=0;r<=rows;r++){const a=r/rows*Math.PI,ring=[];for(let c=0;c<=cols;c++){const b=c/cols*TAU;ring.push([Math.sin(a)*Math.sin(b)*.085,2.125-Math.cos(a)*.118,-.058+Math.sin(a)*Math.cos(b)*.058])}out.push(ring)}
  return out
}
