// How the organisms in the pond are drawn. Each one is a disc with its own pattern,
// worked out in its own frame, so nothing around it can bend it.
import {head,noise,VEIL} from './shaders.js'

const DYES=[ // body, second, light, dark
  ['e0501a','f7a02e','ffe6b4','35100a'],['94612e','e0b36a','ec5a24','1a0d07'],['86b2c8','e6f0ee','2a5fa6','081a34'],['8a7ec6','ea86c8','cdeaf6','1c1240'],
  ['1a7880','e0b448','a4ead6','03171e'],['6c2658','ee4468','ffb090','14051a'],['cf9c26','58803a','fff0a8','161a05'],['1f52c0','e8402a','7ad2f4','030824'],
  ['d83c80','ff96b4','ffd490','280520'],['ee7e1c','2452b4','ffd482','240e04'],['ffb800','ffd84a','fff4c0','060403'],['a9c4ee','e88a2a','f2f6ff','060509'],
  ['3f9a52','a8dca0','e6f2d8','0d2a16'],['ee8f84','f8b8a8','fff0ea','6e1f2c'],['f02a18','ff5aa8','ffc21e','1c0410']]
const rgb=h=>`vec3(${[0,2,4].map(i=>((parseInt(h.slice(i,i+2),16)/255)**2.2).toFixed(4))})`
const dyes=`const vec3 DYES[${DYES.length*4}]=vec3[](${DYES.flat().map(rgb)});
vec3 dye(int p,int k){return DYES[p*4+k];}
`
const finish=`
uniform vec3 paper_;uniform sampler2D wallMap,type_,cut_;uniform vec2 origin,size,screen;uniform vec4 leaf,mark;uniform float scale,time;uniform int flat_;
`+VEIL+`
vec3 film(vec3 x){
  vec3 y=mix(x,1.-exp(-(x-.6)*2.5)*.4,step(.6,x));float peak=max(x.r,max(x.g,x.b));
  return clamp(mix(y,vec3(1.),smoothstep(2.5,9.,peak)*.6),0.,1.);
}
// Laid over the page like everything else: held back near type, and cut by it.
// Colour comes in already weighted by how much of it there is.
vec4 settle(vec4 c,vec2 p){
  if(c.a<.003&&max(c.r,max(c.g,c.b))<.003)return vec4(0);
  vec2 near_=hush(p);float over_=dot(c.rgb,vec3(.2126,.7152,.0722))*(near_.x*6.2+near_.y*4.2);c.rgb/=sqrt(1.+over_*over_);
  float d=texture(wallMap,(p-origin)/size).x;c.rgb*=mix(.70,1.,smoothstep(-.01,.08,d));
  vec2 at=(p-mark.xy)/(mark.zw-mark.xy);float cut=at==clamp(at,0.,1.)?texture(cut_,at).a:0.;c.rgb*=1.-cut;
  float in_=clamp(d*scale+.5,0.,1.),a=clamp(c.a,0.,1.);
  vec3 x=film(c.rgb/max(a,.02));x=mix(12.92*x,1.055*pow(max(x,1e-5),vec3(1./2.4))-.055,step(.0031308,x));
  return vec4(x*a,a)*in_;
}
`
// What everything wet has in common: one lamp, high and to the left, with a window
// in it, and a floor of tinted liquid over the page.
const wet=`
const vec3 LAMP=normalize(vec3(-.52,-.62,.72));
float pane(vec2 q,vec2 half_,float soft){q=abs(mat2(.81,.58,-.58,.81)*q)-half_;return 1.-smoothstep(-soft,soft,length(max(q,0.))+min(max(q.x,q.y),0.)-.012);}
// The shine on something wet: a sharp window, its small echo, and a broad bloom.
vec3 wetness(vec3 N,float gloss,float soft){
  vec2 q=N.xy+vec2(.36,.43);float s=max(dot(N,normalize(LAMP+vec3(0,0,1))),0.);
  float bar=1.-.75*pane(q,vec2(.006,.3),soft)*step(soft,.05);
  vec3 c=vec3(1.,.985,.96)*(pane(q,vec2(.105,.060),soft)*bar*2.6+pow(s,34.)*.16+pow(s,240.)*2.0);
  c+=vec3(.75,.9,1.)*pane(N.xy-vec2(.56,.44),vec2(.14,.018),soft*1.6)*.55;
  return c*gloss;
}
`
export const dish=`
// The page as it lies under the dish: warm paper with its two grids.
vec3 under(vec2 p,float px){
  vec2 g=abs(fract(p+.5)-.5),m=abs(fract(p*8.+.5)-.5)/8.;float w=max(.0105,px*.8);
  float major=max(1.-smoothstep(w*.4,w+px,g.x),1.-smoothstep(w*.4,w+px,g.y)),minor=max(1.-smoothstep(.002,.004+px,m.x),1.-smoothstep(.002,.004+px,m.y));
  vec3 c=paper_;c=mix(c,paper_*paper_*.45,minor*.34);return mix(c,vec3(.74,.17,.10),major*.85);
}
// How the liquid tints it: rose, amber and teal running into one another, some of
// it nearly clear and some nearly black.
vec3 liquid(vec2 p){
  float a=value(p*.62+3.+time*.010),b=value(p*.80+40.-time*.008),k=value(p*.95+77.);
  vec3 c=mix(vec3(.13,.36,.36),vec3(.62,.13,.20),smoothstep(.36,.62,a));c=mix(c,vec3(.72,.40,.07),smoothstep(.50,.76,b));
  c=mix(c,vec3(.72,.56,.42),smoothstep(.56,.82,k)*.65);return c*mix(.20,1.,smoothstep(.22,.56,value(p*.74+120.)));
}
vec2 swell(vec2 p){float e=.09,o=value(p);return vec2(value(p+vec2(e,0))-o,value(p+vec2(0,e))-o)/e;}
`
export const creatureVertex=head+`
layout(location=0) in vec4 body;layout(location=1) in vec4 pose;layout(location=2) in vec4 more;layout(location=3) in vec4 ringA;layout(location=4) in vec4 ringB;layout(location=5) in vec4 ringC;layout(location=6) in vec4 ringD;
uniform vec2 shift,screen,origin,size;uniform float scale;uniform int flat_;
out vec2 at;out vec2 world;flat out float R;flat out vec4 who;flat out vec4 how;flat out mat4 ring;
void main(){
  R=body.z;who=vec4(body.w,pose.z,pose.y,pose.w);how=vec4(pose.x,more.xyz);ring=mat4(ringA,ringB,ringC,ringD);
  vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;at=c*1.34*max(more.z,1.);world=body.xy+at*R;
  vec2 p=(world-shift)*scale;
  gl_Position=flat_==1?vec4((world-origin)/size*2.-1.,0,1):vec4(p.x/screen.x*2.-1.,1.-p.y/screen.y*2.,0,1);
}`
export const creature=head+noise+dyes+`
in vec2 at;in vec2 world;flat in float R;flat in vec4 who;flat in vec4 how;flat in mat4 ring;out vec4 color;
`+finish+wet+dish+`
const float TAU=6.2831853;
float px,seed;
float ink(float d,float w){return 1.-smoothstep(max(w-px*.5,0.),w+px,abs(d));}
float in_(float d){return 1.-smoothstep(-px,px,d);}
void over(inout vec4 c,vec3 paint,float a){a=clamp(a,0.,1.);c=c*(1.-a)+vec4(paint*a,a);}
void glow(inout vec4 c,vec3 light){c.rgb+=light;}
float pick(float k){return hash(vec2(seed*97.+k*3.7,k*11.3+seed*31.));}
mat2 turned(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
// Lines too fine for the screen fade to their average instead of shimmering.
float fine(float pitch){return smoothstep(1.6,3.6,pitch/px);}
vec4 cells(vec2 p){
  vec2 i=floor(p),f=p-i,id=vec2(0);float a=9.,b=9.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),o=g+.14+.72*hash2(i+g+seed*50.)-f;float d=dot(o,o);if(d<a){b=a;a=d;id=i+g;}else if(d<b)b=d;}
  return vec4(sqrt(a),sqrt(b),id);
}
// Waves of one length crossing from every side. Cut at the middle they make a
// labyrinth, and cut higher up they leave a scatter of drops. yz is the slope.
vec3 maze(vec2 u,float k){
  vec3 s=vec3(0);for(int i=0;i<7;i++){float a=float(i)*.4488+pick(float(i))*.42;vec2 d=vec2(cos(a),sin(a));float w=dot(u,d)*k+pick(float(i)+20.)*TAU;s+=vec3(cos(w),-sin(w)*d);}
  return s/2.6;
}
// A window seen in something wet.
float glint(vec2 n,float tight){vec2 q=n+vec2(.52,.60);return exp(-dot(q,q)*tight);}
// Branching vessels, thick where few and thin where many.
float vein(vec2 p,float w){
  p+=.42*vec2(value(p*1.3+5.),value(p*1.3+19.))+.17*vec2(value(p*3.7+2.),value(p*3.7+41.));p=mat2(.8,.6,-.6,.8)*p;float a=abs(value(p)-.5)*2.,b=abs(value(p*2.1+30.)-.5)*2.,g=max(1.6*px,.004);
  return max(1.-smoothstep(w*.55,w*1.5+g,a),(1.-smoothstep(w*.4,w*1.1+g*2.,b))*.75*smoothstep(.55,.1,a));
}
vec4 draw(vec2 u,int kind,int p,float stir){
  float r=length(u),th=atan(u.y,u.x),t=time+seed*60.;vec4 c=vec4(0);
  vec3 A=dye(p,0),B=dye(p,1),C=dye(p,2),D=dye(p,3);
  float h=pick(1.),h2=pick(2.),h3=pick(3.),lump=.018*sin(th*3.+seed*40.+t*.4)+.012*sin(th*5.-t*.5),e=r+lump-.965;

  if(kind==0){ // Turned like a pot: fine grooves round a hollow or a lit heart.
    float n=12.+20.*h,wob=r+.012*sin(th*4.+seed*20.)+.016*(value(u*3.+seed*20.)-.5),g=.5+.5*cos(wob*n*TAU);
    vec3 k=mix(mix(D,A,.75),mix(A,B,.7*h2),smoothstep(.15,.95,r));k*=1.-.42*g*fine(1./n);
    k=mix(k,B*1.1,smoothstep(.62,.9,.5+.5*sin(wob*(9.+8.*h3)+seed*9.))*.45);
    float w=h3<.55?.22+.26*h2:.12+.1*h2;
    if(h3<.55){k=mix(k,D*.5+dye(7,0)*.10*smoothstep(w,0.,r),in_(r-w));k=mix(k,C*.8,ink(r-w-.03,.012));}
    else{k=mix(k,C*1.15,in_(r-w));k=mix(k,D,in_(r-w*.36));k+=B*exp(-r*r*16.)*.5;}
    k=mix(k,D,ink(r-.875,.012)*.8);k=mix(k,mix(B,C,.6)*1.05,ink(e+.035,.022));
    float speck=h>.6?in_(length(vec2(fract(th*13./TAU)-.5,(r-.80)*2.2+.12*sin(floor(th*13./TAU)*9.)))-.07):0.;k=mix(k,D,speck*.85);
    over(c,k,in_(e));glow(c,A*.10*exp(-max(e,0.)*14.)*step(0.,e));
  }else if(kind==1){ // Gills, doubling as they spread.
    float n=floor(34.+30.*h),wav=.35*sin(r*9.+seed*30.),s1=.5+.5*cos(th*n+wav),s2=.5+.5*cos(th*n*2.+wav*2.),g=mix(s1,s2,smoothstep(.45,.62,r));
    float ok=mix(fine(TAU*max(r,.05)/n),fine(TAU*r/n*.5),smoothstep(.45,.62,r));g=mix(.5,g,ok);
    vec3 k=mix(D,A,smoothstep(.02,.7,r));k=mix(k,mix(B,C,.35*h2),pow(g,1.6)*smoothstep(.12,.5,r)*.95);k*=1.-.35*smoothstep(.62,.84,r)*(1.-g);
    k=mix(k,mix(C,D,.25),smoothstep(.83,.87,r));k=mix(k,mix(C,B,.4)*1.1,ink(r-.925,.018));k=mix(k,D*.7,ink(r-.845,.012));
    k=mix(k,mix(A,C,.3),in_(r-.16));k=mix(k,D,in_(r-.07-.03*h3));k=mix(k,B*.9,ink(r-.16,.012));
    over(c,k,in_(e));
  }else if(kind==2){ // Starburst, every arm tipped with a bead.
    float n=floor(15.+15.*h),sway=.09*sin(t*1.1+r*3.)*(1.+stir),k_=(th+sway*r)*n/TAU,f=fract(k_)-.5,id=mod(floor(k_),n),far=.90+.05*sin(id*7.+seed*9.)-.05*sin(t*1.6+id*2.4);
    float x=f*TAU*r/n,w=mix(.62*TAU*.30/n,.016,smoothstep(.22,.8,r)),bead=min(.058,TAU*.9/n*.40);
    over(c,D,.5*in_(r-.8));glow(c,A*.05*smoothstep(1.,.2,r));
    float arm=in_(abs(x)-w)*step(r,far)*smoothstep(.12,.2,r);
    over(c,mix(mix(A,C,.35),B,smoothstep(.3,.9,r))*(.55+.75*smoothstep(w,0.,abs(x+w*.35))),arm);
    vec2 o=vec2(x,r-far);float q=length(o);over(c,mix(B*1.25,C*1.3,smoothstep(bead,.0,length(o+bead*.35))),in_(q-bead));glow(c,B*.5*exp(-q*q/bead/bead*1.1)*.55);
    vec3 k=mix(C*.95,A*.75,smoothstep(.05,.36,r));k*=.82+.3*value(u*14.+seed*9.);
    over(c,k,in_(r-.31)*.94);over(c,mix(A,D,.5),ink(r-.13,.014)*.9);over(c,C*1.2,ink(r-.085,.012)*.8);
  }else if(kind==3){ // A dark well fenced with needles, one red star inside.
    over(c,D*.6,.94*in_(r-.66));vec2 o=u-.13*vec2(cos(seed*40.),sin(seed*40.));
    glow(c,mix(A,B,.35)*(.75*exp(-dot(o,o)*8.)+.35*smoothstep(.12,0.,abs(r-.57)))*in_(r-.66));
    float m=floor(5.+4.*h),q=length(o),a=atan(o.y,o.x)+t*.06,ray=abs(fract(a*m/TAU+.13*sin(q*18.+seed*30.))-.5)*TAU*q/m;
    glow(c,mix(B,C,.4)*2.*in_(ray-.006)*smoothstep(.42,.02,q));over(c,C*1.3,in_(q-.022));
    over(c,mix(A,B,.3),ink(r-.665,.016));
    float n=floor(34.+22.*h2),k_=th*n/TAU+.05*sin(t*1.4+th*3.),f=(fract(k_)-.5)*TAU*r/n,id=mod(floor(k_),n),far=.84+.15*hash(vec2(id,seed*70.));
    over(c,mix(B,C,smoothstep(.75,far,r)*.7)*1.15,in_(abs(f)-mix(.017,.005,smoothstep(.66,far,r)))*step(.66,r)*step(r,far));
    over(c,C*1.3,in_(length(vec2(f,r-far))-.019));
  }else if(kind==4){ // Foam held in a hoop.
    float k_=3.6+3.2*h;vec2 v=u*k_*(.72+.42*r*r);vec4 q=cells(v+seed*9.);float edge=q.y-q.x,far=hash(q.zw);
    vec3 hole=mix(D*.7,mix(A,dye(4,0),.35),smoothstep(.05,.6,edge)*(.35+.65*far));hole=mix(hole,mix(C,A,.4),step(.80,far)*smoothstep(.36,.1,q.x)*.8);
    hole+=A*.4*smoothstep(.16,.06,abs(edge-.17));
    vec3 k=mix(hole,mix(B,C,.35)*1.05,1.-smoothstep(.055,.055+px*k_*1.4,edge));
    k+=mix(B,C,.4)*.55*exp(-r*r*9.);k*=mix(1.,.6,smoothstep(.55,.9,r));k=mix(k,mix(B,C,.4)*1.1,ink(e+.03,.022));
    over(c,k,in_(e)*.97);
  }else if(kind==5){ // A clear ball stippled all over, dots closing up at the limb.
    float z=asin(min(r,.999))/(TAU*.25),K=8.+4.*floor(h*2.)+floor(clamp(R*22.,0.,8.)),ring=floor(z*K)+.5,rr=sin(ring/K*TAU*.25),n=max(1.,floor(ring*5.8)),a=(fract((th+t*.04)*n/TAU+ring*.37)-.5)*TAU*rr/n;
    float q=length(vec2(a,(r-rr)*mix(1.,.6,r))),big=(.030+.024*sin(ring*2.+seed*20.))*(8./K)*mix(1.,.62,r);
    vec3 k=mix(A*.35,A*.9,smoothstep(.4,1.,r));over(c,mix(k,D,.35),in_(e)*(.50+.4*smoothstep(.5,1.,r)));
    vec2 o=u+vec2(.16,-.12);glow(c,mix(B,dye(0,0),h2)*exp(-dot(o,o)*7.)*.62*in_(e));
    over(c,mix(C,vec3(1.),.25)*(.75+.5*sin(t*.9+ring*2.2+th*2.)*.5),in_(q-big)*in_(e)*fine(TAU*rr/n)*.92);
    over(c,mix(C,B,.4),ink(e+.015,.014)*.9);
  }else if(kind==6){ // An ember with a frayed edge.
    float ragged=.11*value(vec2(th*5.,seed*9.)+vec2(cos(th),sin(th))*3.)+.15*(value(u*15.+seed*30.)-.5)+.09*(value(u*31.)-.5),q=r+ragged-.90;
    vec2 o=u-.24*vec2(cos(seed*50.),sin(seed*50.));vec3 k=mix(mix(A,vec3(.95,.05,.02),.45*h),B,smoothstep(.1,.85,length(o)));k*=1.12-.35*smoothstep(.3,1.,dot(u,vec2(.6,.7))+.4);
    k=mix(k,D,smoothstep(.13,.0,-q)*.5);over(c,k*1.12,in_(q));glow(c,A*.30*exp(-max(r-.72,0.)*8.)*(.8+.2*sin(t*1.3)));
  }else if(kind==7){ // Folded like a brain, inside a dotted skin.
    float a=value(u*1.7+seed*20.)*TAU*1.4;vec3 m=maze(u*turned(a*.12)+.10*vec2(value(u*4.),value(u*4.+9.)),21.+8.*h);
    vec3 k=mix(D,mix(A,B,.75),smoothstep(-.18,.34,m.x));k=mix(k,mix(B,C,.5)*1.15,smoothstep(.55,1.25,m.x));k*=1.-.5*smoothstep(.45,.72,r);
    vec3 skin_=mix(A,D,.35)*(.8+.5*value(u*11.));k=mix(k,skin_,in_(.70+.03*sin(th*6.+seed*9.)-r));k=mix(k,mix(B,C,.3),ink(r-.70-.03*sin(th*6.+seed*9.),.012));
    float n=36.,q=length(vec2((fract(th*n/TAU)-.5)*TAU*.86/n,r-.86));k=mix(k,C*1.1,in_(q-.021));k=mix(k,mix(B,C,.3),ink(e+.02,.016));over(c,k,in_(e));
  }else if(kind==8){ // An egg, its contours drawn like a map.
    vec2 v=u*vec2(1.,1.18);float q=length(v+vec2(.13,.17)*(1.-r))+.03*(value(u*3.+seed*20.)-.5),g=.5+.5*cos(q*(58.+30.*h));
    float body=length(v)-.80;vec3 k=mix(C*1.05,A,smoothstep(-.9,.45,u.x+u.y*.5));k=mix(k,mix(A,D,.45),smoothstep(.45,.85,q));k*=1.-.26*g*fine(TAU/75.);
    over(c,mix(B,D,.4),in_(length(v)-.96)*.42);over(c,mix(B,C,.5),in_(length(v)-.96)*smoothstep(.5,.9,.5+.5*cos(length(v)*70.))*.6*step(0.,body));
    over(c,k,in_(body));over(c,mix(C,vec3(1.),.3),ink(body+.012,.010)*.9);over(c,mix(B,C,.4),ink(length(v)-.96,.010)*.8);glow(c,C*glint(v*1.2,34.)*.7);
  }else if(kind==9){ // Swollen with eggs.
    float edge=r+.05*sin(th*3.+seed*30.)+.03*sin(th*7.+t*.3)-.90;float g=.5+.5*cos(edge*62.);
    vec3 k=mix(A,C,smoothstep(.75,.1,r)*.55);k*=1.-.24*g*smoothstep(.35,.0,-edge);
    vec4 q=cells(u*3.1+seed*20.);float w=.20+.15*hash(q.zw),d=q.x-w,ok=smoothstep(.74,.64,r);
    k=mix(k,mix(D,A,.4),(1.-smoothstep(0.,.16,d))*ok*.65);k=mix(k,mix(B*.35,B*1.25,smoothstep(w,.0,q.x)),(1.-smoothstep(-px*2.,px*2.,d))*ok);k=mix(k,C*1.2,(1.-smoothstep(.03,.03+px*3.,q.x))*ok);
    k=mix(k,C*1.05,ink(edge+.03,.018));over(c,k,in_(edge));
  }else if(kind==10){ // A lens in a coloured ring, or a hole in one.
    bool hole=h<.45;vec3 k=hole?D*.35:mix(mix(A,C,.35),A*.8,smoothstep(.0,.7,r))*(.8+.35*value(u*5.+seed*30.));
    if(!hole)k=mix(k,mix(C,A,.3),(1.-smoothstep(0.,.5,length(u-vec2(.2,-.15))))*.6);
    k=mix(k,B*1.1,ink(r-.83,.075));k=mix(k,mix(B,C,.6)*1.1,ink(r-.735,.014));k=mix(k,D,ink(r-.93,.012)*.7);if(h2>.5)k=mix(k,C,ink(r-.40,.02)*.8);
    over(c,k,in_(e+.02));glow(c,vec3(1.)*glint(u*1.15,60.)*(hole?.9:.35));
  }else if(kind==11){ // A bell, breathing.
    float beat=1.+.07*sin(t*2.1)*(1.-r*.4);float n=16.,q=r*beat+.028*cos(th*n)-.92,f=abs(fract(th*n/TAU)-.5)*TAU*r/n;
    over(c,mix(A*.55,A*1.05,smoothstep(.35,.95,r)),in_(q)*(.42+.45*smoothstep(.45,.95,r)));
    over(c,mix(C,A,.35),in_(f-.008)*smoothstep(.30,.42,r)*in_(q)*.75);
    vec2 v=u*turned(.785*h);vec2 s=abs(v)-.245*vec2(1.);float loop=abs(length(s*vec2(1.,1.))-.155)-.036*(1.+.3*sin(atan(s.y,s.x)*9.));
    over(c,mix(B,C,.25)*1.1,in_(loop)*step(-.27,-abs(length(s))+.05)*.95);glow(c,B*.38*exp(-r*r*7.));
    float m=48.,b=length(vec2((fract(th*m/TAU)-.5)*TAU*.88/m,r*beat-.86));over(c,C*1.25,in_(b-.018)*.95);over(c,mix(C,B,.3)*1.1,ink(q+.012,.011)*.9);
  }else if(kind==12){ // A star with rows of studs down every arm.
    float m=floor(5.+5.*h),bend=.32*sin(r*3.4+t*.5+seed*20.)*r,a=th+bend,f=(fract(a*m/TAU)-.5)*TAU/m,arm=pow(.5+.5*cos(f*m),1.5),q=r-mix(.30,.97,arm)-.012*sin(a*m*6.);
    float s=abs(sin(f))*r;vec3 k=mix(B,A,smoothstep(.0,.13,s));k=mix(k,D,smoothstep(.085,.0,-q)*.5);k*=.78+.35*value(u*17.+seed*9.);
    float row=fract(r*11.)-.5,stud=length(vec2(sin(f)*r,row/11.));k=mix(k,C*1.25,in_(stud-.022*(1.2-r)*1.4));
    stud=length(vec2(s-.075*(1.15-r)*1.2,(fract(r*11.+.5)-.5)/11.));k=mix(k,C,in_(stud-.013)*.9);
    k=mix(k,C*1.1,in_(r-.085));k=mix(k,D,in_(r-.045));over(c,k,in_(q));over(c,mix(C,B,.4)*1.1,ink(q+.010,.010)*.9);glow(c,A*.12*exp(-max(q,0.)*13.)*step(0.,q));
  }else if(kind==13){ // Wound tight, chamber after chamber.
    float w=log(max(r,.012))*1.55,v=th/TAU+w,f=fract(v),arm=floor(v),chamber=fract((th+arm*TAU)*2.6+f*.55-t*.03),line=min(f,1.-f)*r*.62;
    vec3 k=mix(mix(A,C,.55),mix(B,D,.35),f);k=mix(k,D,smoothstep(.34,.0,chamber)*.55);k=mix(k,C*1.1,1.-smoothstep(.035,.09,abs(chamber-.5)*.4+.0));
    k*=.75+.4*smoothstep(.0,.5,f);k=mix(k,D*.6,in_(line-.012));k=mix(k,mix(C,B,.3)*1.1,ink(line-.026,.010));k=mix(k,C*1.2,in_(r-.05));
    k=mix(k,mix(B,C,.5),ink(e+.02,.018));over(c,k,in_(e));
  }else if(kind==14){ // Mould: velvet wedges round a dark eye.
    float n=floor(9.+7.*h),k_=th*n/TAU+.10*sin(r*9.+seed*20.)+.18*(value(u*4.+seed*30.)-.5),f=fract(k_),id=mod(floor(k_),n),side=min(f,1.-f)*TAU*r/n,start=.16+.16*hash(vec2(id,seed*40.));
    float grit=value(u*34.+seed*9.)*.6+value(u*68.)*.4,q=max(max(r-.93-.05*sin(id*9.),start-r),.034+.02*grit-side)+.05*(grit-.5);
    over(c,D*.8,in_(r-.97)*.9);
    vec3 k=mix(A*.45,A*1.15,smoothstep(-.0,-.10,q))*(.55+.95*grit);k=mix(k,mix(B,C,.5)*(.7+.6*grit),smoothstep(-.075,-.01,q)*.8);k*=.85+.4*smoothstep(.5,-.5,u.x+u.y);
    over(c,k,in_(q));glow(c,A*.05*in_(r-.97));
  }else if(kind==15){ // Beads and spores.
    vec3 k=mix(C*1.15,A,smoothstep(.0,.62,r));k=mix(k,mix(A,D,.55),smoothstep(.45,.8,r));k=mix(k,mix(B,C,.5)*1.15,ink(r-.86,.075));if(h>.72)k=mix(k,D,in_(r-.24));else if(h<.22)k=mix(k,D*.5,in_(r-.62));else if(h<.42)k=mix(A*1.1,C,smoothstep(.75,.0,length(u+.25)));
    over(c,k,in_(e));glow(c,A*.18*exp(-max(e,0.)*9.)*step(0.,e));
  }else if(kind==16){ // Frills in layers, each turning its own way.
    for(int i=0;i<4;i++){
      float s=1.-.235*float(i),m=floor(7.+6.*pick(float(i)+5.)),a=th+t*(i%2==0?.05:-.07)+float(i)*1.3,fr=.055*sin(a*m)+.026*sin(a*m*3.+t*1.2)+.012*sin(a*m*7.-t),q=r/s+fr-.90;
      vec3 k=mix(i%2==0?A:B,D,.55-.45*smoothstep(.45,.95,r/s));k*=.75+.45*(.5+.5*cos(a*m*4.+r*6.));over(c,D*.5,.55*smoothstep(.12,0.,q)*step(0.,q)*.6);
      over(c,k,in_(q)*.96);over(c,mix(C,B,.25)*1.15,ink(q+.03,.024/s)*.95);
    }
    over(c,C*1.2,in_(r-.09));over(c,D,in_(r-.05));
  }else if(kind==17){ // The head of a plume.
    vec2 v=u*vec2(1.12,1.5);float q=length(v);over(c,mix(D,A,.35),in_(q-.95));
    float n=46.,s=pow(.5+.5*cos(atan(v.y,v.x)*n),2.)*fine(TAU*.7/n);over(c,mix(B,C,.4)*1.15,s*smoothstep(.36,.6,q)*in_(q-.95));
    over(c,mix(dye(5,0),D,.3)*(.7+.7*value(u*9.)),in_(q-.46));over(c,mix(B,C,.4),ink(q-.46,.022));glow(c,B*.28*exp(-q*q*4.));
  }else if(kind==18){ // A lattice shell with long spines.
    float n=floor(7.+6.*h),f=(fract(th*n/TAU)-.5)*TAU*r/n,far=.985;over(c,mix(C,B,.4),in_(abs(f)-mix(.042,.006,smoothstep(.55,far,r)))*step(.5,r)*step(r,far));
    float barb=abs(fract(r*13.-abs(f)*9.)-.5)/13.;over(c,mix(C,A,.3),in_(barb-.005)*in_(abs(f)-.06*(1.-smoothstep(.66,far,r)))*step(.70,r)*step(r,far)*.85);
    float z=.62;vec2 v=u*(1.+.55*r*r)*7.5;const vec2 s=vec2(1.,1.7320508);vec4 g=floor(vec4(v,v-vec2(.5,1.))/s.xyxy)+.5,o=vec4(v-g.xy*s,v-(g.zw+.5)*s);
    vec2 m=dot(o.xy,o.xy)<dot(o.zw,o.zw)?o.xy:o.zw;float hole=length(m);vec3 k=mix(A,C,smoothstep(.55,.0,length(u+vec2(.2,.25))))*(.62+.5*smoothstep(.62,.1,r));
    k=mix(k,D*.7+A*.12,1.-smoothstep(.31,.31+px*8.,hole));k=mix(k,C*1.2,(1.-smoothstep(.04,.04+px*7.,abs(hole-.36)))*.55);
    over(c,k,in_(r-z));over(c,mix(C,B,.3)*1.15,ink(r-z,.018));
  }else if(kind==19){ // Drops and channels of black oil, pulled out toward the rim.
    vec2 v=u*mix(1.,1.35,r*r);float cut=mix(.62+.35*h2,-.06,smoothstep(.25,.72,r)),K=15.+11.*h;vec3 m=maze(v,K);float q=(m.x-cut);
    float ring=abs(fract(th*(24.+floor(h*18.))/TAU+.16*sin(th*5.+seed*9.))-.5)*2.;q=mix(q,(ring-.48)*1.5,smoothstep(.70,.82,r));
    float w=px*K*1.1;vec3 k=mix(A,C,.35*smoothstep(.8,.1,r)+.25*value(u*3.+seed*30.));k=mix(k,B,smoothstep(.50,.80,value(u*2.1+seed*40.))*.85);k=mix(k,B*.9,smoothstep(.80,.92,r)*.8);
    k*=1.-.45*smoothstep(-.42,.0,q);k=mix(k,D*.6,smoothstep(-w,w,q));
    // Oil stands proud, so every drop holds a small window.
    vec2 n_=-m.yz*(.62-.25*clamp(q,0.,1.));glow(c,vec3(0));over(c,k,in_(e));
    glow(c,vec3(1.,.98,.95)*smoothstep(.02,.22,q)*glint(n_,16.)*1.6*in_(r-.80)*fine(TAU/K*.5));glow(c,mix(C,A,.5)*.5*ink(q-.06,.05)*step(.0,dot(m.yz,vec2(.6,.7)))*in_(r-.8));
    over(c,D*.5,ink(r-.925,.030));over(c,mix(C,A,.4)*1.1,ink(e+.012,.012));glow(c,vec3(1.)*.35*ink(r-.925,.008)*smoothstep(.2,1.,dot(u,-vec2(.6,.7))));
  }else if(kind==20){ // Wet lobes heaped on one another.
    float z=-1.;vec2 n_=vec2(0);float w1=0.,id_=0.;
    for(int i=0;i<11;i++){float f=float(i),a=f*2.4+seed*20.,far=.66*sqrt((f+.4)/11.);vec2 o=u-far*vec2(cos(a),sin(a))-.012*vec2(sin(t+f),cos(t*.8+f*2.));float s=.27+.13*pick(f+30.),d=length(o)/s;
      float high=sqrt(max(0.,1.-d*d))*s+.10*(1.-far)-.05*pick(f+50.);if(d<1.&&high>z){w1=z;z=high;n_=o/s;id_=f;}else if(d<1.&&high>w1)w1=high;}
    if(z>-1.){float gap=z-w1,dent=length(n_-vec2(.1,.05));float l=.62+.42*dot(n_,-vec2(.55,.65));vec3 k=mix(A,B,.4+.5*l)*(.35+.75*l);k=mix(k,D,smoothstep(.10,.0,gap)*.75);k=mix(k,D,smoothstep(.75,1.,length(n_))*.35);
      k*=1.-.32*smoothstep(.34,.10,dent)*step(.45,pick(id_+70.));over(c,k,1.);glow(c,vec3(1.,.95,.92)*(glint(n_*1.05,30.)*1.25+.28*glint(n_*1.1+vec2(-.1,.12),90.)));}
  }else if(kind==22){ // A sac: veins feeding a heart that has slid to one side.
    vec2 o=u-.26*vec2(cos(seed*40.+t*.12),sin(seed*40.+t*.12));float q=length(o),a=atan(o.y,o.x);
    vec3 k=mix(A,B,smoothstep(.15,.95,r)*.8);k*=.80+.35*value(u*3.+seed*20.);
    float v=vein(u*2.1+seed*30.,.055);k=mix(k,mix(D,A,.25),v*smoothstep(.99,.7,r)*.85);
    float heart=q-.30-.05*sin(a*3.+seed*9.)-.03*sin(a*5.-t*.6);k=mix(k,D*.8,smoothstep(.12,.0,heart)*.7);k=mix(k,mix(C,B,.35)*1.1,in_(heart));k=mix(k,D,in_(length(o-vec2(.05,.03))-.12));
    over(c,k,in_(r-.985));over(c,mix(C,B,.4),ink(r-.965,.016)*.9);
  }else if(kind==23){ // An amoeba: grains streaming round clear pockets.
    vec2 w=u+.06*vec2(sin(u.y*5.+t*.7),cos(u.x*5.-t*.6));vec4 q=cells(w*2.3+seed*20.);float hole=q.x-.24-.14*hash(q.zw);
    float grit=value(w*24.+vec2(t*.4,0.))*.6+value(w*47.)*.4;vec3 k=mix(A*.7,B,smoothstep(.35,.75,grit)*.8)*(.7+.4*r);
    k=mix(k,C*1.05,smoothstep(.70,.80,grit)*.75);float ok=smoothstep(.86,.70,r);k=mix(k,mix(D,A,.5),(1.-smoothstep(-px*2.,px*3.,hole))*ok*.8);k=mix(k,mix(B,C,.6),ink(hole,.028)*ok*.9);
    k=mix(k,mix(D,A,.35),smoothstep(.84,.97,r)*.65);over(c,k,in_(r-.985));over(c,mix(C,A,.2)*1.05,ink(r-.955,.018)*.8);
  }else if(kind==24){ // Raw tissue: muscle in strands, with vessels over it.
    float turn=1.6*(value(u*1.1+seed*30.)-.5);vec2 w=u*turned(turn);float s=.5+.5*sin(w.y*(26.+10.*h)+4.*value(w*vec2(1.6,5.)+seed*9.));
    vec3 k=mix(mix(D,A,.55),mix(A,B,.55),s);k*=.75+.45*value(w*vec2(3.,16.)+4.);float v=vein(u*1.6+seed*50.,.085),v2=vein(u*3.8+seed*20.,.05);
    k=mix(k,mix(C,B,.25)*1.05,v2*.65);k=mix(k,D*.9,smoothstep(.0,.6,v)*.6);k=mix(k,mix(B,C,.35)*1.15,smoothstep(.45,.95,v));
    k=mix(k,D*.8,smoothstep(.80,.98,r)*.55);over(c,k,in_(r-.985));
  }else if(kind==25){ // Hardly there: a bubble with a stain in it.
    float k_=.5+.5*sin(r*9.-t*.4+seed*20.);vec3 k=mix(A,mix(B,C,.4),k_);over(c,k,in_(r-.99)*(.12+.75*smoothstep(.62,1.,r)));
    vec2 o=u-.35*vec2(cos(seed*70.),sin(seed*70.));over(c,B,in_(length(o)-.14-.1*h)*.75);over(c,D,in_(length(o)-.06)*.8);over(c,mix(C,B,.3)*1.1,ink(r-.965,.018));
  }else{ // A drop of oil in its own halo.
    over(c,mix(A,B,.4),in_(e)*(1.-smoothstep(.60,1.,r))*.0+in_(r-.92));over(c,D*.45,in_(r-.72));glow(c,vec3(1.)*(1.7*glint(u*1.35,34.)+.35*smoothstep(.18,.0,abs(r-.60))*smoothstep(.35,1.,dot(u,vec2(.7,.72))/max(r,.1))));over(c,mix(B,C,.6),ink(r-.90,.03));
  }
  c.rgb*=1.+.35*stir;
  return c;
}
// How far out the outline is in some direction, as a smooth closed curve.
float rim(float turn){
  float k=fract(turn/TAU)*16.,f=fract(k);int i=int(k)&15,a=(i+15)&15,b=(i+1)&15,d=(i+2)&15;
  float p0=ring[a>>2][a&3],p1=ring[i>>2][i&3],p2=ring[b>>2][b&3],p3=ring[d>>2][d&3];
  return p1+.5*f*(p2-p0+f*(2.*p0-5.*p1+4.*p2-p3+f*(3.*(p1-p2)+p3-p0)));
}
void main(){
  seed=who.z;int kind=int(who.y+.5),p=int(who.x+.5);float tall=how.y,clear_=how.z;
  if(flat_==1){float r=length(at);if(r>1.3)discard;vec3 k=mix(dye(p,0),dye(p,1),.35);if(kind==19||kind==3)k*=.7;color=vec4(k*.8,1.)*smoothstep(1.3,.6,r);return;}
  float l=length(at),edge=rim(atan(at.y,at.x)-how.x);vec2 u=at/edge,dir=at/max(l,1e-4);float r=length(u);px=1.25/(R*edge*scale);
  // Shade falls away from the lamp, further from something taller.
  vec2 off=at-vec2(.10,.13)*(.12+1.35*tall);float s=length(off)/rim(atan(off.y,off.x)-how.x);
  vec4 shade=vec4(0,0,0,(.26+.40*tall)*(1.-.55*clear_)*smoothstep(mix(1.10,1.26,tall),.80,s));
  if(r>1.3&&shade.a<.004)discard;
  // Height: a flat one is a thin pad with a low rounded edge, a tall one is a dome.
  float m=min(tall*r+(1.-tall)*mix(.42,.9,tall)*smoothstep(mix(.76,.62,tall),1.02,r),.985),high=smoothstep(.05,.65,tall);
  vec3 N=vec3(dir*m,sqrt(1.-m*m));
  // On a dome the pattern crowds toward the rim, as it would on a ball.
  vec2 v=at/mix(1.,edge,smoothstep(.0,1.,r))*mix(1.,asin(min(r,.999))*.6366/max(r,.02),.6*tall*step(r,1.));
  vec4 c=r<1.3?draw(v*turned(how.x),kind,p,who.w):vec4(0);
  float body=smoothstep(1.02,.94,r),solid=(kind==2||kind==3||kind==12||kind==18)?smoothstep(.2,.9,c.a):body,gloss=(kind==14||kind==6)?.30:kind==16?.7:1.;
  if(r<1.05){
    // What lies under a clear one is seen through a lens.
    vec3 paint=c.rgb/max(c.a,.03);paint=max(mix(vec3(dot(paint,vec3(.3,.6,.1))),paint,1.32),0.);paint*=mix(.62,1.05,smoothstep(.02,.5,dot(paint,vec3(.35,.5,.15))));float lum=dot(paint,vec3(.3,.6,.1));
    vec2 bump=vec2(dFdx(lum),-dFdy(lum))*0.;
    N=normalize(N+vec3((swell(at*mix(2.6,4.5,high)+seed*40.)*mix(.15,.045,high)+bump)*(1.-r*r),0.));
    float light=dot(N,LAMP),lit=.30+.95*smoothstep(-.45,1.,light);lit=mix(lit,1.08,.25*(1.-tall));
    vec3 k=paint*lit;
    // Light gets inside, and comes out on the far side.
    float far_=smoothstep(.15,.9,dot(N.xy,-normalize(LAMP.xy)));k+=paint*far_*(.18+1.0*clear_)*smoothstep(1.03,.82,r);
    k*=mix(1.,.40+.35*clear_,smoothstep(.80,1.01,r)*(.35+.65*tall));
    float a=c.a;
    if(clear_>.02){
      vec2 q=world+N.xy*R*(.95+.5*clear_)-dir*R*r*.55*clear_;vec3 seen=under(q,1.2/scale)*liquid(q);seen*=mix(vec3(1.),normalize(dye(p,0)+dye(p,1)*.5+.05)*1.7,.75)*(1.02-.40*r*r);
      seen+=dye(p,1)*far_*.55+vec3(.9,.95,1.)*.16*smoothstep(.80,.97,r);
      float through=clear_*(1.-.62*smoothstep(.72,1.,r));vec4 lens=vec4(seen,1.)*in_(r-.985);
      c=mix(vec4(k*a,a),vec4(k*a,a)*(1.-through)+lens*(1.-a*(1.-through)),step(r,1.));a=c.a;
    }else c=vec4(k*a,a);
    c.rgb+=wetness(N,gloss,mix(.09,.022,high)+px*1.2)*solid*mix(.16,1.,high);
    // A pad has no window in it, only a dull wet sheen where it happens to tip.
    c.rgb+=vec3(1.,.98,.95)*smoothstep(.925,.985,dot(N,normalize(LAMP+vec3(0,0,1))))*.13*(1.-high)*gloss*solid;
    // The meniscus: a thin bright line where the wet edge turns under.
    c.rgb+=vec3(1.,.97,.93)*mix(.20,.50,high)*gloss*solid*ink(r-.945,.012)*smoothstep(.1,1.,abs(dot(dir,normalize(LAMP.xy))));
  }
  c+=shade*(1.-min(c.a,1.));
  color=settle(c,world);
}`

