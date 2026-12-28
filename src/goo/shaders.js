import {SWELL} from './fluid.js'

export const head=`#version 300 es
precision highp float;precision highp int;precision highp sampler2D;
`
export const cover=head+`void main(){vec2 p=vec2(gl_VertexID==1?3:-1,gl_VertexID==2?3:-1);gl_Position=vec4(p,0,1);}`

// Exact distance to the belt. Positive inside the chamber.
export const wall=head+`const float SWELL=${SWELL.toFixed(3)};
uniform vec4 lines[32];uniform vec4 discs[32];uniform vec4 spans[32];uniform int count;
uniform vec2 origin;uniform float density,weight;out vec4 color;
void main(){
  vec2 p=gl_FragCoord.xy/density+origin;float best=1e9,signed_=0.,all=-1e3;
  for(int i=0;i<count;i++){
    vec4 l=lines[i],c=discs[i],s=spans[i];vec2 e=l.zw-l.xy,q=p-l.xy;q-=e*clamp(dot(q,e)/dot(e,e),0.,1.);
    float d=length(q);if(d<best){best=d;signed_=dot(q,vec2(-e.y,e.x))<0.?-d:d;}
    q=p-c.xy;float r=length(q);
    if(dot(q,s.xy)>=s.z*r){d=r-c.z;if(abs(d)<best){best=abs(d);signed_=-d*c.w;}}
    // The last piece of a blob. Neighbouring blobs swell a little toward each other.
    if(s.w>0.){float h=max(0.,1.-abs(all-signed_)/SWELL);all=max(all,signed_)+h*h*SWELL*.25;best=1e9;}
  }
  // While blobs split or merge, two outlines are laid over each other by weight.
  color=vec4(all*weight);
}`

// Each particle carries how far its dye has travelled, not a color. Averaging
// that offset stays smooth where averaging colors would show every particle.
export const splatVertex=head+`
layout(location=0) in vec4 particle;layout(location=1) in float warm;
uniform vec2 origin,size;uniform float reach;out vec2 at;flat out vec3 drift;
void main(){
  at=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;drift=vec3(particle.zw,warm);
  gl_Position=vec4((particle.xy+at*reach-origin)/size*2.-1.,0,1);
}`
export const splat=head+`
in vec2 at;flat in vec3 drift;out vec4 color;
void main(){float k=1.-dot(at,at);if(k<=0.)discard;k*=k*k;color=vec4(k,drift*k);}`

const amount=`
uniform vec3 paper_,bed_;uniform sampler2D wallMap,gooMap;uniform float reach,full,held,melt;uniform sampler2D poolMap,bankMap;
uniform vec2 size;
vec2 inward(vec2 uv){
  vec2 e=vec2(.03)/size;
  vec2 g=vec2(texture(wallMap,uv+vec2(e.x,0)).x-texture(wallMap,uv-vec2(e.x,0)).x,
    texture(wallMap,uv+vec2(0,e.y)).x-texture(wallMap,uv-vec2(0,e.y)).x);
  return g/max(length(g),1e-4);
}
// Goo wets the wall: right at the edge, use what lies just inside it.
vec2 wetted(vec2 uv,float d,vec2 n){return uv+n*max(0.,reach*.42-d)/size;}
// How full a place is with every drop melted into its neighbours, counting only the
// room there is between the walls. The outline of the goo is drawn from this, so it
// is one round edge that meets a wall squarely, and never a row of separate drops.
// Where there is little room a trace of goo is enough to bridge it.
float pooled(vec2 uv){
  float room=texture(bankMap,uv).x;return texture(poolMap,uv).x/full/max(room,.02)+.44*held*(1.-smoothstep(.20,.44,room));
}
// Only a few drops fit in a thin neck, and any one of them moving on would leave a
// hole. So a chamber that has been poured full keeps its necks full: this is how
// thin the neck is here, from 0 to 1, and half its width.
vec2 neck(vec2 uv,float d,vec2 n){
  if(d<-.03||held<=0.)return vec2(0.,1.);
  float w=d;for(int i=1;i<5;i++)w=max(w,texture(wallMap,uv+n*reach*.3*float(i)/size).x);
  return vec2((1.-smoothstep(reach*.75,reach*1.15,w))*held,w);
}
float filled(vec2 uv,float d){
  // Kernels near a wall lose the part that falls outside it. Make that good.
  float t=clamp(d/reach,-1.,1.),share=.5+t*(1.09375-t*t*(1.09375-t*t*(.65625-t*t*.15625)));
  return texture(gooMap,uv).x/full/max(share,.25);
}`

