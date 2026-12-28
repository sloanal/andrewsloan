import {fits} from './belt.js'

// Ways to begin, all one family: equal circles on a strict 5 by 8 lattice, some
// solid and some empty, tied together by the gaps between them. Straight runs
// draw out to a hair where they pass between empty circles and open into long
// wedges where they leave.
//
// Each is a list of lattice places, clockwise, + for a lobe and - for a hollow.
// The first number counts across the short side of the page, the second along the
// long side, so one drawing serves both wide pages and tall ones. A slash starts a
// separate blob.
export const SHAPES=[
  {name:'Tangent',path:'+20 -21 -23 -33 +43 -34 +27 -24 +14 +03 -13'},
  {name:'Trestle',path:'+00 -12 -22 +20 +32 -13 -33 +43 -24 +27 +15 -02'},
  {name:'Spindle',path:'+42 -33 -24 +27 -13 +02 -12 -32 -31 +30 -41'},
  {name:'Pair',path:'+20 -31 +41 -32 +34 -22 +21 / +27 -14 +05 +12 -25'},
  {name:'Gantry',path:'+01 +22 -23 -24 -33 +40 -43 +44 -25 +27 -12'}
]
// Sheets the lattice is drawn on. Wide ones run it right to left, so the busy end
// sits clear of the words and the long arms reach back toward them.
const WIDE={w:10,h:6.25,r:.52,at:(a,b)=>[1.02+(7-b)*1.14,.68+a*1.2]}
const TALL={w:5,h:10,r:.425,at:(a,b)=>[.56+a*.97,1.62+b*.99]}

const random=seed=>()=>{seed=seed+0x6d2b79f5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296}

export function arrange({page},index){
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
