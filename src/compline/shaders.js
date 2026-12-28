export const LAMPS=10
const HEAD=`precision highp float;precision highp int;precision highp sampler2D;precision highp sampler2DShadow;`
const SKY=`
uniform vec3 uSky0,uSky1,uSky2;
vec3 gradient(float e){vec3 c=mix(uSky1,uSky0,smoothstep(.015,.6,e));return mix(c,uSky2,smoothstep(.0,-.24,e));}`
const SHADOW=`
uniform sampler2DShadow uShadow;uniform mat4 uShadowM;
float shadow(vec3 p){vec4 q=uShadowM*vec4(p,1.);vec3 s=q.xyz/q.w*.5+.5;if(s.x<.0||s.y<.0||s.x>1.||s.y>1.||s.z>1.)return 1.;return texture(uShadow,vec3(s.xy,s.z-.0006));}`

// One sheet of paper, with one tooth. Every ink catches on the same grit, and none of it moves.
const SCREEN=`
uniform float uDot;float crisp=1.,held=-1.;
float speck(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float grit(vec2 p){vec2 i=floor(p),f=fract(p);f*=f*(3.-2.*f);return mix(mix(speck(i),speck(i+vec2(1.,0.)),f.x),mix(speck(i+vec2(0.,1.)),speck(i+1.),f.x),f.y);}
vec2 sheet(){return mat2(.8,.6,-.6,.8)*gl_FragCoord.xy/max(1.,uDot*.21);}
float tooth(){if(held<0.){vec2 p=sheet();held=smoothstep(.2,.8,speck(floor(p*1.3+.5))*.3+grit(p)*.36+grit(p*.41+9.)*.22+grit(p*.1+4.)*.12);}return held;}
float spray(float t){if(uDot<2.5||t<=0.)return max(t,0.);if(t>=1.)return 1.;return mix(t,smoothstep(-.15,.15,mix(-.15,1.15,t)-tooth()),crisp*.82);}`

// The world is cut from sheets that were folded once. The folds run through everything, so they turn and recede with it.
// Each gives: x the bare line, y which way the paper leans beside it, z which panel this is.
const FOLD=`
uniform float uSheet;
vec3 fold(float v,float seed,float wide,float lean){
  float i=floor(v+.5),at=i+(speck(vec2(i+40.,seed+uSheet))-.5)*.5,d=v-at,w=fwidth(v),is=step(.27,speck(vec2(i+7.,seed+61.+uSheet)));
  // One in four was never folded, and there the two panels are one.
  float z=i+step(0.,d);for(int k=0;k<3;k++)z-=1.-step(.27,speck(vec2(z+6.,seed+61.+uSheet)));
  return vec3(is*(1.-smoothstep(wide*.35,wide,abs(d)/max(w,1e-6)))*smoothstep(.09,.02,w),is*(d<0.?-1.:1.)*exp(-abs(d)*lean)*smoothstep(.12,.03,w),z);}
vec3 paper(vec3 c,vec3 a,vec3 b,float worn,float k){
  if(k<.01||uDot<2.5)return c;
  float panel=speck(vec2(a.z+11.,b.z+23.))-.5,lean=a.y+b.y;
  c*=1.+k*(panel*.13+lean*.15);
  float near=max(abs(a.y),abs(b.y)),cross=a.x*b.x,line=max(a.x,b.x)*mix(.4,1.,smoothstep(.34,.58,worn)),flake=spray(clamp(near*1.28-.84,0.,1.)*smoothstep(.44,.68,worn)*1.65);
  // Beside a fold that has been opened too often the surface breaks: short nicks across it, no two alike.
  float nick=spray(clamp((near-.62)*2.4,0.,1.)*smoothstep(.5,.62,fract(worn*7.3))*smoothstep(.8,.68,fract(worn*7.3))*.9)*step(fwidth(worn)*7.3,.3);
  return mix(c,mix(c,vec3(.95,.9,.8),.62),clamp(max(max(line*.88+cross*.2,flake*.74),nick*.36),0.,1.)*k);}`

export const FULL=`${HEAD}in vec3 position;out vec2 vUv;void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,1.,1.);}`

