// How the skin is drawn. Its folds are not scattered: they run along the lines the
// skin is gathered by, round the inside of bends, and across whatever is squashed.
import {head,noise,VEIL} from './shaders.js'

// Lays the skin into the same map the liquids use, so the rest needs no telling.
export const drape=reach=>head+`
uniform sampler2D wallMap,shift_;uniform vec2 size,grid;uniform float full;out vec4 color;
void main(){
  vec2 uv=gl_FragCoord.xy/vec2(textureSize(wallMap,0)),s=grid,p=uv*size*12.,i=floor(p),f=p-i,g=1.-f;
  vec2 w0=g*g*g/6.,w1=(4.+3.*f*f*f-6.*f*f)/6.,w3=f*f*f/6.,w2=1.-w0-w1-w3,a=w0+w1,b=w2+w3,u=(i-.5+w1/a)/s,v=(i+1.5+w3/b)/s;
  vec4 t=(texture(shift_,u)*a.x+texture(shift_,vec2(v.x,u.y))*b.x)*a.y+(texture(shift_,vec2(u.x,v.y))*a.x+texture(shift_,v)*b.x)*b.y;
  float d=clamp(texture(wallMap,uv).x/${reach.toFixed(5)},-1.,1.),share=.5+d*(1.09375-d*d*(1.09375-d*d*(.65625-d*d*.15625)));
  float x=full*max(share,.25)*clamp(t.z,0.,1.);color=vec4(x,t.xy*x,0.);
}`

