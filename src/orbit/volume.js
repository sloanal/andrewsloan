// Both renderers read the same Cartesian volumes. Image scanlines store successive
// Z slices so the browser can decode them without a library or a GPU readback.
export async function loadVolume(url,height){
  const image=new Image();image.src=url;await image.decode()
  const canvas=document.createElement('canvas')
  canvas.width=image.width;canvas.height=image.height
  const ctx=canvas.getContext('2d',{willReadFrequently:true})
  ctx.drawImage(image,0,0)
  const data=ctx.getImageData(0,0,image.width,image.height).data
  return {width:image.width,height,depth:image.height/height,data}
}
export function sampleVolume(volume,u,v,w,out){
  const {width,height,depth,data}=volume
  const x=Math.max(0,Math.min(width-1.001,u*width-.5))
  const y=Math.max(0,Math.min(height-1.001,v*height-.5))
  const z=Math.max(0,Math.min(depth-1.001,w*depth-.5))
  const ix=x|0,iy=y|0,iz=z|0,fx=x-ix,fy=y-iy,fz=z-iz
  const row=width*4,slice=row*height,i=(iz*height*width+iy*width+ix)*4
  const a=(1-fx)*(1-fy),b=fx*(1-fy),c=(1-fx)*fy,d=fx*fy
  for(let k=0;k<3;k++){
    const j=i+k,s=j+slice
    out[k]=((data[j]*a+data[j+4]*b+data[j+row]*c+data[j+row+4]*d)*(1-fz)
     +(data[s]*a+data[s+4]*b+data[s+row]*c+data[s+row+4]*d)*fz)/255
  }
  return out
}