export const SKYF=`${HEAD}${SKY}${SCREEN}${FOLD}
in vec2 vUv;out vec4 o;
uniform mat4 uUnproject;uniform vec3 uEye;uniform sampler2D uNoise;
uniform vec3 uDisc,uDeep;uniform vec3 uDiscDir,uDiscUp;uniform float uDiscSize,uDiscShow,uStars,uClouds,uTime,uBody,uFold,uYaw;
float hash(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
void main(){
  vec4 far=uUnproject*vec4(vUv*2.-1.,1.,1.);vec3 d=normalize(far.xyz/far.w-uEye);
  // One pull of a split fountain, thinning into grain.
  float e=d.y,air=uDot<2.5?0.:tooth()-.5,h1=smoothstep(.0,.62,e+air*.13*smoothstep(-.02,.2,e)),dn1=smoothstep(.0,-.24,e+air*.05);vec3 c=mix(mix(uSky1,uSky0,pow(h1,.8)),uSky2,dn1);
  c=mix(c,uSky0*mix(vec3(1.),uDeep+.25,.8),spray(smoothstep(.42,1.05,e+(texture(uNoise,d.xz*.35).r-.5)*.2)*.75));
  float grain=texture(uNoise,d.xz*3./(abs(d.y)+.6)).r-.5;c*=1.+grain*.02;
  vec3 bare=c;
  // Stars, each with its own slow breath.
  if(uStars>.01){
    vec3 g=d*150.;vec3 cell=floor(g);float h=hash(cell);
    if(h>.965){vec3 at=cell+.5+(vec3(hash(cell+3.),hash(cell+7.),hash(cell+11.))-.5)*.6;float r=length(g-at);float big=(h-.965)/.035;
      c+=vec3(1.,.95,.88)*smoothstep(.1+.17*big*big,.0,r)*uStars*(.35+.65*big)*(.72+.28*sin(uTime*(.4+big)+h*900.))*smoothstep(-.12,.12,e);}
  }
  // Every so often one lets go.
  if(uStars>.3){float slot=floor(uTime/17.),t=fract(uTime/17.)*17.;vec3 from=normalize(vec3(hash(vec3(slot,1.,2.))*1.6-.8,.34+.3*hash(vec3(slot,5.,3.)),-1.)),go=normalize(vec3(hash(vec3(slot,8.,1.))-.5,-.32,.1));
    if(t<1.1){vec3 a=from+go*t*.32,b=from+go*max(0.,t-.3)*.32;vec3 ab=a-b,p=d/max(dot(d,normalize(from)),.2)*length(from)-b;float k=clamp(dot(p,ab)/max(dot(ab,ab),1e-5),0.,1.);c+=vec3(1.,.96,.88)*(1.-smoothstep(.0004,.0016,length(p-ab*k)))*k*k*uStars*sin(t/1.1*3.14159);}}
  // The disc: a moon, a sun, a crescent, or something too close.
  vec3 right=normalize(cross(uDiscUp,uDiscDir)),up=cross(uDiscDir,right);
  float facing=dot(d,uDiscDir);vec2 q=vec2(dot(d,right),dot(d,up))/sin(uDiscSize);float r=length(q);
  float body=0.;vec3 disc=uDisc;
  if(facing>0.&&uDiscShow>.001){
    float rough=(texture(uNoise,q*.11+.2).r-.5)*.02;body=1.-smoothstep(.992,1.,r+rough);
    if(uBody<.5||uBody>2.5){
      float m=texture(uNoise,q*.12+.31).r*.6+texture(uNoise,q*.34+.7).a*.5;float mare=smoothstep(.565,.58,m);
      if(uBody>2.5){float swirl=texture(uNoise,q*vec2(.1,.26)+vec2(m*.12,.4)).r;mare=smoothstep(.56,.575,swirl*.7+m*.4);disc=mix(disc,uDeep,mare*.3);disc=mix(disc,uDeep,.9*spray(smoothstep(-.35,1.0,dot(q,normalize(vec2(.8,-.55))))));}
      else{disc=mix(disc,mix(uSky0,disc,.45),spray(smoothstep(.5,.66,m))*.42);disc=mix(disc,mix(uSky0,uDeep,.4),.8*spray(smoothstep(-.1,1.35,dot(q,normalize(vec2(.55,-.8))))*.9));}
    }else if(uBody<1.5)disc=mix(disc,mix(uSky2,uSky1,.3),.75*spray(smoothstep(.15,-1.15,q.y)*.8));
    float halo=uBody>2.5?.0:.52;
    if(uBody>1.5&&uBody<2.5){
      // A crescent: enormous, and hardly there. The rest of it is only where the stars are not.
      vec2 to=normalize(vec2(.93,.37));float thin=mix(.26,.05,smoothstep(.04,.2,uDiscSize));c=mix(c,mix(bare,uDisc,.035),body*uDiscShow);
      body*=smoothstep(-.004,.004,length(q+to*thin)-1.+rough*.3);halo=.3*pow(max(0.,dot(q/max(r,.01),to)),3.)*step(1.,r);r=1.+(r-1.)*5.;
    }
    c=mix(c,uDisc,.7*spray(halo*uDiscShow*exp(-max(r-1.,0.)*1.05)*smoothstep(4.2,1.1,r)));
    c=mix(c,disc*(1.+grain*.1),body*uDiscShow);
  }
  if(uClouds>.01&&e>-.3){
    // Clouds are long strips, laid flat.
    float az=atan(d.x,-d.z);vec2 k=vec2(az*.22+uTime*.0006,e*1.5);float n=texture(uNoise,k*vec2(.55,1.4)).r*.62+texture(uNoise,k*vec2(1.3,4.4)+.3).a*.38;
    float bank=spray(smoothstep(.56,.62,n+.05*smoothstep(.5,.05,e))),under=smoothstep(.6,.72,n);vec3 lit=mix(mix(uSky1,vec3(1.),.35),uSky0,smoothstep(.0,.9,e)*.4);
    c=mix(c,mix(lit,mix(uSky2,lit,.5),spray(under*.7)),bank*uClouds*.85*smoothstep(-.02,.03,e));
  }
  // The sky is the inside of a box, and the box has been flat.
  if(uFold>.01){
    float cy=cos(uYaw),sy=sin(uYaw);vec3 s=vec3(d.x*cy-d.z*sy,d.y,d.x*sy+d.z*cy);bool side=abs(s.x)>abs(s.z);vec2 p=vec2(side?s.z:s.x,s.y)/max(side?abs(s.x):abs(s.z),1e-3);
    float wide=max(1.,uDot*.2),seam=max(abs(s.x),abs(s.z))-min(abs(s.x),abs(s.z));vec2 n=texture(uNoise,p*.16+.2).ra-.5;
    vec3 a=fold(p.x*1.55+n.x*.012+.3,side?3.:7.,wide,9.),b=fold(p.y*1.9+n.y*.012+.2,5.,wide,9.);a.x*=step(.002,seam);
    c=paper(c,a,b,texture(uNoise,p*.9+.4).r,uFold*smoothstep(-.02,.03,e)*smoothstep(3.2,1.8,abs(p.y)));
  }
  o=vec4(c,1.);
}`

export const STONEV=`${HEAD}invariant gl_Position;
in vec3 position,normal;in vec4 aux;uniform mat4 modelMatrix,viewMatrix,projectionMatrix;out vec3 vP,vN,vL,vM;out vec4 vA;
void main(){vL=position;vM=normal;vA=aux;vec4 p=modelMatrix*vec4(position,1.);vP=p.xyz;vN=mat3(modelMatrix)*normal;gl_Position=projectionMatrix*viewMatrix*p;}`

