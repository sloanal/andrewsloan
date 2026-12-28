import {water} from './creatures.js'
import {flesh} from './flesh.js'

// How each substance looks. Every one fills in the same three functions:
//   breach(...)  bends the free edge, before the outline is cut
//   matter(...)  colour of the goo at a point
//   shed(...)    the light it throws on the page
const shared=`
vec3 rainbow(float t){return .5+.5*cos(6.2832*(t+vec3(0.,.33,.67)));}
// Nearest and second nearest cell points: x, y distances, zw the cell.
vec4 cells(vec2 p){
  vec2 i=floor(p),f=p-i,id=vec2(0);float a=9.,b=9.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
    vec2 g=vec2(x,y),o=g+.14+.72*hash2(i+g)-f;float d=dot(o,o);
    if(d<a){b=a;a=d;id=i+g;}else if(d<b)b=d;
  }
  return vec4(sqrt(a),sqrt(b),id);
}
vec2 slope_(vec2 p){float o=value(p);return vec2(value(p+vec2(.08,0))-o,value(p+vec2(0,.08))-o)/.08;}
`

// 1. Liquid metal, lit like an airbrushed print: broad white, then teal, deep blue
// and plum on one side, gold, sage and coral on the other. All of it is reflection.
const chrome=`
float breach(vec2 q,float fresh){return 0.;}
const vec3 BAND[12]=vec3[](vec3(1.05,1.12,1.15),vec3(.16,.62,.74),vec3(.012,.05,.52),vec3(.01,.30,.62),vec3(.24,.80,.78),vec3(1.22,1.28,1.22),
  vec3(1.24,1.20,1.04),vec3(.16,.06,.15),vec3(.05,.018,.07),vec3(1.12,.50,.05),vec3(.40,.54,.17),vec3(1.16,1.05,.74));
const float STOP[12]=float[](-1.10,-.92,-.66,-.46,-.30,-.15,.09,.22,.34,.50,.68,.98);
vec3 band(float t){
  vec3 c=BAND[0];for(int i=1;i<12;i++)c=mix(c,BAND[i],smoothstep(STOP[i-1],STOP[i],t));return c;
}
vec3 matter(Goo g){
  vec2 w=g.q*.95+vec2(time*.03,-time*.02),ripple=slope_(w+slope_(w*.6+4.)*.35)*.46+slope_(g.q*2.3+time*.05)*.07;
  float calm_=smoothstep(.02,.3,g.d);
  vec3 N=normalize(vec3(-g.grade*.98-ripple*1.15*calm_*(1.+g.fresh),1.)),r=reflect(-g.eye,N);
  float nv=max(dot(N,g.eye),0.),grain=hash(floor(g.p*scale/1.5)+7.)-.5;
  // Grain works on where a colour ends as well as on the colour.
  float t=r.y*.80+r.x*.27+.13*sin(r.x*3.4+1.)+.10*sin(g.q.x*.9-g.q.y*.7+time*.06)+grain*.045;
  vec3 c=band(t);
  // A second lamp, long and white, off to one side.
  c=mix(c,vec3(1.3,1.34,1.3),smoothstep(.17,.03,abs(r.x-.46+.35*r.y))*smoothstep(.55,-.1,r.y)*.92);
  // Now and then the room goes black, and only stripes of blue, rose and orange show.
  float night=smoothstep(.55,.72,value(g.q*.62+vec2(time*.02,30.)))*smoothstep(-.10,.16,t+.1*sin(r.x*5.));
  float s=r.x*2.1+r.y*.8+.25*sin(r.y*4.);vec3 dark=vec3(.012,.008,.022);
  dark=mix(dark,vec3(.03,.13,.95),smoothstep(-.75,-.45,s)*smoothstep(.02,-.22,s));dark=mix(dark,vec3(1.05,.22,.34),smoothstep(.0,.22,s)*smoothstep(.72,.45,s));
  dark=mix(dark,vec3(1.1,.24,.03),smoothstep(.48,.66,s)*smoothstep(1.05,.8,s));dark=mix(dark,vec3(.85,.55,.09),smoothstep(.95,1.2,s));
  c=mix(c,dark,night*.94);
  // The outline burns pink and violet.
  float rim=pow(max(1.-nv,0.),2.2),edge_=smoothstep(.075,.012,g.d);vec3 hem=mix(vec3(1.,.14,.38),vec3(.42,.05,.85),smoothstep(-.4,.6,-r.y+.4*sin(g.p.x*2.+g.p.y)));
  c=mix(c,hem,clamp(edge_*.80+rim*.62,0.,.92));
  // Small hot points where the lamps land.
  c+=vec3(1.)*pow(max(dot(r,LIGHT),0.),90.)*2.2;
  c*=1.+grain*.20;
  return max(c,0.)*mix(.72,1.,g.nook)*mix(.80,1.,g.sun);
}
vec3 shed(vec2 q,float fresh){return mix(vec3(.55,.62,.75),rainbow(value(q*.8)*.9+.8),.5)*.55;}
`