export const flesh=`
#define CHROME
#define SEEP
uniform sampler2D squeeze_,lines_;uniform vec2 grid;uniform vec4 bendA[32],bendB[32];uniform int bends;
float breach(vec2 q,float fresh){return .5*(value(q*7.)-.5);}
vec4 even(sampler2D map,vec2 p){
  vec2 c=(p-origin)*12.,i=floor(c),f=c-i,g=1.-f,w0=g*g*g/6.,w1=(4.+3.*f*f*f-6.*f*f)/6.,w3=f*f*f/6.,w2=1.-w0-w1-w3,a=w0+w1,b=w2+w3,u=(i-.5+w1/a)/grid,v=(i+1.5+w3/b)/grid;
  return (texture(map,u)*a.x+texture(map,vec2(v.x,u.y))*b.x)*a.y+(texture(map,vec2(u.x,v.y))*a.x+texture(map,v)*b.x)*b.y;
}
// Valleys in a row, unevenly spaced and unevenly deep. x is how close to the floor
// of the nearest one, y the slope across it. Between them the skin swells.
vec2 valley(float s,vec2 at,float seed){
  vec2 best=vec2(0);
  for(int i=-1;i<=1;i++){
    float j=floor(s)+float(i),h=hash(vec2(j,seed)),x=s-j-.22-.56*h,deep=(.35+.65*hash(vec2(j,seed+3.)))*smoothstep(.30,.62,value(at*1.7+vec2(h*40.,j*3.7+seed)));
    float n=hash(vec2(j,seed+7.)),v=deep*mix(1.25,.7,n)*exp(-abs(x)*mix(2.4,9.,n*n));best=vec2(max(best.x,v),best.y+sign(x)*v);
  }
  return best;
}
// A roll: skin heaped up until one side leans over the other. x is the dark under
// the lip, y the slope, broad on the way up and steep on the way down.
vec2 roll(float s,vec2 at,float seed){
  vec2 best=vec2(0);
  for(int i=-1;i<=1;i++){
    float j=floor(s)+float(i),h=hash(vec2(j,seed)),x=s-j-.25-.5*h,on=step(.42,hash(vec2(j,seed+3.)))*smoothstep(.34,.60,value(at*.9+vec2(h*30.,j*5.1+seed)));
    float up=exp(-x*x*(x>0.?7.:60.)),dark=exp(-abs(x)*(x>0.?26.:9.));
    best.x=max(best.x,dark*on);best.y+=on*(x>0.?up*(1.-x*2.2):-up*1.5);
  }
  return best;
}
// A spot in each square of a loose grid: distance in radii, a number, and offset.
vec4 spot(vec2 p,float least,float most,float rough){
  vec2 i=floor(p),h=hash2(i+.5),o=p-i-.3-.4*h;float n=hash(i+17.),r=mix(least,most,n*n);
  float d=length(o)/r;d*=1.+rough*(value(p*7.+n*30.)-.5)+rough*.3*sin(atan(o.y,o.x)*3.+n*40.);
  vec2 f=p-i,m=min(f,1.-f);d/=max(smoothstep(.0,.09,min(m.x,m.y)),.05);return vec4(d,hash(i+71.),o/r);
}
// Pores: the nearest one, how far off, and which way.
vec4 pore(vec2 p){
  vec2 i=floor(p),m=vec2(9),id=vec2(0);float a=99.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),o=p-i-g-.12-.76*hash2(i+g);float d=dot(o,o);if(d<a){a=d;m=o;id=i+g;}}
  return vec4(m,sqrt(a),hash(id+9.));
}
// How soaked a spot is while the skin is still coming in, with a feathered edge
// that creeps along the grain.
float seep(vec2 p,float t){
  float grain=.62*value(p*4.6+slope_(p*2.4)*.35)+.38*fbm(p*15.);
  return t>=.999?1.:clamp(t*1.55-(1.-t)*grain*1.05,0.,1.);
}
// It arrives as blood, and turns to skin as it soaks through.
vec3 stain(vec3 m,float t){
  float skin_=smoothstep(.35,1.,t);return mix(vec3(.60,.020,.028)*(.75+.5*dot(m,vec3(.33))),m*mix(vec3(1.,.42,.40),vec3(1.),smoothstep(.55,1.,t)),skin_);
}
vec3 matter(Goo g){
  vec2 q=g.q;float px=1./scale;
  vec4 pull=even(squeeze_,g.p),run=even(lines_,g.p);float gather=pull.w;
  // Folds. First, those that run through a narrow place and fan out beyond it.
  vec2 fold=vec2(0);float crease=0.,puff=0.;
  float tight=length(run.yz);vec2 across=run.yz/max(tight,1e-3);
  float bunch=smoothstep(1.5,4.6,tight)*gather,pitch=3.1;
  if(bunch>.01){
    float wander=.55*value(q*2.3+5.)+.20*value(q*6.),s=run.x*pitch+wander;
    vec2 v=valley(s,q,3.);float clear_=smoothstep(4.,14.,scale/(tight*pitch));v*=bunch*clear_;
    fold+=across*v.y*1.45;crease=max(crease,v.x);
    v=valley(s*2.7+4.,q*1.6,9.)*bunch*bunch*smoothstep(4.,12.,scale/(tight*pitch*2.7));fold+=across*v.y*.42;crease=max(crease,v.x*.45);
  }
  // Now and then it heaps up into one or two great rolls, well out into the open.
  float heap=smoothstep(.75,1.9,tight)*smoothstep(9.,4.,tight)*gather;
  if(heap>.01){
    vec2 v=roll(run.x*1.12+.42*value(q*1.25+15.)+.3,q,21.)*heap;
    fold+=across*v.y*1.15;crease=max(crease,v.x);puff+=max(v.y,0.);
  }
  // Then the ones that open from the inside of a bend.
  for(int i=0;i<bends;i++){
    vec4 a=bendA[i],b=bendB[i];vec2 o=g.p-a.xy;float r=length(o),out_=r-a.z,most=.20+.30*min(a.z,.9);if(out_>most||out_<-.02)continue;
    float turn=atan(o.y*b.x-o.x*b.y,dot(o,b.xy)),side=abs(turn)/a.w;if(side>1.15)continue;
    float s=turn*a.z/.115+.8*value(q*3.4+a.xy)+.3*value(q*9.)+b.w,j=floor(s);
    float reach_=most*(.35+.65*hash(vec2(j,b.w+1.))),fade=smoothstep(reach_,reach_*.15,out_)*smoothstep(1.12,.55,side)*b.z*gather;
    vec2 v=valley(s,q*1.3,b.w+5.)*fade;vec2 dir=vec2(-o.y,o.x)/max(r,1e-3);
    fold+=dir*v.y*1.25;crease=max(crease,v.x*.9);
    float deep_=smoothstep(most*1.25,.03,out_)*smoothstep(1.05,.4,side)*b.z*gather;
    v=roll(turn*a.z/.30+.5*value(q*2.2+b.w)+b.w*1.7,q,b.w+11.)*deep_;fold+=dir*v.y*1.05;crease=max(crease,v.x);puff+=max(v.y,0.)*.7;
  }
  // Last, wrinkles across whatever is being squashed right now.
  float mid=(pull.x+pull.z)*.5,half_=length(vec2((pull.x-pull.z)*.5,pull.y)),most=mid+half_;
  float crush=smoothstep(.16,.75,most);
  if(crush>.01){
    float lean=.5*atan(pull.y,(pull.x-pull.z)*.5);vec2 dir=vec2(cos(lean),sin(lean));vec2 sum=vec2(0);float low=0.,all=0.;
    for(int i=0;i<6;i++){float a=float(i)*.5236;vec2 k=vec2(cos(a),sin(a));float w=pow(abs(dot(k,dir)),14.);float s=dot(q,k)*(44.+7.*float(i%3))+7.*value(q*2.6+float(i)*9.);sum+=k*cos(s)*w;low+=(.5-.5*sin(s))*w;all+=w;}
    low/=all;fold+=sum/all*crush*.62*(.4+low);crease=max(crease,smoothstep(.72,1.,low)*crush*.30);
  }
  crease=clamp(crease,0.,1.);
  // Close skin. Pores sit in it like pinpricks, each with a lip.
  float size_=26.;vec2 qp=q*size_+slope_(q*5.)*.16;vec4 o1=pore(qp);float zone=smoothstep(.25,.7,value(q*1.35+44.)),wide_=mix(.15,.27,o1.w*o1.w)*(.75+.5*zone);
  float pit=smoothstep(wide_*1.15,wide_*.25,o1.z),lip=smoothstep(wide_*2.3,wide_*1.25,o1.z)*(1.-pit);
  vec2 off=o1.xy/max(o1.z,1e-3);
  vec2 rough=-off*pit*.62*(1.-smoothstep(.0,wide_*.4,wide_*.4-o1.z))+off*lip*.20;
  vec4 o2=pore(q*47.+8.);rough+=o2.xy*.20;
  rough+=slope_(q*17.)*.0125+slope_(q*7.)*.016;
  // Lines between the pores, drawn out along any fold nearby.
  float mesh=smoothstep(.36,.62,o2.z);
  // Colour. Milk over blood: pale where it is pulled thin, coral where it is warm.
  vec3 skin_=mix(vec3(.98,.56,.52),vec3(1.,.72,.65),value(q*1.9+3.));
  float flush=smoothstep(.42,.80,value(q*.95+20.)*.68+value(q*2.6)*.42);
  skin_=mix(skin_,vec3(.95,.33,.27),flush*.55);
  skin_=mix(skin_,vec3(.72,.50,.60),smoothstep(.55,.85,value(q*1.35+61.))*.42);
  skin_*=.93+.14*value(q*8.)+.05*value(q*19.);
  float mottle=smoothstep(.48,.62,value(q*4.4+slope_(q*2.2)*.3+12.));skin_=mix(skin_,skin_*vec3(1.02,.80,.79),mottle*.5);
  float vein=abs(value(q*1.6+slope_(q*1.3)*.16+40.)-.5);skin_=mix(skin_,vec3(.52,.42,.58),smoothstep(.032,.0,vein)*.28);
  // Threads of red close to the surface.
  float thread_=abs(value(q*7.+slope_(q*4.)*.22+90.)-.5);skin_=mix(skin_,vec3(.80,.12,.12),smoothstep(.022,.0,thread_)*smoothstep(.52,.75,value(q*1.2+33.))*.5);
  // Freckles, from pinpoints to small stains, gathered in constellations.
  float drift=smoothstep(.30,.72,value(q*1.05+70.)*.7+value(q*3.3+7.)*.35);
  vec4 f1=spot(q*31.,.10,.24,.5),f2=spot(q*14.5+5.,.08,.24,.8),f3=spot(q*6.2+11.,.05,.17,1.1);
  float tan1=smoothstep(1.1,.5,f1.x)*step(f1.y,.10+.62*drift),tan2=smoothstep(1.12,.62,f2.x)*step(f2.y,.10+.60*drift),tan3=smoothstep(1.1,.7,f3.x)*step(f3.y,.10+.45*drift);
  skin_=mix(skin_,vec3(.50,.20,.12),tan1*.52);skin_=mix(skin_,mix(vec3(.55,.22,.12),vec3(.40,.13,.08),f2.y),tan2*.60);skin_=mix(skin_,vec3(.47,.18,.10),tan3*.62);
  // Tiny red points, and dark ones where a pore is blocked.
  vec4 f4=spot(q*10.+31.,.03,.08,.4);skin_=mix(skin_,vec3(.70,.04,.05),smoothstep(1.2,.6,f4.x)*step(f4.y,.16)*.85);
  skin_=mix(skin_,vec3(.42,.10,.08),pit*(.42+.36*step(.82,o1.w)));skin_=mix(skin_,skin_*vec3(.93,.78,.77),mesh*.55);
  skin_*=1.+.07*lip;
  // Blemishes: spots coming to a head, and moles.
  vec2 at=q*1.45+vec2(.3,.8),id=floor(at),j=hash2(id+5.);float pick=hash(id+91.);
  if(pick<.62){
    bool dark=pick<.26;float r=dark?.035+.05*j.x:.035+.04*j.x;vec2 o=(at-id-.25-.5*j);float d=length(o)/r;d*=1.+.10*sin(atan(o.y,o.x)*3.+pick*50.);
    float dome=smoothstep(1.15,.8,d)*smoothstep(.2,.75,d);rough+=normalize(o+1e-5)*dome*(dark?.95:.75);
    if(dark)skin_=mix(skin_,mix(vec3(.17,.05,.035),vec3(.36,.13,.08),value(q*44.)),smoothstep(1.08,.80,d)*.92);
    else{skin_=mix(skin_,vec3(.84,.09,.09),smoothstep(3.4,.5,d)*.62);skin_=mix(skin_,vec3(1.,.84,.64),smoothstep(.45,.2,d)*step(.48,pick));}
  }
  // Blood sits in the folds, and goes violet at the bottom of them.
  skin_=mix(skin_,vec3(.80,.16,.13),smoothstep(.10,.62,crease)*.66);skin_=mix(skin_,vec3(.30,.05,.09),smoothstep(.50,.95,crease)*.72);
  vec2 bow=g.grade*.92+fold;
  vec3 N=normalize(vec3(-bow-rough*(1.-crease*.5),1.)),soft=normalize(vec3(-g.grade*.92-fold*.72,1.)),mid_=normalize(vec3(-bow-rough*.45,1.));
  float lit=dot(soft,LIGHT),sharp=dot(N,LIGHT);
  // Red light spreads furthest under the surface, so shade falls off through red.
  vec3 day=smoothstep(vec3(-.70,-.42,-.36),vec3(1.0,.97,.97),vec3(mix(lit,sharp,.42),mix(lit,sharp,.80),mix(lit,sharp,.88)));
  vec3 c=skin_*(day*1.16+vec3(.14,.10,.115));
  c*=mix(vec3(1.),vec3(.40,.10,.12),smoothstep(.35,1.,crease)*.78);
  c+=vec3(.55,.06,.035)*smoothstep(.11,.0,g.d)*.20*g.sun;
  // Oil: a dull film nearly everywhere, and patches that properly shine.
  float nv=max(dot(mid_,g.eye),0.),oil=(.35+.65*zone)*(1.-crease)*(1.-pit*.9);
  float broad=pow(max(dot(reflect(-g.eye,mid_),LIGHT),0.),13.),close_=pow(max(dot(reflect(-g.eye,N),LIGHT),0.),44.);
  c+=vec3(1.,.90,.88)*(broad*.105+close_*.30)*oil*g.sun;
  c+=studio(reflect(-g.eye,mid_),.22)*(.004+.10*pow(max(1.-nv,0.),4.))*oil*g.gloss;
  float slick=smoothstep(.40,.60,value(q*1.15+130.)*.72+value(q*3.7+9.)*.32)+.55*smoothstep(.25,.8,puff);slick=clamp(slick,0.,1.)*(1.-crease)*(1.-pit*.8);
  // Its own fine grain breaks the edge of every highlight.
  vec3 wet=normalize(vec3(-bow*.92-rough*.30-slope_(q*22.)*.016,1.)),W=reflect(-g.eye,wet);
  c+=vec3(1.,.965,.95)*(pow(max(dot(W,LIGHT),0.),150.)*5.5+pow(max(dot(W,LIGHT),0.),34.)*.50)*(.14+slick)*g.sun;
  c+=studio(W,.045)*(.020+.34*pow(max(1.-max(dot(wet,g.eye),0.),0.),3.))*slick*g.gloss;
  // Pale down along the rim, and dark where it meets the page.
  c+=vec3(.95,.62,.56)*pow(max(1.-nv,0.),3.)*.12*g.sun;
  c*=mix(vec3(.40,.15,.14),vec3(1.),smoothstep(-.005,.06,g.d));
  return c*mix(.66,1.,g.sun);
}
vec3 shed(vec2 q,float fresh){return vec3(.72,.22,.19);}
`

