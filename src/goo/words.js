// A map of where the type sits, so whatever runs underneath can make way for it.
// Red is the wordmark itself, green a close halo round the small type, blue a
// wider one, and alpha a soft halo that follows the wordmark's letters.
const DENSITY=40
function blur(from,width,height,radius){
  let a=from,b=new Float32Array(a.length)
  for(let turn=0;turn<3;turn++)for(const [step,lines,length,jump] of [[1,height,width,width],[width,width,height,1]]){
    for(let l=0;l<lines;l++){
      const at=l*jump;let sum=0
      for(let i=-radius;i<=radius;i++)if(i>=0&&i<length)sum+=a[at+i*step]
      for(let i=0;i<length;i++){
        b[at+i*step]=sum/(radius*2+1)
        if(i-radius>=0)sum-=a[at+(i-radius)*step]
        if(i+radius+1<length)sum+=a[at+(i+radius+1)*step]
      }
    }
    ;[a,b]=[b,a===from?new Float32Array(a.length):a]
  }
  return a
}
export async function chart(image,mark,lines,texts,sheet){
  try{await image.decode()}catch{return null}
  const {page}=sheet,width=Math.round((page.x1-page.x0)*DENSITY),height=Math.round((page.y1-page.y0)*DENSITY)
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height
  const context=canvas.getContext('2d',{willReadFrequently:true}),put=b=>[(b.x0-page.x0)*DENSITY,(b.y0-page.y0)*DENSITY,(b.x1-b.x0)*DENSITY,(b.y1-b.y0)*DENSITY]
  context.drawImage(image,...put(mark))
  const alpha=()=>{const p=context.getImageData(0,0,width,height).data,out=new Float32Array(width*height);for(let i=0;i<out.length;i++)out[i]=p[i*4+3]/255;return out}
  const letters=alpha()
  context.clearRect(0,0,width,height);context.fillStyle='#000'
  for(const b of lines)context.fillRect(...put(b))
  const all=alpha(),near=blur(all,width,height,Math.round(DENSITY*.09)),wide=blur(all,width,height,Math.round(DENSITY*.26)),far=blur(letters,width,height,Math.round(DENSITY*.2)),data=new Uint8Array(width*height*4)
  for(let i=0;i<all.length;i++){data[i*4]=letters[i]*255;data[i*4+1]=near[i]*255;data[i*4+2]=wide[i]*255;data[i*4+3]=far[i]*255}
  return {data,width,height,cut:cut(image,texts,sheet)}
}
// Every letter at full resolution, set exactly where the page sets it, so type can
// be cut cleanly out of the metal.
function cut(image,texts,sheet){
  const home=image.closest('main').getBoundingClientRect(),sharp=devicePixelRatio||1,mark=image.getBoundingClientRect(),letters=[]
  for(const el of texts){
    const walk=document.createTreeWalker(el,NodeFilter.SHOW_TEXT),range=document.createRange()
    for(let node;node=walk.nextNode();){
      const style=getComputedStyle(node.parentElement),font=`${style.fontWeight} ${style.fontSize} ${style.fontFamily}`,upper=style.textTransform==='uppercase'
      for(let i=0;i<node.length;i++){
        if(!node.data[i].trim())continue
        range.setStart(node,i);range.setEnd(node,i+1);const b=range.getBoundingClientRect()
        if(b.width)letters.push({b,font,text:upper?node.data[i].toUpperCase():node.data[i]})
      }
    }
  }
  const all=[mark,...letters.map(l=>l.b)],x0=Math.floor(Math.min(...all.map(b=>b.left)))-2,y0=Math.floor(Math.min(...all.map(b=>b.top)))-2
  const x1=Math.ceil(Math.max(...all.map(b=>b.right)))+2,y1=Math.ceil(Math.max(...all.map(b=>b.bottom)))+2
  const canvas=document.createElement('canvas');canvas.width=Math.round((x1-x0)*sharp);canvas.height=Math.round((y1-y0)*sharp)
  const context=canvas.getContext('2d');context.setTransform(canvas.width/(x1-x0),0,0,canvas.height/(y1-y0),0,0);context.translate(-x0,-y0)
  context.drawImage(image,mark.left,mark.top,mark.width,mark.height)
  for(const {b,font,text} of letters){
    context.font=font;const {fontBoundingBoxAscent:up,fontBoundingBoxDescent:down}=context.measureText(text)
    context.fillText(text,b.left,b.top+(b.height-up-down)/2+up)
  }
  const world=(x,y)=>[(x-home.left-sheet.ox)/sheet.unit,(y-home.top-sheet.oy)/sheet.unit]
  return {canvas,box:[...world(x0,y0),...world(x1,y1)]}
}
