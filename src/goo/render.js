import {CELLS,MARGIN} from './fluid.js'
import * as source from './shaders.js'
import {LOOKS} from './looks.js'
import {FINISHES,chrome} from './chrome.js'
import {STRIDE} from './marbles.js'
import * as life from './creatures.js'
import {LINE,CELL,SLUG} from './pond.js'
import * as hide from './flesh.js'
import {HAIR} from './skin.js'

const ROOMS={
  studio:new URL('./rooms/studio.webp',import.meta.url).href,loft:new URL('./rooms/loft.webp',import.meta.url).href,
  sky:new URL('./rooms/sky.webp',import.meta.url).href,dusk:new URL('./rooms/dusk.webp',import.meta.url).href,night:new URL('./rooms/night.webp',import.meta.url).href
}
const DENSITY=72,COARSE=4,GLOW=12,REACH=3.7*.5/CELLS
// How far drops run together, in circles' units.
const MELT=.155

export function renderer(canvas,mechanism){
  const gl=canvas.getContext('webgl2',{alpha:false,depth:false,stencil:false,antialias:false,powerPreference:'high-performance'})
  if(!gl)throw Error('No WebGL2 context')
  if(!gl.getExtension('EXT_color_buffer_float'))throw Error('No float render targets')
  // Turning a phone builds a new scene on the same context, so track what to free.
  const owned=[]
  const make=kind=>{const thing=gl['create'+kind]();owned.push([kind,thing]);return thing}
  // Asking whether a program is ready makes the page wait for it, so the asking is
  // kept apart from the building.
  function begin(fragment,vertex=source.cover){
    const id=make('Program'),parts=[[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]].map(([type,text])=>{
      const shader=gl.createShader(type);gl.shaderSource(shader,text);gl.compileShader(shader);gl.attachShader(id,shader);return shader
    })
    gl.linkProgram(id);return {id,parts}
  }
  function finish({id,parts}){
    if(!gl.getProgramParameter(id,gl.LINK_STATUS))throw Error(parts.map(s=>gl.getShaderInfoLog(s)).join('')||gl.getProgramInfoLog(id))
    for(const s of parts)gl.deleteShader(s)
    const at={id}
    for(let i=0;i<gl.getProgramParameter(id,gl.ACTIVE_UNIFORMS);i++){
      const name=gl.getActiveUniform(id,i).name;at[name.replace('[0]','')]=gl.getUniformLocation(id,name)
    }
    return at
  }
  const program=(...text)=>finish(begin(...text))
  const wall=program(source.wall),splat=program(source.splat,source.splatVertex),membrane=program(source.membrane)
  const slope=program(source.slope),ink=program(source.ink,source.inkVertex),ball=program(source.ball,source.ballVertex)
  const blur=program(source.blur),bank=program(source.bank),develop=program(source.develop),looks={},rooms={},building={},programs={},coming={}
  // What a crowd or a skin is drawn with, besides the scene itself.
  const PARTS={pond:{creature:[life.creature,life.creatureVertex],slug:[life.slug,life.slugVertex],drop:[life.drop],thread:[life.thread,life.threadVertex]},skin:{drape:[hide.drape(REACH)],hair:[hide.hair,hide.hairVertex]}}
  const part=name=>programs[name]||=finish(coming[name])
  let matter,glow,scene
  // Each substance has its own shading, built the first time it is asked for.
  function build(next){
    const id=next.finish||next.kind
    for(const [name,text] of Object.entries(PARTS[next.made]||{}))if(!programs[name])coming[name]||=begin(...text)
    if(!looks[id]&&!building[id]){
      const look=next.finish?`const float SMOOTH=.06,QUIET=1.;${chrome(FINISHES[next.finish])}`:LOOKS[next.kind]
      building[id]=[begin(source.glow(look)),begin(source.scene(look).replace('1./CELL','1./'+DENSITY+'.'))]
    }
    return id
  }
  // Paper colour as the light it has to give back to come out as written, once the
  // print has rolled off its highlights. It eases over when the style changes.
  const stock=hex=>[1,3,5].map(i=>{const v=((parseInt(hex.slice(i,i+2),16)/255+.055)/1.055)**2.4;return v>.6?.6-Math.log((1-v)/.4)/2.5:v})
  let sheet=null,dyed=null,hour=0
  function dye(){
    const now=performance.now(),k=sheet?1-Math.exp(-Math.min(60,now-hour)/170):1;hour=now
    sheet=sheet?sheet.map((v,i)=>v+(dyed[i]-v)*k):dyed
  }
  function become(next){
    matter=next;dyed=[...stock(next.page||'#dedbd3'),...stock(next.floor||'#404042')];const id=build(next)
    looks[id]||=building[id].map(finish);delete building[id]
    ;[glow,scene]=looks[id]
  }
  // Where the browser can say so, wait for the shading without holding anything up.
  const parallel=gl.getExtension('KHR_parallel_shader_compile')
  async function shade(next){
    const id=build(next)
    while(parallel&&!gone&&[...(building[id]||[]),...Object.keys(PARTS[next.made]||{}).filter(n=>!programs[n]).map(n=>coming[n])].some(p=>!gl.getProgramParameter(p.id,parallel.COMPLETION_STATUS_KHR)))await new Promise(done=>setTimeout(done,20))
  }
  // Rooms are stored as the logarithm of light, so eight bits can hold a lamp.
  const sharpest=gl.getExtension('EXT_texture_filter_anisotropic')
  const furnish=next=>Promise.all([shade(next),room(next)])
  async function room(next){
    const name=next.finish&&FINISHES[next.finish].room;if(!name||rooms[name])return
    const image=new Image();image.src=ROOMS[name];await image.decode()
    if(gone)return
    const raw=gl.createTexture(),side=image.naturalWidth;gl.activeTexture(gl.TEXTURE7);gl.bindTexture(gl.TEXTURE_2D,raw)
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE)
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,image)
    for(const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.NEAREST)
    const texture=make('Texture'),buffer=gl.createFramebuffer();gl.bindTexture(gl.TEXTURE_2D,texture)
    gl.texStorage2D(gl.TEXTURE_2D,Math.floor(Math.log2(side))+1,gl.RGBA16F,side,side)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
    for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE)
    if(sharpest)gl.texParameterf(gl.TEXTURE_2D,sharpest.TEXTURE_MAX_ANISOTROPY_EXT,8)
    gl.bindFramebuffer(gl.FRAMEBUFFER,buffer);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0)
    gl.viewport(0,0,side,side);gl.disable(gl.BLEND);gl.useProgram(develop.id);bind(7,raw,develop.source);gl.bindVertexArray(blank);gl.drawArrays(gl.TRIANGLES,0,3)
    gl.activeTexture(gl.TEXTURE7);gl.bindTexture(gl.TEXTURE_2D,texture);gl.generateMipmap(gl.TEXTURE_2D)
    gl.deleteFramebuffer(buffer);gl.deleteTexture(raw);rooms[name]=texture
  }
  let gone=false

  const {columns,rows}=mechanism,size=[columns-1+MARGIN*2,rows-1+MARGIN*2]
  const w=Math.round(size[0]*DENSITY),h=Math.round(size[1]*DENSITY)
  function target(width,height,format,filter=gl.LINEAR){
    const texture=make('Texture');gl.bindTexture(gl.TEXTURE_2D,texture)
    gl.texStorage2D(gl.TEXTURE_2D,1,format,width,height)
    for(const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,filter)
    for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE)
    const buffer=make('Framebuffer');gl.bindFramebuffer(gl.FRAMEBUFFER,buffer)
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0)
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Unsupported render target')
    gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT)
    return {texture,buffer,width,height}
  }
  const wallMap=target(w,h,gl.R16F),gooMap=target(w,h,gl.RGBA16F),skin=target(w,h,gl.RGBA16F)
  const fine=[0,1].map(()=>target(w,h,gl.R32F,gl.NEAREST))
  const pool=[0,1].map(()=>target(w>>1,h>>1,gl.RGBA16F)),shore=[0,1].map(()=>target(w>>1,h>>1,gl.R16F))
  const cw=Math.round(w/COARSE),ch=Math.round(h/COARSE)
  // Half floats can be filtered everywhere, and coarse steps are large enough for them.
  const coarse=[0,1].map(()=>target(cw,ch,gl.R16F))

  // Goo colour, spread out twice: a tight halo and the light of the whole room.
  const lamp=[0,1,2,3].map(()=>target(Math.round(size[0]*GLOW),Math.round(size[1]*GLOW),gl.RGBA16F))
  function bind(unit,map,location){gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,map);gl.uniform1i(location,unit)}
  function into(t){gl.bindFramebuffer(gl.FRAMEBUFFER,t.buffer);gl.viewport(0,0,t.width,t.height)}
  const blank=make('VertexArray')

  function instances(sizes,stride){
    const vao=make('VertexArray'),buffer=make('Buffer');let from=0
    gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer)
    sizes.forEach((n,i)=>{gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,gl.FLOAT,false,stride*4,from*4);gl.vertexAttribDivisor(i,1);from+=n})
    return {vao,buffer}
  }
  const drops=instances([4,1],5),balls=instances([4,4,4],STRIDE),living=instances([4,4,4,4,4,4,4],CELL),worms=instances([4,4,4,4,4,4,4,4],SLUG),strings=instances([4,4,4],LINE),fur=instances([4,4],HAIR),inkMarks=instances([4,4],8),strokes=[]
  // Weight a fully packed interior receives: particle density times the kernel's integral.
  const full=(CELLS/.5)**2*Math.PI*REACH*REACH/4
  let view={scale:1,shift:[0,0],ratio:1},packing=1,held=0

  function common(p){
    if(p.origin)gl.uniform2f(p.origin,-MARGIN,-MARGIN)
    if(p.size)gl.uniform2f(p.size,...size)
    if(p.reach)gl.uniform1f(p.reach,REACH)
    if(p.paper_)gl.uniform3f(p.paper_,...sheet.slice(0,3))
    if(p.bed_)gl.uniform3f(p.bed_,...sheet.slice(3))
    if(p.full)gl.uniform1f(p.full,full*packing)
    if(p.wallMap)bind(0,wallMap.texture,p.wallMap)
    if(p.held)gl.uniform1f(p.held,held)
    if(p.melt)gl.uniform1f(p.melt,matter.made?0:1)
    if(p.poolMap)bind(13,pool[0].texture,p.poolMap)
    if(p.bankMap)bind(14,shore[0].texture,p.bankMap)
    if(p.gooMap)bind(1,gooMap.texture,p.gooMap)
  }
  function drawWall({belt,morph}){
    into(wallMap);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT)
    gl.useProgram(wall.id);common(wall);gl.uniform1f(wall.density,DENSITY)
    gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE)
    const lay=(belt,weight)=>{
      gl.uniform1i(wall.count,belt.lines.length);gl.uniform1f(wall.weight,weight)
      // A lone circle has no straight run, so its line is parked out of sight.
      gl.uniform4fv(wall.lines,belt.lines.flatMap(l=>l.solo?[900,900,901,900]:[l.ax,l.ay,l.bx,l.by]))
      gl.uniform4fv(wall.discs,belt.arcs.flatMap(a=>[a.x,a.y,a.r,a.side]))
      gl.uniform4fv(wall.spans,belt.arcs.flatMap((a,i)=>{
        const m=a.from+a.side*a.sweep/2,last=belt.bodies[i+1]!==belt.bodies[i]
        return [Math.cos(m),Math.sin(m),belt.lines[i].solo?-2:Math.cos(a.sweep/2),last?1:0]
      }))
      gl.drawArrays(gl.TRIANGLES,0,3)
    }
    lay(belt,morph?morph.k:1);if(morph)lay(morph.belt,1-morph.k)
    gl.disable(gl.BLEND)
  }
  function relax(pair,turns,cell,guide,ease){
    gl.useProgram(membrane.id);common(membrane)
    gl.uniform2f(membrane.texel,1/pair[0].width,1/pair[0].height);gl.uniform1f(membrane.cell,cell);gl.uniform1f(membrane.roll,matter.roll)
    bind(3,guide,membrane.coarse)
    for(let i=0;i<turns;i++){
      into(pair[1]);bind(2,pair[0].texture,membrane.previous)
      gl.uniform1f(membrane.ease,i?0:ease)
      gl.drawArrays(gl.TRIANGLES,0,3);pair.reverse()
    }
  }
  // Everything that lies over the page needs to know where the type is.
  function around(p){
    common(p);gl.uniform2f(p.shift,...view.shift);gl.uniform2f(p.screen,canvas.width,canvas.height);gl.uniform1f(p.scale,view.scale)
    if(p.ratio)gl.uniform1f(p.ratio,view.ratio)
    if(p.time)gl.uniform1f(p.time,now);if(p.leaf)gl.uniform4f(p.leaf,page.x0,page.y0,page.x1,page.y1)
    if(p.type_)bind(6,type,p.type_);if(p.cut_){bind(8,letters,p.cut_);gl.uniform4f(p.mark,...cutting())}
  }
  const cutting=()=>matter.made==='pond'?[900,900,901,901]:box
  let threads=0,now=0,crowd={low:0,flat:0,slugs:0,cells:0}
  // Low ones first, then the slugs, then whatever stands tall, and then the
  // drop they are all in.
  let shot=null
  function look(){
    const p=part('drop'),{width,height}=canvas
    if(!shot||shot.width!==width||shot.height!==height){
      if(shot)gl.deleteTexture(shot.texture)
      shot={texture:make('Texture'),width,height};gl.activeTexture(gl.TEXTURE12);gl.bindTexture(gl.TEXTURE_2D,shot.texture);gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGB8,width,height)
      for(const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.LINEAR)
      for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE)
    }
    gl.activeTexture(gl.TEXTURE12);gl.bindTexture(gl.TEXTURE_2D,shot.texture);gl.copyTexSubImage2D(gl.TEXTURE_2D,0,0,0,0,0,width,height)
    gl.useProgram(p.id);around(p);bind(12,shot.texture,p.shot);bind(2,skin.texture,p.dome);gl.uniform4f(p.mark,...box);gl.bindVertexArray(blank);gl.drawArrays(gl.TRIANGLES,0,3)
  }
  function drawPond(count,onto){
    const p=part('creature'),q=part('thread'),s=part('slug')
    gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA)
    if(!onto){gl.useProgram(q.id);around(q);gl.bindVertexArray(strings.vao);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,26,threads)}
    const cells=(from,many)=>{
      if(many<1)return
      gl.useProgram(p.id);around(p);gl.uniform1i(p.flat_,onto?1:0);gl.bindVertexArray(living.vao);gl.bindBuffer(gl.ARRAY_BUFFER,living.buffer)
      for(let i=0;i<7;i++)gl.vertexAttribPointer(i,4,gl.FLOAT,false,CELL*4,(from*CELL+i*4+(i>2?4:0))*4)
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,many)
    }
    if(onto)cells(0,count)
    else{
      const slugs=(from,many)=>{
        if(many<1)return
        gl.useProgram(s.id);around(s);gl.bindVertexArray(worms.vao);gl.bindBuffer(gl.ARRAY_BUFFER,worms.buffer)
        for(let i=0;i<8;i++)gl.vertexAttribPointer(i,4,gl.FLOAT,false,SLUG*4,(from*SLUG+i*4)*4)
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,many)
      }
      slugs(0,crowd.flat);cells(0,crowd.low);slugs(crowd.flat,crowd.slugs-crowd.flat)
      cells(crowd.low,count-crowd.low)
      look()
    }
    gl.disable(gl.BLEND);gl.bindVertexArray(blank)
  }
  // The skin's own maps: its drift, how it is squeezed, and the lines it folds along.
  let maps=null
  function lay(name,unit,{gx,gy},data){
    maps||={};gl.activeTexture(gl.TEXTURE0+unit)
    if(!maps[name]){
      maps[name]=make('Texture');gl.bindTexture(gl.TEXTURE_2D,maps[name]);gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA16F,gx,gy)
      for(const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.LINEAR)
      for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE)
    }
    gl.bindTexture(gl.TEXTURE_2D,maps[name]);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gx,gy,gl.RGBA,gl.FLOAT,data)
  }
  function drawSkin(skin_){
    const p=part('drape')
    lay('shift',9,skin_,skin_.shift);lay('squeeze',10,skin_,skin_.squeeze);lay('lines',11,skin_,skin_.lines)
    gl.useProgram(p.id);common(p);bind(9,maps.shift,p.shift_);gl.uniform2f(p.grid,skin_.gx,skin_.gy);gl.drawArrays(gl.TRIANGLES,0,3)
  }
  function pinch(p,skin_){
    bind(10,maps.squeeze,p.squeeze_);bind(11,maps.lines,p.lines_);gl.uniform2f(p.grid,skin_.gx,skin_.gy);gl.uniform1i(p.bends,skin_.bendCount)
    const a=[],b=[];for(let i=0;i<skin_.bendCount;i++){a.push(...skin_.bends.subarray(i*8,i*8+4));b.push(...skin_.bends.subarray(i*8+4,i*8+8))}
    if(a.length){gl.uniform4fv(p.bendA,a);gl.uniform4fv(p.bendB,b)}
  }
  function drawHair({hair,hairCount}){
    const p=part('hair');gl.useProgram(p.id);around(p)
    gl.bindVertexArray(fur.vao);gl.bindBuffer(gl.ARRAY_BUFFER,fur.buffer);gl.bufferData(gl.ARRAY_BUFFER,hair.subarray(0,hairCount*HAIR),gl.STREAM_DRAW)
    gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA)
    for(const under of [1,0]){gl.uniform1i(p.under,under);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,16,hairCount)}
    gl.disable(gl.BLEND);gl.bindVertexArray(blank)
  }
  function drawBodies(count,onto){matter.made==='pond'?drawPond(crowd.cells,onto):drawBalls(count,onto)}
  function drawBalls(count,onto){
    gl.useProgram(ball.id);common(ball);gl.uniform1i(ball.flat_,onto?1:0)
    gl.uniform2f(ball.shift,...view.shift);gl.uniform2f(ball.screen,canvas.width,canvas.height);gl.uniform1f(ball.scale,view.scale)
    gl.uniform2f(ball.middle,(page.x0+page.x1)/2,(page.y0+page.y1)/2)
    gl.bindVertexArray(balls.vao);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA)
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,count);gl.disable(gl.BLEND);gl.bindVertexArray(blank)
  }
  function pass(from,to,x,y,p=blur){
    gl.useProgram(p.id);into(to);bind(2,from.texture,p.source);gl.uniform2f(p.texel,1/to.width,1/to.height)
    gl.uniform2f(p.step_,x/from.width,y/from.height);gl.drawArrays(gl.TRIANGLES,0,3)
  }
  // Drops run together before their outline is drawn.
  function pour(){
    const far=MELT*DENSITY/3
    pass(gooMap,pool[1],far,0);pass(pool[1],pool[0],0,far/2)
    pass(wallMap,shore[1],far,0,bank);pass(shore[1],shore[0],0,far/2)
  }
  function shine(time,count){
    into(lamp[0])
    if(bodies()){gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);drawBodies(count,true)}
    else{gl.useProgram(glow.id);common(glow);gl.uniform1f(glow.time,time);gl.drawArrays(gl.TRIANGLES,0,3)}
    pass(lamp[0],lamp[1],1,0);pass(lamp[1],lamp[2],0,1);pass(lamp[2],lamp[1],3.2,0);pass(lamp[1],lamp[3],0,3.2)
  }
  // Until there are letters to cut out, the place to cut is kept off the page.
  const bodies=()=>matter.made==='marbles'||matter.made==='pond'
  let type=null,letters=null,box=[900,900,901,901]
  function drawInk({belt,discs,held,morph},{focus=-1,rim=false,draft=null}){
    strokes.length=0
    // Drawn lines belong to the paper. On bare metal only the active circle shows.
    const faint=matter.finish||matter.bare?.1:1
    const line=(ax,ay,bx,by,a,inside=.16)=>strokes.push(ax,ay,bx,by,0,a,0,inside<.3?inside*faint:inside)
    const ring=(x,y,r,a,inside=.3,solid=0)=>strokes.push(x,y,0,0,r,a,solid,inside<.3?inside*faint:inside)
    const guides=(belt,strength)=>belt.lines.forEach((l,i)=>{
      if(l.solo)return
      const dx=l.bx-l.ax,dy=l.by-l.ay,n=Math.hypot(dx,dy)||1,run=1.15+.5*(i%3)
      line(l.ax-dx/n*run,l.ay-dy/n*run,l.bx+dx/n*run,l.by+dy/n*run,.26*strength,.1)
    })
    guides(belt,morph?morph.k:1)
    if(morph){
      guides(morph.belt,1-morph.k)
      // A circle that no longer has a part fades from the drawing.
      for(const d of morph.discs)if(!discs.includes(d))ring(d.x,d.y,d.r,.5*(1-morph.k),.1)
    }
    discs.forEach((d,i)=>{
      const a=belt.arcs[i],on=i===held?1:i===focus?.8:0
      ring(d.x,d.y,d.r,.5+on*.5,.22+on*.6)
      if(on&&rim){ring(d.x,d.y,d.r+.035,.8*on,.7);ring(d.x,d.y,d.r-.035,.8*on,.7)}
      else if(on)ring(d.x,d.y,d.r+.07,.35*on,.4)
      ring(d.x,d.y,.011,.8,matter.finish||matter.bare?0:.6,1)
      if(belt.lines[i].solo)return
      for(const t of [a.from,a.from+a.side*a.sweep])line(d.x,d.y,d.x+Math.cos(t)*d.r,d.y+Math.sin(t)*d.r,.26,.2)
      const n=discs[belt.next[i]];line(d.x,d.y,n.x,n.y,.1,.08)
    })
    if(draft){
      const {x,y,r,plan}=draft,strength=plan?1:.3
      ring(x,y,r,strength,strength);line(x-.05,y,x+.05,y,strength,strength);line(x,y-.05,x,y+.05,strength,strength)
      if(plan&&!plan.alone){
        // Dashes along the part of the wall this circle would change.
        const dash=.05,path=(count,at)=>{for(let k=0;k<count;k+=2){
          const [ax,ay]=at(k/count),[bx,by]=at(Math.min(1,(k+1)/count));line(ax,ay,bx,by,.85,.95)}}
        for(const i of [plan.belt.prev[plan.at],plan.at]){
          const l=plan.belt.lines[i],length=Math.hypot(l.bx-l.ax,l.by-l.ay)
          path(Math.max(1,Math.round(length/dash)),t=>[l.ax+(l.bx-l.ax)*t,l.ay+(l.by-l.ay)*t])
        }
      }
    }
    gl.useProgram(ink.id);common(ink)
    gl.uniform4fv(ink.words,words);gl.uniform2f(ink.shift,...view.shift);gl.uniform2f(ink.screen,canvas.width,canvas.height)
    gl.uniform1f(ink.scale,view.scale);gl.uniform1f(ink.ratio,view.ratio)
    gl.bindVertexArray(inkMarks.vao);gl.bindBuffer(gl.ARRAY_BUFFER,inkMarks.buffer)
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(strokes),gl.STREAM_DRAW)
    gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA)
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,strokes.length/8);gl.disable(gl.BLEND)
  }
  let first=true,page=mechanism.sheet.page,words=[],extent=[canvas.width,canvas.height]
  return {
    gl,
    // The lattice covers the whole page, lined up with the text.
    frame(width,height,ratio,sheet){
      extent=[Math.round(width*ratio),Math.round(height*ratio)]
      view={scale:ratio*sheet.unit,ratio,shift:[-sheet.ox/sheet.unit,-sheet.oy/sheet.unit]}
      page=sheet.page;words=sheet.text.flatMap(b=>[b.x0,b.y0,b.x1,b.y1])
    },
    world:(x,y)=>({x:x*view.ratio/view.scale+view.shift[0],y:y*view.ratio/view.scale+view.shift[1]}),
    restart(next){become(next);first=true},
    furnish,
    // The map of where the type sits.
    print({data,width,height,cut}){
      if(letters)gl.deleteTexture(letters)
      box=cut.box;letters=make('Texture');gl.activeTexture(gl.TEXTURE8);gl.bindTexture(gl.TEXTURE_2D,letters)
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,cut.canvas)
      for(const [key,value] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,key,value)
      if(type)gl.deleteTexture(type)
      type=make('Texture');gl.activeTexture(gl.TEXTURE7);gl.bindTexture(gl.TEXTURE_2D,type)
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,width,height,0,gl.RGBA,gl.UNSIGNED_BYTE,data)
      for(const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.LINEAR)
      for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE)
    },
    dispose(){gone=true;for(const [kind,thing] of owned)gl['delete'+kind](thing)},
    draw(mechanism,fluid,marks,time,magnet){
      packing=fluid.packing;dye()
      // Once it has been poured, goo clings on in the thinnest places.
      const poured=matter.made?0:Math.min(1,Math.max(0,(fluid.count/(fluid.area*fluid.normal)-.5)/.3));held=poured*poured*(3-2*poured)
      // Changing its size wipes a canvas to black, so that waits until the moment
      // there is something new to put on it.
      if(canvas.width!==extent[0]||canvas.height!==extent[1])[canvas.width,canvas.height]=extent
      gl.disable(gl.BLEND);gl.bindVertexArray(blank)
      if(mechanism.moved||first)drawWall(mechanism)
      into(gooMap);gl.clearColor(matter.made==='pond'?full*.75:0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT)
      now=time
      if(bodies()){
        if(matter.made==='pond'){
          crowd={low:fluid.low,flat:fluid.lowSlugs,slugs:fluid.slugCount,cells:fluid.drawn}
          gl.bindBuffer(gl.ARRAY_BUFFER,living.buffer);gl.bufferData(gl.ARRAY_BUFFER,fluid.out.subarray(0,fluid.drawn*CELL),gl.STREAM_DRAW)
          gl.bindBuffer(gl.ARRAY_BUFFER,worms.buffer);gl.bufferData(gl.ARRAY_BUFFER,fluid.skins.subarray(0,fluid.slugCount*SLUG),gl.STREAM_DRAW)
        }else{gl.bindBuffer(gl.ARRAY_BUFFER,balls.buffer);gl.bufferData(gl.ARRAY_BUFFER,fluid.out.subarray(0,fluid.count*STRIDE),gl.STREAM_DRAW)}
        if(threads=fluid.lineCount||0){gl.bindBuffer(gl.ARRAY_BUFFER,strings.buffer);gl.bufferData(gl.ARRAY_BUFFER,fluid.lines.subarray(0,threads*LINE),gl.STREAM_DRAW)}
      }
      // The water around a crowd has a surface too.
      if(matter.made!=='marbles'){
      if(matter.made==='pond');
      else if(matter.made==='skin')drawSkin(fluid)
      else{
      gl.useProgram(splat.id);common(splat);gl.bindVertexArray(drops.vao);gl.bindBuffer(gl.ARRAY_BUFFER,drops.buffer)
      gl.bufferData(gl.ARRAY_BUFFER,fluid.out.subarray(0,fluid.count*5),gl.STREAM_DRAW)
      gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE)
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,fluid.count);gl.disable(gl.BLEND);gl.bindVertexArray(blank)
      pour()
      }
      relax(coarse,first?200:14,COARSE/DENSITY,wallMap.texture,0)
      relax(fine,first?24:8,1/DENSITY,coarse[0].texture,first?1:.14)
      into(skin);gl.useProgram(slope.id);bind(2,fine[0].texture,slope.previous);gl.uniform1f(slope.cell,1/DENSITY)
      gl.drawArrays(gl.TRIANGLES,0,3)
      }
      shine(time,fluid.count)
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,canvas.width,canvas.height)
      gl.useProgram(scene.id);common(scene);bind(2,skin.texture,scene.skin);bind(4,lamp[2].texture,scene.near);bind(5,lamp[3].texture,scene.wide);bind(6,type,scene.type_);bind(8,letters,scene.cut_);gl.uniform4f(scene.mark,...cutting())
      // Metal shifts what it shows as the pointer moves, as if someone leaned over it.
      const mid=[(page.x0+page.x1)/2,(page.y0+page.y1)/2],lean=matter.finish&&magnet?mid.map((m,i)=>(magnet[i]-m)*magnet[2]*.45):[0,0]
      gl.uniform2f(scene.lean,...lean)
      if(matter.finish)bind(7,rooms[FINISHES[matter.finish].room],scene.room)
      gl.uniform4f(scene.leaf,page.x0,page.y0,page.x1,page.y1);gl.uniform4fv(scene.words,words)
      gl.uniform2f(scene.middle,...mid)
      gl.uniform2f(scene.shift,...view.shift);gl.uniform2f(scene.screen,canvas.width,canvas.height)
      gl.uniform1f(scene.scale,view.scale);if(scene.magnet)gl.uniform3f(scene.magnet,...(magnet||[0,0,0]))
      gl.uniform1f(scene.ratio,view.ratio);gl.uniform1f(scene.time,time)
      if(matter.made==='skin')pinch(scene,fluid)
      gl.drawArrays(gl.TRIANGLES,0,3)
      if(bodies())drawBodies(fluid.count,false)
      if(matter.made==='skin')drawHair(fluid)
      drawInk(mechanism,marks);first=false
    }
  }
}