export const STONEF=`${HEAD}${SKY}${SHADOW}${SCREEN}${FOLD}
in vec3 vP,vN,vL,vM;in vec4 vA;layout(location=0) out vec4 o;layout(location=1) out vec4 oN;
uniform vec3 cameraPosition;uniform sampler2D uNoise,uSkyTex;uniform vec2 uRes;
uniform vec3 uLit,uTread,uShade,uFloor,uDeep,uCloak0,uCloak1,uGlow,uSun;
uniform vec4 uLamp[${LAMPS}];uniform vec2 uMist;uniform float uHaze,uGloom,uTime,uClip,uVeil,uVeilDark,uDim,uFocus;uniform vec3 uVeilO;
void main(){
  if(vP.y<uClip)discard;
  if(vA.w>3.5&&vA.w<4.5&&vA.z<.34&&tooth()>vA.z*3.4-.06)discard;
  vec3 N=normalize(vN),M=abs(normalize(vM));float kind=floor(vA.w+.5),dim=clamp(vA.x+uDim,0.,1.),course=vA.y,tone=vA.z;
  bool flatly=M.y>.62;vec2 uv=flatly?vL.xz:(M.x>M.z?vL.zy:vL.xy);
  vec3 eye=vP-cameraPosition;float dist=length(eye);vec3 view=eye/dist;
  crisp=smoothstep(uFocus*.22,uFocus*.6,dist);
  vec4 t1=texture(uNoise,uv*.013),t2=texture(uNoise,uv*.07+.37);
  // Shadows are rubbed in: the edge wanders, then comes apart in the tooth.
  vec3 stray=vec3(t2.r-.5,t2.a-.5,t1.r-.5)*.22*(kind==5.||kind==7.||kind==3.?.0:1.);if(uDot>2.5&&kind!=5.){vec2 p=sheet();vec3 j=vec3(grit(p+31.),grit(p*.8+57.),grit(p+83.))-.5;j-=N*dot(j,N);stray+=j*(.1+dist*.011)*crisp;}
  float ndl=dot(N,uSun),sh=shadow(vP+N*.07+stray);sh=smoothstep(.3,.7,sh);
  float lit=smoothstep(.02,.06,ndl)*sh;
  // Too deep in for the sun to matter.
  lit*=1.-smoothstep(.82,.92,vA.x);
  float up=smoothstep(.55,.9,N.y);
  vec3 litC=mix(uLit,uTread,up),shC=mix(uShade,uFloor,up);
  // Light, shade, and grit where they turn.
  float away=.5-.5*dot(N,normalize(vec3(uSun.x*.6-uSun.z*.5,.35,uSun.z*.6+uSun.x*.5)));
  float turn=smoothstep(.62,.05,ndl)*(1.-up*.75);
  if(kind==5.){litC=uCloak0;shC=uCloak1;turn=smoothstep(.95,.12,ndl)*1.5;lit=smoothstep(.0,.16,ndl)*sh;away=away*.7+.12;}
  if(kind==2.){litC=mix(uTread,uShade,.35+tone*.3);shC=mix(uDeep,uShade,.55+tone*.3);turn=0.;}
  if(kind==7.){float h=clamp(tone,0.,1.);litC=mix(mix(uLit,uFloor,.45),uTread,h);shC=mix(uFloor,uShade,h);lit=sh;turn=0.;away=0.;}
  float brush=0.;
  if(kind==3.||kind==0.&&up>.5){
    // Ground is brushed on, long dry strokes that follow the wind.
    vec2 g=vec2(vP.x*.86+vP.z*.5,vP.z*.86-vP.x*.5);g.y+=(texture(uNoise,g*.006).r-.5)*22.;float a=texture(uNoise,g*vec2(.007,.085)).r,b=texture(uNoise,g*vec2(.021,.31)+.4).a;brush=smoothstep(.5,.78,a*.55+b*.45)*(kind==3.?1.:.45);}
  if(kind==3.){lit=smoothstep(.0,.05,ndl)*sh;turn=smoothstep(.55,.03,ndl)*.95*(1.-up*.7);
    float rip=sin(vP.x*.62+vP.z*2.1+(t2.r-.5)*9.+(t1.a-.5)*34.);float w=fwidth(vP.x*.62+vP.z*2.1)*1.2;brush+=smoothstep(.8-w,1.,rip)*smoothstep(.46,.6,t1.r)*smoothstep(46.,14.,dist)*step(w,.6)*.5;}
  // Weather, laid on in clouds and caught in the paper.
  float age=kind==0.||kind==3.?smoothstep(.42,.86,t1.r*.62+t2.r*.38):0.,rub=kind==0.||kind==3.?smoothstep(.5,.9,t1.a*.55+t2.a*.45):0.;
  shC=mix(shC,uDeep,spray(clamp(max(dim,away*away*.85*(1.-up))+rub*.5+brush*.3,0.,1.)));
  litC=mix(litC,shC,spray(clamp(turn*(kind==0.?.4:.6)+age*(kind==3.?.2:.34)+brush*.42,0.,.92)));
  // A dry squeegee, dragged the height of the wall.
  if(kind==0.){
    float drag=flatly?0.:texture(uNoise,vec2(uv.x*.09+t1.r*.2,uv.y*.006)).a*.6+texture(uNoise,vec2(uv.x*.31,uv.y*.011)).r*.4;
    litC=mix(litC,mix(litC,shC,.5),spray(smoothstep(.56,.9,drag)*.5));shC=mix(shC,uDeep,spray(smoothstep(.52,.9,drag)*.55)*.7);
    // Great sheets of stone, each a shade off its neighbour.
    if(course>.01){vec2 size=flatly?vec2(5.2,3.7):vec2(7.4,3.1);float row=floor(uv.y/size.y);vec2 at=vec2(uv.x/size.x+fract(row*.37)*.8,row);float sheet=fract(sin(dot(vec2(floor(at.x),row),vec2(12.99,78.23)))*43758.5)-.5;litC*=1.+sheet*.07*course;shC*=1.+sheet*.1*course;}
  }
  vec3 c=mix(shC,litC,lit)*(1.+(kind==0.||kind==3.?tone*.38:0.));
  // Small fires, falling off into grain.
  float glow=0.;for(int i=0;i<${LAMPS};i++){vec4 l=uLamp[i];if(l.w<.05)continue;vec3 to=l.xyz-vP;float d=length(to),q=max(0.,1.-d/l.w);if(q<=0.)continue;float face=kind==5.?.2+.8*max(0.,dot(N,to/d)):.22+.78*max(0.,dot(N,to/d));glow+=q*q*face*(1.-glow*.6);}
  if(glow>.001){vec3 warm=mix(uLit,uTread,up*.6)*mix(vec3(1.),uGlow,.5);float q=clamp(glow*1.25,0.,1.);if(kind==5.){warm=mix(uCloak0*1.35,uGlow,.2);q=.3*smoothstep(.02,.1,glow)+.7*spray(smoothstep(.08,.5,glow));}else q=spray(q);c=mix(c,warm,q*(1.-lit*.8));}
  if(kind==5.){float edge=smoothstep(.45,.8,1.-abs(dot(N,view)));c=mix(c,c*.3,.85*spray(smoothstep(.08,.8,tone)));c=mix(c,mix(uCloak0*1.3,gradient(.12),.45),.62*spray(edge*(.35+.5*lit)*smoothstep(-.3,.5,N.y+.25))*(1.-dim));}
  float panel=.5;
  if(kind==0.||kind==3.){
    // Three sets of folds, square to the world. A face shows the two that cross it.
    vec3 bend=(vec3(t2.r,t2.a,t1.r)-.5)*.02,q=vL/(kind==3.?vec3(24.,30.,31.):vec3(15.,11.,19.))+bend+vec3(.31,.22,.4);float wide=max(1.,uDot*.22);
    vec3 fx=fold(q.x,1.,wide,13.),fy=fold(q.y,2.,wide,10.),fz=fold(q.z,3.,wide,15.),keep=smoothstep(.93,.6,M);fx.xy*=keep.x;fy.xy*=keep.y*(kind==3.?0.:1.);fz.xy*=keep.z;
    vec3 a=M.x>max(M.y,M.z)?fz:fx,b=M.y>max(M.x,M.z)?fz:fy;panel=speck(vec2(fx.z+fy.z*3.,fz.z));
    c=paper(c,a,b,t2.a*.6+t1.r*.4,(1.-.55*max(uGloom,dim))*crisp);}
  if(kind==4.){
    // Cloud: bright along the shoulder, then the colour of the sky it stands in.
    vec3 low=mix(uSky2,uSky1,.6),pale=mix(mix(uSky1,uTread,.35),vec3(1.,.97,.91),.5);float k=smoothstep(.2,1.,tone+(t2.r-.5)*.5+(t1.a-.5)*.3);c=mix(low,pale,spray(k*.95));c=mix(c,vec3(1.,.98,.93),spray(smoothstep(.9,1.,tone)*.5)*.6);}
  if(kind==6.)c=mix(uDeep*.6,uShade,.08);
  if(kind==1.)c=mix(uGlow,vec3(1.),.4);
  // Air: each step back, a thinner ink.
  float f=1.-exp(-pow(dist*uHaze,1.5));f=mix(f,spray(f),.3);vec3 air=gradient(view.y*.8);air=mix(air,uDeep,uGloom);c=mix(c,air,f);
  float drift=texture(uNoise,vP.xz*.008+vec2(uTime*.003,vP.y*.01)).r-.5;
  float low=smoothstep(uMist.x,uMist.x-uMist.y,vP.y+drift*uMist.y*.35);c=mix(c,mix(gradient(min(view.y,-.02)),uDeep,uGloom),spray(low));
  float veil=0.;
  // A new place comes up out of the paper a grain at a time, and one panel after another.
  if(uVeil<400.){vec3 from=vP-uVeilO;float reach=length(from)+(t1.r-.5)*8.+(panel-.5)*22.+vP.y*.25;crisp=1.;veil=spray(smoothstep(uVeil-34.,uVeil,reach));c=mix(c,uVeilDark>.5?uDeep*.5:texture(uSkyTex,gl_FragCoord.xy/uRes).rgb,veil);}
  o=vec4(c,1.);oN=vec4(N*.5+.5,(1.-f)*(1.-low)*(1.-veil)*(kind==3.||kind==2.||kind==7.?.0:kind==5.?.5:1.));
}`

