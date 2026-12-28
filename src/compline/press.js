import * as THREE from 'three'
import * as S from './shaders.js'
import {dice} from './random.js'
import {wear} from './wear.js'

const {Vector2,Vector3,Vector4,Matrix4,Color}=THREE
THREE.ColorManagement.enabled=false
// The coarseness of the paper, and how soft the near things go, in page pixels.
const CELL=4.6,BLUR=8.5
export const WIDE=96,TALL=64

// One tile of noise does all the ageing: two clouds, a web of cracks, and grit.
function grit(size=512){
  const roll=dice('grit'),data=new Uint8Array(size*size*4),lattice=n=>Float32Array.from({length:n*n},()=>roll())
  const cloud=(first,octaves)=>{const layers=[];for(let o=0,n=first;o<octaves;o++,n*=2)layers.push([n,lattice(n),.5**o]);return (u,v)=>{let s=0,w=0;for(const [n,l,k] of layers){const x=u*n,y=v*n,i=Math.floor(x),j=Math.floor(y),a=x-i,b=y-j,f=a*a*(3-2*a),g=b*b*(3-2*b),i1=(i+1)%n,j1=(j+1)%n;s+=k*((l[j%n*n+i%n]*(1-f)+l[j%n*n+i1]*f)*(1-g)+(l[j1*n+i%n]*(1-f)+l[j1*n+i1]*f)*g);w+=k}return s/w}}
  const one=cloud(4,7),two=cloud(6,6),warp=cloud(5,4),cells=9,seeds=Array.from({length:cells*cells},()=>[roll(),roll()])
  const web=(u,v)=>{const x=u*cells,y=v*cells,i=Math.floor(x),j=Math.floor(y);let a=9,b=9;for(let dj=-1;dj<2;dj++)for(let di=-1;di<2;di++){const s=seeds[((j+dj+cells)%cells)*cells+(i+di+cells)%cells],d=Math.hypot(i+di+s[0]-x,j+dj+s[1]-y);if(d<a){b=a;a=d}else if(d<b)b=d}return b-a}
  const wide=v=>Math.max(0,Math.min(255,((v-.5)*1.75+.5)*255))
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){const u=i/size,v=j/size,k=(j*size+i)*4,p=one(u,v),q=two(u,v);data[k]=wide(p);data[k+1]=Math.min(255,web((u+(warp(u,v)-.5)*.1+1)%1,(v+(q-.5)*.1+1)%1)*255);data[k+2]=roll()*255;data[k+3]=wide(q)}
  const t=new THREE.DataTexture(data,size,size,THREE.RGBAFormat);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=4;t.needsUpdate=true;return t
}
const full=(()=>{const g=new THREE.BufferGeometry;g.setAttribute('position',new THREE.BufferAttribute(new Float32Array([-1,-1,0,3,-1,0,-1,3,0]),3));return g})()
const raw=(vertexShader,fragmentShader,uniforms,more={})=>new THREE.RawShaderMaterial({glslVersion:THREE.GLSL3,vertexShader,fragmentShader,uniforms,side:THREE.DoubleSide,...more})
const inked={transparent:true,depthWrite:false,blending:THREE.CustomBlending,blendEquation:THREE.AddEquation,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcAlphaFactor}