// Slugs: up to eight circles run together under one skin.
export const slugVertex=head+`
layout(location=0) in vec4 a;layout(location=1) in vec4 b;layout(location=2) in vec4 c;layout(location=3) in vec4 d;layout(location=4) in vec4 e;layout(location=5) in vec4 f;layout(location=6) in vec4 g;layout(location=7) in vec4 h;
uniform vec2 shift,screen;uniform float scale;
out vec2 world;flat out vec3 S[8];flat out vec4 who;flat out vec4 how;
void main(){
  S[0]=a.xyz;S[1]=vec3(a.w,b.xy);S[2]=vec3(b.zw,c.x);S[3]=c.yzw;S[4]=d.xyz;S[5]=vec3(d.w,e.xy);S[6]=vec3(e.zw,f.x);S[7]=f.yzw;who=g;how=h;
  vec2 lo=vec2(1e3),hi=vec2(-1e3);for(int i=0;i<8;i++){lo=min(lo,S[i].xy-S[i].z*1.5);hi=max(hi,S[i].xy+S[i].z*1.7);}
  world=mix(lo,hi,vec2(gl_VertexID&1,gl_VertexID>>1));vec2 p=(world-shift)*scale;gl_Position=vec4(p.x/screen.x*2.-1.,1.-p.y/screen.y*2.,0,1);
}`
export const slug=head+noise+dyes+`
in vec2 world;flat in vec3 S[8];flat in vec4 who;flat in vec4 how;out vec4 color;
`+finish+wet+dish+`
float px;
float in_(float d){return 1.-smoothstep(-px,px,d);}
float ink(float d,float w){return 1.-smoothstep(max(w-px*.5,0.),w+px,abs(d));}
float vein(vec2 p,float w,float fine_){
  p+=.42*vec2(value(p*1.3+5.),value(p*1.3+19.))+.17*vec2(value(p*3.7+2.),value(p*3.7+41.));p=mat2(.8,.6,-.6,.8)*p;float a=abs(value(p)-.5)*2.,b=abs(value(p*2.1+30.)-.5)*2.,g=px*fine_*1.6;
  return max(1.-smoothstep(w*.55,w*1.5+g,a),(1.-smoothstep(w*.4,w*1.1+g*2.,b))*.75*smoothstep(.55,.1,a));
}
// Distance to the skin, how far along and across, and which way is out.
struct Hull{float d,along,across,girth;vec2 out_;};
Hull hull(vec2 p,int many,bool star,float melt){
  float all=0.,sum=0.;Hull h=Hull(0.,0.,0.,0.,vec2(0));float best=1e3;
  for(int i=1;i<many;i++){
    vec3 a=star?S[0]:S[i-1],b=S[i];vec2 e=b.xy-a.xy,q=p-a.xy;float t=clamp(dot(q,e)/max(dot(e,e),1e-6),0.,1.),u=t*t*(3.-2.*t),r=mix(a.z,b.z,star?t:u);q-=e*t;
    float l=length(q),d=l-r,w=exp(-d/melt);best=min(best,d);sum+=w;h.out_+=q/r*w;float past=(!star&&i==1&&t<=0.)||(i==many-1||star)&&t>=1.?dot(q,e)/max(dot(e,e),1e-6):0.;h.along+=(star?(t+past)*1.6+float(i)*2.:float(i-1)+t+past)*w;h.across+=dot(q,vec2(-e.y,e.x))/max(length(e),1e-4)/r*w;h.girth+=r*w;
  }
  h.d=-melt*log(max(sum,1e-30));h.out_/=sum;h.along/=sum;h.across/=sum;h.girth/=sum;
  // Something with arms has no one direction, so its pattern lies flat across it.
  if(star){vec2 o=(p-S[0].xy)/S[0].z;h.along=o.x*.55;h.across=o.y*.75;}
  return h;
}
void main(){
  float tall=how.z,high=smoothstep(.05,.65,tall);int look=int(who.x+.5),p=int(who.y+.5),many=int(who.w+.5);float seed=who.z,clear_=how.x,t=time+seed*60.;bool star=many>15;if(star)many-=16;
  px=1.1/scale;float melt=look==3?.016:look==4?.045:.028;
  // Skin that is never quite smooth.
  vec2 w=world-S[0].xy;Hull h=hull(world,many,star,melt);if(h.d>.12)discard;
  vec3 A=dye(p,0),B=dye(p,1),C=dye(p,2),D=dye(p,3);
  float g=h.girth;h.d+=g*(look==3?.07:look==5?.10:.05)*(value(world*7./max(g*8.,.4)+seed*30.+t*.05)-.5);
  float fringe=0.;
  if(look==5){ // Hairs beating all along the edge.
    float n=star?atan(w.y,w.x)*9.:h.along*30.+sign(h.across)*3.,f=abs(fract(n+.25*sin(t*2.+h.along*5.)*smoothstep(0.,.05,h.d))-.5);fringe=(1.-smoothstep(.10,.30,f))*step(0.,h.d)*smoothstep(.055,.02,h.d);
  }
  Hull s=hull(world-vec2(.030,.040)*(.25+1.1*tall),many,star,melt);vec4 shade=vec4(0,0,0,(.34+.30*tall)*(1.-.55*clear_)*smoothstep(.05,-.05,s.d));
  vec4 c=vec4(0);
  if(h.d<px*2.){
    float deep=clamp(-h.d/g,0.,1.),m=1.-deep;m=min(tall*m*mix(.85,1.,m)+(1.-tall)*mix(.45,.9,tall)*smoothstep(mix(.66,.45,tall),1.,m),.985);vec2 dir=h.out_/max(length(h.out_),1e-3);
    vec3 N=vec3(dir*m,sqrt(1.-m*m));vec2 q=w/g;float x=h.across,y=h.along,gloss=1.;vec3 k;float bulge=0.,open_=clear_;
    if(look==0){ // A worm in rings, with a vessel down its back.
      float n=y*5.,f=abs(fract(n+.18*x*x)-.5)*2.;k=mix(A,B,smoothstep(.2,.9,f));k=mix(k,D,smoothstep(.22,.02,f)*.8);bulge=-(fract(n+.18*x*x)-.5)*.7*smoothstep(.0,.3,f);
      k=mix(k,C*1.1,ink((x+.12*sin(y*4.+t*.5))*g,g*.10)*.85);k=mix(k,D,smoothstep(.55,.85,value(q*3.+9.))*.35);
    }else if(look==1){ // A channel with black drops travelling along it.
      vec2 v=vec2(y*2.4-t*.10,x*1.15);vec2 i=floor(v+vec2(0,.5)),f=vec2(fract(v.x)-.5,v.y-i.y);float o=length(f*vec2(1.,.9))-.20-.20*hash(i+seed*9.);
      k=mix(B,A,smoothstep(.0,1.,abs(x)))*(.85+.35*value(q*2.));k=mix(k,D*.6,1.-smoothstep(-.03,.03,o));k+=vec3(1.)*pow(max(0.,1.-length(f+vec2(.10,.12))*4.),2.)*1.6;k=mix(k,C,(1.-smoothstep(.02,.06,abs(o-.05)))*.8);
    }else if(look==2){ // Jelly full of grains, with a dark kernel in every part.
      float grit=value(q*7.+t*.2)*.6+value(q*15.)*.4;k=mix(A,B,smoothstep(.3,.75,grit));k=mix(k,C,smoothstep(.68,.78,grit)*.8);
      float o=1e3;for(int i=0;i<many;i++)o=min(o,length(world-S[i].xy-S[i].z*.22*vec2(sin(t*.3+float(i)*2.),cos(t*.24+float(i))))-S[i].z*.34);
      k=mix(k,D,in_(o)*.9);k=mix(k,mix(B,C,.6)*1.1,ink(o-g*.05,g*.045));open_*=1.-in_(o);
    }else if(look==3){ // Pink lobes, veined, creased where they meet.
      k=mix(A,B,.45+.5*value(q*1.4+seed*9.));float v=vein(q*1.15+seed*20.,.07,1./g);k=mix(k,mix(D,A,.35),v*.75);
      k*=.80+.35*value(q*6.);k=mix(k,D,smoothstep(.55,.80,value(q*2.6+50.))*.30);bulge=(value(q*3.+7.)-.5)*.35;
    }else if(look==4){ // Clear as glass, with a thread through it.
      k=mix(A,B,.5);open_=clear_*(1.-.7*ink((x-.25*sin(y*3.+t*.4))*g,g*.07));k=mix(k,C,.4);
      float o=length(vec2(fract(y*3.+seed)-.5,(x+.3)*.8))-.13;open_*=1.-.8*(1.-smoothstep(-.03,.03,o));k=mix(k,D,1.-smoothstep(-.05,.0,o));
    }else if(look==5){ // A gut showing through a striped skin.
      float n=abs(fract(x*2.6+.2*sin(y*5.))-.5)*2.;k=mix(A,B,smoothstep(.3,.7,n));float o=abs(x+.35*sin(y*7.-t*.3))-.17;k=mix(k,D,1.-smoothstep(.0,.08,o));k=mix(k,C*1.1,(1.-smoothstep(.02,.07,abs(o-.05))));
    }else{ // Black oil with fire at its edge.
      float o=value(q*1.5+t*.06+seed*9.);k=mix(D*.55,A,smoothstep(.55,.95,1.-deep+.35*(o-.5)));k=mix(k,mix(B,C,.4)*1.15,smoothstep(.80,.97,1.-deep+.18*(o-.5)));gloss=1.25;
    }
    N=normalize(N+vec3(swell(world*mix(8.,13.,high)+seed*9.)*mix(.14,.05,high)+bulge*.3*vec2(cos(seed),sin(seed)),0.));
    float light=dot(N,LAMP),far_=smoothstep(.15,.9,dot(N.xy,-normalize(LAMP.xy)));
    k=max(mix(vec3(dot(k,vec3(.3,.6,.1))),k,1.30),0.);k*=mix(.62,1.05,smoothstep(.02,.5,dot(k,vec3(.35,.5,.15))));vec3 paint=k;k*=.24+.98*smoothstep(-.45,1.,light);k+=paint*far_*(.16+.9*clear_);k*=mix(1.,.42+.4*clear_,smoothstep(.72,1.,m));
    if(open_>.01){
      vec2 v=world+N.xy*g*1.1;vec3 seen=under(v,1.2/scale)*liquid(v);seen*=mix(vec3(1.),normalize(A+B*.5+.05)*1.7,.7);seen+=B*far_*.5+vec3(.9,.95,1.)*.22*smoothstep(.78,.97,m);
      k=mix(k,seen,open_*(1.-.6*smoothstep(.75,1.,m)));
    }
    k+=wetness(N,gloss,mix(.09,.03,high)+px/g*1.4)*mix(.16,1.,high)+vec3(1.,.98,.95)*smoothstep(.925,.985,dot(N,normalize(LAMP+vec3(0,0,1))))*.13*(1.-high)*gloss;k+=vec3(1.,.97,.93)*.45*ink(h.d+g*.07,g*.022)*smoothstep(.1,1.,abs(dot(dir,normalize(LAMP.xy))));
    float a=in_(h.d);k*=1.+.3*how.y;c=vec4(k*a,a);
  }
  if(fringe>0.){float a=fringe*.8*(1.-c.a);c+=vec4(mix(B,C,.5)*a,a);}
  c+=shade*(1.-min(c.a,1.));color=settle(c,world);
}`