export const DEPTHV=`${HEAD}invariant gl_Position;in vec3 position;uniform mat4 modelMatrix,viewMatrix,projectionMatrix;void main(){vec4 p=modelMatrix*vec4(position,1.);gl_Position=projectionMatrix*viewMatrix*p;}`
export const DEPTHF=`${HEAD}out vec4 o;void main(){o=vec4(1.);}`

// Whatever is on the other side of an arch, before you get there.
export const PORTALF=`${HEAD}${SCREEN}layout(location=0) out vec4 o;layout(location=1) out vec4 oN;uniform sampler2D uSkyNext,uSkyTex;uniform vec2 uRes;uniform float uDark,uVeil,uVeilDark,uCall;uniform vec3 uDeep,uVeilO;in vec3 vP;
void main(){vec2 at=gl_FragCoord.xy/uRes;vec3 c=mix(texture(uSkyNext,at).rgb,uDeep*.5,uDark);
  // Somebody is thinking of going there: whatever is through it is a little brighter.
  c*=1.+uCall*.16;
  if(uVeil<400.){vec3 under=uVeilDark>.5?uDeep*.5:texture(uSkyTex,at).rgb;c=mix(c,under,spray(smoothstep(uVeil-34.,uVeil,length(vP-uVeilO)+vP.y*.25)));}o=vec4(c,1.);oN=vec4(.5,.5,.5,0.);}`
