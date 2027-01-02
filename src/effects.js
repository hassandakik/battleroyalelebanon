import {sight} from './round.js'
import {guns} from './arsenal.js'

// All samples are short synthesized effects. No microphone or remote assets.
export function sample(kind,rate){
 const duration={charge:.38,step:.12,splash:.2,fire:.29,land:.34,hit:.075,wind:2,reload:.35,hurt:.24,ring:.45,engine:1,rain:2,prop:2,chute:.42,blast:1.1,flame:1.6}[kind]
 const out=new Float32Array(Math.floor(rate*duration))
 let seed=961,low=0
 for(let i=0;i<out.length;i++){
   const t=i/rate,u=t/duration
   seed=(Math.imul(seed,1664525)+1013904223)>>>0
   const noise=seed/2147483648-1
   low+=(noise-low)*(kind==='wind'?.035:.21)
   const thud=Math.sin(2*Math.PI*t*(115-47*u))
   const x=kind==='prop'?(.25*Math.sin(2*Math.PI*43*t)+.19*Math.sin(2*Math.PI*86*t)+.12*low)*(1+.2*Math.cos(t*2*Math.PI*7)):
     kind==='chute'?(.52*noise+.45*low)*Math.sin(Math.PI*u)**2:
     kind==='engine'?.32*Math.sin(2*Math.PI*73*t)+.24*Math.sin(2*Math.PI*146*t)+.27*low:
     kind==='rain'?(noise*.23+low*.35)*(1+.3*Math.sin(t*58)):
     kind==='charge'?(.24*low+.31*Math.sin(2*Math.PI*t*(460+420*u)))*Math.sin(Math.PI*u)**2:
     kind==='reload'?(noise-low)*.68*(Math.exp(-t*80)+Math.exp(-Math.abs(t-.18)*86)+Math.exp(-Math.abs(t-.26)*105)):
     kind==='hurt'?(thud*.65+low*.31)*Math.exp(-u*4):
     kind==='ring'?(low+.15*noise)*(.6+.4*Math.cos(t*24)):
     kind==='wind'?low*(.65+.3*Math.cos(t*Math.PI)):
     kind==='splash'?(.52*noise+.18*low)*Math.exp(-u*5)+.17*thud*Math.exp(-u*11):
     kind==='fire'?noise*.52*Math.exp(-u*39)+(.72*low+.32*thud)*Math.exp(-u*6):
     kind==='hit'?(noise-low)*.56*Math.exp(-u*9):
     kind==='blast'?(1.5*low+.8*Math.sin(2*Math.PI*t*(74-40*u)))*Math.exp(-u*5)+noise*.7*Math.exp(-u*22):
     // A fire: a low roar under sharp crackles that come and go. It loops.
     kind==='flame'?low*.9*(.7+.3*Math.sin(t*2*Math.PI*2.5))+(noise-low)*.5*Math.max(0,Math.sin(t*2*Math.PI*11.25)*Math.sin(t*2*Math.PI*3.125))**6:
     (.42*thud+.56*low+.09*noise)*Math.exp(-u*6)
   out[i]=Math.tanh(x)*Math.min(1,i/12,(out.length-i-1)/30)
 }
 return out
}
// Rifle fire around the player in a district match, relative to the camera.
export function gunfire(players,since,camera){
 const heard=[],c=camera.position,yaw=camera.rotation.y
 for(const q of players)if(q.shot&&q.shot.t>since){
   const dx=q.x-c.x,dz=q.z-c.z,h=Math.hypot(dx,dz),d=Math.hypot(h,(q.y??0)-(c.y??0))
   // A suppressed shot carries a short way and sounds thin.
   const soft=q.shot.m===1
   if(d<(soft?35:200))heard.push({kind:'fire',pan:(dx*Math.cos(yaw)-dz*Math.sin(yaw))/Math.max(3,h),level:(soft?.3:1)/(1+d*.045),rate:(guns[q.gun]?.tone||1)*(soft?1.5:1)})
 }
 return heard.sort((a,b)=>b.level-a.level).slice(0,4)
}
// How far another player's footsteps carry: running 26 m, walking 11 m, and
// nothing when slow, crouched, prone, down or riding.
export const earshot=q=>!(q.hp>0)||q.air||q.ride||q.down||q.prone||q.boarded?0:q.speed>5.5?26:q.speed>2.8&&!q.duck?11:0
export function footsteps(strides,players,self,camera,dt){
 const heard=[],c=camera.position,yaw=camera.rotation.y
 for(const q of players){
   if(q===self)continue
   const reach=earshot(q),dx=q.x-c.x,dz=q.z-c.z,h=Math.hypot(dx,dz)
   if(!reach||h>=reach){strides.delete(q.id);continue}
   const walked=(strides.get(q.id)||0)+q.speed*dt
   if(walked>=1.5)heard.push({kind:'step',pan:(dx*Math.cos(yaw)-dz*Math.sin(yaw))/Math.max(3,h),level:1.6*(1-h/reach)})
   strides.set(q.id,walked%1.5)
 }
 return heard.sort((a,b)=>b.level-a.level).slice(0,3)
}
// How loud the nearest fire is at `at`: full beside it, nothing past forty metres.
export function burning(burns,at){
 let near=40
 for(const f of burns||[])near=Math.min(near,Math.hypot(f.x-at.x,f.z-at.z,(f.y??0)-(at.y??0)))
 return near<40?.5*(1-near/40)**1.5:0
}
export function direction(me,q){
 const dx=q.x-me.x,dz=q.z-me.z,d=Math.hypot(dx,dz)
 return {pan:dx/Math.max(3,d),level:(sight(me,q)?1:.34)/(1+d*.23)}
}
export function cues(last=-1){
 const steps=new Map()
 let fused=false
 return (s,me)=>{
   if(s.t===last)return []
   const events=[]
   const elapsed=Math.min(5,Math.max(0,s.t-last))/20
   for(const q of s.players){
     if(q.shot&&q.shot.t>last&&s.t-q.shot.t<=3){
       const near=direction(me,q),soft=q.shot.m===1
       events.push({kind:'fire',...near,level:near.level*(soft?.3:1),rate:(guns[q.gun]?.tone||1)*(soft?1.5:1)})
       if(me===q&&q.shot.hit)events.push({kind:'hit',pan:0,level:.75})
     }
     const previous=steps.get(q.id)
     if(me===q&&previous&&q.hp){
       const outside=s.mode==='Royale'&&!q.y&&Math.hypot(q.x,q.z)>s.radius
       if(q.reload&&!previous.reload)events.push({kind:'reload',pan:0,level:.72})
       if(q.hp<previous.hp)events.push({kind:outside?'ring':'hurt',pan:outside?0:q.hurtPan??0,level:.82})
     }
     if(q.hp&&previous?.y&&!q.y)events.push({kind:'land',...direction(me,q)})
     let distance=q.hp&&!q.y&&q.speed>.2?(previous?.distance||0)+q.speed*elapsed:0
     if(distance>=1.45){
       events.push({kind:'step',...direction(me,q)})
       distance%=1.45
     }
     steps.set(q.id,{y:q.y,distance,hp:q.hp,reload:q.reload})
   }
   // A planted charge ticks faster as its fuse runs down, then thuds.
   const plot=s.sabotage
   if(plot){
     const lit=plot.charge.planted&&!plot.pause&&s.winner===null,beat=plot.clock<100?5:plot.clock<240?10:20
     if(lit&&(!fused||Math.floor(s.t/beat)>Math.floor(last/beat)))events.push({kind:fused?'hit':'charge',...direction(me,plot.charge)})
     else if(fused&&!lit&&plot.last?.how==='detonated')events.push({kind:'land',pan:0,level:1})
     fused=lit
   }
   last=s.t
   return events.sort((a,b)=>b.level-a.level).slice(0,12)
 }
}
export function effects(slider,notice){
 let context,bus,wind,windGain,active=false,events=cues()
 let driving,shower,propeller,blaze,field,volley=0,stage
 const buffers={},sources=new Set()
 function loop(name,prior,volume,rate=1){
   if(!volume){
     if(prior){prior.voice.stop();prior.voice.disconnect();prior.gain.disconnect()}
     return null
   }
   if(!prior){
     const voice=context.createBufferSource(),gain=context.createGain()
     voice.buffer=buffers[name];voice.loop=true;gain.gain.value=0
     voice.connect(gain).connect(bus);voice.start()
     prior={voice,gain}
   }
   prior.gain.gain.setTargetAtTime(volume,context.currentTime,.08)
   prior.voice.playbackRate.setTargetAtTime(rate,context.currentTime,.08)
   return prior
 }
 function stop(){
   stage=null
   driving=loop('engine',driving,0);shower=loop('rain',shower,0);propeller=loop('prop',propeller,0);blaze=loop('flame',blaze,0)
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
       for(const name of ['land','fire','hit','step','splash','wind','engine','rain','ring','reload','hurt','charge','prop','chute','blast','flame']){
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
 function update(s,p,rain=0,windLevel=p.y?.85:.10){
   if(!wind||!active)return
   shower=loop('rain',shower,rain>.02?rain*.22:0)
   windGain.gain.setTargetAtTime(windLevel,context.currentTime,.1)
   for(const event of events(s,p))play(event,rain)
 }
 function play({kind,pan,level,rate=1},rain=0){
     if(sources.size>=24)return
     const voice=context.createBufferSource(),gain=context.createGain(),stereo=context.createStereoPanner()
     voice.buffer=buffers[kind==='step'&&rain>.35?'splash':kind]
     voice.playbackRate.value=rate
     gain.gain.value=level*(kind==='step'?.36:1)
     stereo.pan.value=pan
     voice.connect(gain).connect(stereo).connect(bus)
     voice.onended=()=>{sources.delete(voice);voice.disconnect();gain.disconnect();stereo.disconnect()}
     sources.add(voice);voice.start()
 }
 const charging=new Set()
 const strides=new Map()
 function explore(dt,speed,grounded,combat,vehicle,rain,camera,fight,flight,self){
   if(!wind||!active)return
   if(fight){
     if(fight.t<volley)volley=0
     for(const shot of gunfire(fight.players,Math.max(volley,fight.t-3),camera))play(shot)
     for(const b of fight.blasts||[])if(b.t>Math.max(volley,fight.t-3)&&camera){
       const dx=b.x-camera.position.x,dz=b.z-camera.position.z,h=Math.hypot(dx,dz),yaw=camera.rotation.y
       // A fire grenade breaks with a duller, higher thump than a blast.
       play({kind:'blast',pan:(dx*Math.cos(yaw)-dz*Math.sin(yaw))/Math.max(3,h),level:(b.kind==='burn'?.7:1.6)/(1+h*.03),rate:b.kind==='burn'?1.7:1})
     }
     // The nearest fire is heard while it burns, out to forty metres.
     blaze=loop('flame',blaze,camera?burning(fight.burns,camera.position):0)
     volley=fight.t
     if(camera)for(const step of footsteps(strides,fight.players,self,camera,dt))play(step,rain)
   }else blaze=loop('flame',blaze,0)
   // A helicopter is heard by its rotor, while it has a pilot or is in the air.
   const rotor=vehicle?.fly&&(vehicle.crew?.[0]||vehicle.aloft)
   driving=loop('engine',driving,vehicle&&!vehicle.fly?(vehicle.saddle?.22:.28):0,
     (vehicle?.saddle?1.5:.85)+Math.min(2,Math.abs(vehicle?.speed||0)/12))
   // Use only the locally viewed subject's insertion state, never a hidden rival.
   const next=flight?.boarded?'board':flight?.falling?(flight.chute?'chute':'fall'):null
   propeller=loop('prop',propeller,next==='board'?.52:rotor?.4:0,rotor?1.35+Math.abs(vehicle.speed)/70+(vehicle.lift||0)/40:1)
   if(next==='chute'&&stage==='fall')play({kind:'chute',pan:0,level:.7})
   stage=next
   // Camera-relative warning as the ring starts contracting. Do not
   // repeat while a drone is already charging.
   let hurtPan=0,newest=0
   if(camera&&combat.targets)for(const target of combat.targets){
     if(target.wound>newest){
       newest=target.wound
       hurtPan=Math.sin(target.angle)
     }
     if(vehicle||!target.hp||target.timer<=0||target.timer>30){
       charging.delete(target);continue
     }
     if(!target.warning||charging.has(target))continue
     charging.add(target)
     play({kind:'charge',pan:Math.sin(target.angle),level:1/(1+target.distance*.08)})
   }
   const state=combat.state
   const t=(field?.t??0)+dt*20
   const player={id:'range',x:0,z:0,hurtPan,hp:state.hp,reload:state.reload,gun:state.held?.(),
     y:!grounded&&!vehicle?1:0,speed:vehicle||next?0:speed}
   if(field&&state.shots>field.shots)player.shot={t,hit:combat.hit>0,m:state.muzzle?.()||0}
   field={t,shots:state.shots}
   update({t,players:[player]},player,rain,next==='board'?.06:next==='chute'?.36:next==='fall'?.85:undefined)
 }
 return {update,explore,start(t){charging.clear();field=null;stage=null;volley=0;active=true;events=cues(t);setup()},pause(){active=false;stop()}}
}