// The drop they live in. Everything so far is taken as a picture and looked at
// through its surface, which is steep at the edge, so the page and whatever swims
// there swell and bend. Its light is laid on top.
export const drop=head+noise+`
uniform sampler2D shot,dome;uniform vec2 shift;out vec4 color;
`+finish+wet+dish+`
void main(){
  vec2 px=vec2(gl_FragCoord.x,screen.y-gl_FragCoord.y),p=px/scale+shift,uv=(p-origin)/size;if(uv!=clamp(uv,0.,1.))discard;
  float d=texture(wallMap,uv).x,in_=clamp(d*scale+.5,0.,1.);if(in_<=0.)discard;
  vec2 e=vec2(.028)/size,n=vec2(texture(wallMap,uv+vec2(e.x,0)).x-texture(wallMap,uv-vec2(e.x,0)).x,texture(wallMap,uv+vec2(0,e.y)).x-texture(wallMap,uv-vec2(0,e.y)).x);n/=max(length(n),1e-4);
  // The surface is solved on a grid, so beside the wall it is carried in from just inside.
  vec4 k=texture(dome,uv);float half_=max(k.x,0.)/max(d,.055)+d*.5;if(d<.055){vec4 o=texture(dome,uv+n*(.055-d)/size);float x=max(d,0.)/.055;vec2 along=o.yz-n*dot(o.yz,n);half_=mix(max(o.x,0.)/.055+.0275,half_,smoothstep(.03,.055,d));k=mix(vec4(o.x*x,n*o.x/.055+along*x,1.),k,smoothstep(.03,.055,d));}
  float h=sqrt(2.*max(k.x,0.)+.0035);vec2 up=k.yz/h*1.35+swell(p*1.15+vec2(time*.05,-time*.04))*.075*smoothstep(.0,.15,d);
  float m=length(up);vec3 N=normalize(vec3(-up,1.));
  // Seen through a thicker, steeper edge, things shift further in, and red less than blue.
  // Narrow water is thin water: it can only bend things as far as its own middle.
  vec2 bend=up/sqrt(1.+m*m)*min(.135,half_*.34)*(.35+.65*smoothstep(.15,1.1,m))+n*max(0.,2.2/scale-max(d,0.));
  #define SEE(s) texture(shot,(vec2(px.x,screen.y-px.y)+vec2(bend.x,-bend.y)*s*scale)/screen).rgb
  vec3 c=vec3(SEE(.95).r,SEE(1.).g,SEE(1.055).b);c=pow(c,vec3(2.2));
  // Light enters on the lamp's side, leaving that edge dim, and gathers on the other.
  vec2 lamp=normalize(LAMP.xy);float steep=smoothstep(.35,1.5,m),to=dot(N.xy,lamp)/max(length(N.xy),1e-3);
  c*=1.-.50*steep*smoothstep(-.1,1.,to);
  c+=(c*.95+vec3(.10,.10,.09))*steep*smoothstep(.0,1.,-to);
  c*=1.-.42*smoothstep(.030,.0,d)*smoothstep(-.9,.6,to);c+=vec3(.55,.56,.52)*exp(-pow((d-.026)/.011,2.))*smoothstep(.1,1.,-to);
  // The lamp itself on the wet skin, and a pale sky along the rim.
  float s=max(dot(N,normalize(LAMP+vec3(0,0,1))),0.);vec3 shine=vec3(1.,.99,.97)*(pow(s,420.)*2.6+pow(s,60.)*.16)*smoothstep(.10,.30,m);
  shine+=vec3(.82,.92,1.)*(.03+.34*pow(1.-N.z,2.2))*smoothstep(-.2,1.,to)*smoothstep(.0,.03,d);
  vec2 near_=hush(p);shine/=1.+near_.x*9.+near_.y*4.;c+=shine;
  float over_=dot(c,vec3(.2126,.7152,.0722))*(near_.x*4.4+near_.y*1.2);c/=sqrt(1.+over_*over_);
  vec2 at=(p-mark.xy)/(mark.zw-mark.xy);if(at==clamp(at,0.,1.))c*=1.-texture(cut_,at).a;
  color=vec4(pow(clamp(c,0.,1.),vec3(1./2.2))*in_,in_);
}`

