import {COVER,TRACE,SET,RELIEF,PRINT,ACROSS,DOWN} from './shaders.js'
import {PLANES} from './solids.js'
import {matrix} from './bodies.js'

const LETTERS=Array.from({length:95},(_,i)=>String.fromCharCode(32+i)),WIDE=16
export const FACE="ui-monospace,'SFMono-Regular',Menlo,Consolas,monospace"
const FAR=7,SHIFT=.15,TURN=.075

// The characters at the size they are printed, and a measure of where each one's
// ink falls, taken large enough to be fair to the small ones.
function typeset(width,height,size){
  const draw=(w,h,s,columns)=>{
    const canvas=document.createElement('canvas');canvas.width=w*columns;canvas.height=h*Math.ceil(LETTERS.length/columns)
    const context=canvas.getContext('2d',{willReadFrequently:true})
    context.fillStyle='#000';context.fillRect(0,0,canvas.width,canvas.height)
    context.fillStyle='#fff';context.font=`500 ${s}px ${FACE}`;context.textAlign='center';context.textBaseline='alphabetic'
    LETTERS.forEach((letter,i)=>{
      const x=i%columns*w,y=Math.floor(i/columns)*h
      context.save();context.beginPath();context.rect(x,y,w,h);context.clip();context.fillText(letter,x+w/2,y+h*.77);context.restore()
    })
    return context.getImageData(0,0,canvas.width,canvas.height)
  }
  const sheet=draw(width,height,size,WIDE),k=48/height,w=Math.round(width*k/ACROSS)*ACROSS,h=48,big=draw(w,h,size*k,LETTERS.length)
  const ink=new Float32Array(LETTERS.length*12),most=new Float32Array(12)
  for(let n=0;n<LETTERS.length;n++)for(let part=0;part<12;part++){
    const cw=w/ACROSS,ch=h/DOWN,x0=n*w+part%ACROSS*cw,y0=Math.floor(part/ACROSS)*ch;let sum=0
    for(let y=0;y<ch;y++)for(let x=0;x<cw;x++)sum+=big.data[((y0+y)*big.width+x0+x)*4]
    ink[n*12+part]=sum/(cw*ch*255);most[part]=Math.max(most[part],ink[n*12+part])
  }
  // Laid out as three rows of four numbers, one column per character.
  const table=new Float32Array(LETTERS.length*12)
  for(let n=0;n<LETTERS.length;n++)for(let part=0;part<12;part++)table[(Math.floor(part/4)*LETTERS.length+n)*4+part%4]=ink[n*12+part]/(most[part]||1)
  return {sheet,table}
}

// High up, a solid is spread so thin by the frost that it would not show at all, so
// it is lit harder the higher it is, and evens out by the time it lands.
function rescue({r,z}){
  const up=Math.max(0,-z-r),thin=(r+up*.25)/r
  return Math.max(1,Math.min(9,.62*thin*thin*Math.exp(up*.24)))
}