// 2. Clear candy glass over a lit sheet: everything behind it bends and splits.
const glass=`
float breach(vec2 q,float fresh){return 0.;}
vec3 syrup(vec2 q){
  float t=clamp(value(q*.52+vec2(4.3,1.7))*1.7+.3*value(q*1.3+9.)-.5,0.,1.);
  vec3 a=vec3(.02,.82,.66),b=vec3(.05,.36,1.),c=vec3(1.,.10,.50),d=vec3(1.,.52,.06);
  return t<.33?mix(a,b,smoothstep(0.,.33,t)):t<.66?mix(b,c,smoothstep(.33,.66,t)):mix(c,d,smoothstep(.66,1.,t));
}
float lattice(vec2 p,float wide){
  vec2 m=abs(fract(p+.5)-.5),n=abs(fract(p*4.+.5)-.5)/4.;float s=1.5/scale;
  return max(max(1.-smoothstep(wide,wide+s,m.x),1.-smoothstep(wide,wide+s,m.y)),.34*max(1.-smoothstep(wide*.35,wide*.35+s,n.x),1.-smoothstep(wide*.35,wide*.35+s,n.y)));
}
vec3 matter(Goo g){
  vec2 wave=slope_(g.q*1.25+time*.025)*.2;
  vec3 N=normalize(vec3(-g.grade*1.1-wave,1.));
  float depth=.12+.5*g.thick;vec2 bend=-N.xy*depth*1.25;
  // Bubbles hang at three sizes, thickest where the glass has just arrived.
  float limb=0.,spark=0.,cup=0.;
  for(int k=0;k<3;k++){
    float s=k==0?1.25:k==1?3.1:8.;vec2 at=g.q*s+float(k)*13.;vec4 b=cells(at);float pick=hash(b.zw+float(k)*7.);
    if(pick>(k==0?.14:k==1?.13:.16)+g.fresh*.3)continue;
    float r=.10+.17*hash(b.zw+3.),e=b.x/r;if(e>1.)continue;
    // A bubble is a lens the wrong way round: the view flips inside it.
    vec2 o=(at-b.zw-.14-.72*hash2(b.zw))/r;
    bend-=o*e*e*.62*r/s*3.;limb=max(limb,smoothstep(.6,1.,e)*smoothstep(1.,.96,e));
    spark=max(spark,smoothstep(.2,.1,length(o-vec2(-.42,-.46))));cup=max(cup,smoothstep(.55,.92,e)*smoothstep(1.,.93,e)*smoothstep(.2,.9,dot(o,vec2(.55,.62))/max(e,.1)));
  }
  vec3 behind;
  for(int i=0;i<3;i++){
    vec2 at=g.p+bend*(.86+.14*float(i));
    float line=lattice(at,.011);
    behind[i]=mix(1.16,i==0?.62:.03,line*.92);
  }
  vec3 tint=syrup(g.q+bend*.5);
  // Colour builds with the distance light travels through it.
  float path=.34+.62*g.thick+1.5*smoothstep(.86,.35,N.z);
  vec3 c=behind*pow(max(tint,.015),vec3(path));
  float wrap=max((dot(N,LIGHT)+.6)/1.6,0.);
  c*=.58+.6*wrap;
  // Light focused by the body lands as a bright band on the far side.
  float focus=smoothstep(.18,.62,dot(N.xy,-normalize(LIGHT.xy)))*smoothstep(0.,.09,g.d);
  c+=(tint*1.1+.04)*focus*.72;
  c*=1.-.5*smoothstep(.07,.0,g.d);
  c*=1.-.62*limb;c+=(tint*.5+.6)*cup*.9+vec3(2.4)*spark;
  float nv=max(dot(N,g.eye),0.),fresnel=.05+.7*pow(max(1.-nv,0.),4.);
  c+=studio(reflect(-g.eye,N),0.)*fresnel*g.gloss;
  c+=g.fresh*.16*tint;
  return c*mix(.72,1.,g.sun);
}
vec3 shed(vec2 q,float fresh){return syrup(q)*.9;}
`