// Screened membrane: the shape a pressurised skin takes when pinned at its edge.
export const membrane=head+amount+`
uniform sampler2D previous,coarse;uniform vec2 texel;uniform float cell,ease,roll;out vec4 color;
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy),top=textureSize(previous,0)-1;vec2 uv=gl_FragCoord.xy*texel;
  float d=texture(wallMap,uv).x;vec2 n=inward(uv);
  float full_=max(filled(wetted(uv,d,n),max(d,reach*.42)),.5*filled(uv+n*max(0.,reach*.85-d)/size,max(d,reach*.85)));
  full_=mix(full_,.95,neck(uv,d,n).x);
  float shore=melt>0.?smoothstep(.38,.62,pooled(uv)):smoothstep(.1,.42,full_);
  float mask=smoothstep(-cell*.7,cell*.7,d)*shore;
  float sum=0.;
  sum+=texelFetch(previous,clamp(p+ivec2(1,0),ivec2(0),top),0).x;
  sum+=texelFetch(previous,clamp(p-ivec2(1,0),ivec2(0),top),0).x;
  sum+=texelFetch(previous,clamp(p+ivec2(0,1),ivec2(0),top),0).x;
  sum+=texelFetch(previous,clamp(p-ivec2(0,1),ivec2(0),top),0).x;
  float h=cell*cell,press=mix(1.,clamp(full_,.7,1.7),.6);
  float next=(sum+h*press)/(4.+h/(roll*roll));
  if(ease>0.)next=mix(next,texture(coarse,uv).x,ease);
  color=vec4(next*mask);
}`
export const slope=head+`
uniform sampler2D previous;uniform float cell;out vec4 color;
float at(ivec2 p){return texelFetch(previous,clamp(p,ivec2(0),textureSize(previous,0)-1),0).x;}
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);
  // Sobel weights take the grid out of the reflections.
  float a=at(p+ivec2(-1,-1)),b=at(p+ivec2(0,-1)),c=at(p+ivec2(1,-1)),d=at(p+ivec2(-1,0)),e=at(p+ivec2(1,0)),
    f=at(p+ivec2(-1,1)),g=at(p+ivec2(0,1)),h=at(p+ivec2(1,1));
  color=vec4(at(p),vec2(c+2.*e+h-a-2.*d-f,f+2.*g+h-a-2.*b-c)/(8.*cell),1);
}`