export function renderer(canvas){
  const gl=canvas.getContext('webgl2',{alpha:false,depth:false,stencil:false,antialias:false,powerPreference:'high-performance'})
  if(!gl)throw Error('WebGL 2 is not available')
  if(!gl.getExtension('EXT_color_buffer_float')&&!gl.getExtension('EXT_color_buffer_half_float'))throw Error('No float render targets')
  function program(source){
    const made=gl.createProgram(),parts=[[gl.VERTEX_SHADER,COVER],[gl.FRAGMENT_SHADER,source]].map(([kind,text])=>{
      const shader=gl.createShader(kind);gl.shaderSource(shader,text);gl.compileShader(shader);gl.attachShader(made,shader);return shader
    })
    gl.linkProgram(made)
    if(!gl.getProgramParameter(made,gl.LINK_STATUS))throw Error(parts.map(s=>gl.getShaderInfoLog(s)).join('')||gl.getProgramInfoLog(made))
    const where={},total=gl.getProgramParameter(made,gl.ACTIVE_UNIFORMS)
    for(let i=0;i<total;i++){const name=gl.getActiveUniform(made,i).name.replace('[0]','');where[name]=gl.getUniformLocation(made,name)}
    return {made,where}
  }
  const trace=program(TRACE),set=program(SET),print=program(PRINT)
  gl.bindVertexArray(gl.createVertexArray());gl.pixelStorei(gl.UNPACK_ALIGNMENT,1)
  function texture(inner,width,height,format,kind,data=null,filter=gl.NEAREST,small=filter){
    const made=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,made)
    gl.texImage2D(gl.TEXTURE_2D,0,inner,width,height,0,format,kind,data)
    for(const [key,value] of [[gl.TEXTURE_MAG_FILTER,filter],[gl.TEXTURE_MIN_FILTER,small],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,key,value)
    return made
  }
  function target(...textures){
    const frame=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,frame)
    textures.forEach((t,i)=>gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0+i,gl.TEXTURE_2D,t,0))
    gl.drawBuffers(textures.map((_,i)=>gl.COLOR_ATTACHMENT0+i))
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Render target unavailable')
    return {frame,textures}
  }
  let sheet,made=[],lean=[0,0],pane=[0,0,1],lights,pages,type,letters,clear,flip=0,fresh=true,frames=0
  // What part of the leaning pane is under a point on the screen.
  const onto=([x,y])=>{const [mx,my]=sheet.middle,sx=x-mx,sy=y-my,k=pane[2]+pane[0]*sx+pane[1]*sy;return [mx+sx/k,my+sy/k]}
  const bind=(where,name,unit,tex)=>{gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,tex);gl.uniform1i(where[name],unit)}
  let room=32,table=new Float32Array(room*20),solids=texture(gl.RGBA32F,5,room,gl.RGBA,gl.FLOAT)
  // The ripples in the glass never change, so they are drawn the once.
  const SIDE=1024,relief=texture(gl.RGBA8,SIDE,SIDE,gl.RGBA,gl.UNSIGNED_BYTE,null,gl.LINEAR,gl.LINEAR_MIPMAP_LINEAR)
  {
    const cut=program(RELIEF),t=target(relief);gl.useProgram(cut.made);gl.viewport(0,0,SIDE,SIDE);gl.uniform1f(cut.where.side,SIDE);gl.drawArrays(gl.TRIANGLES,0,3)
    gl.deleteFramebuffer(t.frame);gl.deleteProgram(cut.made);gl.bindTexture(gl.TEXTURE_2D,relief);gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.REPEAT)
  }
  gl.useProgram(trace.made);gl.uniform4fv(trace.where.planes,PLANES.flat())

  return {
    // The sheet of type: cells sized in whole device pixels, hung from the text's left edge,
    // with the line under the wordmark centred on two rows so the gaps around it match.
    frame({width,height,ratio,left,top,size,unit}){
      const cw=Math.max(3,Math.round(size*.6*ratio)),ch=Math.max(5,Math.round(size*1.06*ratio))
      const w=Math.round(width*ratio),h=Math.round(height*ratio),ox=Math.round(left*ratio)%cw-cw,oy=Math.round(top*ratio)%ch-ch
      const columns=Math.ceil((w-ox)/cw)+1,rows=Math.ceil((h-oy)/ch)+1
      sheet={w,h,cw,ch,ox,oy,columns,rows,ratio,unit:unit*ratio,middle:[width/2/unit,height/2/unit]}
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
      for(const m of made)m.frame?gl.deleteFramebuffer(m.frame):gl.deleteTexture(m)
      const cast=typeset(cw,ch,size*ratio)
      type=texture(gl.R8,cast.sheet.width,cast.sheet.height,gl.RED,gl.UNSIGNED_BYTE,Uint8Array.from({length:cast.sheet.width*cast.sheet.height},(_,i)=>cast.sheet.data[i*4]))
      letters=texture(gl.RGBA32F,LETTERS.length,3,gl.RGBA,gl.FLOAT,cast.table)
      clear=texture(gl.R8,columns,rows,gl.RED,gl.UNSIGNED_BYTE,new Uint8Array(columns*rows).fill(255))
      const half=(a,b,f,s)=>texture(gl.RGBA16F,a,b,gl.RGBA,gl.HALF_FLOAT,null,f,s)
      lights=[0,1].map(()=>target(half(columns*ACROSS,rows*DOWN,gl.LINEAR,gl.LINEAR_MIPMAP_LINEAR)))
      pages=[0,1].map(()=>target(texture(gl.RGBA8,columns,rows,gl.RGBA,gl.UNSIGNED_BYTE),half(columns,rows,gl.NEAREST),half(columns,rows,gl.LINEAR)))
      made=[type,letters,clear,...[...lights,...pages].flatMap(t=>[t,...t.textures])];fresh=true
      return sheet
    },
    get sheet(){return sheet},
    // Which cells are free for the picture, and which are left blank for the words.
    leave(data){gl.bindTexture(gl.TEXTURE_2D,clear);gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,sheet.columns,sheet.rows,0,gl.RED,gl.UNSIGNED_BYTE,data)},
    onto,
    // Where a point on the screen falls at some depth behind it.
    see(p,depth){const [mx,my]=sheet.middle,[x,y]=onto(p);return [x+((x-mx)/FAR+lean[0])*depth,y+((y-my)/FAR+lean[1])*depth]},
    restart(){fresh=true},
    draw(list,{rays,tilt,sunk=0}){
      lean=[tilt[0]*SHIFT,tilt[1]*SHIFT]
      // The low edge stays where it is on the screen, and the rest leans away from it.
      const [mx,my]=sheet.middle,k=TURN/Math.max(mx,my),gx=tilt[0]*k,gy=tilt[1]*k;pane=[gx,gy,(1-Math.abs(gx)*mx-Math.abs(gy)*my)*(1+sunk)]
      const {w,h,cw,ch,ox,oy,columns,rows,unit}=sheet,count=list.length
      if(count>room){while(room<count)room*=2;table=new Float32Array(room*20);gl.deleteTexture(solids);solids=texture(gl.RGBA32F,5,room,gl.RGBA,gl.FLOAT)}
      // Nearest the glass first, so the shader can stop at the first thing it meets.
      ;[...list].sort((a,b)=>b.z+b.r-a.z-a.r).forEach((b,i)=>{
        const m=matrix(b.q),light=b.light*(b.gone?1:1+(rescue(b)-1)*b.air)
        table.set([b.x,b.y,b.z,b.r,b.solid.start,b.solid.planes.length,light,b.solid.form,m[0],m[3],m[6],0,m[1],m[4],m[7],0,m[2],m[5],m[8],0],i*20)
      })
      const old=lights[flip],oldPage=pages[flip];flip^=1;const now=lights[flip],page=pages[flip],keep=fresh?0:1
      let u=trace.where
      gl.useProgram(trace.made);gl.bindFramebuffer(gl.FRAMEBUFFER,now.frame);gl.viewport(0,0,columns*ACROSS,rows*DOWN)
      bind(u,'solids',1,solids);if(count)gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,5,count,gl.RGBA,gl.FLOAT,table)
      gl.uniform1i(u.count,count);gl.uniform1i(u.rays,rays)
      gl.uniform2f(u.origin,ox/unit,oy/unit);gl.uniform2f(u.sub,cw/ACROSS/unit,ch/DOWN/unit);gl.uniform2f(u.middle,...sheet.middle)
      gl.uniform1f(u.far,FAR);gl.uniform1f(u.frost,.4);gl.uniform2f(u.tilt,...lean);gl.uniform3f(u.pane,...pane);gl.uniform1f(u.seed,frames++*.61803%1);gl.uniform1f(u.keep,keep)
      bind(u,'before',0,old.textures[0]);bind(u,'relief',2,relief);gl.uniform1f(u.fine,unit/sheet.ratio/620);gl.drawArrays(gl.TRIANGLES,0,3)
      gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,now.textures[0]);gl.generateMipmap(gl.TEXTURE_2D)
      u=set.where
      gl.useProgram(set.made);gl.bindFramebuffer(gl.FRAMEBUFFER,page.frame);gl.viewport(0,0,columns,rows)
      bind(u,'light',0,now.textures[0]);bind(u,'letters',1,letters);bind(u,'clear_',2,clear);bind(u,'last',3,oldPage.textures[0])
      gl.uniform1i(u.total,LETTERS.length);gl.uniform1f(u.keep,keep);gl.uniform2f(u.grid,columns,rows);gl.drawArrays(gl.TRIANGLES,0,3)
      u=print.where
      gl.useProgram(print.made);gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,w,h)
      page.textures.forEach((t,i)=>bind(u,['letter','ink','glow'][i],i,t));bind(u,'type',3,type);bind(u,'relief',4,relief);gl.uniform1f(u.ratio,sheet.ratio);gl.uniform1f(u.unit,unit);gl.uniform3f(u.pane,...pane)
      gl.uniform2f(u.size,w,h);gl.uniform2f(u.offset,ox,oy);gl.uniform2f(u.cell,cw,ch);gl.uniform2f(u.grid,columns,rows)
      gl.uniform2f(u.tilt,...tilt);gl.uniform1i(u.wide,WIDE)
      gl.drawArrays(gl.TRIANGLES,0,3);fresh=false
    }
  }
}
