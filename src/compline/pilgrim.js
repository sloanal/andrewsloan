import {BufferGeometry,BufferAttribute,Mesh,Vector3} from 'three'
import {robe,cape,hood,face} from './cloth.js'
import {CLOTH,VOID,GLOW,STONE} from './mason.js'
import {clamp,damp,ease,mix} from './random.js'

const LINKS=6,STRIDE=1.9,BACK=-1.6,REACH=2.7   // a long slow step, and how far behind and ahead the ground is felt for
// The walker. The robe is a stack of rings hung from the shoulders; each ring chases the one above.
export class Pilgrim{
  constructor(press){
    this.parts=[];const pos=[],nor=[],aux=[],index=[]
    const add=(rows,kind,name)=>{
      const start=pos.length/3,R=rows.length,W=rows[0].length
      for(const row of rows)for(const [x,y,z,fold=0] of row){pos.push(x,y,z);nor.push(0,1,0);aux.push(0,0,fold,kind)}
      for(let r=0;r<R-1;r++)for(let c=0;c<W-1;c++){const a=start+r*W+c,b=a+1,d=a+W,e=d+1;index.push(a,b,e,a,e,d)}
      this.parts.push({name,start,R,W,rest:rows.map(r=>r.map(p=>[...p]))})
    }
    add(robe({seed:2.4,sleeves:.35}),CLOTH,'robe');add(cape({seed:2.4}),CLOTH,'cape');add(hood({seed:2.4}),CLOTH,'hood');add(face(),VOID,'face')
    // A lantern: a frame and the light inside it.
    const cube=(x,y,z,s,t,kind)=>{const start=pos.length/3,rest=[];for(const [n,u,v] of [[[0,0,1],[1,0,0],[0,1,0]],[[0,0,-1],[-1,0,0],[0,1,0]],[[1,0,0],[0,0,-1],[0,1,0]],[[-1,0,0],[0,0,1],[0,1,0]],[[0,1,0],[1,0,0],[0,0,-1]],[[0,-1,0],[1,0,0],[0,0,1]]]){const b=pos.length/3;for(const [p,q] of [[-1,-1],[1,-1],[1,1],[-1,1]]){const k=[0,1,2].map(i=>(n[i]+u[i]*p+v[i]*q)*(i===1?t:s)+[x,y,z][i]);pos.push(...k);nor.push(...n);aux.push(0,0,0,kind);rest.push(k)}index.push(b,b+1,b+2,b,b+2,b+3)}this.parts.push({name:'lamp',start,rest:[rest],R:1,W:rest.length,solid:true})}
    cube(0,.02,0,.042,.07,GLOW);cube(0,.1,0,.062,.012,STONE);cube(0,-.06,0,.062,.012,STONE);cube(0,.17,0,.008,.06,STONE);for(const [x,z] of [[1,1],[1,-1],[-1,1],[-1,-1]])cube(x*.052,.02,z*.052,.007,.08,STONE)
    const g=this.geometry=new BufferGeometry;g.setAttribute('position',new BufferAttribute(new Float32Array(pos),3));g.setAttribute('normal',new BufferAttribute(new Float32Array(nor),3));g.setAttribute('aux',new BufferAttribute(new Float32Array(aux),4));g.setIndex(index)
    this.dim={value:0};this.mesh=new Mesh(g,press.material('stone',{uVeil:{value:1e3},uVeilDark:{value:0},uVeilO:{value:new Vector3},uDim:this.dim}));this.mesh.frustumCulled=false;this.mesh.layers.enable(1);this.mesh.renderOrder=8
    this.links=Array.from({length:LINKS},()=>({x:0,z:0,vx:0,vz:0}));this.position=new Vector3;this.last=new Vector3;this.heading=0;this.turning=0;this.phase=0;this.sit=0;this.rest=0;this.lamp=0;this.gaze=[0,0];this.look=[0,0];this.light=new Vector3;this.speed=0;this.stepped=0;this.climb=0;this.slope=0;this.heave=1;this.floor=new Float32Array(37)
  }
  // The ground along the way, measured from where they stand.
  tread(height){for(let i=0;i<this.floor.length;i++)this.floor[i]=height(BACK+REACH*i/(this.floor.length-1))}
  under(f){const n=this.floor.length-1,k=clamp((f-BACK)/REACH)*n,i=Math.min(n-1,Math.floor(k));return mix(this.floor[i],this.floor[i+1],k-i)}
  place(p,heading){this.position.copy(p);this.last.copy(p);this.heading=heading;for(const l of this.links)l.x=l.z=l.vx=l.vz=0}
  // When the ground under the world is renumbered, come along.
  carry(matrix,yaw){this.position.applyMatrix4(matrix);this.last.applyMatrix4(matrix);this.heading+=yaw}
  update(dt,time,{heading=this.heading,lamp=0,wind=1}={}){
    if(dt<=0)return
    let turn=((heading-this.heading+Math.PI*3)%(Math.PI*2))-Math.PI;const swing=turn*damp(3.2,dt);this.heading+=swing;this.turning=mix(this.turning,swing/dt,damp(5,dt))
    const c=Math.cos(this.heading),s=Math.sin(this.heading),dx=(this.position.x-this.last.x)/dt,dz=(this.position.z-this.last.z)/dt;this.last.copy(this.position)
    const vx=dx*c-dz*s,vz=dx*s+dz*c,speed=Math.hypot(vx,vz);this.speed=mix(this.speed,Math.min(speed,8),damp(6,dt))
    const before=this.phase;this.phase+=Math.min(speed,9)*dt/STRIDE*Math.PI;this.stepped=Math.floor(this.phase/Math.PI)!==Math.floor(before/Math.PI)&&speed>.4?1:0
    // Weight goes over one foot, waits, then goes over the other.
    this.slope=mix(this.slope,speed>.3?this.climb:0,damp(2.4,dt));this.heave=1+(.1+.12*Math.abs(this.slope))*Math.sin(this.phase*2-.6)
    this.sit=mix(this.sit,this.rest,damp(this.rest?.9:2.6,dt));this.lamp=mix(this.lamp,lamp,damp(1.2,dt))
    for(let i=0;i<2;i++)this.look[i]=mix(this.look[i],this.gaze[i],damp(1.6,dt))
    const gust=(.5+.5*Math.sin(time*.37)*Math.sin(time*.23+1))*wind,steps=Math.max(1,Math.ceil(dt/.012)),h=Math.min(dt,.2)/steps
    for(let n=0;n<steps;n++)for(let i=0;i<LINKS;i++){
      const l=this.links[i],k=(i+1)/LINKS,up=i?this.links[i-1]:{x:0,z:0},breeze=Math.sin(time*.7-i*.75)*.5+Math.sin(time*1.3-i*1.1+2)*.2
      const tx=up.x*1.08-vx*.014*k-this.turning*.022*k+c*gust*k*(.02+.022*breeze),tz=up.z*1.08-vz*.017*k+s*gust*k*(.02+.022*breeze),stiff=74-i*8,drag=9.5-i*.7
      l.vx+=((tx-l.x)*stiff-l.vx*drag)*h;l.vz+=((tz-l.z)*stiff-l.vz*drag)*h;l.x+=l.vx*h;l.z+=l.vz*h
    }
    this.shape(time,c,s);
  }
  shape(time,c,s){
    const g=this.geometry,p=g.attributes.position.array,n=g.attributes.normal.array,sit=ease(this.sit),go=clamp(this.speed/2.4),phase=this.phase,links=this.links,o=this.position
    const lower=y=>y<1.15?y*mix(1,.3,sit):y-1.15*.7*sit,up=Math.max(0,this.slope),bob=(.5-.5*Math.cos(phase*2))*(.024+.05*up)*go,lean=-(.026+.075*up-.03*Math.max(0,-this.slope))*go,sway=Math.sin(phase)*(.026+.034*up)*go,twist=Math.sin(phase+.5)*(.035+.045*up)*go
    const put=(i,x,y,z)=>{const a=twist*clamp(y/1.9);x+=z*a;z-=x*a;p[i*3]=o.x+x*c+z*s;p[i*3+1]=o.y+y;p[i*3+2]=o.z-x*s+z*c}
    for(const part of this.parts){
      if(part.name==='robe'||part.name==='cape')for(let r=0;r<part.R;r++)for(let q=0;q<part.W;q++){
        const [x,y,z]=part.rest[r][q],hang=clamp((1.8-y)/1.8)*(LINKS-1),i=Math.min(LINKS-2,Math.floor(hang)),t=hang-i,l=links[i],m=links[i+1],breath=1+.005*Math.sin(time*.9)*ease(y,.9,1.6)
        const leg=clamp(1-y/1.1),front=Math.max(0,-z/.42),kick=Math.sin(phase+(x>0?0:Math.PI))*leg*front*(.1+.09*up)*go*(Math.abs(x)*2+.35),spread=1+sit*(.42*leg+.1)
        const ox=mix(l.x,m.x,t)*(1-sit*.8),oz=mix(l.z,m.z,t)*(1-sit*.8)
        // The hem lies on whatever steps it finds; higher up, the cloth forgets them.
        const far=z*breath*spread+oz-kick+lean*y*y*.45,floor=this.under(-far),low=1-ease(y,0,.95)
        put(part.start+r*part.W+q,(x*breath)*spread+ox+sway*(y/1.8),Math.max(floor+.004+y*.12,lower(y)+floor*low+bob*ease(y,0,.7)),far)
      }else if(part.name==='lamp'){
        const k=ease(this.lamp),swing=Math.sin(phase*.5+1)*.05*go+links[2].x*.5,ax=.4+swing,ay=lower(1.22)-.24+bob,az=-.27+links[2].z*.6
        for(let q=0;q<part.W;q++){const [x,y,z]=part.rest[0][q];put(part.start+q,ax*mix(.4,1,k)+x*k,ay+y*k,az*mix(.4,1,k)+z*k)}
        this.light.set(o.x+ax*c+az*s,o.y+ay,o.z-ax*s+az*c)
      }else{
        const [yaw,pitch]=this.look,cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch)
        for(let r=0;r<part.R;r++)for(let q=0;q<part.W;q++){
          let [x,y,z]=part.rest[r][q];const free=ease(y,1.94,2.08);let a=y-1.98,b=a*cp-z*sp*free+0,d=z*cp+a*sp;a=mix(a,b,free);d=mix(z,d,free);const u=mix(x,x*cy+d*sy,free),w=mix(d,-x*sy+d*cy,free)
          put(part.start+r*part.W+q,u+sway*1.2,lower(1.98)+a+bob,w+lean*1.35)
        }
      }
      if(part.solid)continue
      const {start,R,W}=part
      for(let r=0;r<R;r++)for(let q=0;q<W;q++){
        const a=(start+Math.max(0,r-1)*W+q)*3,b=(start+Math.min(R-1,r+1)*W+q)*3,l=(start+r*W+(q?q-1:W-2))*3,m=(start+r*W+(q<W-1?q+1:1))*3,k=(start+r*W+q)*3
        const ux=p[b]-p[a],uy=p[b+1]-p[a+1],uz=p[b+2]-p[a+2],wx=p[m]-p[l],wy=p[m+1]-p[l+1],wz=p[m+2]-p[l+2],nx=wy*uz-wz*uy,ny=wz*ux-wx*uz,nz=wx*uy-wy*ux,len=Math.hypot(nx,ny,nz)||1
        n[k]=nx/len;n[k+1]=ny/len;n[k+2]=nz/len
      }
    }
    g.attributes.position.needsUpdate=g.attributes.normal.needsUpdate=true
  }
}