export const BACKF=`${HEAD}in vec2 vUv;layout(location=0) out vec4 o;layout(location=1) out vec4 oN;uniform sampler2D uSkyTex;void main(){o=texture(uSkyTex,vUv);oN=vec4(.5,.5,.5,0.);}`

export const WATERV=`${HEAD}in vec3 position;uniform mat4 modelMatrix,viewMatrix,projectionMatrix;out vec3 vP,vL;void main(){vec4 p=modelMatrix*vec4(position,1.);vL=position;vP=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`
export const WATERF=`${HEAD}${SKY}${SHADOW}${SCREEN}${FOLD}
in vec3 vP,vL;layout(location=0) out vec4 o;layout(location=1) out vec4 oN;
uniform vec3 cameraPosition,uDeep,uFloor,uShade,uTread,uVeilO;uniform sampler2D uMirror,uNoise,uSkyTex;uniform vec2 uRes;uniform float uTime,uHaze,uVeil,uVeilDark,uSea;uniform vec4 uShore;uniform vec4 uRing[6];uniform vec3 uDiscDir,uDisc;
void sea(vec3 eye,float dist,vec3 view){
  // Swell, cut as long lenses that thin toward the horizon, and one road of light under the sun.
  float t=uTime*.35,far=smoothstep(20.,240.,dist);vec2 p=vP.xz;
  float a=texture(uNoise,p*vec2(.011,.034)+vec2(t*.004,t*.006)).r,b=texture(uNoise,p*vec2(.03,.11)+vec2(-t*.009,t*.012)).a,d=texture(uNoise,p*vec2(.0024,.012)+.3).a;
  float n=mix(a*.6+b*.4,d*.55+a*.45,far);
  vec3 low=mix(uDeep,uFloor,.62),mid=mix(uFloor,uShade,.6),high=mix(uShade,gradient(.04),.55);
  vec3 c=mix(low,mid,spray(smoothstep(.36,.62,n)*mix(.8,1.,far)));c=mix(c,high,spray(smoothstep(.55,.66,n))*.8);
  vec3 q=texture(uMirror,clamp(gl_FragCoord.xy/uRes+vec2((n-.5)*.03,(b-.5)*.05),.001,.999)).rgb;float glance=pow(1.-abs(view.y),4.);c=mix(c,q,.1+.42*spray(glance*.8));
  float off=abs(atan(view.x,-view.z)-atan(uDiscDir.x,-uDiscDir.z));float road=smoothstep(.02+.1*(1.-far)+.05,.0,off-.02);
  float glint=spray(smoothstep(.58-road*.24,.68-road*.24,mix(b*.55+a*.45,a*.5+d*.5,far*.7)));c=mix(c,uDisc,glint*step(.02,road)*smoothstep(.0,.35,road)*.95);
  float sh=shadow(vP+vec3(a-.5,.05,b-.5)*2.);c=mix(mix(c,uDeep,.45),c,sh);
  if(uShore.x!=0.){
    // Breakers: long white lines that come in slowly, thin out, and slide back.
    float z=vL.z-150.,d=(vL.x-uShore.x*4.4-sin(z*uShore.z+uShore.w)*uShore.y*smoothstep(6.,40.,-z))*uShore.x;
    float u=texture(uNoise,vec2(z*.012,.3)).r,v=texture(uNoise,vec2(z*.05,d*.012+.6)).a,scallop=abs(sin(z*.21+u*9.))*.9+v*1.6;
    c=mix(c,mix(uFloor,uTread,.45),spray(smoothstep(16.,0.,d)*.6));
    float w=d+u*7.+scallop+uTime*.2,at=floor(w/9.5),q=fract(w/9.5)*9.5,here=(at+.5)*9.5-(w-d),live=smoothstep(.34,.52,texture(uNoise,vec2(z*.0085+at*.37,at*.21)).r)*smoothstep(74.,24.,d)*smoothstep(1.5,5.,d);
    float body=smoothstep(0.,.25,q)*smoothstep(1.5+1.7*v,.5,q),lace=smoothstep(5.6,1.2,q)*smoothstep(.5,.62,a*.4+texture(uNoise,p*vec2(.16,.09)).r*.6),under=smoothstep(8.2,9.4,q);
    c=mix(c,mix(uDeep,uShade,.5),spray(under*live*.62));
    vec3 foam=mix(mix(uTread,uDisc,.4),vec3(1.,.98,.93),.72);c=mix(c,foam,spray(max(body,lace*.55)*live));
    float reach=.9+.8*sin(uTime*.17)+scallop*.7,wash=smoothstep(.34,.1,abs(d-reach)),film=smoothstep(reach,reach-1.8,d);c=mix(c,mix(uFloor,uTread,.62),film*.55);c=mix(c,foam,spray(max(wash,smoothstep(reach+2.6,reach,d)*step(reach,d)*smoothstep(.5,.6,texture(uNoise,p*vec2(.2,.11)+.3).r)*.8)));
  }
  float wide=max(1.,uDot*.22);c=paper(c,fold(vL.x/22.+(a-.5)*.03+.3,1.,wide,13.),fold(vL.z/26.+(b-.5)*.03+.4,3.,wide,13.),d,.8);
  float f=1.-exp(-pow(dist*uHaze,1.5));c=mix(c,gradient(-.005),f*.42);
  if(uVeil<400.){float veil=spray(smoothstep(uVeil-34.,uVeil,length(vP-uVeilO)));c=mix(c,uVeilDark>.5?uDeep*.5:texture(uSkyTex,gl_FragCoord.xy/uRes).rgb,veil);}
  o=vec4(c,1.);oN=vec4(.5,1.,.5,0.);
}
void main(){
  if(uSea>.5){vec3 e=vP-cameraPosition;float l=length(e);sea(e,l,e/l);return;}
  vec3 eye=vP-cameraPosition;float dist=length(eye);vec3 view=eye/dist;
  vec2 w=(texture(uNoise,vP.xz*.045+vec2(uTime*.006,uTime*.004)).ra+texture(uNoise,vP.xz*vec2(.12,.3)-vec2(uTime*.008,-uTime*.005)).ar-1.)*.5;
  float ring=0.;for(int i=0;i<6;i++){vec4 r=uRing[i];float age=uTime-r.z;if(age<0.||age>9.)continue;float d=length(vP.xz-r.xy)-age*.75;ring+=sin(d*7.)*exp(-d*d*3.)*exp(-age*.45)*r.w;}
  w+=ring*.35;
  float calm=1./(1.+dist*.035);vec2 at=gl_FragCoord.xy/uRes+w*vec2(.022,.055)*calm*2.;
  vec3 c=texture(uMirror,clamp(at,.001,.999)).rgb;
  float glance=pow(1.-abs(view.y),3.);vec3 bed=mix(uFloor,uDeep,.55);
  c=mix(bed,c,.3+.62*spray(.25+.75*glance));c+=ring*.22*uTread;
  float sh=shadow(vP+vec3(w.x,.05,w.y)*2.);c=mix(c*.8,c*1.03,sh);
  float f=1.-exp(-pow(dist*uHaze,1.5));c=mix(c,gradient(-.005),f*.85);
  if(uVeil<400.){float veil=spray(smoothstep(uVeil-34.,uVeil,length(vP-uVeilO)));c=mix(c,uVeilDark>.5?uDeep*.5:texture(uSkyTex,gl_FragCoord.xy/uRes).rgb,veil);}
  o=vec4(c,1.);oN=vec4(.5,1.,.5,0.);
}`