// Threads: plain, dotted, or the plumes behind a comet.
export const threadVertex=head+`
layout(location=0) in vec4 ends;layout(location=1) in vec4 form;layout(location=2) in vec4 kind;
uniform vec2 shift,screen;uniform float scale,ratio;out vec2 at;out vec2 world;flat out vec4 how;out float half_;out vec2 way;
void main(){
  float t=float(gl_VertexID>>1)/12.,side=float(gl_VertexID&1)*2.-1.;vec2 a=ends.xy,b=ends.zw,d=b-a;float l=max(length(d),1e-4);vec2 n=vec2(-d.y,d.x)/l;
  vec2 p=mix(a,b,t)+n*form.x*4.*t*(1.-t),along=normalize(d+n*form.x*4.*(1.-2.*t)),across=vec2(-along.y,along.x);
  half_=max(form.y*(kind.y>3.5?mix(.75,3.1,pow(abs(2.*t-1.),3.4)):1.),.55*ratio/scale);way=across;float wide=half_+1.2/scale;p+=across*side*wide+along*(t<.5?-1.:1.)*0.;
  at=vec2(mix(form.z,form.w,t)*(1.+form.x*form.x/l/l*2.),side*wide);world=p;how=kind;
  vec2 s=(p-shift)*scale;gl_Position=vec4(s.x/screen.x*2.-1.,1.-s.y/screen.y*2.,0,1);
}`
export const thread=head+noise+dyes+`
in vec2 at;in vec2 world;flat in vec4 how;in float half_;in vec2 way;out vec4 color;
`+finish+wet+`
void main(){
  int p=int(how.x+.5);vec3 k=mix(dye(p,1),dye(p,2),.45);float a=1.-smoothstep(half_-.6/scale,half_+.6/scale,abs(at.y));
  if(how.y>3.5){ // Sinew: wet strands, wound together, spreading where they take hold.
    float x=clamp(at.y/half_,-1.,1.),z=sqrt(1.-x*x*.96),s=.5+.5*sin(x*5.+at.x*16.+how.w*40.+2.*value(at.xx*7.+how.w*9.));
    k=mix(mix(dye(p,0),dye(p,3),.35),mix(dye(p,1),dye(p,2),.45),s*.8+.1);k=max(mix(vec3(dot(k,vec3(.3,.6,.1))),k,1.7),0.)*.80;vec3 N=normalize(vec3(way*x*.95,z));k*=.32+.9*smoothstep(-.4,1.,dot(N,LAMP));
    k+=wetness(N,.8,.12);a*=.94*smoothstep(.0,.35,how.z);
  }else if(how.y>1.5){float f=how.y-2.;k=mix(mix(dye(p,1),dye(p,2),.3)*1.1,dye(p,0)*1.25,smoothstep(.0,.35,f));k+=dye(p,2)*.3*smoothstep(.7,1.,f);a*=.92*how.z;}
  else if(how.y>.5){float pitch=half_*4.4,x=(fract(at.x/pitch)-.5)*pitch;a=1.-smoothstep(half_-.5/scale,half_+.7/scale,length(vec2(x,at.y)));a*=.95*how.z;}
  else a*=.6*how.z;
  color=settle(vec4(k*a,a),world);
}`