export const noise=`
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 hash2(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
float value(vec2 p){vec2 i=floor(p),f=p-i;f=f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*value(p);p=mat2(1.6,1.2,-1.2,1.6)*p+7.3;a*=.5;}return s;}
`
export const VEIL=`
// How near the small type is, and how near the wordmark. The halos are broad and
// soft, so what they do to the metal never shows an edge of its own.
vec2 hush(vec2 p){
  vec3 w=texture(type_,(p-leaf.xy)/(leaf.zw-leaf.xy)).gba;
  return vec2(1.-(1.-smoothstep(0.,.4,w.y))*(1.-smoothstep(0.,.3,w.x)),smoothstep(0.,.3,w.z));
}
`
const LIT=`const vec3 LIGHT=normalize(vec3(-.52,-.62,.72));
float box(vec2 p,vec2 at,vec2 half_,float turn,float soft){
  float c=cos(turn),s=sin(turn);p-=at;p=abs(vec2(c*p.x+s*p.y,c*p.y-s*p.x))-half_;
  float d=length(max(p,0.))+min(max(p.x,p.y),0.)-.012;
  return 1.-smoothstep(-soft,soft,d);
}
// A small product-photography set: window, long strip, low fill, pale walls.
vec3 studio(vec3 r,float rough){
  vec2 q=r.xy/(1.+max(r.z,-.2));float k=length(q);
  float soft=.012+rough+.7*max(length(dFdx(q)),length(dFdy(q)));
  soft=min(soft,.4);
  vec3 c=mix(vec3(.02,.03,.06),vec3(.42,.40,.38),smoothstep(.5,1.05,k));
  float pane=box(q,vec2(-.24,-.31),vec2(.15,.085),.62,soft);
  float bar=1.-box(q,vec2(-.24,-.31),vec2(.007,.4),.62,soft)*step(rough,.05);
  c+=vec3(25.,24.4,23.6)*pane*bar*(.62+.9*smoothstep(-.12,-.42,q.y));
  c+=vec3(7.,8.6,10.5)*box(q,vec2(.43,.06),vec2(.03,.3),-.25,soft*1.5)*smoothstep(.42,-.2,q.y);
  c+=vec3(5.4,3.8,2.7)*box(q,vec2(-.08,.52),vec2(.26,.022),.1,soft);
  c+=vec3(3.)*box(q,vec2(.2,-.6),vec2(.2,.03),.2,soft);
  return c;
}
// What a look is told about the point it is colouring.
struct Goo{vec2 p,q,grade;vec3 eye;float d,thick,fresh,sun,nook,gloss;vec4 k;};
`

// What the goo throws onto the page: its light wherever there is goo.
export const glow=look=>head+amount+noise+`
uniform vec2 origin,middle;uniform float time,scale;uniform sampler2D skin,near,type_;uniform vec4 leaf;out vec4 color;`+LIT+VEIL+look+`
void main(){
  vec2 uv=gl_FragCoord.xy/floor(size*12.+.5);
  vec4 s=texture(gooMap,uv);vec2 p=uv*size+origin;
  float a=smoothstep(.15,.8,s.x/full)*step(0.,texture(wallMap,uv).x+.02);
  color=vec4(shed(p+s.yz/max(s.x,.02),clamp(s.w/max(s.x,.02),0.,1.))*a,a);
}`
export const blur=head+`
uniform sampler2D source;uniform vec2 step_,texel;out vec4 color;
void main(){
  vec2 uv=gl_FragCoord.xy*texel;vec4 sum=vec4(0);float all=0.;
  for(int i=-7;i<=7;i++){float w=exp(-float(i*i)/18.);sum+=texture(source,uv+step_*float(i))*w;all+=w;}
  color=sum/all;
}`

// The room between the walls, spread the same way as the goo it is compared with.
export const bank=head+`
uniform sampler2D source;uniform vec2 step_,texel;out vec4 color;
void main(){
  vec2 uv=gl_FragCoord.xy*texel;float sum=0.,all=0.;
  for(int i=-7;i<=7;i++){float w=exp(-float(i*i)/18.);sum+=smoothstep(-.02,.02,texture(source,uv+step_*float(i)).x)*w;all+=w;}
  color=vec4(sum/all);
}`

export const develop=head+`
uniform sampler2D source;out vec4 color;
void main(){vec3 c=texelFetch(source,ivec2(gl_FragCoord.xy),0).rgb;color=vec4((exp2(c*10.)-1.)/16.,1);}`

