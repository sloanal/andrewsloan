// Each strip carries distance from the centerline in standard deviations.
// The fragment kernel widens continuously with focus while conserving line energy.
export function trailRenderer(gl,program){
  const vertex=`#version 300 es
  layout(location=0) in vec2 point;
  layout(location=1) in vec4 optics;
  uniform vec2 viewport;
  out vec4 ink;
  void main(){
    ink=optics;
    gl_Position=vec4(2.*point.x/viewport.x-1.,1.-2.*point.y/viewport.y,0.,1.);
  }`
  const fragment=`#version 300 es
  precision highp float;
  in vec4 ink;
  uniform vec2 pixels;
  uniform sampler2D geometry,frontGas;
  out vec4 color;
  void main(){
    vec2 uv=gl_FragCoord.xy/pixels;
    vec4 surface=texture(geometry,uv);
    float blocked=0.;
    if(surface.a>.005){
      float z=(surface.r/surface.a-.5)*8.;
      blocked=surface.a*smoothstep(-.014,.014,z-ink.w);
    }
    float extinction=(1.-blocked)*(1.-.88*texture(frontGas,uv).a);
    float a=.36*exp(-.5*ink.x*ink.x)/ink.y*ink.z*extinction;
    vec3 seed=fract(vec3(gl_FragCoord.xyx)*vec3(.1031,.1030,.0973));
    seed+=dot(seed,seed.yzx+33.33);
    a*=.945+.11*fract((seed.x+seed.y)*seed.z);
    color=vec4(vec3(a),a);
  }`
  const prog=program(fragment,vertex),vao=gl.createVertexArray(),buffer=gl.createBuffer()
  gl.useProgram(prog.id);gl.uniform1i(prog.geometry,4);gl.uniform1i(prog.frontGas,6)
  gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer)
  gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,24,0)
  gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,4,gl.FLOAT,false,24,8)
  gl.bindVertexArray(null)
  let mesh=new Float32Array(4096)
  return (paths,w,h)=>{
    const count=paths.reduce((n,path)=>n+path.length*2,0)
    if(!count)return
    if(mesh.length<count*6)mesh=new Float32Array(2**Math.ceil(Math.log2(count*6)))
    let at=0
    for(const path of paths){
      for(let i=0;i<path.length;i++){
        const p=path[i],before=path[Math.max(0,i-1)],after=path[Math.min(i+1,path.length-1)]
        const dx=after.x-before.x,dy=after.y-before.y,length=Math.max(.00001,Math.hypot(dx,dy))
        for(let side=-3;side<=3;side+=6){
          const offset=side*p.sigma/length
          mesh[at++]=p.x-dy*offset;mesh[at++]=p.y+dx*offset
          mesh[at++]=side;mesh[at++]=p.sigma;mesh[at++]=p.life;mesh[at++]=p.depth
        }
      }
    }
    gl.useProgram(prog.id);gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer)
    gl.bufferData(gl.ARRAY_BUFFER,mesh.subarray(0,at),gl.STREAM_DRAW)
    gl.uniform2f(prog.viewport,w,h);gl.uniform2f(prog.pixels,gl.drawingBufferWidth,gl.drawingBufferHeight)
    gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA)
    let first=0
    for(const path of paths){gl.drawArrays(gl.TRIANGLE_STRIP,first,2*path.length);first+=2*path.length}
    gl.disable(gl.BLEND);gl.bindVertexArray(null)
  }
}

// Batch similarly focused segments into ink exposures for the Canvas renderer.
export function softwareTrails(ctx,paths,items,dpr){
  const bins=new Map()
  for(const path of paths)for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i],x=(a.x+b.x)*.5,y=(a.y+b.y)*.5
    // Split a segment where a sphere silhouette or near surface crosses it.
    // Clipping the intersection preserves the live tip at grazing incidence.
    const cuts=[0,1],dx=b.x-a.x,dy=b.y-a.y,dz=b.depth-a.depth
    const nearby=items.filter(it=>Math.abs(x-it.x)<=it.r+.5*Math.abs(dx)&&Math.abs(y-it.y)<=it.r+.5*Math.abs(dy))
    function intersect(aa,bb,cc){
      const disc=bb*bb-aa*cc
      if(aa<1e-10||disc<=0)return
      const root=Math.sqrt(disc)
      for(const t of [(-bb-root)/aa,(-bb+root)/aa])if(t>0&&t<1)cuts.push(t)
    }
    for(const it of nearby){
      const u=a.x-it.x,v=a.y-it.y,z=(a.depth-it.depth)*it.scale,dzPx=dz*it.scale
      const aa=dx*dx+dy*dy,bb=dx*u+dy*v,cc=u*u+v*v-it.r*it.r
      intersect(aa,bb,cc);intersect(aa+dzPx*dzPx,bb+dzPx*z,cc+z*z)
    }
    cuts.sort((m,n)=>m-n)
    const sigma=Math.round(2*(a.sigma+b.sigma))/4,age=Math.ceil(b.life*12)
    const key=sigma+'/'+age
    if(!bins.has(key))bins.set(key,{path:new Path2D(),sigma,age})
    const segments=bins.get(key).path
    for(let j=1;j<cuts.length;j++){
      const lo=cuts[j-1],hi=cuts[j],t=(lo+hi)*.5
      if(nearby.some(it=>{
        const h=it.r*it.r-(a.x+dx*t-it.x)**2-(a.y+dy*t-it.y)**2
        return h>0&&(a.depth-it.depth+dz*t)*it.scale<Math.sqrt(h)
      }))continue
      segments.moveTo(a.x+dx*lo,a.y+dy*lo);segments.lineTo(a.x+dx*hi,a.y+dy*hi)
    }
  }
  ctx.save();ctx.lineWidth=1
  for(const {path,sigma,age} of bins.values()){
    ctx.filter=sigma>.5?'blur('+Math.sqrt(sigma*sigma-.16)*dpr+'px)':'none'
    ctx.strokeStyle='rgba(255,255,255,'+(.86*age/12)+')';ctx.stroke(path)
  }
  ctx.restore()
}
