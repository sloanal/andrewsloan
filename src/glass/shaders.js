import {PLANES,BARREL,HORN,RING} from './solids.js'
// The most solids any one spot on the glass can show, nearest first.
const ROOM=20
const n=v=>v.toFixed(5)
// Every cell of type is looked at in three columns and four rows.
export const ACROSS=3,DOWN=4

export const COVER=`#version 300 es
void main(){gl_Position=vec4(vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.),0.,1.);}`

// Looking up through frosted glass. Each ray that crosses the pane is knocked off
// course by the frost, so what lies against the glass stays sharp and what stands
// further off is averaged over a widening disc. Short waves are thrown one way
// and long ones the other, which leaves colour wherever there is blur and none
// where there is contact.
// The pane turns in perspective as it leans. This finds what part of it lies under a
// point on the screen, both measured from the middle.
const PANE=`uniform vec3 pane;vec2 onto(vec2 s){return s/(pane.z+dot(pane.xy,s));}`
export const TRACE=`#version 300 es
precision highp float;precision highp int;precision highp sampler2D;
uniform vec4 planes[${PLANES.length}];
// A row for each solid, nearest the glass first: where and how big, what it is, how it is turned.
uniform sampler2D solids;
uniform int count,rays;
uniform vec2 origin,sub,middle,tilt;
uniform float far,frost,seed,keep;
uniform sampler2D before,relief;uniform float fine;
out vec4 light;
${PANE}
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
// The room the metal reflects: a big soft window up and to the left, a dimmer one
// low on the right, a pale ceiling, and a floor that is nearly dark.
vec3 room(vec3 d){
  float up=.5-.5*d.y;
  vec3 c=mix(vec3(.03,.032,.04),vec3(.25,.26,.29),up*up);
  c+=vec3(1.,.92,.8)*.94*exp(-4.6*(1.-dot(d,normalize(vec3(-.66,-.64,.4)))));
  c+=vec3(.58,.78,1.)*.5*exp(-8.*(1.-dot(d,normalize(vec3(.85,.3,.42)))));
  c+=vec3(.78,.74,1.)*.24*exp(-5.*(1.-dot(d,normalize(vec3(.2,-.75,-.6)))));
  return c;
}
// The round ones, met exactly. Each gives how far along the ray it is and which way it faces.
float ball(vec3 o,vec3 d,out vec3 n){
  float a=dot(d,d),b=dot(o,d),h=b*b-a*(dot(o,o)-1.);if(h<0.)return 1e6;
  float t=(-b-sqrt(h))/a;n=o+d*t;return t;
}
float barrel(vec3 o,vec3 d,out vec3 n){
  const float R=${n(BARREL[0])},H=${n(BARREL[1])};
  float t=(-sign(d.z)*H-o.z)/d.z;vec3 p=o+d*t;
  if(dot(p.xy,p.xy)<R*R){n=vec3(0.,0.,-sign(d.z));return t;}
  float a=dot(d.xy,d.xy),b=dot(o.xy,d.xy),h=b*b-a*(dot(o.xy,o.xy)-R*R);if(h<0.)return 1e6;
  t=(-b-sqrt(h))/a;p=o+d*t;n=vec3(p.xy/R,0.);return abs(p.z)<H?t:1e6;
}
float horn(vec3 o,vec3 d,out vec3 n){
  const float R=${n(HORN[0])},H=${n(HORN[1])},K=R/H;
  float best=1e6;
  if(d.z>0.){float t=(-H*.25-o.z)/d.z;vec2 p=o.xy+d.xy*t;if(dot(p,p)<R*R){best=t;n=vec3(0.,0.,-1.);}}
  float u=H*.75-o.z,a=dot(d.xy,d.xy)-K*K*d.z*d.z,b=dot(o.xy,d.xy)+K*K*u*d.z,c=dot(o.xy,o.xy)-K*K*u*u,h=b*b-a*c;
  if(h>0.)for(float s=-1.;s<2.;s+=2.){
    float t=(-b+s*sqrt(h))/a,v=u-d.z*t;
    if(v>0.&&v<H&&t<best){best=t;vec2 p=o.xy+d.xy*t;n=normalize(vec3(p/max(length(p),1e-4),K));}
  }
  return best;
}
float ring(vec3 o,vec3 d,out vec3 n){
  const float R=${n(RING[0])},T=${n(RING[1])};
  float l=length(d),b=dot(o,d)/l,h=b*b-dot(o,o)+1.;if(h<0.)return 1e6;
  d/=l;float t=-b-sqrt(h),end=-b+sqrt(h);
  for(int i=0;i<28;i++){
    vec3 p=o+d*t;float q=length(p.xy),gap=length(vec2(q-R,p.z))-T;
    if(gap<.003){n=vec3(p.xy*(1.-R/max(q,1e-4)),p.z)/T;return t/l;}
    t+=gap;if(t>end)break;
  }
  return 1e6;
}
void main(){
  vec2 at=middle+onto(origin+gl_FragCoord.xy*sub-middle);
  vec3 from=vec3(at,0.),sum=vec3(0.),weights=vec3(0.);
  // Only the solids that some ray from here could reach.
  int near[${ROOM}];vec4 body[${ROOM}];int some=0;
  // Each ripple bends what is behind it, more the further off it is.
  vec2 lean=(at-middle)/far+tilt+(textureLod(relief,(at-middle)*fine,1.).rg*2.-1.)*.14;
  for(int b=0;b<count&&some<${ROOM};b++){
    vec4 it=texelFetch(solids,ivec2(0,b),0);float deep=max(it.w-it.z,0.);
    if(length(at+lean*-it.z-it.xy)<it.w*1.1+deep*frost*1.28){body[some]=it;near[some++]=b;}
  }
  if(some==0){light=vec4(0.,0.,0.,1.);return;}
  float phase=6.2832*fract(hash(gl_FragCoord.xy)+seed),hits=0.,soft=0.;
  for(int i=0;i<rays;i++){
    float f=(float(i)+fract(hash(gl_FragCoord.yx+7.)+seed*1.7))/float(rays),a=phase+float(i)*2.399963;
    // Most light goes nearly straight on; a little of it strays a long way.
    vec2 stray=vec2(cos(a),sin(a))*sqrt(-log(1.-f*.985))*.62;
    vec3 way=vec3(lean+stray*frost,-1.);
    float best=1e6;int who=-1,side=0;vec3 spot,facing;vec4 what;mat3 turn;
    float aa=dot(way,way);
    for(int j=0;j<some;j++){
      vec3 oc=from-body[j].xyz;float r=body[j].w;
      // They come nearest first, so past this one there is nothing in front.
      if(-body[j].z-r>best)break;
      float bb=dot(oc,way),dd=bb*bb-aa*(dot(oc,oc)-r*r);
      if(dd<0.)continue;
      vec4 kind=texelFetch(solids,ivec2(1,near[j]),0);
      mat3 m=mat3(texelFetch(solids,ivec2(2,near[j]),0).xyz,texelFetch(solids,ivec2(3,near[j]),0).xyz,texelFetch(solids,ivec2(4,near[j]),0).xyz);
      vec3 o=(oc*m)/r,d=(way*m)/r,n;
      float tn=-1e6;int face=-1;
      if(kind.w<.5){
        float tf=1e6;int s=int(kind.x),e=s+int(kind.y);
        for(int k=s;k<e;k++){
          float nd=dot(planes[k].xyz,d),t=(planes[k].w-dot(planes[k].xyz,o))/nd;
          if(nd<0.){if(t>tn){tn=t;face=k;}}else tf=min(tf,t);
          if(tn>tf)break;
        }
        if(tn>=tf)continue;
        n=planes[face].xyz;
      }else tn=kind.w<1.5?ball(o,d,n):kind.w<2.5?barrel(o,d,n):kind.w<3.5?horn(o,d,n):ring(o,d,n);
      if(tn<best&&tn>-.4){best=tn;who=j;side=face;spot=o+d*tn;facing=n;what=kind;turn=m;}
    }
    // The spectrum lies across the direction the light was thrown.
    float s=clamp(dot(stray,vec2(.42,.91)),-1.2,1.2);
    vec3 w=.12+exp(-3.6*pow(vec3(s+.62,s+.02,s-.62),vec3(2.)));
    weights+=w;
    if(who<0)continue;
    vec3 n=facing;
    if(side>=0){
      // Every edge is very slightly rounded, and turns the light a little as it goes.
      vec3 over=n;float edge=1e3;int s0=int(what.x),e0=s0+int(what.y);
      for(int k=s0;k<e0;k++)if(k!=side){
        float c=dot(planes[k].xyz,n),gap=(planes[k].w-dot(planes[k].xyz,spot))/sqrt(max(1.-c*c,1e-4));
        if(gap<edge){edge=gap;over=planes[k].xyz;}
      }
      n=mix(n,over,smoothstep(.04,0.,edge)*.07);
    }
    n=normalize(turn*n);
    vec3 v=normalize(way),hit=from+way*best;
    // Where on the solid, and where in the room, both shift what it reflects, so
    // even a flat face runs from light to dark. Leaning the glass swings the room.
    vec3 bounce=reflect(v,n)+vec3((hit.xy-middle)*.045+(hit.xy-body[who].xy)*.32/body[who].w,0.);
    bounce.xy-=tilt*2.4;
    float c=max(-dot(v,n),0.);
    vec3 tone=room(normalize(bounce))*mix(.86,1.1,pow(1.-c,4.));
    // Each face was finished on its own, and no two took quite the same polish.
    if(side>=0)tone*=.78+.44*fract(float(side)*.618+.3);
    // Not quite a mirror: the finish scatters some of the same light evenly.
    tone=mix(tone,vec3(.62,.63,.66)*(.12+.88*pow(max(dot(n,normalize(vec3(-.5,-.55,.67))),0.),1.5)),.22);
    float depth=max(best,0.);
    sum+=w*tone*exp(-depth*.24)*what.z;hits++;soft+=depth;
  }
  float blur=hits>0.?clamp(soft/hits*frost*.62/(sub.x*4.),0.,1.):1.;
  light=vec4(sum/weights,blur);
  if(keep>0.){vec4 old=texelFetch(before,ivec2(gl_FragCoord.xy),0);light=mix(light,old,keep*mix(.12,.8,blur));}
}`

