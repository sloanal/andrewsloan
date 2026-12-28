import {fits,depth} from './belt.js'

// Ways to begin, all one family: equal circles on a strict 5 by 8 lattice, some
// solid and some empty, tied together by the gaps between them. Straight runs
// draw out to a hair where they pass between empty circles and open into long
// wedges where they leave.
//
// Each is a list of lattice places, clockwise, + for a lobe and - for a hollow.
// The first number counts across the short side of the page, the second along the
// long side, so one drawing serves both wide pages and tall ones. A slash starts a
// separate blob. Those marked clear leave the wordmark alone.
export const SHAPES=[
  {name:'Tangent',path:'+20 -21 -23 -33 +43 -34 +27 -24 +14 +03 -13'},
  {name:'Gantry',clear:true,path:'+01 +22 -23 -24 -33 +40 -43 +44 -15 +06 -12'},
  {name:'Trestle',path:'+00 -12 -22 +20 +32 -13 -33 +43 -24 +27 +15 -02'},
  {name:'Spindle',clear:true,path:'+43 -24 +06 -13 +02 -12 -32 -31 +30 -41'},
  {name:'Pair',clear:true,path:'+20 -31 +40 -42 +44 -32 +21 / +05 +12 -14 +24 -15'}
]
// Sheets the lattice is drawn on. Wide ones run it right to left, so the busy end
// sits clear of the words and the long arms reach back toward them.
const WIDE={w:10,h:6.25,r:.52,at:(a,b)=>[1.02+(7-b)*1.14,.68+a*1.2]}
const TALL={w:5,h:10,r:.425,at:(a,b)=>[.56+a*.97,1.62+b*.99]}

const random=seed=>()=>{seed=seed+0x6d2b79f5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296}

// How far the goo stays from the wordmark and the line under it. Negative is over it.
export function clearance(belt,text){
  let near=Infinity
  for(const b of text.slice(0,2))for(let i=0;i<=16;i++)for(let j=0;j<=4;j++)near=Math.min(near,-depth(belt,b.x0+(b.x1-b.x0)*i/16,b.y0+(b.y1-b.y0)*j/4))
  return near
}
// Where the words sit above or among the goo, slide the drawing up or down by as
// little as it takes to clear them, or failing that turn it over.
const ROOM=.15
function sidestep(discs,{page,text}){
  const middle=page.y0+page.y1,bodies=[...new Set(discs.map(d=>d.body))]
  const over=bodies.flatMap(b=>discs.filter(d=>d.body===b).reverse().map(d=>({...d,y:middle-d.y})))
  let best=discs,most=-Infinity
  for(const drawn of [discs,over]){
    const lobes=drawn.filter(d=>d.side>0),up=Math.min(0,page.y0-Math.min(...lobes.map(d=>d.y-d.r))),down=Math.max(0,page.y1-Math.max(...lobes.map(d=>d.y+d.r)))
    for(let k=0;k<=30;k++)for(const dy of k?[k*.1,-k*.1]:[0]){
      if(dy<up||dy>down)continue
      const moved=drawn.map(d=>({...d,y:d.y+dy})),near=clearance(fits(moved),text)
      if(near>=ROOM)return moved
      if(near>most){most=near;best=moved}
    }
  }
  return best
}

export function arrange(sheet,index){
  const discs=place(sheet,index)
  return SHAPES[index%SHAPES.length].clear?sidestep(discs,sheet):discs
}
function place({page},index){
  const {path}=SHAPES[index%SHAPES.length],w=page.x1-page.x0,h=page.y1-page.y0
  const tall=w/h<.95,sheet=tall?TALL:WIDE,base=Math.min(w/sheet.w,h/sheet.h),roll=random(index+1)
  const draw=(most,thin)=>{
    // Fill the page, but never stretch the lattice far from its own proportions.
    const sx=Math.min(w/sheet.w,base*most),sy=Math.min(h/sheet.h,base*most)
    // Anything left over goes to the side away from the words.
    const ox=page.x0+(w-sheet.w*sx)*(tall?.5:.62),oy=page.y0+(h-sheet.h*sy)*.5
    return path.split(' / ').flatMap((part,body)=>part.split(' ').map(([side,a,b])=>{
      const [x,y]=sheet.at(+a,+b);return {x:ox+x*sx,y:oy+y*sy,r:sheet.r*base*thin,side:side==='+'?1:-1,body}
    }))
  }
  // Keep the lattice exact for as long as possible, and only then ease it apart.
  for(const thin of [1,.96,.92,.88])for(const most of [1.22,1.12,1.04,1]){const discs=draw(most,thin);if(fits(discs))return discs}
  const drawn=draw(1.1,.9)
  for(let tries=1;tries<700;tries++){
    const loose=tries/700,discs=drawn.map(d=>({...d,x:d.x+(roll()-.5)*loose*.8,y:d.y+(roll()-.5)*loose*.8,r:d.r*(1-roll()*loose*.4)}))
    if(fits(discs))return discs
  }
  const x=(page.x0+page.x1)/2,y=(page.y0+page.y1)/2,r=Math.min(w,h)*.2
  return [[-.6,-1,.7],[1,0,.8],[-.6,1,.7]].map(([a,b,c])=>({x:x+a*r,y:y+b*r,r:r*c,side:1,body:0}))
}
