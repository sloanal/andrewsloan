import {EXTENT,CRESCENT_SAMPLES} from './optics.js'
import {loadVolume} from './volume.js'
import {trailRenderer} from './trails.js'
import {quad,sphere,gaussian,dust,print} from './shaders.js'

function shaderLight(canvas,medium){
  const gl=canvas.getContext('webgl2',{alpha:true,premultipliedAlpha:true,depth:false,stencil:false,antialias:false,powerPreference:'low-power'})
  if(!gl)throw Error('No WebGL2 context')
  function compile(type,source){
    const shader=gl.createShader(type);gl.shaderSource(shader,source);gl.compileShader(shader)
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader))
    return shader
  }
  const vertex=compile(gl.VERTEX_SHADER,quad)
  function program(source,customVertex){
    const id=gl.createProgram(),frag=compile(gl.FRAGMENT_SHADER,source)
    const vert=customVertex?compile(gl.VERTEX_SHADER,customVertex):vertex
    gl.attachShader(id,vert);gl.attachShader(id,frag);gl.linkProgram(id);gl.deleteShader(frag)
    if(customVertex)gl.deleteShader(vert)
    if(!gl.getProgramParameter(id,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(id))
    const locations={}
    for(let i=0;i<gl.getProgramParameter(id,gl.ACTIVE_UNIFORMS);i++){
      const {name}=gl.getActiveUniform(id,i);locations[name]=gl.getUniformLocation(id,name)
    }
    return {id,...locations}
  }
  const bodies=program(sphere),cloud=program(dust),finish=program(print)
  const blur=program(gaussian)
  const drawTrails=trailRenderer(gl,program)
  gl.deleteShader(vertex)
  function texture(unit,target){
    const tex=gl.createTexture()
    gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(target,tex)
    gl.texParameteri(target,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE)
    gl.texParameteri(target,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
    gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
    gl.texParameteri(target,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
    return tex
  }
  texture(0,gl.TEXTURE_2D)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT)
  gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,CRESCENT_SAMPLES,1,0,gl.RED,gl.UNSIGNED_BYTE,null)
  texture(1,gl.TEXTURE_3D)
  gl.texParameteri(gl.TEXTURE_3D,gl.TEXTURE_WRAP_R,gl.CLAMP_TO_EDGE)
  gl.texImage3D(gl.TEXTURE_3D,0,gl.RGBA8,medium.width,medium.height,medium.depth,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(medium.data.buffer))
  gl.generateMipmap(gl.TEXTURE_3D);gl.texParameteri(gl.TEXTURE_3D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
  texture(2,gl.TEXTURE_2D)
  function target(units){
    const buffer=gl.createFramebuffer()
    gl.bindFramebuffer(gl.FRAMEBUFFER,buffer)
    for(const [i,unit] of units.entries()){
      const tex=texture(unit,gl.TEXTURE_2D)
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0+i,gl.TEXTURE_2D,tex,0)
    }
    gl.drawBuffers(units.map((_,i)=>gl.COLOR_ATTACHMENT0+i))
    return buffer
  }
  const solidTarget=target([3,4,7]),fogTarget=target([5,6])
  const scratch=[target([8,9,10]),target([11,12,13])]
  const pairs=new Float32Array(8)
  let tileCapacity=0
  function ensureTile(n){
    if(n<=tileCapacity)return
    tileCapacity=Math.min(384,2**Math.ceil(Math.log2(n)))
    for(let unit=8;unit<=13;unit++){
      gl.activeTexture(gl.TEXTURE0+unit)
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,tileCapacity,tileCapacity,0,gl.RGBA,gl.UNSIGNED_BYTE,null)
    }
  }
  function blurTile(n,sigma,rect){
    gl.useProgram(blur.id)
    let total=1
    for(let i=0;i<4;i++){
      const j=2*i+1,a=Math.exp(-.5*(j/sigma)**2),b=Math.exp(-.5*((j+1)/sigma)**2)
      pairs[2*i]=j+b/(a+b||1);pairs[2*i+1]=a+b
      total+=2*(a+b)
    }
    for(let i=1;i<8;i+=2)pairs[i]/=total
    gl.uniform2fv(blur['pairs[0]'],pairs)
    gl.uniform1f(blur.centerWeight,1/total)
    gl.uniform1f(blur.tileFraction,n/tileCapacity);gl.uniform1f(blur.halfTexel,.5/tileCapacity)
    for(let pass=0;pass<2;pass++){
      const unit=8+3*pass
      gl.uniform1i(blur.lightMap,unit);gl.uniform1i(blur.depthMap,unit+1);gl.uniform1i(blur.bendMap,unit+2)
      if(pass===0){
        gl.bindFramebuffer(gl.FRAMEBUFFER,scratch[1])
        gl.uniform4f(blur.rect,0,0,1,1);gl.uniform2f(blur.direction,1/tileCapacity,0)
      }else{
        gl.bindFramebuffer(gl.FRAMEBUFFER,solidTarget);gl.viewport(0,0,fullW,fullH)
        gl.enable(gl.BLEND);gl.uniform4fv(blur.rect,rect);gl.uniform2f(blur.direction,0,1/tileCapacity)
      }
      gl.drawArrays(gl.TRIANGLE_STRIP,0,4)
    }
  }
  for(const [prog,bindings] of [[bodies,{rimFlux:0}],[cloud,{cloud:1,pressure:2,geometry:4,limbs:7}],[finish,{solids:3,geometry:4,backGas:5,frontGas:6,limbs:7}]]){
    gl.useProgram(prog.id)
    for(const [key,unit] of Object.entries(bindings))gl.uniform1i(prog[key],unit)
  }
  let fullW=0,fullH=0,fogW=0,fogH=0,version=-1
  let fogQuality=1,slowFrames=0,fastFrames=0,lastDraw=0
  function camera(prog,c,w,h){
    gl.uniform1f(prog.planeStrength,c.planeStrength)
    gl.uniform1f(prog.eyeDistance,c.eye);gl.uniform1f(prog.focusDepth,c.focusDepth)
    const sx=(c.ox-c.axisX)/c.scale,sy=(c.oy-c.axisY)/c.scale
    gl.uniform2f(prog.axisOffset,sx*c.cr+sy*c.sr,sy*c.cr-sx*c.sr)
    gl.uniform4f(prog.rect,0,0,1,1)
    gl.uniform4f(prog.view,c.co,c.si,c.fo,c.sp)
    gl.uniform4f(prog.windowLens,c.ox/w,c.oy/h,w/c.scale,h/c.scale)
    gl.uniform2f(prog.roll,c.cr,c.sr);gl.uniform1f(prog.scale,c.scale)
  }
  return (items,w,h,dpr,field,c)=>{
    // Adapt only the soft gas layer. Grain, orbital lines and silhouettes
    // retain their output resolution on a slower GPU.
    const now=performance.now(),interval=now-lastDraw
    lastDraw=now
    slowFrames=interval>34&&interval<1500?slowFrames+1:0
    fastFrames=interval<19?fastFrames+1:0
    if(slowFrames>=10){fogQuality=Math.max(.5,fogQuality-.125);slowFrames=0}
    if(fastFrames>=120){fogQuality=Math.min(1,fogQuality+.125);fastFrames=0}
    const ratio=fogQuality*Math.min(.65,(w<=650?470:770)/Math.max(w,h))
    const nextFogW=Math.max(1,Math.round(w*ratio)),nextFogH=Math.max(1,Math.round(h*ratio))
    const resizeFull=canvas.width!==fullW||canvas.height!==fullH
    const resizeFog=nextFogW!==fogW||nextFogH!==fogH
    if(resizeFull||resizeFog){
      fullW=canvas.width;fullH=canvas.height;fogW=nextFogW;fogH=nextFogH
      for(let i=3;i<=7;i++){
        const fog=i===5||i===6
        if(fog?!resizeFog:!resizeFull)continue
        gl.activeTexture(gl.TEXTURE0+i)
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,fog?fogW:fullW,fog?fogH:fullH,0,gl.RGBA,gl.UNSIGNED_BYTE,null)
      }
    }
    if(field.version!==version){
      gl.activeTexture(gl.TEXTURE2)
      if(version<0)gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,field.n,field.n,0,gl.RED,gl.UNSIGNED_BYTE,field.pixels)
      else gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,field.n,field.n,gl.RED,gl.UNSIGNED_BYTE,field.pixels)
      version=field.version
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER,solidTarget);gl.viewport(0,0,fullW,fullH);gl.clear(gl.COLOR_BUFFER_BIT)
    gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.useProgram(bodies.id)
    gl.uniform2f(bodies.roll,c.cr,c.sr);gl.uniform1f(bodies.scale,c.scale)
    for(const it of items){
      if(it.r<.05)continue
      const sigma=it.blur*.60,soft=sigma*dpr>.48
      const size=it.r*(EXTENT+it.lensPadding)+(soft?3.75*sigma:0)
      const extent=size/it.r
      if(it.x+size<0||it.y+size<0||it.x-size>w||it.y-size>h)continue
      const rect=[it.x*2/w-1,1-it.y*2/h,size*2/w,-size*2/h]
      gl.useProgram(bodies.id)
      let n=0
      if(soft){
        // Size the temporary image to the blur footprint, even on a very close pass.
        n=Math.max(8,Math.min(384,Math.ceil(2*size/Math.max(1/dpr,sigma/2.35))))
        ensureTile(n)
        gl.disable(gl.BLEND);gl.bindFramebuffer(gl.FRAMEBUFFER,scratch[0]);gl.viewport(0,0,n,n)
        gl.uniform4f(bodies.rect,0,0,1,1)
      }else gl.uniform4fv(bodies.rect,rect)
      gl.uniform3fv(bodies.axis,it.appearance.axis);gl.uniform3fv(bodies.pigment,it.appearance.pigment)
      gl.uniform1i(bodies.transitCount,it.lenses.length/4)
      if(it.lenses.length)gl.uniform4fv(bodies['transits[0]'],it.lenses)
      gl.uniform1i(bodies.hasCrescent,it.crescent?1:0)
      if(it.crescent){
        gl.activeTexture(gl.TEXTURE0)
        gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,CRESCENT_SAMPLES,1,gl.RED,gl.UNSIGNED_BYTE,it.crescent)
      }
      gl.uniform1f(bodies.glint,it.glint)
      gl.uniform4fv(bodies.material,it.appearance.material)
      gl.uniform1f(bodies.scale,it.scale);gl.uniform4f(bodies.lens,it.r,it.blur,extent,it.depth)
      gl.uniformMatrix3fv(bodies.frame,false,it.frame);gl.drawArrays(gl.TRIANGLE_STRIP,0,4)
      if(soft)blurTile(n,sigma*n/(2*size),rect)
    }
    gl.disable(gl.BLEND);gl.bindFramebuffer(gl.FRAMEBUFFER,fogTarget);gl.viewport(0,0,fogW,fogH)
    gl.useProgram(cloud.id);camera(cloud,c,w,h)
    gl.uniform1f(cloud.openingShade,c.openingShade)
    const turn=field.time*.066
    gl.uniform2f(cloud.drift,Math.cos(turn),Math.sin(turn));gl.drawArrays(gl.TRIANGLE_STRIP,0,4)
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,fullW,fullH)
    gl.useProgram(finish.id);camera(finish,c,w,h)
    gl.drawArrays(gl.TRIANGLE_STRIP,0,4)
    drawTrails(c.trails,w,h)
  }
}
export async function lightLayer(canvas){
  const medium=await loadVolume(new URL('../../orbit/media/dust-volume.webp',import.meta.url),128)
  let draw,exposure
  async function fallback(){
    const {softwareLight}=await import('./software.js')
    const fresh=canvas.cloneNode(false);canvas.replaceWith(fresh);canvas=fresh
    draw=softwareLight(canvas,medium)
  }
  try{draw=shaderLight(canvas,medium);canvas.addEventListener('webglcontextlost',()=>{draw=()=>{};void fallback()},{once:true})}
  catch(error){console.warn('Using software optics:',error.message);await fallback()}
  if(navigator.gpu&&matchMedia('(dynamic-range: high)').matches){
    try{const {extendedExposure}=await import('./exposure.js');exposure=await extendedExposure(canvas)}catch(error){console.warn('Standard exposure:',error.message)}
  }
  function render(items,w,h,dpr,field,camera){
    const width=Math.round(w*dpr),height=Math.round(h*dpr)
    if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height}
    draw(items,w,h,dpr,field,camera);exposure?.scene(canvas)
  }
  // The sling is drawn brighter than white where the screen can show it, and
  // otherwise goes straight onto the notes.
  const ink=document.createElement('canvas').getContext('2d')
  let lit=false
  function glow(on,w,h,notes,draw){
    if(!on){if(lit){lit=false;exposure?.sling(null)}return}
    if(!exposure?.alive()){draw(notes);return}
    const dpr=Math.min(devicePixelRatio||1,3,Math.sqrt(8e6/(w*h))),width=Math.round(w*dpr),height=Math.round(h*dpr)
    if(ink.canvas.width!==width||ink.canvas.height!==height){ink.canvas.width=width;ink.canvas.height=height}
    ink.setTransform(1,0,0,1,0,0);ink.clearRect(0,0,width,height);ink.setTransform(width/w,0,0,height/h,0,0)
    draw(ink);exposure.sling(ink.canvas);lit=true
  }
  return {render,glow}
}