// One letter per cell: the one whose own ink lies most like the light does.
export const SET=`#version 300 es
precision highp float;precision highp int;precision highp sampler2D;
uniform sampler2D light,letters,clear_,last;
uniform int total;uniform float keep;uniform vec2 grid;
layout(location=0) out vec4 letter;layout(location=1) out vec4 ink;layout(location=2) out vec4 glow;
float hash(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float lum(vec3 c){return dot(c,vec3(.34,.42,.24));}
void main(){
  ivec2 cell=ivec2(gl_FragCoord.xy),base=cell*ivec2(${ACROSS},${DOWN});
  float v[12];vec3 sum=vec3(0.);float mean=0.,blur=0.,top=0.,low=1e3;
  for(int i=0;i<12;i++){vec4 s=texelFetch(light,base+ivec2(i%3,i/3),0);v[i]=lum(s.rgb);sum+=s.rgb/12.;blur+=s.a/12.;top=max(top,v[i]);low=min(low,v[i]);}
  mean=lum(sum);
  float open=texelFetch(clear_,cell,0).r,all=0.;
  for(int i=0;i<12;i++){
    float t=mix(v[i],mean,blur*.8);
    // Lean on the difference within a cell, so an edge picks a letter that follows it.
    t=top>0.?pow(t/top,mix(1.7,1.,blur))*top:0.;
    v[i]=pow(clamp(t*1.12,0.,1.),.92)*open;all+=v[i]/12.;
  }
  vec4 a=vec4(v[0],v[1],v[2],v[3]),b=vec4(v[4],v[5],v[6],v[7]),c=vec4(v[8],v[9],v[10],v[11]);
  float loose=max(blur,smoothstep(.45,.8,low/max(top,1e-4)));
  int was=int(texelFetch(last,cell,0).r*255.+.5),pick=0;float best=1e6;
  for(int i=0;i<total;i++){
    vec4 p=a-texelFetch(letters,ivec2(i,0),0),q=b-texelFetch(letters,ivec2(i,1),0),r=c-texelFetch(letters,ivec2(i,2),0);
    float m=(dot(p,vec4(1.))+dot(q,vec4(1.))+dot(r,vec4(1.)))/12.;
    // Where it is sharp the shape of a letter matters. Where it is soft or even only its
    // weight does, so any letter about that heavy will do.
    float score=(dot(p,p)+dot(q,q)+dot(r,r))/12.*mix(1.,.06,loose)+m*m*mix(3.,5.,loose);
    score+=hash(vec3(cell,i))*mix(.012,.03,loose)*smoothstep(.01,.2,all);
    // A letter keeps its place until another is clearly better.
    if(keep>0.&&i==was)score-=.008;
    if(score<best){best=score;pick=i;}
  }
  letter=vec4(float(pick)/255.,0.,0.,1.);
  float peak=max(max(sum.r,sum.g),max(sum.b,1e-4));
  vec3 hue=sum/peak;hue=mix(vec3(1.),pow(hue,vec3(2.1)),smoothstep(-.18,.42,blur));
  ink=vec4(hue*min(1.,pow(mean*1.5,.72)*1.15+.02),blur);
  vec2 uv=gl_FragCoord.xy/grid;vec3 g=textureLod(light,uv,4.).rgb;float w=1.;
  for(int i=1;i<20;i++){float r=sqrt(float(i)/20.),n=float(i)*2.4;float k=exp(-2.*r*r);g+=k*textureLod(light,uv+vec2(cos(n),sin(n))*r*11./grid*vec2(1.8,1.),4.).rgb;w+=k;}
  glow=vec4(g/w,1.);
}`