// Candle flames. A bright seed and a soft ring around it.
export const FLAMEV=`${HEAD}in vec4 position;uniform mat4 modelMatrix,viewMatrix,projectionMatrix;uniform float uTime,uScale;uniform vec3 uVeilO;uniform float uVeil;out float vK;
void main(){vec4 p=modelMatrix*vec4(position.xyz,1.);vec4 v=viewMatrix*p;gl_Position=projectionMatrix*v;float id=fract(position.x*7.13+position.z*3.7);vK=(.94+.06*sin(uTime*(.9+id)+id*40.))*(1.-smoothstep(uVeil-34.,uVeil,length(p.xyz-uVeilO)));gl_PointSize=min(position.w*7.*uScale/-v.z,260.);}`
export const FLAMEF=`${HEAD}${SCREEN}in float vK;layout(location=0) out vec4 o;layout(location=1) out vec4 oN;uniform vec3 uGlow;
float leaf(vec2 s){s.x*=1.+max(s.y,0.)*1.5;return length(s);}
void main(){vec2 q=gl_PointCoord*2.-1.;q.y=-q.y;float r=length(q);if(r>1.)discard;float w=fwidth(q.y)*5.;float outer=1.-smoothstep(1.-w,1.+w,leaf(q*vec2(27.,9.)+vec2(0.,.42))),inner=1.-smoothstep(1.-w,1.+w,leaf(q*vec2(52.,18.)+vec2(0.,1.35)));float halo=spray(pow(1.-r,2.2)*.42)*.5;
vec3 c=mix(uGlow,vec3(1.,.98,.9),inner);o=vec4(mix(uGlow*halo*vK,c,outer),max(halo*.6*vK,outer));oN=vec4(0.);}`

// A thread of light round a doorway. It starts at the sill, goes up both sides and meets at the top.
// position: where, then how far along (0 at the sill, 1 at the top), then how far out from the edge.
export const RIMV=`${HEAD}in vec3 position;in vec2 rim;uniform mat4 modelMatrix,viewMatrix,projectionMatrix;out vec2 vR;void main(){vR=rim;vec4 v=viewMatrix*modelMatrix*vec4(position,1.);gl_Position=projectionMatrix*v;vec4 near=projectionMatrix*vec4(v.xyz*(1.-1.6/length(v.xyz)),1.);gl_Position.z=near.z/near.w*gl_Position.w;}`
export const RIMF=`${HEAD}${SCREEN}in vec2 vR;layout(location=0) out vec4 o;layout(location=1) out vec4 oN;uniform float uCall;uniform vec3 uGlow;
void main(){float w=max(fwidth(vR.y),1e-5)*max(1.,uDot*.22),drawn=smoothstep(0.,.14,uCall*1.16-vR.x);float line=1.-smoothstep(.8*w,1.7*w,abs(vR.y));float halo=spray(.62*exp(-abs(vR.y)*3.)*smoothstep(1.,.6,vR.y))*.55*step(0.,vR.y);float a=max(line*(.8+.2*tooth()),halo)*drawn*smoothstep(0.,.25,uCall);if(a<.004)discard;o=vec4(mix(uGlow,vec3(1.,.98,.9),line*.6)*a,a);oN=vec4(0.);}`
export const SOLEV=`${HEAD}in vec3 position;in vec2 uv;uniform mat4 modelMatrix,viewMatrix,projectionMatrix;out vec2 vT;void main(){vT=uv;gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.);}`
export const SOLEF=`${HEAD}in vec2 vT;layout(location=0) out vec4 o;layout(location=1) out vec4 oN;uniform vec3 uFloor;void main(){float a=(1.-smoothstep(.55,1.,length(vT*vec2(1.+vT.y*.18,1.))))*.62;if(a<.01)discard;o=vec4(uFloor*a,a);oN=vec4(0.);}`
// What hangs in the air: dust, ash, snow, petals, leaves.
export const FALLV=`${HEAD}in vec4 position;uniform mat4 viewMatrix,projectionMatrix;uniform vec3 cameraPosition,uBox,uDrift;uniform float uTime,uScale,uGrain,uSway;out float vF,vA;out vec2 vT;
void main(){float id=position.w;vec3 p=position.xyz*uBox+uDrift*uTime*(.6+.8*id);p+=vec3(sin(uTime*.5+id*40.),sin(uTime*.31+id*70.)*.3,cos(uTime*.43+id*20.))*uSway;p=mod(p-cameraPosition+uBox*.5,uBox)-uBox*.5+cameraPosition;
vec4 v=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;float d=-v.z;vF=smoothstep(.6,3.,d)*smoothstep(uBox.z*.5,uBox.z*.28,d);gl_PointSize=clamp(uGrain*(.5+id)*uScale/max(d,.3),1.2,uScale*.016);float a=uTime*(.5+id*1.4)+id*30.;vT=vec2(cos(a),sin(a));vA=.35+.65*abs(sin(a*1.3));}`
export const FALLF=`${HEAD}in float vF,vA;in vec2 vT;layout(location=0) out vec4 o;layout(location=1) out vec4 oN;uniform vec4 uColour;uniform float uLeaf;
void main(){vec2 q=gl_PointCoord*2.-1.;q=mat2(vT.x,vT.y,-vT.y,vT.x)*q;if(uLeaf>.5){q.y/=max(vA,.2)*.62;}float a=(1.-smoothstep(uLeaf>.5?.8:.55,1.,length(q)))*vF*uColour.a;if(a<.004)discard;o=vec4(uColour.rgb*a,uLeaf>.5?a:a*.5);oN=vec4(0.);}`