// 3. Lava. The skin cools black and cracks. Whatever has just moved is white hot.
const magma=`
float breach(vec2 q,float fresh){return .34*(value(q*3.1)-.55)+.14*(value(q*8.)-.5);}
vec3 heat(float t){return vec3(1.7,.62,.16)*vec3(pow(t,1.5),pow(t,4.6),pow(t,11.));}
vec3 matter(Goo g){
  vec2 w=g.q+slope_(g.q*1.3)*.09;
  vec4 a=cells(w*1.9),b=cells(w*5.2+3.);
  float pulse=.5+.5*sin(time*.35+value(g.q*.7)*9.),warm=clamp(g.fresh*1.05+.05+.2*pulse*value(g.q*.9+time*.03),0.,1.);
  float big=a.y-a.x,small=b.y-b.x;
  float seam=1.-smoothstep(.0,.045+.4*warm*warm,big),hair=(1.-smoothstep(0.,.02+.3*warm*warm,small))*smoothstep(.12,.5,warm);
  float crust=1.-clamp(max(seam,hair),0.,1.);
  crust*=1.-smoothstep(.86,1.2,g.fresh+.4*value(g.q*6.));
  // Plates tilt a little and carry a rope-like grain.
  vec2 rough=slope_(g.q*13.)*.11+slope_(g.q*34.)*.05+(hash2(a.zw)-.5)*.5;
  rough+=normalize(vec2(1.,.6))*sin(dot(g.q,vec2(23.,14.))+9.*value(g.q*2.2))*.16;
  vec3 N=normalize(vec3(-g.grade*.9-rough,1.));
  float lit=max(dot(N,LIGHT),0.)*g.sun;
  vec3 rock=vec3(.021,.018,.018)*(.35+2.6*lit)*(.6+.8*value(g.q*9.));
  rock+=vec3(.5,.46,.44)*pow(max(dot(reflect(-LIGHT,N),g.eye),0.),26.)*.55*g.sun;
  // Glow leaks onto the plates from the cracks beside them.
  rock+=heat(.62)*exp(-big*8.)*.09*(1.+3.*warm)+heat(.6)*g.fresh*.12;
  float t=clamp(.56+.4*warm+.16*(1.-smoothstep(0.,.07,big))+.34*(value(g.q*3.4-time*.12)-.5),.3,1.1);
  vec3 melt=heat(t);
  melt+=studio(reflect(-g.eye,normalize(vec3(-g.grade,1.))),.12)*.02;
  return mix(melt,rock,crust);
}
vec3 shed(vec2 q,float fresh){return vec3(1.,.27,.05)*(.3+.8*fresh);}
`

// 4. The marbles are drawn one by one. This is only the tray they lie in.
const marbles=`
float breach(vec2 q,float fresh){return 0.;}
vec3 matter(Goo g){return vec3(.02,.02,.024)*(.4+g.sun);}
vec3 shed(vec2 q,float fresh){return vec3(0);}
`