// The near side of the glass is rippled, as if hammered. This is how it slopes, drawn
// once, on a tile that repeats without a seam.
export const RELIEF=`#version 300 es
precision highp float;precision highp int;
uniform float side;out vec4 slope;
vec2 hash(ivec2 c,int wrap){c=(c%wrap+wrap)%wrap;vec3 q=fract(vec3(c.xyx)*vec3(.1031,.1030,.0973)+float(wrap)*.013);q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy)*6.2832;}
float wave(vec2 p,int wrap){
  ivec2 c=ivec2(floor(p));vec2 f=p-vec2(c),u=f*f*f*(f*(f*6.-15.)+10.);float v[4];
  for(int i=0;i<4;i++){ivec2 o=ivec2(i&1,i>>1);float a=hash(c+o,wrap).x;v[i]=dot(vec2(cos(a),sin(a)),f-vec2(o));}
  return mix(mix(v[0],v[1],u.x),mix(v[2],v[3],u.x),u.y);
}
float height(vec2 p){
  p+=vec2(wave(p*32.,32),wave(p*32.+9.5,32))*.008;
  return wave(p*vec2(80.,100.),400)*.5+wave(p*vec2(150.,200.),600)*.34+wave(p*300.,300)*.2;
}
void main(){
  vec2 p=gl_FragCoord.xy/side,e=vec2(1./side,0.);
  slope=vec4(vec2(height(p+e)-height(p-e),height(p+e.yx)-height(p-e.yx))*side/190.*.5+.5,0.,1.);
}`