// Birds: two wings and an opinion about being disturbed.
export const BIRDV=`${HEAD}in vec3 position;in vec4 seed;in vec3 perch;uniform mat4 viewMatrix,projectionMatrix,modelMatrix;uniform float uTime,uFly,uSize;uniform vec3 uCentre;out float vD;
void main(){
  float s=seed.x,t=uTime*.16*(.8+seed.y*.4)+s*6.283;vec3 at,go;float flap,spread=1.;
  if(uFly>-1.5){float f=max(0.,uFly-s*.8);float g=f*f/(1.+f*.35);float a=seed.z*6.283;at=perch+vec3(cos(a)*g*1.7,g*1.15,sin(a)*g*1.7-g*.9);go=normalize(vec3(cos(a)*1.7,.5,sin(a)*1.7-.9));spread=smoothstep(0.,.22,f);flap=sin(uTime*(15.+s*4.)+s*9.)*spread;if(f<=0.){go=normalize(vec3(cos(a),0.,sin(a)));at.y+=.02*sin(uTime*2.+s*30.);}}
  else{float R=14.+seed.y*16.;at=uCentre+vec3(cos(t)*R,sin(t*1.7+s*5.)*3.+seed.z*7.,sin(t)*R*.6);go=normalize(vec3(-sin(t),.12*cos(t*1.7),cos(t)*.6));float glide=smoothstep(-.2,.5,sin(uTime*.7+s*20.));flap=sin(uTime*(7.+s*3.)+s*9.)*(.25+.75*glide);}
  vec3 side=normalize(cross(vec3(0.,1.,0.),go)),up=cross(go,side);float wing=abs(position.x);vec3 p=position;p.x*=mix(.16,1.,spread);p.y+=wing*flap*.55+(1.-spread)*(-wing*.25);
  vec3 w=(modelMatrix*vec4(at,1.)).xyz+mat3(modelMatrix)*(side*p.x+up*p.y+go*p.z)*uSize;vec4 v=viewMatrix*vec4(w,1.);vD=-v.z;gl_Position=projectionMatrix*v;}`
export const BIRDF=`${HEAD}${SKY}in float vD;layout(location=0) out vec4 o;layout(location=1) out vec4 oN;uniform vec3 uDeep;uniform float uHaze,uShow;void main(){float f=1.-exp(-pow(vD*uHaze,1.5));float a=uShow;o=vec4(mix(uDeep,gradient(.1),f*.7)*a,a);oN=vec4(0.);}`

// Light you can see standing in the air. Marched small, printed large.
export const SHAFTF=`${HEAD}${SHADOW}in vec2 vUv;out vec4 o;uniform sampler2D uDepth;uniform mat4 uUnproject;uniform vec3 uEye;uniform float uTime,uReach;uniform vec4 uStop;
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
void main(){float z=texture(uDepth,vUv).r;vec4 p=uUnproject*vec4(vec3(vUv,z)*2.-1.,1.);vec3 at=p.xyz/p.w,d=at-uEye;float l=min(length(d),uReach);d=normalize(d);float s=0.;const int N=30;float j=ign(gl_FragCoord.xy);for(int i=0;i<N;i++){float t=(float(i)+j)/float(N);t=t*t*.35+t*.65;vec3 q=uEye+d*l*t;s+=shadow(q)*step(0.,dot(q,uStop.xyz)+uStop.w);}o=vec4(vec3(s/float(N)*l/uReach),1.);}`

// The lens. Whatever is nearer than the walker goes soft, and spills over what is behind it.
export const LENSF=`${HEAD}in vec2 vUv;out vec4 o;uniform sampler2D uColor,uDepth;uniform vec2 uRes;uniform float uNear,uFar,uFocus,uBlur;
float lin(vec2 p){float z=texture(uDepth,p).r*2.-1.;return 2.*uNear*uFar/(uFar+uNear-z*(uFar-uNear));}
float soft(vec2 p){return uBlur*smoothstep(uFocus*.74,uFocus*.16,lin(p));}
float rnd(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
void main(){
  vec3 c=texture(uColor,vUv).rgb;if(uBlur<1.){o=vec4(c,0.);return;}
  float me=soft(vUv),spin=rnd(gl_FragCoord.xy)*6.283,w=1.,most=me;vec3 s=c;
  for(int i=0;i<30;i++){float r=sqrt((float(i)+.5)/30.)*uBlur,a=float(i)*2.39996+spin;vec2 p=clamp(vUv+vec2(cos(a),sin(a))*r/uRes,.0005,.9995);float k=soft(p),hit=max(smoothstep(r-1.5,r+.5,k),smoothstep(r-1.,r+1.,me));if(hit>.001){s+=texture(uColor,p).rgb*hit;w+=hit;most=max(most,k*hit);}}
  o=vec4(s/w,most/uBlur);
}`
// The whole picture, thumbnail size, to see what the words are up against.
export const SWATCHF=`${HEAD}in vec2 vUv;out vec4 o;uniform sampler2D uLens;uniform vec2 uCell;void main(){vec3 c=vec3(0.);float a=0.,b=0.;for(int j=0;j<7;j++)for(int i=0;i<7;i++){vec3 k=texture(uLens,vUv+(vec2(float(i),float(j))-3.)*.143*uCell).rgb;float l=dot(k,vec3(.2126,.7152,.0722));c+=k;a+=l;b+=l*l;}a/=49.;b/=49.;o=vec4(c/49.,sqrt(max(0.,b-a*a)));}`