// Each hair is a real strand with its root in the skin, so it goes where the skin
// goes and can cross the edge.
export const hairVertex=head+`
layout(location=0) in vec4 root;layout(location=1) in vec4 more;
uniform vec2 shift,screen;uniform float scale,ratio;uniform int under;out vec2 at;out vec2 world;flat out vec3 how;
void main(){
  float t=float(gl_VertexID>>1)/7.,side=float(gl_VertexID&1)*2.-1.,l=root.w*more.z,turn=root.z,curl=more.x;
  vec2 d=vec2(cos(turn),sin(turn)),n=vec2(-d.y,d.x);float b=curl*l*t*t*.55+.10*l*sin(t*3.+more.y*6.)*t,lean=curl*t*1.1;
  vec2 p=root.xy+d*l*t+n*b,across=normalize(n-d*lean);
  float wide=(.21*ratio*more.w*(1.-.82*t)+(under==1?1.5*ratio:0.))/scale,pad=.75/scale;
  if(under==1)p-=normalize(vec2(-.52,-.62))*(.004+.030*t*t);
  p+=across*side*(wide+pad);at=vec2(t,side*(wide+pad));world=p;how=vec3(wide,more.y,more.w);
  vec2 s=(p-shift)*scale;gl_Position=vec4(s.x/screen.x*2.-1.,1.-s.y/screen.y*2.,0,1);
}`
export const hair=head+`
in vec2 at;in vec2 world;flat in vec3 how;out vec4 color;
uniform sampler2D wallMap,gooMap,type_,cut_;uniform vec2 origin,size;uniform vec4 leaf,mark;uniform float scale,full;uniform int under;
`+VEIL+`
void main(){
  vec2 uv=(world-origin)/size;float d=texture(wallMap,uv).x,in_=clamp(d*scale+.5,0.,1.);
  float a=under==1?(1.-smoothstep(how.x*.1,how.x+.75/scale,abs(at.y)))*.13*(1.-at.x*.75)*mix(.5,1.,in_):(1.-smoothstep(max(how.x-.6/scale,0.),how.x+.6/scale,abs(at.y)))*(.66-.40*at.x)*min(1.,how.z);
  // Not until there is skin to grow from.
  a*=mix(1.,smoothstep(.5,1.,texture(gooMap,uv).x/full),in_*step(.03,d));
  vec4 word=texture(type_,(world-leaf.xy)/(leaf.zw-leaf.xy));vec2 near_=hush(world);
  a*=1.-.92*max(near_.x,near_.y*.9);a*=1.-word.r;vec2 m=(world-mark.xy)/(mark.zw-mark.xy);if(m==clamp(m,0.,1.))a*=1.-texture(cut_,m).a;
  vec3 k=under==1?mix(vec3(.10,.08,.07),vec3(.34,.07,.06),in_):mix(vec3(.11,.05,.035),vec3(.50,.27,.15),how.y*.75+at.x*.25);
  color=vec4(k*a,a);
}`