export const PRINT=`#version 300 es
precision highp float;precision highp int;precision highp sampler2D;
uniform sampler2D letter,ink,glow,type,relief;
uniform float ratio,unit;
uniform vec2 size,offset,cell,grid,tilt;uniform int wide;
out vec4 page;
${PANE}
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
// A lamp somewhere behind the viewer, caught in the near side of the glass. Every
// ripple that happens to face it lights up, so it is a glow in the middle and breaks
// into sparks further out. It slides across as the glass leans.
float shine(vec2 p,vec2 bump){
  vec2 q=(p-size*.5)/sqrt(size.x*size.y)-vec2(.2,-.2)-tilt*vec2(.42,.36);
  // Near the middle nearly every ripple catches it; far out only the steepest do.
  vec2 to=q*3.4-bump*2.,steep=q*3.4-bump*4.4;
  float d=length(q),lamp=exp(-dot(to,to)*1.7),spark=exp(-dot(steep,steep)*7.);
  return lamp*exp(-d*d*5.)*.6+spark*exp(-d*d*2.6)*1.5+exp(-d*d*13.)*.36+exp(-d*d*3.)*.05;
}
void main(){
  vec2 on=vec2(gl_FragCoord.x,size.y-gl_FragCoord.y),lies=onto((on-size*.5)/unit);
  vec2 bump=texture(relief,lies*unit/ratio/620.).rg*2.-1.;
  float soft=texelFetch(ink,ivec2((on-offset)/cell),0).a;
  // The ripples shade the letters but never bend them, so they stay easy to read.
  vec2 p=on-offset;
  ivec2 at=ivec2(floor(p/cell)),in_=ivec2(p-vec2(at)*cell);
  int n=int(texelFetch(letter,at,0).r*255.+.5);
  float set=texelFetch(type,ivec2(n%wide,n/wide)*ivec2(cell)+in_,0).r;
  vec3 colour=texelFetch(ink,at,0).rgb;
  // Each ripple passes on more light on one side than the other, so whatever shines
  // through takes the grain of the glass.
  float grainy=1.+dot(bump,vec2(-.8,-1.3))*mix(.14,.4,soft);
  colour*=clamp(grainy,.35,1.7);
  vec3 haze=texture(glow,p/cell/grid).rgb;
  haze=max(mix(vec3(dot(haze,vec3(.33))),haze,1.55),0.);
  vec3 ground=vec3(.021,.021,.025)+pow(haze,vec3(1.1))*vec3(.5,.47,.52)*clamp(1.+(grainy-1.)*3.,.3,2.2);
  float glow_=shine(on,bump),glint=glow_*(.085+.02*min(length(tilt),1.));
  // Fine wire set in the glass, bent a little by the ripples. It shows how the pane
  // lies: the squares widen on the side that leans near and close up on the other.
  vec2 wire=lies/.245,px=fwidth(wire),off=abs(fract(wire+bump*.015)-.5);
  vec2 thread=clamp(ratio*.5+.5-(.5-off)/px,0.,1.);
  glint+=max(thread.x,thread.y)*(.032+.045*min(glow_,1.));
  // Two throws of noise, or so faint a gradient would show its steps.
  float grain=hash(gl_FragCoord.xy)+hash(gl_FragCoord.yx+31.7)-1.;
  page=vec4(mix(ground,colour,set)+vec3(.93,.97,1.)*glint+grain/255.,1.);
}`