export class Press{
  constructor(canvas,{phone=false}={}){
    this.gl=new THREE.WebGLRenderer({canvas,antialias:false,alpha:false,depth:false,stencil:false,powerPreference:'high-performance'});this.gl.outputColorSpace=THREE.LinearSRGBColorSpace;this.gl.autoClear=false
    this.scene=new THREE.Scene;this.scene.matrixWorldAutoUpdate=true;this.camera=new THREE.PerspectiveCamera(46,1,.25,900)
    this.sun=new THREE.OrthographicCamera(-80,80,80,-80,1,420);this.sun.layers.set(1);this.reach=78
    this.noise=grit();this.phone=phone
    const u=v=>({value:v}),c=()=>u(new Color)
    this.dot=u(5);const sky=()=>({uSky0:c(),uSky1:c(),uSky2:c(),uDisc:c(),uDeep:c(),uDiscDir:u(new Vector3(0,0,-1)),uDiscUp:u(new Vector3(0,1,0)),uDiscSize:u(.08),uDiscShow:u(1),uStars:u(0),uClouds:u(0),uTime:u(0),uBody:u(0),uFold:u(1),uSheet:u(0),uYaw:u(0),uUnproject:u(new Matrix4),uEye:u(new Vector3),uNoise:u(this.noise),uDot:this.dot})
    this.here=sky();this.next=sky()
    const h=this.here
    this.u={uNoise:u(this.noise),uSky0:h.uSky0,uSky1:h.uSky1,uSky2:h.uSky2,uDeep:h.uDeep,uTime:h.uTime,uLit:c(),uTread:c(),uShade:c(),uFloor:c(),uCloak0:c(),uCloak1:c(),uGlow:c(),uLine:c(),
      uSun:u(new Vector3(.6,.6,.5).normalize()),uShadow:u(null),uShadowM:u(new Matrix4),uSkyTex:u(null),uSkyNext:u(null),uRes:u(new Vector2),uMist:u(new Vector2(-10,30)),uHaze:u(.004),uGloom:u(0),uClip:u(-1e4),uScale:u(1),uDot:h.uDot,uFocus:u(14),uDisc:h.uDisc,uDiscDir:h.uDiscDir,
      uLamp:u(Array.from({length:S.LAMPS},()=>new Vector4)),uRing:u(Array.from({length:6},()=>new Vector4(0,0,-99,0))),uMirror:u(null),uCall:u(0)}
    this.skyHere=raw(S.FULL,S.SKYF,this.here,{depthTest:false,depthWrite:false});this.skyNext=raw(S.FULL,S.SKYF,this.next,{depthTest:false,depthWrite:false})
    this.depth=raw(S.DEPTHV,S.DEPTHF,{},{colorWrite:false})
    this.shaft=raw(S.FULL,S.SHAFTF,{uShadow:this.u.uShadow,uShadowM:this.u.uShadowM,uDepth:u(null),uUnproject:h.uUnproject,uEye:h.uEye,uTime:h.uTime,uReach:u(110),uStop:u(new Vector4(0,0,0,1))},{depthTest:false,depthWrite:false})
    const near=u(.25),far=u(900),depth=this.shaft.uniforms.uDepth;this.reads=u(null)
    this.lens=raw(S.FULL,S.LENSF,{uColor:u(null),uDepth:depth,uRes:this.u.uRes,uNear:near,uFar:far,uFocus:this.u.uFocus,uBlur:u(0)},{depthTest:false,depthWrite:false})
    this.thumb=raw(S.FULL,S.SWATCHF,{uLens:u(null),uCell:u(new Vector2(1/WIDE,1/TALL))},{depthTest:false,depthWrite:false})
    this.print=raw(S.FULL,S.PRINTF,{uLens:u(null),uNormal:u(null),uDepth:depth,uShafts:u(null),uNoise:u(this.noise),uWear:u(null),uRes:this.u.uRes,uInk:u(.3),uShaft:u(0),uFade:u(1),uScale:u(1),uDot:this.dot,uNear:near,uFar:far,uGrainy:u(1),uLine:this.u.uLine,uDeep:h.uDeep,uBeam:c(),uFall:u(new Vector2(-.6,.8)),uWord:u([new Vector4,new Vector4,new Vector4,new Vector4]),uBurn:u(new Vector4),uReach:u(new Vector2(200,140)),uPlate:u([new Color,new Color,new Color,new Color])},{depthTest:false,depthWrite:false})
    this.plate=new THREE.Mesh(full);this.plate.frustumCulled=false;this.flat=new THREE.Scene;this.flat.add(this.plate);this.eye=new THREE.Camera
    const back=new THREE.Mesh(full,raw(S.FULL,S.BACKF,{uSkyTex:this.u.uSkyTex},{depthTest:false,depthWrite:false}));back.renderOrder=-10;back.frustumCulled=false;this.scene.add(back)
    const size=phone?2048:4096;this.shadow=new THREE.WebGLRenderTarget(size,size,{generateMipmaps:false,depthBuffer:true});this.shadow.depthTexture=new THREE.DepthTexture(size,size,THREE.UnsignedIntType);this.shadow.depthTexture.compareFunction=THREE.LessEqualCompare;this.shadow.depthTexture.magFilter=this.shadow.depthTexture.minFilter=THREE.LinearFilter
    this.u.uShadow.value=this.shadow.depthTexture
    this.mirror=new THREE.PerspectiveCamera;this.mirror.matrixAutoUpdate=false;this.mirror.matrixWorldAutoUpdate=false
  }
  material(kind,own){
    const u=this.u
    if(kind==='stone')return raw(S.STONEV,S.STONEF,{...u,...own})
    if(kind==='portal')return raw(S.STONEV,S.PORTALF,{...u,...own},{depthWrite:false})
    if(kind==='water')return raw(S.WATERV,S.WATERF,{...u,...own})
    if(kind==='flame')return raw(S.FLAMEV,S.FLAMEF,{...u,...own},inked)
    if(kind==='sole')return raw(S.SOLEV,S.SOLEF,{...u,...own},{...inked,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4})
    if(kind==='rim')return raw(S.RIMV,S.RIMF,{...u,...own},inked)
    if(kind==='fall')return raw(S.FALLV,S.FALLF,{...u,...own},inked)
    if(kind==='bird')return raw(S.BIRDV,S.BIRDF,{...u,...own},inked)
  }
  // One set of plates for the page, and a tiny one for trying things out.
  plates(w,h,samples){
    const flat={depthBuffer:false,generateMipmaps:false},half=v=>Math.max(2,Math.ceil(v/2)),target=(a,b,o)=>new THREE.WebGLRenderTarget(a,b,o),set={w,h}
    set.main=target(w,h,{count:2,samples,generateMipmaps:false});set.main.depthTexture=new THREE.DepthTexture(w,h,THREE.UnsignedIntType)
    set.skyA=target(w,h,flat);set.skyB=target(w,h,flat);set.soft=target(w,h,flat);set.skyM=target(half(w),half(h),flat);set.still=target(half(w),half(h),{count:2,generateMipmaps:false,samples:0});set.beams=target(Math.ceil(w/3),Math.ceil(h/3),flat)
    return set
  }
  scrap(set){if(set)for(const t of Object.values(set))if(t.isRenderTarget){t.depthTexture?.dispose();t.dispose()}}
  use(set,ratio){
    Object.assign(this,set);const u=this.u,p=this.print.uniforms;u.uRes.value.set(set.w,set.h);u.uSkyTex.value=set.skyA.texture;u.uSkyNext.value=set.skyB.texture;u.uMirror.value=set.still.textures[0]
    this.shaft.uniforms.uDepth.value=set.main.depthTexture;this.lens.uniforms.uColor.value=set.main.textures[0];p.uLens.value=this.thumb.uniforms.uLens.value=set.soft.texture;p.uNormal.value=set.main.textures[1];p.uShafts.value=set.beams.texture;p.uScale.value=ratio;this.ratio=ratio
    this.dot.value=ratio<.5?0:Math.max(4,CELL*ratio)
  }
  resize(width,height,ratio){
    const w=Math.max(2,Math.round(width*ratio)),h=Math.max(2,Math.round(height*ratio));if(this.page?.w===w&&this.page.h===h&&this.fine===ratio)return
    this.fine=ratio;this.gl.setPixelRatio(1);this.gl.setSize(w,h,false);this.scrap(this.page);this.scrap(this.trial);this.page=this.plates(w,h,4)
    const k=Math.min(1,150/Math.max(width,height));this.small=k;this.trial=this.plates(Math.round(width*k),Math.round(height*k),0);this.use(this.page,ratio)
    // The wear belongs to the paper, so it is the same however fine the print.
    const key=width+'x'+height;if(this.worn!==key){this.worn=key;const t=this.print.uniforms.uWear;t.value?.dispose();t.value=new THREE.CanvasTexture(wear(this.sheet||=document.createElement('canvas'),width,height,Math.min(2,Math.max(1,ratio))));t.value.generateMipmaps=false;t.value.minFilter=THREE.LinearFilter}
  }
  // Compose for the open part of the page. The picture itself runs on to every edge.
  window({w,h,x0,x1,y0,y1}){const c=this.camera;c.aspect=(x1-x0)/(y1-y0);c.setViewOffset(x1-x0,y1-y0,-x0,-y0,w,h)}
  // A thumbnail of the picture before the words are inked, bottom row first. Asked for now, read whenever it is ready.
  glimpse(now=false){
    const gl=this.gl.getContext();this.tiny||=new THREE.WebGLRenderTarget(WIDE,TALL,{depthBuffer:false,generateMipmaps:false});this.pack||=gl.createBuffer()
    if(now){const px=new Uint8Array(WIDE*TALL*4);this.pass(this.thumb,this.tiny);this.gl.readRenderTargetPixels(this.tiny,0,0,WIDE,TALL,px);return px}
    let got=null
    if(this.asked){if(gl.clientWaitSync(this.asked,0,0)===gl.TIMEOUT_EXPIRED)return null;gl.deleteSync(this.asked);this.asked=null;got=new Uint8Array(WIDE*TALL*4);gl.bindBuffer(gl.PIXEL_PACK_BUFFER,this.pack);gl.getBufferSubData(gl.PIXEL_PACK_BUFFER,0,got);gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null)}
    this.pass(this.thumb,this.tiny);gl.bindBuffer(gl.PIXEL_PACK_BUFFER,this.pack);gl.bufferData(gl.PIXEL_PACK_BUFFER,WIDE*TALL*4,gl.STREAM_READ);gl.readPixels(0,0,WIDE,TALL,gl.RGBA,gl.UNSIGNED_BYTE,0);gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);this.asked=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);gl.flush();this.gl.setRenderTarget(null)
    return got
  }
  pass(material,target){this.plate.material=material;this.gl.setRenderTarget(target);this.gl.render(this.flat,this.eye)}
  // Aim the sun's view at a spot, and hold it to whole texels so shadows don't crawl.
  light(centre,dir){
    const s=this.sun,r=this.reach,cell=r*2/this.shadow.width;s.left=s.bottom=-r;s.right=s.top=r;s.updateProjectionMatrix()
    s.position.set(0,0,0);s.up.set(0,1,0);s.lookAt(-dir.x,-dir.y,-dir.z);s.updateMatrixWorld()
    const local=centre.clone().applyQuaternion(s.quaternion.clone().invert());local.x=Math.round(local.x/cell)*cell;local.y=Math.round(local.y/cell)*cell
    s.position.copy(local.applyQuaternion(s.quaternion)).addScaledVector(dir,210);s.updateMatrixWorld()
    this.u.uShadowM.value.multiplyMatrices(s.projectionMatrix,s.matrixWorldInverse)
  }
  // A proof goes no further than the lens. Only the first of a run needs the shadows cut.
  proof(options){this.use(this.trial,this.small);this.draw({...options,proof:true});const px=this.glimpse(true);this.use(this.page,this.fine);return px}
  draw({water=null,portal=true,shaft=0,proof=false,shadows=true}={}){
    const {gl,camera,scene,u,here,next}=this
    // A shift lens: the picture slides up the film, so what stands upright stays upright.
    camera.updateProjectionMatrix();const e=camera.projectionMatrix.elements;e[9]+=e[5]*(this.shift||0);camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();camera.updateMatrixWorld();u.uScale.value=this.h*.5*camera.projectionMatrix.elements[5]
    if(shadows){gl.setRenderTarget(this.shadow);gl.clear(true,true,false);scene.overrideMaterial=this.depth;gl.render(scene,this.sun);scene.overrideMaterial=null}
    const un=here.uUnproject.value
    if(water!==null){
      const m=this.mirror,plane=new Matrix4().set(1,0,0,0,0,-1,0,2*water,0,0,1,0,0,0,0,1);m.projectionMatrix.copy(camera.projectionMatrix);m.projectionMatrixInverse.copy(camera.projectionMatrixInverse)
      m.matrixWorld.multiplyMatrices(plane,camera.matrixWorld);m.matrixWorldInverse.copy(m.matrixWorld).invert()
      un.multiplyMatrices(m.matrixWorld,m.projectionMatrixInverse);here.uEye.value.setFromMatrixPosition(m.matrixWorld);this.pass(this.skyHere,this.skyM)
      u.uSkyTex.value=this.skyM.texture;u.uClip.value=water-.02;u.uRes.value.set(this.still.width,this.still.height);const wet=scene.getObjectsByProperty('isWater',true);wet.forEach(o=>o.visible=false)
      gl.setRenderTarget(this.still);gl.clear(true,true,false);gl.render(scene,m);wet.forEach(o=>o.visible=true);u.uSkyTex.value=this.skyA.texture;u.uClip.value=-1e4;u.uRes.value.set(this.w,this.h)
    }
    un.multiplyMatrices(camera.matrixWorld,camera.projectionMatrixInverse);here.uEye.value.copy(camera.position)
    this.pass(this.skyHere,this.skyA)
    if(portal){next.uUnproject.value.copy(un);next.uEye.value.copy(camera.position);next.uTime.value=here.uTime.value;this.pass(this.skyNext,this.skyB)}
    gl.setRenderTarget(this.main);gl.clear(true,true,false)
    // Lay the shapes down first, so nothing hidden is ever painted.
    camera.layers.set(1);scene.overrideMaterial=this.depth;gl.render(scene,camera);scene.overrideMaterial=null;camera.layers.set(0);gl.render(scene,camera)
    if(shaft>.004)this.pass(this.shaft,this.beams)
    this.lens.uniforms.uBlur.value=proof?0:BLUR*this.ratio;this.pass(this.lens,this.soft);if(proof)return
    // Edges darken away from the sun, as far as the page can tell.
    const p=this.print.uniforms,s=u.uSun.value.clone().transformDirection(camera.matrixWorldInverse),l=Math.hypot(s.x,s.y)||1;p.uFall.value.set(s.x/l,s.y/l)
    p.uShaft.value=shaft;this.pass(this.print,null)
  }
}
export {inked}