export const scene=look=>head+amount+noise+`
uniform sampler2D skin,near,wide,type_,cut_;uniform vec4 leaf,mark,words[3];
uniform vec2 origin,shift,screen,middle,lean;uniform float scale,ratio,time;
out vec4 color;
`+LIT+VEIL+look+`
vec4 smooth_(sampler2D map,vec2 uv){
  vec2 s=vec2(textureSize(map,0)),p=uv*s-.5,i=floor(p),f=p-i,g=1.-f;
  vec2 w0=g*g*g/6.,w1=(4.+3.*f*f*f-6.*f*f)/6.,w3=f*f*f/6.,w2=1.-w0-w1-w3;
  vec2 a=w0+w1,b=w2+w3,u=(i-.5+w1/a)/s,v=(i+1.5+w3/b)/s;
  return (texture(map,u)*a.x+texture(map,vec2(v.x,u.y))*b.x)*a.y+(texture(map,vec2(u.x,v.y))*a.x+texture(map,v)*b.x)*b.y;
}
vec3 film(vec3 x){
  // Straight through the mid-tones, then a shoulder that keeps hue.
  vec3 y=mix(x,1.-exp(-(x-.6)*2.5)*.4,step(.6,x));
  float peak=max(x.r,max(x.g,x.b));
  return clamp(mix(y,vec3(1.),smoothstep(2.5,9.,peak)*.6),0.,1.);
}
void main(){
  vec2 px=vec2(gl_FragCoord.x,screen.y-gl_FragCoord.y),p=px/scale+shift;
  vec2 uv=(p-origin)/size;float one=1./scale;
  vec2 e=vec2(1./CELL,0.),es=e.xx/size;
  // Past the mapped area the wall only gets further away.
  vec2 far=uv;uv=clamp(uv,vec2(.003),vec2(.997));
  float d=texture(wallMap,uv).x-length((far-uv)*size);
  vec2 edge=vec2(texture(wallMap,uv+vec2(es.x,0)).x-texture(wallMap,uv-vec2(es.x,0)).x,
    texture(wallMap,uv+vec2(0,es.y)).x-texture(wallMap,uv-vec2(0,es.y)).x);
  edge/=max(length(edge),1e-4);
  float chamber=clamp(d*scale+.5,0.,1.);
  vec3 eye=normalize(vec3(middle+lean-p,7.5));
  vec4 lamp=texture(near,uv),room_=texture(wide,uv);
  vec3 result=vec3(0);

  // Sheet: heavy uncoated stock over something rigid, with a cut edge.
  if(chamber<1.){
    float fibre=fbm(p*vec2(38.,31.))-.5,tooth=value(px/ratio*.9)-.5,cloud=fbm(p*.7+4.)-.5;
    vec3 paper=paper_*(1.02-.09*dot(px/screen,vec2(.45,.55)))*(1.+.05*cloud+.05*fibre+.035*tooth);
    vec2 g=abs(fract(p+.5)-.5)*scale/ratio,m=abs(fract(p*8.+.5)-.5)/8.*scale/ratio;
    float major=max(1.-smoothstep(.3,1.1,g.x),1.-smoothstep(.3,1.1,g.y));
    float minor=max(1.-smoothstep(.2,.9,m.x),1.-smoothstep(.2,.9,m.y));
    // The lattice runs under everything and thins out where there is type to read.
    vec4 word=texture(type_,(p-leaf.xy)/(leaf.zw-leaf.xy));
    float within=1.;
    for(int i=1;i<3;i++){vec2 o=max(words[i].xy-p,p-words[i].zw);within=min(within,smoothstep(-.02,.1,max(o.x,o.y)));}
    // Flipped type mixes with what is below it, so nothing may cross a letter.
    within*=1.-word.r;major*=1.-word.r;
    vec3 deep_=paper_*paper_*.62;
    paper=mix(paper,deep_,minor*.13*within);
    paper=mix(paper,mix(deep_,vec3(.80,.26,.20),.55),major*(.12+.3*within));
    // Rounded lip along the cut.
    float lip=smoothstep(-.034,-.004,d);
    vec3 n=normalize(vec3(edge*lip*1.5,1.));
    float lit=max(0.,dot(n,LIGHT))/LIGHT.z;
    vec3 c=paper*mix(1.,lit,.85);
    c+=vec3(.5,.49,.46)*lip*pow(max(0.,dot(reflect(-LIGHT,n),eye)),18.);
    // Colored light thrown up by the goo, which the whole page sits in.
    vec3 thrown=lamp.rgb*.62+room_.rgb*.6;
    c=c*(1.-.2*lamp.a-.14*room_.a)+paper*thrown*(1.+lip*.8);
#ifdef CHROME
    // Metal standing proud of the sheet: a soft cast shadow, a tight dark line
    // where they touch, and light bounced back onto the side facing the lamp.
    // The shadow thins out beneath type, which has to stay clear of the paper.
    float shy=1.-.93*smoothstep(0.,.42,max(word.b,word.a)),cast_=texture(near,uv+LIGHT.xy*.2/size).a*shy,tight=texture(gooMap,uv+edge*(reach*.6+max(-d,0.))/size).x/full;
    float touch=smoothstep(.2,.7,tight);
    c=paper*(1.-.55*cast_)*(1.-.18*room_.a*shy);
    c*=1.-.6*touch*exp(d*19.)*mix(.35,1.,shy);
    float facing=max(0.,dot(-edge,normalize(LIGHT.xy)));
    c+=paper*vec3(1.,.97,.92)*touch*facing*(.10*exp(d*7.)+.13*exp(-pow((d+.12)*19.,2.)))*(.2+1.5*value(p*2.3+time*.05));
#endif
#ifdef TRAY
    // A drop of water sits on the sheet: a soft shadow on one side, a thin dark line
    // where it touches, and on the far side the light it has gathered.
    float wet_=1.-.9*smoothstep(0.,.42,max(word.b,word.a)),shade_=smoothstep(-.17,.10,texture(wallMap,uv+LIGHT.xy*.15/size).x),away=max(0.,dot(edge,normalize(LIGHT.xy)));
    c=paper*(1.-.34*shade_*wet_)*(1.-.30*exp(d*34.)*wet_);
    c+=paper*(vec3(1.,.93,.78)+lamp.rgb*1.6)*away*away*wet_*(.62*exp(-pow((d+.085)/.040,2.))+.20*exp(-pow((d+.15)/.075,2.)))*(.55+.9*value(p*2.1+time*.06));
#endif
    result=c;
  }

  if(chamber>0.){
    vec4 s=smooth_(gooMap,wetted(uv,d,edge)),k=smooth_(skin,uv);
    // Goo stays stuck to a wall until the gap is wide enough to see.
    vec4 stuck=texture(gooMap,uv+edge*max(0.,reach*.85-d)/size)*.5*(1.-smoothstep(reach*.6,reach*.85,d));
    if(stuck.x>s.x)s=stuck;
    // Where the edge is rounded out past the last drops, their colour goes with it.
    float pool=0.;
    if(melt>0.){pool=pooled(uv);s+=texture(poolMap,uv)*.6*(1.-smoothstep(.35,.9,s.x/full));}
    // In a neck, colour is gathered from up and down its length.
    vec2 thin=neck(uv,d,edge);
    if(thin.x>0.){
      vec2 mid=uv+edge*(thin.y-d)/size,down=vec2(-edge.y,edge.x)*reach/size;vec4 sum=texture(gooMap,mid)*1.2+vec4(1e-5,0,0,0);
      for(int i=1;i<5;i++){float g=1.-float(i)*.17;sum+=(texture(gooMap,mid+down*float(i)*.6)+texture(gooMap,mid-down*float(i)*.6))*g;}
      s=mix(s,sum/5.8,thin.x);
    }
    float t=clamp(max(d,reach*.42)/reach,-1.,1.),share=.5+t*(1.09375-t*t*(1.09375-t*t*(.65625-t*t*.15625)));
    if(SMOOTH>0.&&d>reach){
      vec2 o=SMOOTH/size;float w=min(1.,(d-reach)/SMOOTH);
      vec4 soft=(texture(gooMap,uv+vec2(o.x,0.)*w)+texture(gooMap,uv-vec2(o.x,0.)*w)+texture(gooMap,uv+vec2(0.,o.y)*w)+texture(gooMap,uv-vec2(0.,o.y)*w)+texture(gooMap,uv+o*.7*w)+texture(gooMap,uv-o*.7*w)+texture(gooMap,uv+vec2(o.x,-o.y)*.7*w)+texture(gooMap,uv+vec2(-o.x,o.y)*.7*w))*.125;
      s=mix(s,soft,.75);
    }
#ifdef CHROME
    // The skin is solved on a grid. Next to the wall, slope it in from just
    // inside, along the exact direction of the wall, so the rim has no steps.
    if(d<.055){
      vec4 o=smooth_(skin,uv+edge*(.055-d)/size);float n=d/.055;
      vec2 along=o.yz-edge*dot(o.yz,edge);
      k=mix(vec4(o.x*n,edge*o.x/.055+along*n,1.),k,smoothstep(.03,.055,d));
    }
#endif
    float fill=mix(s.x/full/max(share,.25),.95,thin.x),fresh=clamp(s.w/max(s.x,.02),0.,1.);
    vec2 q=p+s.yz/max(s.x,.02);
    float front=smoothstep(reach*.42,reach*1.2,d),rim=min(fill-.17+breach(q,fresh)*front*(1.-smoothstep(.75,1.05,fill)),mix(1.,(k.x-.0035)*60.,front));
    rim=mix(rim,1.,thin.x);
    if(melt>0.){rim=pool-.5;fill=mix(max(fill,smoothstep(.45,.8,pool)*.9),.95,thin.x);}
    float a=clamp(rim/max(fwidth(rim),1e-3)+.5,0.,1.);
#ifdef SEEP
    // A stain has a soft edge and no thickness until it has soaked in.
    float wet_=clamp(s.x/full/max(share,.25),0.,1.);
    if(wet_<.985){float body=smoothstep(.35,1.,wet_);wet_=seep(p,wet_);a=smoothstep(0.,.45,wet_);k*=body;}else{wet_=1.;a=1.;}
#endif
    // Light has to clear the sheet before it reaches the chamber.
    float above=texture(wallMap,uv+LIGHT.xy*.15/size).x;
    float sun=smoothstep(-.07,.09,above),nook=smoothstep(-.02,.17,d);
    vec3 floor_=bed_*(.45+.55*sun)*mix(.6,1.,smoothstep(0.,.2,d))*(1.+.06*(value(px/ratio)-.5));
    // The bare floor catches a little of whatever is coming.
    floor_=floor_*mix(1.,.75,smoothstep(.0,.2,fill))+lamp.rgb*.05+room_.rgb*.02;
#ifdef TRAY
    floor_=tray(p,d,sun);
    vec2 calm_=hush(p);float loud=dot(floor_,vec3(.2126,.7152,.0722))*(calm_.x*6.2+calm_.y*4.2);floor_/=sqrt(1.+loud*loud);
#endif
#ifdef TRAY
    a=0.;
#endif
    vec3 c=floor_;
    if(a>0.){
      // A thread of goo is even along its length, whatever bumps come through it.
      k.yz-=vec2(-edge.y,edge.x)*dot(k.yz,vec2(-edge.y,edge.x))*.85*thin.x;k.yz*=1.-.3*thin.x;
      float h=sqrt(2.*max(k.x,0.)+.0045);vec2 grade=k.yz/h*1.45;
      float gloss=smoothstep(.0,.085,d)*smoothstep(.17,.6,fill);
      vec3 m=matter(Goo(p,q,grade,eye,d,clamp(h/.34,0.,1.),fresh,sun,nook,gloss,k));
      // Hold back only what is bright near type. Colour and reflections stay.
      vec2 near_=hush(p);
      float over_=max(dot(m,vec3(.2126,.7152,.0722)),0.)*(near_.x*6.2*QUIET+near_.y*4.2*min(QUIET,.95));
      m/=sqrt(1.+over_*over_);
#ifdef SEEP
      m=stain(m,wet_);
#endif
      c=mix(floor_,m,a);
    }
    // Type is cut out of the metal, which leaves pure white once it flips.
    vec2 at=(p-mark.xy)/(mark.zw-mark.xy);
    if(at==clamp(at,0.,1.))c*=1.-texture(cut_,at).a;
    result=mix(result,c,chamber);
  }
  vec2 v=(px/screen-.5);result*=1.-dot(v,v)*.2;
  result=film(result);
  result=mix(12.92*result,1.055*pow(max(result,1e-5),vec3(1./2.4))-.055,step(.0031308,result));
  result+=(hash(px+fract(time)*61.)-.5)*.014;
  color=vec4(result,1);
}`

