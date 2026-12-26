import {sight} from './round.js'

// All samples are short synthesized effects. No microphone or remote assets.
export function sample(kind,rate){
 const duration={step:.12,splash:.2,fire:.29,land:.34,hit:.075,wind:2}[kind]
 const out=new Float32Array(Math.floor(rate*duration))
 let seed=961,low=0
 for(let i=0;i<out.length;i++){
   const t=i/rate,u=t/duration
   seed=(Math.imul(seed,1664525)+1013904223)>>>0
   const noise=seed/2147483648-1
   low+=(noise-low)*(kind==='wind'?.035:.21)
   const thud=Math.sin(2*Math.PI*t*(115-47*u))
   const x=kind==='wind'?low*(.65+.3*Math.cos(t*Math.PI)):
     kind==='splash'?(.52*noise+.18*low)*Math.exp(-u*5)+.17*thud*Math.exp(-u*11):
     kind==='fire'?noise*.52*Math.exp(-u*39)+(.72*low+.32*thud)*Math.exp(-u*6):
     kind==='hit'?(noise-low)*.56*Math.exp(-u*9):
     (.42*thud+.56*low+.09*noise)*Math.exp(-u*6)
   out[i]=Math.tanh(x)*Math.min(1,i/12,(out.length-i-1)/30)
 }
 return out
}
export function direction(me,q){
 const dx=q.x-me.x,dz=q.z-me.z,d=Math.hypot(dx,dz)
 return {pan:dx/Math.max(3,d),level:(sight(me,q)?1:.34)/(1+d*.23)}
}
export function cues(last=-1){
 const steps=new Map()
 return (s,me)=>{
   if(s.t===last)return []
   const events=[]
   const elapsed=Math.min(5,Math.max(0,s.t-last))/20
   for(const q of s.players){
     if(q.shot&&q.shot.t>last&&s.t-q.shot.t<=3){
       events.push({kind:'fire',...direction(me,q)})
       if(me===q&&q.shot.hit)events.push({kind:'hit',pan:0,level:.75})
     }
     const previous=steps.get(q.id)
     if(q.hp&&previous?.y&&!q.y)events.push({kind:'land',...direction(me,q)})
     let distance=q.hp&&!q.y&&q.speed>.2?(previous?.distance||0)+q.speed*elapsed:0
     if(distance>=1.45){
       events.push({kind:'step',...direction(me,q)})
       distance%=1.45
     }
     steps.set(q.id,{y:q.y,distance})
   }
   last=s.t
   return events.sort((a,b)=>b.level-a.level).slice(0,12)
 }
}
export function effects(slider,notice){
 let context,bus,wind,windGain,active=false,events=cues()
 const buffers={},sources=new Set()
 function stop(){
   for(const voice of sources)voice.stop()
   sources.clear()
   if(wind){wind.stop();wind.disconnect();windGain.disconnect();wind=null}
   if(bus)bus.gain.value=0
 }
 function setup(){
   if(!+slider.value){stop();return}
   try{
     if(!context){
       context=new AudioContext()
       bus=context.createGain()
       bus.connect(context.destination)
       for(const name of ['land','fire','hit','step','splash','wind']){
         const data=sample(name,context.sampleRate)
         const buffer=context.createBuffer(1,data.length,context.sampleRate)
         buffer.copyToChannel(data,0);buffers[name]=buffer
       }
     }
     if(context.state==='suspended')context.resume().catch(()=>{notice.textContent='Sound unavailable'})
     if(!active)return
     bus.gain.value=+slider.value/400
     if(wind)return
     wind=context.createBufferSource();wind.buffer=buffers.wind;wind.loop=true
     windGain=context.createGain();windGain.gain.value=.10
     wind.connect(windGain).connect(bus);wind.start()
   }catch{stop();slider.value=0;notice.textContent='Sound unavailable'}
 }
 slider.oninput=()=>{notice.textContent=+slider.value?slider.value+'%':'Off';setup()}
 function update(s,p,rain=0){
   if(!wind||!active)return
   windGain.gain.setTargetAtTime(p.y?.85:.10,context.currentTime,.1)
   for(const {kind,pan,level} of events(s,p)){
     if(sources.size>=24)break
     const voice=context.createBufferSource(),gain=context.createGain(),stereo=context.createStereoPanner()
     voice.buffer=buffers[kind==='step'&&rain>.35?'splash':kind]
     gain.gain.value=level*(kind==='step'?.36:1)
     stereo.pan.value=pan
     voice.connect(gain).connect(stereo).connect(bus)
     voice.onended=()=>{sources.delete(voice);voice.disconnect();gain.disconnect();stereo.disconnect()}
     sources.add(voice);voice.start()
   }
 }
 return {update,start(t){active=true;events=cues(t);setup()},pause(){active=false;stop()}}
}