// 5. Ferrofluid. Black oil that stands up in spikes near the pointer, and
// wherever it has just been moved.
const ferro=`
uniform vec3 magnet;
vec4 spike(vec2 p){
  // Hexagonal packing: offset to the nearest cone, then its cell.
  const vec2 s=vec2(1.,1.7320508);
  vec4 h=floor(vec4(p,p-vec2(.5,1.))/s.xyxy)+.5;
  vec4 o=vec4(p-h.xy*s,p-(h.zw+.5)*s);
  return dot(o.xy,o.xy)<dot(o.zw,o.zw)?vec4(o.xy,h.xy):vec4(o.zw,h.zw+.5);
}
float roused(vec2 p,vec2 q,float fresh){
  float near=length(p-magnet.xy),wave=smoothstep(.6,.84,value(q*.62+time*.06));
  return clamp(magnet.z*exp(-near*near*1.15)*1.2+smoothstep(.35,.9,fresh)+wave*.5,0.,1.);
}
const float PITCH=4.6,TALL=.36;
float cone(vec2 q,float up){vec4 s=spike(q*PITCH);float r=length(s.xy)/.57;return r<1.?up*(.72+.45*hash(s.zw))*(.5*pow(1.-r,1.35)+.5*pow(1.-r,2.6))*TALL:0.;}
float breach(vec2 q,float fresh){vec4 s=spike(q*PITCH);return fresh*(.55-1.3*length(s.xy));}
vec3 neon(vec3 r){
  vec2 q=r.xy/(1.+max(r.z,-.2));
  float s=.02+.6*max(length(dFdx(q)),length(dFdy(q)));s=min(s,.3);
  vec3 c=vec3(.004,.004,.008)+vec3(.02,.03,.06)*smoothstep(.3,1.,-q.y);
  c+=vec3(9.,.5,5.)*box(q,vec2(-.46,.1),vec2(.045,.42),.25,s);
  c+=vec3(.3,6.2,8.4)*box(q,vec2(.47,-.06),vec2(.045,.42),.22,s);
  c+=vec3(5.2,8.,.4)*box(q,vec2(.05,.55),vec2(.3,.03),-.08,s);
  c+=vec3(12.)*box(q,vec2(-.2,-.36),vec2(.12,.055),.6,s);
  return c;
}
vec3 matter(Goo g){
  float up=roused(g.p,g.q,g.fresh)*smoothstep(.02,.2,g.d),high=0.;
  // Spikes stand on the field, not on the oil, so their lattice stays put.
  // Look at the relief from a little below, leaning away from the magnet, and
  // walk down the line of sight until it meets a spike.
  vec2 lean=vec2(0.,.62)-clamp((g.p-magnet.xy)*.5,-.6,.6)*magnet.z,q=g.p;
  if(up>.02){
    float top=TALL*1.17*up;
    for(int i=0;i<26;i++){
      float z=top*(1.-float(i)/26.);vec2 at=g.p+lean*z;float h=cone(at,up);
      if(h>=z){
        // Halve the last stride a few times, or the flanks show steps.
        float lo=z,hi=z+top/26.;
        for(int k=0;k<5;k++){float m=(lo+hi)*.5;if(cone(g.p+lean*m,up)>=m)lo=m;else hi=m;}
        q=g.p+lean*lo;high=lo;break;
      }
      if(i==25)q=g.p;
    }
  }
  float e=.0045,h0=cone(q,up);
  vec2 slant=up>.02?vec2(cone(q+vec2(e,0),up)-h0,cone(q+vec2(0,e),up)-h0)/e:vec2(0);
  vec2 lazy=slope_(g.q*1.1+time*.03)*.34*(1.-up);
  vec3 N=normalize(vec3(-g.grade*(1.1-.6*up)-slant*.72-lazy,1.));
  float nv=max(dot(N,g.eye),0.),fresnel=.06+.94*pow(max(1.-nv,0.),2.4),tip=high/TALL;
  vec3 c=vec3(.0035,.0035,.006);
  c+=neon(reflect(-g.eye,N))*(fresnel+.05);
  // Between spikes the valleys are pitch dark. On still oil a film shows colour.
  c*=mix(1.,smoothstep(-.05,.45,tip),up*.9);
  // Violet, blue, cyan and pink only, so it never turns muddy.
  float hue=value(g.q*.9+slope_(g.q*.5)*.5)*2.6+nv*1.6+time*.01;
  vec3 film_=mix(mix(vec3(.12,.1,1.),vec3(.02,.85,1.),.5+.5*sin(hue*6.28)),vec3(1.,.05,.62),smoothstep(.1,.9,.5+.5*sin(hue*4.1+1.)));
  c+=film_*film_*(1.-up*.8)*(.02+.5*pow(max(1.-nv,0.),1.7))*.8;
  c+=mix(vec3(.2,.9,1.),vec3(1.,.3,.8),hash(floor(q*PITCH)))*smoothstep(.62,1.,tip)*1.6;
  return c*mix(.5,1.,g.nook);
}
vec3 shed(vec2 q,float fresh){return mix(vec3(.9,.06,.5),vec3(.04,.65,.85),smoothstep(.35,.65,value(q*.5+2.)))*(.3+.4*fresh);}
`

