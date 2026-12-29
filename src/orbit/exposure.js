// The standard exposure also serves screen capture. Use a single GPU device to
// lift the luminous pigments, the exact wordmark outlines and the sling into extended P3.
export async function extendedExposure(scene){
  const adapter=await navigator.gpu.requestAdapter({powerPreference:'low-power'})
  if(!adapter)throw Error('No HDR adapter')
  const device=await adapter.requestDevice()
  const module=device.createShaderModule({code:`
    override specularLift:f32=0.;
    struct Varying {@builtin(position) pos:vec4f,@location(0) uv:vec2f}
    @vertex fn vert(@builtin(vertex_index) i:u32)->Varying{
      let uv=vec2f(f32(i&1u),f32(i>>1u));
      return Varying(vec4f(uv.x*2.-1.,1.-uv.y*2.,0.,1.),uv);
    }
    @group(0) @binding(0) var samp:sampler;
    @group(0) @binding(1) var source:texture_2d<f32>;
    @fragment fn frag(v:Varying)->@location(0) vec4f{
      let ink=textureSample(source,samp,v.uv);
      let peak=max(ink.r,max(ink.g,ink.b));
      let scene=specularLift>0.;
      let gain=smoothstep(select(.71,.60,scene),1.,peak);
      let a=gain*ink.a;
      let white=min(ink.r,min(ink.g,ink.b));
      let spec=specularLift*max(smoothstep(.60,1.,white),.34*smoothstep(.67,1.,ink.g)*gain);
      return vec4f(ink.rgb*(1.+gain*1.18+spec)*a,a);
    }`})
  const makePipeline=specularLift=>device.createRenderPipelineAsync({layout:'auto',primitive:{topology:'triangle-strip'},
    vertex:{module,entryPoint:'vert'},fragment:{module,entryPoint:'frag',constants:{specularLift},targets:[{format:'rgba16float'}]}})
  const [scenePipeline,typePipeline]=await Promise.all([makePipeline(2.45),makePipeline(0)])
  const sampler=device.createSampler({minFilter:'linear',magFilter:'linear'})
  const layers=[]
  function output(parent,id,pipeline){
    const canvas=document.createElement('canvas');canvas.id=id;canvas.setAttribute('aria-hidden','true');parent.append(canvas)
    layers.push(canvas)
    const ctx=canvas.getContext('webgpu')
    ctx.configure({device,format:'rgba16float',alphaMode:'premultiplied',colorSpace:'display-p3',toneMapping:{mode:'extended'}})
    let texture,group
    return (source,w,h)=>{
      if(!texture||canvas.width!==w||canvas.height!==h){
        texture?.destroy();canvas.width=w;canvas.height=h
        texture=device.createTexture({size:[w,h],format:'rgba8unorm',usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST|GPUTextureUsage.RENDER_ATTACHMENT})
        group=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[{binding:0,resource:sampler},{binding:1,resource:texture.createView()}]})
      }
      device.queue.copyExternalImageToTexture({source},{texture,colorSpace:'display-p3'},[w,h])
      const enc=device.createCommandEncoder(),pass=enc.beginRenderPass({colorAttachments:[{
        view:ctx.getCurrentTexture().createView(),loadOp:'clear',storeOp:'store',clearValue:[0,0,0,0]}]})
      pass.setPipeline(pipeline);pass.setBindGroup(0,group);pass.draw(4);pass.end();device.queue.submit([enc.finish()])
    }
  }
  let observer,alive=true
  function cleanup(){alive=false;observer?.disconnect();for(const layer of layers)layer.remove()}
  try{
    const draw=output(scene.parentElement,'highlights',scenePipeline)
    scene.after(layers[0])
    const title=document.querySelector('#title'),glyphs=title.querySelector('img')
    await glyphs.decode()
    const titleLight=output(title,'type-light',typePipeline),mask=document.createElement('canvas')
    const currentRole=document.querySelector('.current-role')
    const careerLight=output(currentRole,'career-light',typePipeline),lettering=document.createElement('canvas')
    function exposeType(){
      const rect=title.getBoundingClientRect(),dpr=Math.min(2,devicePixelRatio)
      mask.width=Math.max(1,Math.round(rect.width*dpr));mask.height=Math.max(1,Math.round(rect.height*dpr))
      mask.getContext('2d').drawImage(glyphs,0,0,mask.width,mask.height)
      titleLight(mask,mask.width,mask.height)

      // Follow the live text's line breaks and link position at each viewport size.
      const box=currentRole.getBoundingClientRect(),style=getComputedStyle(currentRole)
      lettering.width=Math.max(1,Math.round(box.width*dpr));lettering.height=Math.max(1,Math.round(box.height*dpr))
      const ctx=lettering.getContext('2d')
      ctx.scale(lettering.width/box.width,lettering.height/box.height)
      ctx.font=style.fontWeight+' '+style.fontSize+' '+style.fontFamily
      ctx.letterSpacing=style.letterSpacing;ctx.fillStyle='white'
      const metrics=ctx.measureText('Hg'),range=document.createRange()
      const words=document.createTreeWalker(currentRole,NodeFilter.SHOW_TEXT)
      while(words.nextNode()){
        const node=words.currentNode
        for(const match of node.data.matchAll(/\S+/g)){
          range.setStart(node,match.index);range.setEnd(node,match.index+match[0].length)
          const bounds=range.getBoundingClientRect()
          const baseline=(bounds.height+metrics.fontBoundingBoxAscent-metrics.fontBoundingBoxDescent)/2
          ctx.fillText(match[0].toUpperCase(),bounds.left-box.left,bounds.top-box.top+baseline)
        }
      }
      careerLight(lettering,lettering.width,lettering.height)
    }
    exposeType();observer=new ResizeObserver(exposeType);observer.observe(title);observer.observe(currentRole)
    const sling=output(scene.parentElement,'sling-light',typePipeline),slingLayer=layers.at(-1)
    document.querySelector('#notes').after(slingLayer);slingLayer.hidden=true
    device.lost.then(cleanup)
    return {
      alive:()=>alive,
      scene(canvas){if(alive)draw(canvas,canvas.width,canvas.height)},
      // Shown only while there is a sling to see.
      sling(canvas){slingLayer.hidden=!canvas;if(alive&&canvas)sling(canvas,canvas.width,canvas.height)}
    }
  }catch(error){cleanup();device.destroy();throw error}
}