export const PRINTF=`${HEAD}${SCREEN}in vec2 vUv;out vec4 o;
uniform sampler2D uLens,uNormal,uDepth,uShafts,uNoise,uWear;uniform vec2 uRes,uFall;uniform float uInk,uShaft,uFade,uScale,uNear,uFar,uGrainy;uniform vec3 uLine,uDeep,uBeam;
uniform vec4 uWord[4],uBurn;uniform vec2 uReach;uniform vec3 uPlate[4];
float lin(vec2 p){float z=texture(uDepth,p).r*2.-1.;return 2.*uNear*uFar/(uFar+uNear-z*(uFar-uNear));}
void main(){
  vec2 px=1./uRes,screen=vUv*uRes/uScale,q=vUv;
  float hush=0.;for(int i=0;i<4;i++){vec2 off=max(max(uWord[i].xy-screen,screen-uWord[i].zw),0.)/(i>1?uReach*.2:uReach);hush=max(hush,1.-smoothstep(.0,1.,length(off)));}
  vec4 lens=texture(uLens,q);vec3 c=lens.rgb;
  // Where the words go the ink was laid flatter.
  if(hush>.01){vec3 even=c;for(int i=0;i<16;i++){float a=float(i)*2.39996;even+=texture(uLens,q+vec2(cos(a),sin(a))*sqrt((float(i)+.7)/16.)*6.*uScale*px).rgb;}c=mix(c,even/17.,hush*.7);}
  float sharp=1.-smoothstep(.02,.3,lens.a);
  if(uShaft>.004){float s=clamp(texture(uShafts,q).r*uShaft,0.,.8)*(1.-.94*smoothstep(.0,.6,hush));c=mix(c,mix(c,uBeam,.62),mix(s,spray(s),.6)*.85);}
  float d=lin(q),drop=0.;
  // Each form sits a little darker against the one behind it.
  for(int i=0;i<5;i++){float k=(float(i)+1.)*2.1;float n=lin(q+uFall*k*uScale*px);drop+=smoothstep(.05,.35,(d-n)/max(n,1.))*smoothstep(260.,60.,n);}
  c=mix(c,c*mix(uDeep,vec3(.4),.35),spray(drop/5.*(d>700.?.18:.34)*sharp));
  vec2 r=px*uScale*.8;vec4 n=texture(uNormal,q),nx=texture(uNormal,q+vec2(r.x,0.)),ny=texture(uNormal,q+vec2(0.,r.y)),nw=texture(uNormal,q-vec2(r.x,0.)),ns=texture(uNormal,q-vec2(0.,r.y));
  float lap=abs(lin(q+vec2(r.x,0.))+lin(q-vec2(r.x,0.))-2.*d)+abs(lin(q+vec2(0.,r.y))+lin(q-vec2(0.,r.y))-2.*d);
  float edge=max(smoothstep(.2,.8,length(nx.xyz-nw.xyz)+length(ny.xyz-ns.xyz)),smoothstep(.015,.06,lap/d)*.8);
  // Out of register by a hair: where two inks meet, they overlap.
  vec3 k=texture(uLens,q+vec2(1.1,-.7)*uScale*px).rgb;c=mix(c,min(c,k),edge*.6*sharp);
  float broken=smoothstep(.45,.6,texture(uNoise,screen/340.+.7).r);
  c=mix(c,uLine,spray(edge*n.a*uInk*.75*broken)*sharp*mix(.1,.8,smoothstep(90.,14.,d)));
  // Under the words the printer rolls on a little more ink, and lets it run dry at the edges.
  for(int i=0;i<4;i++){vec2 off=max(max(uWord[i].xy-screen,screen-uWord[i].zw),0.)/(i>1?uReach*.2:uReach);float near=1.-smoothstep(.0,1.,length(off));if(uBurn[i]>.01)c=mix(c,uPlate[i],uBurn[i]*spray(near*1.15));}
  // Ink never goes down evenly. It pools, starves, and shows the weave.
  float pool=texture(uNoise,screen/900.+.13).r-.5,thin=texture(uNoise,screen/170.+.6).a-.5,weave=texture(uNoise,screen*vec2(.021,.0011)).r-.5;
  float l=dot(c,vec3(.3,.59,.11)),loud=1.-.55*hush;c*=1.+(pool*.17+thin*.08+weave*.07)*loud;
  // Black is only ever very dark brown.
  c=c*.945+vec3(.05,.044,.043);
  float bare=smoothstep(.12,.34,pool*.7+thin*.75);c=mix(c,mix(c,vec3(.93,.88,.79),.42),spray(bare*.2)*loud);
  // Grain in three passes, hardly in step.
  vec2 at=sheet();vec3 g=vec3(grit(at*1.35+3.),grit(at*1.35+41.),grit(at*1.35+97.))-.5;g=mix(vec3(g.x),g,.4);float rough=.13+.2*sqrt(max(l,0.))*(1.25-l);c+=g*uGrainy*rough*mix(1.,.62,hush);
  // Then years on a wall: rubbed, scratched, handled.
  vec4 w=texture(uWear,vUv);c*=1.-w.g*.55*loud;c=mix(c,mix(vec3(.93,.89,.81),c,.12),w.r*.85*mix(1.,.4,hush));
  o=vec4(mix(c,uDeep*.6,uFade),1.);
}`