// Glass marbles, each a ball with its own turning pattern inside.
export const ballVertex=head+`
layout(location=0) in vec4 ball;layout(location=1) in vec4 turn;layout(location=2) in vec4 more;
uniform vec2 shift,screen,origin,size;uniform float scale;uniform int flat_;
out vec2 at;out vec2 world;flat out vec4 spin;flat out vec4 kind;
void main(){
  vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;
  float pad=flat_==1?1.35:1.+2./(ball.z*scale);at=c*pad;world=ball.xy+at*ball.z;
  spin=turn;kind=vec4(ball.w,more.x,ball.z,more.y);
  vec2 p=(world-shift)*scale;
  gl_Position=flat_==1?vec4((world-origin)/size*2.-1.,0,1):vec4(p.x/screen.x*2.-1.,1.-p.y/screen.y*2.,0,1);
}`
export const ball=head+noise+`
in vec2 at;in vec2 world;flat in vec4 spin;flat in vec4 kind;
uniform sampler2D wallMap;uniform vec2 origin,size,middle;uniform float scale;uniform int flat_;out vec4 color;
`+LIT+`
vec3 rgb(int h){return pow(vec3(h>>16&255,h>>8&255,h&255)/255.,vec3(2.2));}
vec3 candy(float t){
  int i=int(t*9.)%9;
  return i==0?rgb(0xff2e4d):i==1?rgb(0xff7a1a):i==2?rgb(0xffc914):i==3?rgb(0x18c98b):i==4?rgb(0x18b7ff)
    :i==5?rgb(0x2447ff):i==6?rgb(0x8a2bff):i==7?rgb(0xff4fb3):rgb(0xfff0dc);
}
vec3 roll(vec4 q,vec3 v){q.xyz=-q.xyz;return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
vec3 film(vec3 x){
  vec3 y=mix(x,1.-exp(-(x-.6)*2.5)*.4,step(.6,x));float peak=max(x.r,max(x.g,x.b));
  return clamp(mix(y,vec3(1.),smoothstep(2.5,9.,peak)*.6),0.,1.);
}
void main(){
  float r=length(at);
  // Neighbours share a family of colours, so the pile reads in drifts.
  vec3 one=candy(fract(kind.x)),two=candy(fract(kind.x+.11+.5*step(.8,fract(kind.y*17.))));
  if(flat_==1){if(r>1.35)discard;color=vec4(one*.95,1)*smoothstep(1.35,.6,r);return;}
  float px=kind.z*scale,a=clamp((1.-r)*px+.5,0.,1.);if(a<=0.)discard;
  vec2 u=at*min(1.,.999/max(r,1e-4));vec3 N=vec3(u,sqrt(max(0.,1.-dot(u,u)))),eye=normalize(vec3(middle-world,7.5));
  // Look a little way into the glass, so the pattern sits inside the ball.
  vec3 inner=normalize(N+vec3(-N.xy*.36,0.)),o=roll(spin,inner);
  float type=kind.y,fine=smoothstep(4.,16.,px);
  vec3 body;float clear_=0.;
  if(type<.42){
    // Cat's eye: a twisted ribbon in tinted glass.
    float twist=atan(o.z,o.x)+o.y*2.6,vane=smoothstep(.62,.9,abs(cos(twist*1.5)))*smoothstep(.98,.6,abs(o.y));
    body=mix(one*.42+.03,mix(two,vec3(1.,.95,.86),step(.7,fract(kind.x*7.)))*1.1,vane*fine);clear_=1.-vane*.7;
  }else if(type<.7){
    // Swirled: bands folded round the ball.
    float b=sin(o.y*8.+2.2*sin(o.x*3.+kind.x*20.)+1.5*o.z);
    body=mix(one,mix(two,vec3(1.,.95,.88),.45),smoothstep(-.12,.12,b)*fine);
  }else if(type<.88){
    // Clear, with a glowing heart.
    float core=smoothstep(.78,.2,length(at+N.xy*.1));body=mix(one*.32,one*1.5+two*.12,core);clear_=1.;
  }else{
    // Steel.
    vec3 q=reflect(-eye,N);float y=q.y+.2*sin(q.x*3.);
    body=mix(vec3(.75,.85,1.),vec3(.03),smoothstep(-.25,-.1,y))+vec3(.8,.42,.2)*smoothstep(.2,.6,y);
  }
  float light=max((dot(N,LIGHT)+.45)/1.45,0.);
  vec3 c=body*(.16+1.25*light);
  // Light comes in at the top and pools at the opposite rim of clear glass.
  c+=body*clear_*1.5*smoothstep(.25,.95,dot(N.xy,-normalize(LIGHT.xy)))*smoothstep(1.,.8,r);
  float nv=max(dot(N,eye),0.);
  c+=studio(reflect(-eye,N),.05)*(.045+.4*pow(max(1.-nv,0.),4.));
  c*=1.-.72*smoothstep(.62,1.,r)*(type<.88?1.:.4);
  float d=texture(wallMap,(world-origin)/size).x,above=texture(wallMap,(world+LIGHT.xy*.15-origin)/size).x;
  c*=mix(.42,1.,smoothstep(-.05,.12,above));
  a*=clamp(d*scale+.5,0.,1.);
  c=film(c);c=mix(12.92*c,1.055*pow(max(c,1e-5),vec3(1./2.4))-.055,step(.0031308,c));
  color=vec4(c*a,a);
}`

