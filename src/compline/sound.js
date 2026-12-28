import {clamp} from './random.js'

// Nothing is recorded. A few slow voices, some wind, a large room, and a pair of soft shoes.
const ROOT=55,semi=n=>ROOT*2**(n/12)
// Chords that can follow each other in any order without ever arriving.
const CHORDS=[[0,7,14,15,22],[-4,8,12,15,19],[3,10,14,17,22],[-2,5,12,14,21],[-7,5,12,15,20],[0,7,12,17,19]]
const BELLS=[24,27,29,31,34,36,39,41]
const ROOMS={crypt:.95,hall:.8,well:.85,drowned:.75}

export class Sound{
  constructor(){this.on=true;this.ready=false}
  start(){
    if(this.ready||!(window.AudioContext||window.webkitAudioContext))return
    const c=this.c=new (window.AudioContext||window.webkitAudioContext)();this.ready=true
    this.out=c.createGain();this.out.gain.value=0;const press=c.createDynamicsCompressor();press.threshold.value=-18;press.ratio.value=3;this.out.connect(press).connect(c.destination)
    const seconds=6.5,rate=c.sampleRate,b=c.createBuffer(2,seconds*rate,rate);for(let ch=0;ch<2;ch++){const d=b.getChannelData(ch);let low=0;for(let i=0;i<d.length;i++){const t=i/rate,k=Math.min(1,.08+t*.35);low+=((Math.random()*2-1)-low)*(1-k*.86);d[i]=low*Math.exp(-t*.95)*Math.min(1,t*60)}}
    this.room=c.createConvolver();this.room.buffer=b;const wet=c.createGain();wet.gain.value=1.5;this.room.connect(wet).connect(this.out)
    this.pad=c.createGain();this.pad.gain.value=.5;this.tone=c.createBiquadFilter();this.tone.type='lowpass';this.tone.frequency.value=520;this.tone.Q.value=.3;this.pad.connect(this.tone);this.tone.connect(this.out);const send=c.createGain();send.gain.value=.55;this.tone.connect(send).connect(this.room)
    this.voices=CHORDS[0].map((n,i)=>{const g=c.createGain();g.gain.value=0;const pair=[-1,1].map(k=>{const o=c.createOscillator();o.type=i<2?'triangle':'sine';o.frequency.value=semi(n);o.detune.value=k*(3+i);const p=c.createStereoPanner();p.pan.value=k*(.15+i*.14);o.connect(p).connect(g);o.start();return o});g.connect(this.pad);const lfo=c.createOscillator(),depth=c.createGain();lfo.frequency.value=.031+i*.017;depth.gain.value=.018;lfo.connect(depth).connect(g.gain);lfo.start();return {g,pair}})
    // Wind: brown noise through a slowly wandering throat.
    const n=c.createBuffer(1,rate*8,rate),d=n.getChannelData(0);let v=0;for(let i=0;i<d.length;i++){v=(v+.02*(Math.random()*2-1))/1.02;d[i]=v*3.2}for(let i=0;i<rate;i++){const k=i/rate;d[i]=d[i]*k+d[d.length-rate+i]*(1-k)}
    this.noise=n;const w=c.createBufferSource();w.buffer=n;w.loop=true;w.loopEnd=7;const band=c.createBiquadFilter();band.type='bandpass';band.frequency.value=340;band.Q.value=.7;this.wind=c.createGain();this.wind.gain.value=.12;w.connect(band).connect(this.wind).connect(this.out);w.start()
    for(const [f,a] of [[.043,150],[.11,60]]){const o=c.createOscillator(),g=c.createGain();o.frequency.value=f;g.gain.value=a;o.connect(g).connect(band.frequency);o.start()}
    this.set(this.on);this.next=c.currentTime+5
  }
  set(on){this.on=on;if(!this.ready)return;if(on)this.c.resume();this.out.gain.setTargetAtTime(on?.62:0,this.c.currentTime,on?1.4:.25)}
  // Each place has its own chord and its own amount of room.
  place(kind,i){
    this.kind=kind;if(!this.ready)return;const chord=CHORDS[(i*5+kind.length)%CHORDS.length],t=this.c.currentTime;this.chord=chord
    this.voices.forEach((v,k)=>{for(const o of v.pair)o.frequency.setTargetAtTime(semi(chord[k]),t+k*.5,1.6);v.g.gain.setTargetAtTime([.19,.12,.085,.06,.045][k],t+k*.6,3)})
    this.tone.frequency.setTargetAtTime(kind==='crypt'?340:{minster:760,dunes:820,steppe:760,ocean:480,shore:520,summit:800,forest:420}[kind]||560,t,4);this.wind.gain.setTargetAtTime({crypt:.02,hall:.05,minster:.24,dunes:.25,steppe:.24,ocean:.2,shore:.22,summit:.26,forest:.15,bridge:.22,stepping:.2,tower:.17}[kind]??.11,t,3)
  }
  bell(n,loud=.06,when=0){
    if(!this.ready||!this.on)return;const c=this.c,t=c.currentTime+when,f=semi(n),g=c.createGain();g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(loud,t+.012);g.gain.exponentialRampToValueAtTime(.0001,t+5.5)
    for(const [m,a] of [[1,1],[2.01,.32],[2.99,.14],[4.23,.05]]){const o=c.createOscillator(),k=c.createGain();o.frequency.value=f*m;k.gain.value=a;o.connect(k).connect(g);o.start(t);o.stop(t+5.6)}
    const dry=c.createGain();dry.gain.value=.3;g.connect(dry).connect(this.out);g.connect(this.room)
  }
  thud(freq,loud,length,q=1,type='lowpass'){
    if(!this.ready||!this.on)return;const c=this.c,t=c.currentTime,s=c.createBufferSource(),f=c.createBiquadFilter(),g=c.createGain();s.buffer=this.noise;f.type=type;f.frequency.value=freq;f.Q.value=q;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(loud,t+.008);g.gain.exponentialRampToValueAtTime(.0001,t+length);s.connect(f).connect(g);g.connect(this.out);const k=c.createGain();k.gain.value=ROOMS[this.kind]??.35;g.connect(k).connect(this.room);s.start(t,Math.random()*6,length+.1)
  }
  step(){const soft=['minster','dunes','steppe','forest','shore','summit'].includes(this.kind);this.thud((soft?900:420)*(.9+Math.random()*.25),soft?.1:.17,soft?.2:.12,.8,soft?'bandpass':'lowpass')}
  startle(){for(let i=0;i<14;i++)setTimeout(()=>this.thud(1500+Math.random()*700,.05*(1-i/16),.06,1.2,'bandpass'),i*62+Math.random()*30)}
  arrive(i){this.bell(BELLS[(i*3)%BELLS.length],.05);this.bell(BELLS[(i*3+2)%BELLS.length],.03,.9)}
  // Now and then, a note from another part of the building. In wet places, a drip.
  tick(damp){
    if(!this.ready||!this.on)return;const t=this.c.currentTime;if(t<this.next)return
    if(damp&&Math.random()<.6){this.bell(48+Math.random()*9,.012);this.next=t+1.5+Math.random()*5;return 'drip'}
    const pick=this.chord?this.chord[1+Math.floor(Math.random()*4)]+24:BELLS[0];this.bell(clamp(pick,20,44),.018+Math.random()*.02);this.next=t+6+Math.random()*10
  }
}
