// Chrome has no colour of its own. Everything seen in it is somewhere else, so
// each finish is a real room, rendered beforehand, plus the page the metal lies
// on, its own neighbouring curves, and the shadow it drops.
//   room    which rendered room it stands in     f0     how much it mirrors, face on
//   rough   spread of the reflection             wave   how restless the surface is
//   gain    exposure                             oil    thickness of an oxide film
export const FINISHES={
  studio:{room:'studio',f0:[.86,.87,.89],rough:0,wave:.5,gain:.62,oil:0},
  loft:{room:'loft',f0:[.90,.89,.87],rough:0,wave:.62,gain:.62,oil:0},
  sky:{room:'sky',f0:[.86,.87,.89],rough:0,wave:.55,gain:.62,oil:0},
  dusk:{room:'dusk',f0:[.88,.87,.88],rough:0,wave:.55,gain:.62,oil:0},
  night:{room:'night',f0:[.60,.62,.68],rough:0,wave:.6,gain:.95,oil:0},
  prism:{room:'studio',f0:[.90,.90,.92],rough:0,wave:.6,gain:.78,oil:1}
}
const f=v=>v.toFixed(4),v3=a=>`vec3(${a.map(f)})`
export const chrome=({f0,rough,wave,gain,oil})=>`
#define CHROME
uniform sampler2D room;
const vec3 F0=${v3(f0)};const float ROUGH=${f(rough)},WAVE=${f(wave)},GAIN=${f(gain)},OIL=${f(oil)};
float breach(vec2 q,float fresh){return 0.;}
// The room was shot from the page looking straight up, through a 200 degree lens.
vec2 lens(vec3 r){return .5+r.xy/max(length(r.xy),1e-5)*acos(clamp(r.z,-1.,1.))/3.4907;}
vec3 around(vec3 r,vec2 gx,vec2 gy,float spread){
  float k=max(spread,1e-4),squeeze=max(length(gx),length(gy));
  gx*=max(1.,k/max(length(gx),1e-6));gy*=max(1.,k/max(length(gy),1e-6));
  vec3 c=textureGrad(room,lens(r),gx,gy).rgb*GAIN;
  // A lamp crushed into less than a pixel would sparkle, so let it dim instead.
  return c/(1.+squeeze*45.*max(c.r,max(c.g,c.b)));
}
// Value noise with its exact slope, so reflections stay smooth.
vec2 swell(vec2 p){
  vec2 i=floor(p),f=p-i,u=f*f*f*(f*(f*6.-15.)+10.),du=30.*f*f*(f*(f-2.)+1.);
  float a=hash(i),b=hash(i+vec2(1,0)),c=hash(i+vec2(0,1)),d=hash(i+vec2(1,1));
  return du*(vec2(b-a,c-a)+(a-b-c+d)*u.yx);
}
// The paper as the metal sees it: grid, ink, shade under the curve.
vec3 ground(vec2 p,vec2 blur_){
  vec2 uv=(p-origin)/size;float out_=-texture(wallMap,clamp(uv,.003,.997)).x;
  vec2 g=abs(fract(p+.5)-.5),w=max(vec2(1.6/scale),blur_*1.5);
  float line=max(1.-smoothstep(w.x*.3,w.x*1.6,g.x),1.-smoothstep(w.y*.3,w.y*1.6,g.y))*min(1.,2.2/scale/max(w.x,w.y));
  vec3 c=mix(vec3(.80,.76,.69),vec3(.74,.25,.18),line*.5);
  vec2 at=(p-leaf.xy)/(leaf.zw-leaf.xy);
  c*=1.-.93*texture(type_,at).r;
  float shade=texture(near,(p+LIGHT.xy*.2-origin)/size).a;
  c*=1.-.62*shade;
  c*=.13+.87*smoothstep(-.02,.42,out_);
  // Beyond the sheet there is a dark table.
  vec2 off=max(leaf.xy-p,p-leaf.zw);
  return c*mix(1.,.12,smoothstep(0.,.5,max(off.x,off.y)));
}
vec3 mirror(float nv,vec3 metal){return metal+(1.-metal)*pow(max(1.-nv,0.),5.);}
// Light bouncing between the two faces of a clear oxide a few hundred nanometres deep.
vec3 oxide(float nm,float nv){
  float inside=sqrt(1.-(1.-nv*nv)/4.6);vec3 sum=vec3(0);
  for(int i=0;i<3;i++){vec3 at=vec3(612.,549.,465.)+(float(i)-1.)*22.;sum+=.5+.5*cos(12.5664*2.15*nm*inside/at+3.1416);}
  return sum/3.;
}
vec3 matter(Goo g){
  float h=sqrt(2.*max(g.k.x,0.)+.0006),calm_=smoothstep(.0,.42,g.d);
  // Slow swells ride along with the liquid.
  vec2 drift=g.q+vec2(time*.018,-time*.013);
  vec2 roll_=swell(drift*.72+swell(drift*.5+3.)*.22)*.42+swell(drift*1.55+7.+time*.02)*.13;
  vec3 N=normalize(vec3(-g.k.yz/h*.74-roll_*WAVE*calm_*(1.+.9*g.fresh),1.));
  float nv=max(dot(N,g.eye),0.);vec3 r=reflect(-g.eye,N);
  // The ceiling is close, so what each spot sees depends on where it lies.
  vec3 seen=normalize(r+vec3((g.p-middle)*.05,0.));vec2 at=lens(seen),gx=dFdx(at),gy=dFdy(at);
  float cap=.35;gx*=min(1.,cap/max(length(gx),1e-6));gy*=min(1.,cap/max(length(gy),1e-6));
  // Type overhead: the metal turns quiet beneath it.
  vec2 near_=hush(g.p);float spread=ROUGH+near_.x*.05+near_.y*.015;
  vec3 up=around(seen,gx,gy,spread),down=vec3(0);
  // Below the horizon it sees the page. Follow the ray down to where it lands.
  vec2 land=g.p+r.xy*min(h/max(-r.z,.03),2.4),wash=fwidth(land);
  if(r.z<.06)down=ground(land,wash);
  vec3 c=mix(down,up,smoothstep(-.04,.06,r.z));
  // Rays that leave low can meet another curve of the same metal.
  if(r.z<.66&&r.z>-.3&&h>.03){
    float t=.06,back=0.;
    for(int i=0;i<12;i++){
      vec2 x=g.p+r.xy*t;float z=h+r.z*t;if(z>.75||z<0.)break;
      if(sqrt(2.*max(textureLod(skin,(x-origin)/size,0.).x,0.))>z+.01){
        // Close in on the point of contact, so the join is a clean line.
        for(int k=0;k<5;k++){float m=(back+t)*.5;if(sqrt(2.*max(textureLod(skin,(g.p+r.xy*m-origin)/size,0.).x,0.))>h+r.z*m+.01)t=m;else back=m;}
        // A ray that only grazes the next curve hardly counts.
        float on=t+.05,sure=smoothstep(.012,.04,sqrt(2.*max(textureLod(skin,(g.p+r.xy*on-origin)/size,0.).x,0.))-h-r.z*on);
        x=g.p+r.xy*t;vec4 o=textureLod(skin,(x-origin)/size,0.);float top=max(sqrt(2.*max(o.x,0.)),.05);
        vec3 M=normalize(vec3(-o.yz/top*.74,1.)),s=reflect(r,M);
        vec3 again=mix(vec3(.34,.32,.29),around(vec3(s.xy,max(s.z,.02)),gx*2.,gy*2.,.02),smoothstep(-.1,.1,s.z));
        c=mix(c,again*mirror(max(dot(-r,M),0.),F0),sure*smoothstep(.06,.16,t)*smoothstep(.66,.5,r.z)*smoothstep(-.3,-.16,r.z));break;
      }
      back=t;t=t*1.3+.012;
    }
  }
  vec3 metal=F0;
  if(OIL>0.){
    float nm=150.+210.*value(g.q*.55+2.)+90.*value(g.q*1.4+time*.015)+70.*(1.-nv);
    vec3 film_=oxide(nm,nv);
    // An oxide absorbs as well as interferes, which is what makes it vivid.
    metal*=mix(vec3(1.),pow(film_,vec3(1.25))*1.55+.03,.93);
  }
  c*=mirror(nv,metal);
  // Where metal meets paper almost no light gets in.
  c*=mix(.18,1.,smoothstep(-.004,.05,g.d));
  return c;
}
vec3 shed(vec2 q,float fresh){return vec3(.0);}
`