// Construction lines, moving with the parts they describe.
export const inkVertex=head+`
layout(location=0) in vec4 shape;layout(location=1) in vec4 style;
uniform vec2 shift,screen;uniform float scale,ratio;
out vec2 at;out vec2 world;flat out vec4 look;flat out float span;
void main(){
  vec2 corner=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.,a=(shape.xy-shift)*scale,b=(shape.zw-shift)*scale,p;
  float pad=2.*ratio;look=style;span=0.;
  if(style.x>0.){float r=style.x*scale+pad;p=a+corner*r;at=corner*r;}
  else{vec2 d=b-a;float l=max(length(d),.001);d/=l;span=l;
    p=mix(a,b,corner.x*.5+.5)+vec2(-d.y,d.x)*corner.y*pad;at=vec2((corner.x*.5+.5)*l,corner.y*pad);}
  world=p/scale+shift;
  gl_Position=vec4(p.x/screen.x*2.-1.,1.-p.y/screen.y*2.,0,1);
}`
export const ink=head+`
in vec2 at;in vec2 world;flat in vec4 look;flat in float span;
uniform sampler2D wallMap;uniform vec2 origin,size;uniform vec4 words[3];uniform float scale,ratio;out vec4 color;
void main(){
  float d=look.x>0.?(look.z>0.?max(0.,length(at)-look.x*scale):abs(length(at)-look.x*scale)):abs(at.y);
  float a=(1.-smoothstep(.15*ratio,.95*ratio,d))*look.y;
  float inside=clamp(texture(wallMap,(world-origin)/size).x*scale+.5,0.,1.);
  a*=mix(1.,look.w,inside);
  for(int i=0;i<3;i++){vec2 o=max(words[i].xy-world,world-words[i].zw);a*=mix(.16,1.,smoothstep(-.02,.1,max(o.x,o.y)));}
  vec3 tone=mix(vec3(.20,.19,.18),vec3(1.),inside);
  color=vec4(tone*a,a);
}`