// The water they float in, over the page. The page shows through, bent by the
// surface, and a web of mucus and sinew is strung across the bottom.
export const water=dish+`
#define TRAY
float breach(vec2 q,float fresh){return 0.;}
vec3 matter(Goo g){return vec3(0);}
// Distance to the nearest strand of a net with rounded holes, and the way to it.
vec3 net(vec2 p){
  vec2 i=floor(p),f=p-i,m=vec2(0);float a=9.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),o=g+.10+.80*hash2(i+g+11.)-f;float d=dot(o,o);if(d<a){a=d;m=o;}}
  float sum=0.;vec2 to=vec2(0);
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),o=g+.10+.80*hash2(i+g+11.)-f,e=o-m;float l=dot(e,e);if(l<1e-5)continue;l=sqrt(l);float d=dot(.5*(m+o),e/l),w=exp(-d*15.);sum+=w;to+=e/l*w;}
  return vec3(-log(max(sum,1e-20))/15.,to/max(sum,1e-20));
}
vec3 tray(vec2 p,float d,float sun){
  float px=1.2/scale;vec2 s=swell(p*1.25+time*.03)*.085+swell(p*3.4-time*.04)*.018;
  vec2 at=p+s*1.6;vec3 c=under(at,px)*liquid(p);
  // Light gathered by the surface, as on the bottom of a pool.
  float ca=abs(value(p*2.6+s*9.+time*.05)-.5)*2.;c*=1.+.75*pow(1.-ca,9.);
  // Stains and fine stipple in drifts.
  vec4 q=cells(p*19.);float drift=smoothstep(.50,.68,value(p*1.05+100.));c=mix(c,c*.25,(1.-smoothstep(.17,.19+px*19.,q.x*(1.15-.45*hash(q.zw))))*drift*.8);
  // Fine web, then thick wet strands with a shadow under them.
  vec2 w=p+(vec2(value(p*1.7),value(p*1.7+31.))-.5)*.55;vec3 n=net(w*5.6+9.);float fine_=smoothstep(.44,.62,value(p*1.2+80.));
  c=mix(c,vec3(.95,.62,.42),(1.-smoothstep(.02,.045+px*6.,n.x))*fine_*.55);
  n=net(w*1.75);float keep=smoothstep(.36,.60,value(p*.85+20.)),wide=(.030+.120*pow(value(p*2.3+50.),2.))*keep;
  c*=1.-.45*smoothstep(wide+.10,wide,n.x)*keep;
  if(wide>.004){
    float x=clamp(1.-n.x/wide,0.,1.),a=smoothstep(0.,.18+px*1.75/wide,1.-n.x/wide),z=sqrt(max(1.-(1.-x)*(1.-x),0.));vec3 N=normalize(vec3(-n.yz*(1.-x)*.9+swell(p*11.)*.05,z+.15));
    vec3 k=mix(vec3(.55,.075,.10),vec3(.86,.40,.20),value(p*1.9+70.));k=mix(k,vec3(.22,.02,.05),smoothstep(.5,.8,value(p*vec2(9.,7.)+n.x*20.))*.5);
    k*=.25+.85*smoothstep(-.4,1.,dot(N,normalize(vec3(-.52,-.62,.72))));float h=max(dot(N,normalize(vec3(-.52,-.62,1.72))),0.);k+=vec3(1.,.96,.92)*(pow(h,120.)*1.3+pow(h,18.)*.12);
    c=mix(c,k,a*.90*smoothstep(.0,.3,keep));
  }
  return c*mix(.80,1.,smoothstep(.0,.12,d));
}
vec3 shed(vec2 q,float fresh){return vec3(0);}
`
