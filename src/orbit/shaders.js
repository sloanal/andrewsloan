import {NEAR_CLIP} from './optics.js'
import {LIMIT} from './physics.js'
export const quad=`#version 300 es
precision highp float;
uniform vec4 rect;
out vec2 uv;
void main(){
  vec2 p=vec2(float(gl_VertexID & 1),float(gl_VertexID >> 1))*2.-1.;
  uv=p*.5+.5;gl_Position=vec4(rect.xy+rect.zw*p,0.,1.);
}`
const header=`#version 300 es
precision highp float;
precision highp int;
precision highp sampler3D;
in vec2 uv;
`
const camera=`
uniform vec4 view,windowLens;
uniform vec2 roll,axisOffset;
uniform float eyeDistance,focusDepth;
// Top-left drawing coordinates to a ray through the primary's focal plane.
void ray(out vec3 base,out vec3 eye){
  vec2 s=(vec2(uv.x,1.-uv.y)-windowLens.xy)*windowLens.zw;
  vec2 q=vec2(dot(s,roll),dot(s,vec2(-roll.y,roll.x)));
  base=vec3(view.x*q.x+view.y*view.z*q.y,-view.y*q.x+view.x*view.z*q.y,-view.w*q.y);
  vec2 a=axisOffset;
  vec3 offset=vec3(view.x*a.x+view.y*view.z*a.y,-view.y*a.x+view.x*view.z*a.y,-view.w*a.y);
  eye=vec3(view.y*view.w,view.x*view.w,view.z)-(base+offset)/eyeDistance;
  base*=1.-focusDepth/eyeDistance;
}
float planeHit(vec3 base,vec3 eye){
  float cosine=abs(eye.z)<.0001?(eye.z<0.?-.0001:.0001):eye.z;
  return -base.z/cosine;
}
float focus(float z,float scale){
  return .18+scale*min(.078,(.028+.033*smoothstep(.85,1.65,z-.065))*pow(max(0.,z-.065),1.65)+.006*pow(max(0.,-z-.23),1.18));
}
uniform float planeStrength;
const float nearClip=${NEAR_CLIP};
float noise(uvec2 p){
  uint h=p.x*0x9e3779b9u ^ p.y*0x85ebca6bu;
  h^=h>>16u;h*=0x7feb352du;h^=h>>15u;h*=0x846ca68bu;h^=h>>16u;
  return float(h>>8u)*(1./16777216.);
}
`
export const sphere=header+`
uniform vec4 material; // family, phase, edge softness, exposure
uniform vec3 pigment,axis;
uniform float glint;
uniform int transitCount;
uniform bool hasCrescent;
uniform sampler2D rimFlux;
uniform vec4 transits[${LIMIT}];
uniform mat3 frame;
uniform vec2 roll;
uniform vec4 lens; // disc radius (px), circle of confusion (px), quad extent, camera depth
uniform float scale;
layout(location=0) out vec4 radiance;
layout(location=1) out vec4 surfaceDepth;
layout(location=2) out vec4 limbLens;
vec4 sampleSphere(vec2 p,out float darkReflection){
  float r=length(p),z=sqrt(max(0.,1.-r*r));
  vec3 n=normalize(vec3(p,z)),local=frame*n;
  float facing=dot(local,axis),primary=1.-step(.5,material.x);
  float wash=smoothstep(.08,.97,facing),tip=smoothstep(.81,1.,facing);
  float ember=primary*smoothstep(.57,1.,-facing);
  float light=max(wash,ember*.8);
  float lipDistance=(r-.973)/(.028+.034*material.z);
  float lip=exp(-lipDistance*lipDistance);
  float shoulder=(r-.89)/.105;
  float inner=exp(-shoulder*shoulder);
  float facet=smoothstep(.17,.92,facing);
  float flare=(.32+2.43*glint)*facet*lip;
  float foil=inner*facet*(.42+.58*glint);
  vec3 fringe=mix(vec3(.12,.99,.48),vec3(1.,.90,.16),smoothstep(-.06,.58,local.x));
  float gold=lip*max(ember,facet*.33)*(.26+.60*glint);
  vec3 ink=vec3(.022,.023,.034)+pigment*wash*(.63+material.w*.62)+
    vec3(.44,.35,.24)*tip*(.31+.69*primary)+vec3(.99,.16,.034)*ember;
  ink=mix(ink,fringe,foil*.98)+vec3(.96,.99,1.)*flare+vec3(.99,.83,.07)*gold;
  vec3 excess=max(ink-.76,vec3(0.));
  ink-=.42*excess*excess/(.16+excess);
  float feather=.006+material.z*(.012+.138*light);
  float width=max(feather,.5*fwidth(r));
  float cover=1.-smoothstep(1.-width,1.+width,r);
  float veil=smoothstep(.71,1.09,r)*light*(.10+.28*material.z);
  float fresnel=pow(1.-z,3.);
  float coating=.20+.14*material.z+.30*wash+.19*ember+.35*fresnel+.45*lip*facet;
  // Curved reflection of a dark field between the two luminous shoulders.
  float band=1.-smoothstep(.12,.54,abs(facing+.20-.15*local.x));
  float obsidian=primary*band*(.68+.32*smoothstep(-.5,.5,local.y))*(1.-.72*lip);
  darkReflection=obsidian*cover;
  ink=mix(ink,vec3(.004,.006,.011),obsidian);
  float alpha=cover*(1.-veil)*mix(min(1.,coating),.985,obsidian);
  return vec4(ink*alpha,alpha);
}
void main(){
  vec2 screen=(uv*2.-1.)*lens.z;
  vec2 p=vec2(dot(screen,roll),dot(screen,vec2(-roll.y,roll.x)));
  // A foreground body refracts the image of the body behind it. The nearer
  // silhouette and its dust-deflection field keep their own coordinates.
  vec2 source=p;
  float magnification=1.;
  for(int i=0;i<transitCount;i++){
    vec4 lensing=transits[i];
    vec2 delta=(source-lensing.xy)/lensing.z;
    float q=dot(delta,delta);
    if(q>=6.25)continue;
    float r=sqrt(q),aperture=1.-smoothstep(.70,1.025,r);
    float bend=lensing.w*(aperture*(1.-.32*min(q,1.))+.024*(1.-smoothstep(1.,1.5,r)));
    source-=delta*lensing.z*bend;
    magnification+=.28*lensing.w*exp(-7.*(q-1.24)*(q-1.24));
  }
  float darkReflection;
  vec4 light=sampleSphere(source,darkReflection);
  light.rgb*=magnification;
  float z=lens.w+lens.x/scale*sqrt(max(0.,1.-dot(source,source)));
  // Refract rear rays through the glass. Continue the bend into the shadow halo.
  float r=length(p);vec2 radial=p/max(r,.0001);
  float facing=dot(frame*vec3(radial,0.),axis);
  float shadow=(1.-smoothstep(.0,.72,facing))*(1.-(1.-step(.5,material.x))*smoothstep(.50,.97,-facing)*.93);
  float limbDistance=(r-1.065)/.195;
  float rho=min(r,1.),eta=.72;
  float snell=rho*(sqrt(1.-eta*eta*rho*rho)-eta*sqrt(1.-rho*rho));
  float halo=(.34+.66*shadow)*exp(-limbDistance*limbDistance);
  float aperture=1.-smoothstep(.78,1.04,r);
  float weight=mix(halo,min(1.,3.8*snell),aperture);
  float radius=lens.x/scale;
  float strength=mix(min(.37,radius*1.38),min(.86,radius*3.25),aperture);
  vec2 bend=-radial*strength;
  float entry=lens.w+radius*sqrt(max(0.,1.-r*r));
  limbLens=vec4(.5+bend/1.8,.5+clamp(entry,-4.,4.)*.125,1.)*weight;
  float px=(r-1.)*lens.x;
  if(hasCrescent&&abs(px)<3.6&&r>.0001){
    float angle=atan(radial.y,radial.x)/6.283185307;
    float flux=textureLod(rimFlux,vec2(angle,.5),0.).r;
    float sigma=.56+min(.40,lens.y*.07);
    float arc=flux*exp(-.5*px*px/(sigma*sigma));
    vec3 spectrum=mix(vec3(.25,1.,.38),vec3(1.,.93,.23),smoothstep(-.75,.65,px));
    light.rgb+=spectrum*arc*1.65;
    light.a+=arc*(1.-light.a);
  }
  radiance=light;
  float edge=max(.016,.5*fwidth(length(source)));
  float coverage=1.-smoothstep(1.-edge,1.+edge,length(source));
  surfaceDepth=vec4((.5+clamp(z,-4.,4.)*.125)*coverage,darkReflection*coverage,0.,coverage);
}`
// Blur premultiplied light, coverage and refraction together before placing the
// body back into the scene. Adjacent Gaussian taps share one bilinear fetch.
export const gaussian=header+`
uniform sampler2D lightMap,depthMap,bendMap;
uniform vec2 direction;
uniform float tileFraction,halfTexel,centerWeight;
uniform vec2 pairs[4];
layout(location=0) out vec4 radiance;
layout(location=1) out vec4 geometry;
layout(location=2) out vec4 refraction;
void tap(vec2 p,float w){
  p=clamp(p,vec2(halfTexel),vec2(tileFraction-halfTexel));
  radiance+=w*texture(lightMap,p);
  geometry+=w*texture(depthMap,p);
  refraction+=w*texture(bendMap,p);
}
void main(){
  vec2 center=uv*tileFraction;
  radiance=vec4(0.);geometry=vec4(0.);refraction=vec4(0.);
  tap(center,centerWeight);
  for(int i=0;i<4;i++){
    vec2 offset=direction*pairs[i].x;
    tap(center-offset,pairs[i].y);tap(center+offset,pairs[i].y);
  }
}`
export const dust=header+camera+`
uniform sampler3D cloud;
uniform sampler2D pressure,geometry,limbs;
uniform vec2 drift;
uniform float openingShade;
uniform float scale;
layout(location=0) out vec4 behind;
layout(location=1) out vec4 ahead;
const vec3 halfBox=vec3(5.6,4.2,2.15);
void accumulate(inout vec4 sum,vec3 tint,float alpha){
  sum=vec4(tint*alpha,alpha)+sum*(1.-alpha);
}
void main(){
  vec3 base,eye;ray(base,eye);
  mat2 orbit=mat2(drift.x,drift.y,-drift.y,drift.x);
  vec3 origin=vec3(orbit*base.xy,base.z),dir=vec3(orbit*eye.xy,eye.z);
  vec3 inv=1./(dir+vec3(.000001));
  vec3 a=(-halfBox-origin)*inv,b=(halfBox-origin)*inv;
  vec3 lo=min(a,b),hi=max(a,b);
  float start=max(max(lo.x,lo.y),lo.z),end=min(min(hi.x,hi.y),hi.z);
  float toEye=eyeDistance-focusDepth;
  end=min(end,toEye-nearClip);
  ahead=vec4(0.);behind=vec4(0.);
  if(end<=start)return;
  vec4 g=texture(geometry,uv);
  float hit=planeHit(base,eye),split=g.a>.012?(g.r/g.a-.5)*8.:hit;
  if(g.a<=.012)split=mix(clamp(hit,start,end),0.,planeStrength);
  vec4 limb=texture(limbs,uv);
  vec2 deflection=(limb.rg-.5*limb.a)*1.8;
  float limbDepth=limb.a>.001?(limb.b/limb.a-.5)*8.:0.;
  vec3 kick=vec3(view.x*deflection.x+view.y*view.z*deflection.y,
    -view.y*deflection.x+view.x*view.z*deflection.y,-view.w*deflection.y);
  kick.xy=orbit*kick.xy;
  float cameraZ=base.z+eye.z*toEye,thickness2=.0009;
  float cameraR=sqrt(cameraZ*cameraZ+thickness2);
  float stepSize=(end-start)/44.;
  float t=start+stepSize*.5;
  for(int i=0;i<44;i++,t+=stepSize){
    vec3 location=origin+dir*t+kick*clamp(limbDepth-t,0.,1.8);
    float sheet=0.;
    if(planeStrength>0.){
      // Integral of the vertical index gradient along the ray to z=0.
      // The rationalized form stays finite for rays parallel to the plane.
      float z=base.z+eye.z*t,r=sqrt(z*z+thickness2);
      float integral=thickness2*(toEye-t)*(cameraZ+z)/(r*cameraR*(r+cameraR));
      sheet=-.64*planeStrength*integral/(1.+abs(integral));
      location.z+=sheet;
    }
    vec3 st=location/(2.*halfBox)+.5;
    float lod=log2(1.+focus(t,scale)*14./scale);
    vec3 ink=textureLod(cloud,st,lod).rgb;
    vec3 dispersion=(vec3(0.,0.,sheet*.32)+.16*kick*clamp(limbDepth-t,0.,1.8))/(2.*halfBox);
    if(dot(dispersion,dispersion)>.00000004)ink.b=textureLod(cloud,st+dispersion,lod).b;
    float peak=max(ink.r,max(ink.g,ink.b));
    if(peak<.002)continue;
    vec3 world=base+eye*t;
    float response=(texture(pressure,world.xy/5.4+.5).r*255.-128.)/127.;
    float compression=1.+response*exp(-world.z*world.z/.032);
    float density=-log(max(.01,1.-peak))*2.65*compression*length(dir);
    vec3 tint=ink/peak;
    float front=clamp((t-split)/stepSize+.5,0.,1.);
    accumulate(behind,tint,1.-exp(-density*stepSize*(1.-front)));
    // Dust just in front of the dark reflective lobe receives less bounced light.
    float bounce=1.-.94*g.g*exp(-.78*max(0.,t-split));
    accumulate(ahead,tint*bounce,1.-exp(-density*stepSize*front));
  }
  // Feather only the blue dust behind the lower-left copy in the opening view.
  float corner=openingShade*(1.-smoothstep(.12,.49,uv.x))*(1.-smoothstep(.10,.47,uv.y));
  behind.rgb*=1.-corner*smoothstep(0.,.14,(behind.b-max(behind.r,behind.g))/max(behind.a,.001));
  ahead.rgb*=1.-corner*smoothstep(0.,.14,(ahead.b-max(ahead.r,ahead.g))/max(ahead.a,.001));
}`
export const print=header+camera+`
uniform sampler2D solids,geometry,backGas,frontGas,limbs;
uniform float scale;
out vec4 color;
float filament(float distancePx,float sigma){return exp(-.5*distancePx*distancePx/(sigma*sigma))*.41/sigma;}
float ecliptic(vec2 p,float depth){
  float r=length(p),clip=exp(-.060*r*r);
  vec2 axis=vec2(.92*p.x+.392*p.y,-.392*p.x+.92*p.y);
  vec2 footprint=max(fwidth(axis),vec2(.00001));
  float softLeft=1.-smoothstep(.14,.49,uv.x);
  float sigma=.53+focus(depth,scale)*.21+softLeft*2.4;
  float radial=max(fwidth(r),.00001),rings=0.;
  const float radii[6]=float[6](.65,.96,1.53,2.08,2.86,3.68);
  for(int i=0;i<6;i++){
    float fade=.44+.56*smoothstep(-.74,.62,sin(float(i)*1.7)*p.x+cos(float(i)*1.7)*p.y);
    rings+=filament((r-radii[i])/radial,sigma)*fade;
  }
  vec2 cell=abs(fract(axis/.27+.5)-.5)*.27/footprint;
  vec2 major=abs(fract(axis/1.08+.5)-.5)*1.08/footprint;
  // Filter each family independently as it foreshortens to subpixel spacing.
  vec2 visible=1.-smoothstep(vec2(.045),vec2(.18),footprint);
  float ruled=dot(visible,vec2(filament(cell.x,sigma),filament(cell.y,sigma)));
  float axes=filament(major.x,sigma)*visible.x+filament(major.y,sigma)*visible.y;
  return clip*(rings*.24*(1.-smoothstep(.065,.24,radial))+ruled*.106+axes*.075);

}
void main(){
  vec4 body=texture(solids,uv),meta=texture(geometry,uv);
  vec4 farFog=texture(backGas,uv),nearFog=texture(frontGas,uv);
  vec3 base,eye;ray(base,eye);
  float floorZ=planeHit(base,eye);
  vec2 plane=base.xy+eye.xy*floorZ;
  float solidZ=meta.a>.012?(meta.r/meta.a-.5)*8.:0.;
  vec4 glass=texture(limbs,uv);
  vec2 kick=(glass.rg-.5*glass.a)*1.8;
  float glassZ=glass.a>.001?(glass.b/glass.a-.5)*8.:floorZ;
  float travel=clamp(glassZ-floorZ,0.,1.8);
  // Project the refracted offset onto the ruled plane at the rear intersection.
  vec2 transverse=vec2(view.x*kick.x+view.y*view.z*kick.y,-view.y*kick.x+view.x*view.z*kick.y);
  plane+=travel*(transverse+eye.xy*view.w*kick.y*eye.z/(eye.z*eye.z+.012));
  float line=ecliptic(plane,floorZ)*(1.-body.a*(1.-smoothstep(-.012,.012,floorZ-solidZ)));
  line*=step(floorZ,eyeDistance-focusDepth-nearClip);
  vec3 black=vec3(.014,.015,.020);
  float d=eye.z;
  float pixels=d/max(length(vec2(dFdx(d),dFdy(d))),.00001);
  float slit=exp(-2.8*pixels*pixels);
  float thread=exp(-1.85*(pixels-1.05)*(pixels-1.05));
  // Resolve the knife edge at output resolution, from the light behind it.
  vec3 farLight=farFog.rgb*(1.-.97*slit*planeStrength)+black*(1.-farFog.a);
  farLight+=planeStrength*thread*(farFog.rgb*1.5+vec3(.11,.095,.09)*farFog.a);
  vec3 image=nearFog.rgb+(body.rgb+farLight*(1.-body.a))*(1.-nearFog.a);
  image+=vec3(.94,.94,1.)*line*(1.-nearFog.a*.83);
  image=max(vec3(0.),image*1.27-.059);
  // One photographic grain, applied after focus and atmospheric extinction.
  uvec2 px=uvec2(gl_FragCoord.xy);
  float grain=(noise(px)-.5)+.19*(noise(px/2u+uvec2(7919,2971))-.5);
  float l=max(image.r,max(image.g,image.b));
  image+=grain*(.014+.196*sqrt(l))*(.67+.33*image);
  color=vec4(max(vec3(0.),image),1.);
}`
