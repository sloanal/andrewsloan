// Everything here is a dice roll you can roll again. One seed, one walk.
export const hash=text=>{let h=2166136261;for(const c of String(text)){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}return h>>>0}
export function dice(seed){
  let a=hash(seed)
  const roll=()=>{a=(a+0x6d2b79f5)|0;let t=Math.imul(a^(a>>>15),1|a);t=(t+Math.imul(t^(t>>>7),61|t))^t;return ((t^(t>>>14))>>>0)/4294967296}
  roll.range=(lo,hi)=>lo+(hi-lo)*roll()
  roll.int=(lo,hi)=>Math.floor(roll.range(lo,hi+1))
  roll.pick=list=>list[Math.floor(roll()*list.length)]
  roll.chance=p=>roll()<p
  roll.sign=()=>roll()<.5?-1:1
  roll.shuffle=list=>{const out=[...list];for(let i=out.length-1;i>0;i--){const j=Math.floor(roll()*(i+1));[out[i],out[j]]=[out[j],out[i]]}return out}
  return roll
}
export const clamp=(v,lo=0,hi=1)=>Math.max(lo,Math.min(hi,v))
export const mix=(a,b,t)=>a+(b-a)*t
export const ease=(t,lo=0,hi=1)=>{t=clamp((t-lo)/(hi-lo));return t*t*(3-2*t)}
export const gentle=t=>{t=clamp(t);return t*t*t*(t*(t*6-15)+10)}
// Frame-rate independent approach: the fraction to close this frame.
export const damp=(rate,dt)=>1-Math.exp(-rate*dt)
// A field of smooth hills between 0 and 1, and the same field folded along its middle into ridges.
export function field(seed){
  const salt=hash(seed),at=(i,j)=>{let n=Math.imul(i,374761393)^Math.imul(j,668265263)^salt;n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967296}
  return (x,y)=>{const i=Math.floor(x),j=Math.floor(y),a=ease(x-i),b=ease(y-j);return mix(mix(at(i,j),at(i+1,j),a),mix(at(i,j+1),at(i+1,j+1),a),b)}
}
export const ridged=(f,x,y,n=4)=>{let s=0,k=.5,w=0;for(let o=0;o<n;o++){const v=1-Math.abs(f(x,y)*2-1);s+=v*v*k;w+=k;k*=.5;[x,y]=[x*1.7+y*1.1+7.3,y*1.7-x*1.1+2.9]}return s/w}