// 6. Pond water, for the organisms to float in. They are drawn one by one, in
// creatures.js.

// 8. Airbrush. Soft colour laid over soft shade, with the grain left in.
const haze=`
#define CHROME
float breach(vec2 q,float fresh){return .06*(value(q*3.)-.5);}
const vec3 INK[8]=vec3[](vec3(.10,.42,.98),vec3(.96,.24,.56),vec3(1.,.66,.06),vec3(1.,.33,.20),vec3(.30,.14,.80),vec3(.03,.42,.50),vec3(.98,.62,.68),vec3(.030,.014,.045));
// Pools of ink that bleed into one another, each drifting on its own.
vec3 wash(vec2 w,float d,float grain){
  vec3 sum=vec3(0);float all=0.;vec2 v=w+vec2(value(w*.5+time*.015),value(w*.5+31.-time*.013))*.7;
  for(int i=0;i<8;i++){float f=float(i),k=(i==7?.8:1.)*exp(17.*(value(v*.62+vec2(f*17.3+time*.011*(f-3.),f*9.1))+grain*.05));sum+=INK[i]*k;all+=k;}
  return sum/all;
}
vec3 matter(Goo g){
  float grain=hash(floor(g.p*scale/1.5)+3.)-.5,fine=hash(floor(g.p*scale/1.5)+91.)-.5;
  // Colour follows the liquid only loosely, so it stays broad and slow.
  vec2 w=mix(g.p,g.q,.30);vec3 c=wash(w,g.d,grain);c=max(mix(vec3(dot(c,vec3(.3,.55,.15))),c,1.22),0.)*1.06;
  vec3 N=normalize(vec3(-g.grade*.82-slope_(w*.8+time*.03)*.22,1.));
  float lit=dot(N,LIGHT),nv=max(dot(N,g.eye),0.);
  // Shade gathers down the side away from the light, and breaks into grain.
  float shade=smoothstep(.80,.12,lit)*.92*smoothstep(.0,.09,g.d);
  shade=clamp(shade+(grain+fine)*.26*smoothstep(0.,.25,shade)*smoothstep(1.25,.7,shade),0.,1.);
  c=mix(c,mix(vec3(.022,.016,.034),c*c*.10,.4),shade);
  // Light through the middle, as if from behind.
  c+=mix(c,vec3(1.,.90,.84),.55)*smoothstep(.70,1.,lit)*.30*(1.-shade);
  // Around the edge the colour heats up, then breaks into white.
  float hot=smoothstep(.17,.035,g.d+grain*.045),white=smoothstep(.060,.006,g.d+grain*.030);
  c=mix(c,mix(wash(w+9.,g.d,grain),vec3(1.,.20,.12),.5),hot*.66);c=mix(c,vec3(1.02,.95,.94),white*(.50+.40*g.sun));
  c+=vec3(1.,.96,.95)*pow(max(dot(reflect(-g.eye,N),LIGHT),0.),15.)*.30;
  c*=1.+grain*.34;c+=fine*.022;
  return max(c,0.)*mix(.86,1.,g.sun);
}
vec3 shed(vec2 q,float fresh){return wash(q,.2,0.)*.62;}
`

// How far the free edge is evened out. Clear and metal goo hold a clean line.
const EVEN=[0,.05,.16,0,0,0,0,0,.09]
export const LOOKS=[,chrome,glass,magma,marbles,ferro,water,flesh,haze].map((text,i)=>`const float SMOOTH=${EVEN[i].toFixed(3)},QUIET=${i===7||i===8?'1.5':'1.'};`+shared+(text||''))
