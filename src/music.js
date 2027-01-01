// Original music made in code: a short looping menu theme and a calmer bed
// for the match. The notes below are the whole score; every sound is an
// oscillator or a burst of noise. No audio files and no existing tune.
// A note is [beat, pitch, beats]. Pitches are MIDI numbers; 62 is the D above middle C.
export const themes={
 // "Cedar road": eight bars in D, on a scale with a lowered second and a raised third.
 menu:{bpm:96,beats:32,parts:[
   {voice:'pluck',gain:.16,notes:[
     [0,62,1],[1,63,.5],[1.5,66,.5],[2,67,1],[3,66,.5],[3.5,63,.5],
     [4,62,1.5],[5.5,69,.5],[6,67,.5],[6.5,66,.5],[7,63,1],
     [8,67,1],[9,69,.5],[9.5,70,.5],[10,69,1],[11,67,.5],[11.5,66,.5],
     [12,67,.5],[12.5,66,.5],[13,63,.5],[13.5,62,2],
     [16,70,1],[17,69,.5],[17.5,70,.5],[18,72,1],[19,70,.5],[19.5,69,.5],
     [20,72,.75],[20.75,74,.75],[21.5,72,.5],[22,70,1],[23,69,1],
     [24,67,.5],[24.5,69,.5],[25,67,.5],[25.5,66,.5],[26,63,1],[27,66,.5],[27.5,63,.5],
     [28,62,3]]},
   {voice:'bass',gain:.2,notes:[38,38,43,38,46,48,38,38].flatMap((root,bar)=>[[bar*4,root,1.5],[bar*4+2,root+7,1],[bar*4+3.5,root+12,.5]])},
   {voice:'pad',gain:.05,notes:[[0,50,8],[0,57,8],[8,55,4],[8,62,4],[12,50,4],[12,57,4],[16,58,4],[16,65,4],[20,60,4],[20,67,4],[24,50,8],[24,57,8]]},
   // A hand-drum figure: two low strokes and three light ones to the bar.
   {voice:'dum',gain:.3,notes:Array.from({length:8},(_,bar)=>[[bar*4,0,.5],[bar*4+2,0,.5]]).flat()},
   {voice:'tak',gain:.1,notes:Array.from({length:8},(_,bar)=>[[bar*4+.5,0,.25],[bar*4+1.5,0,.25],[bar*4+3,0,.25]]).flat()}
 ]},
 // "Dust": a slow drone with a few far notes, quiet enough to hear footsteps over.
 match:{bpm:60,beats:32,parts:[
   {voice:'pad',gain:.07,notes:[[0,50,8],[0,57,8],[8,50,8],[8,58,8],[16,48,8],[16,55,8],[24,50,8],[24,57,8]]},
   {voice:'pluck',gain:.07,notes:[[2,74,2],[6,72,1.5],[10,70,2],[14,69,2],[19,67,1.5],[21,66,1],[22,67,2],[28,62,3]]},
   {voice:'dum',gain:.12,notes:[[0,0,.5],[16,0,.5]]}
 ]}
}
export const hertz=pitch=>440*2**((pitch-69)/12)
// Every note of a looping theme that starts in [from, to) seconds, counted from
// the start of the first loop: {at, length, voice, gain, pitch}.
export function due(theme,from,to){
 const beat=60/theme.bpm,loop=theme.beats*beat,out=[]
 if(!(to>from))return out
 for(const part of theme.parts)for(const [b,pitch,len] of part.notes){
   const offset=b*beat
   // The same sum decides both ends, so a note on a boundary is played exactly once.
   for(let k=Math.max(0,Math.floor((from-offset)/loop)-1);offset+k*loop<to;k++)
     if(offset+k*loop>=from)out.push({at:offset+k*loop,length:len*beat,voice:part.voice,gain:part.gain,pitch})
 }
 return out.sort((a,b)=>a.at-b.at)
}
// Plays the theme `scene()` asks for ('menu', 'match' or null for silence) at
// the slider's volume. The slider starts at zero, and until it is raised no
// audio context or timer exists.
export function music(slider,readout,scene,{Context=globalThis.AudioContext||globalThis.webkitAudioContext,every=globalThis.setInterval,cancel=globalThis.clearInterval,page=globalThis.document,listen=globalThis.addEventListener}={}){
 const ahead=.6
 let context=null,master=null,bus=null,soft=null,playing=null,origin=0,cursor=0,timer=null,hiss=null,woken=false
 const level=()=>Math.max(0,Math.min(100,+slider.value||0))/100
 function strike({at,length,voice,gain,pitch},start){
   const t=start+at,out=context.createGain()
   // Strings go through a soft filter; the pad and the drum are already round.
   out.connect(voice==='pluck'||voice==='bass'?soft:bus)
   let source
   if(voice==='tak'){
     source=context.createBufferSource();source.buffer=hiss
     const edge=context.createBiquadFilter();edge.type='highpass';edge.frequency.value=2600
     source.connect(edge).connect(out)
     out.gain.setValueAtTime(gain,t);out.gain.exponentialRampToValueAtTime(.0001,t+.07)
     source.start(t);source.stop(t+.09)
   }else{
     source=context.createOscillator()
     source.connect(out)
     if(voice==='dum'){
       source.type='sine';source.frequency.setValueAtTime(118,t);source.frequency.exponentialRampToValueAtTime(52,t+.16)
       out.gain.setValueAtTime(gain,t);out.gain.exponentialRampToValueAtTime(.0001,t+.3)
       length=.32
     }else if(voice==='pad'){
       source.type='sine';source.frequency.value=hertz(pitch)
       out.gain.setValueAtTime(.0001,t);out.gain.linearRampToValueAtTime(gain,t+length*.35)
       out.gain.linearRampToValueAtTime(gain*.8,t+length*.8);out.gain.linearRampToValueAtTime(.0001,t+length+.4)
       length+=.45
     }else{
       // A plucked string: a bright start that dies away.
       source.type=voice==='bass'?'triangle':'sawtooth';source.frequency.value=hertz(pitch)
       out.gain.setValueAtTime(.0001,t);out.gain.linearRampToValueAtTime(voice==='bass'?gain:gain*.5,t+.012)
       out.gain.exponentialRampToValueAtTime(.0001,t+Math.max(.25,length*1.15))
       length=Math.max(.27,length*1.15+.02)
     }
     source.start(t);source.stop(t+length)
   }
   source.onended=()=>{source.disconnect();out.disconnect()}
 }
 function hush(){
   if(bus){
     const old=bus,filter=soft
     old.gain.setTargetAtTime(0,context.currentTime,.12)
     setTimeout(()=>{filter.disconnect();old.disconnect()},900)
   }
   bus=null;playing=null
 }
 function tick(){
   if(!context)return
   const want=level()&&!page?.hidden?scene():null
   if(want!==playing){
     hush()
     if(want&&themes[want]){
       bus=context.createGain();bus.gain.value=1;bus.connect(master)
       soft=context.createBiquadFilter();soft.type='lowpass';soft.frequency.value=2200;soft.connect(bus)
       playing=want;origin=context.currentTime+.08;cursor=0
     }
   }
   if(!playing||context.state!=='running')return
   const to=context.currentTime+ahead-origin
   if(to<=cursor)return
   for(const note of due(themes[playing],cursor,to))strike(note,origin)
   cursor=to
 }
 // A browser starts audio only after the player has touched the page.
 function wake(){if(context?.state==='suspended')context.resume().catch(()=>{})}
 function refresh(){
   const v=level()
   readout.textContent=v?Math.round(v*100)+'%':'Off'
   if(!v){
     if(timer!==null){cancel(timer);timer=null}
     if(context){hush();master.gain.value=0}
     return
   }
   try{
     if(!context){
       if(!Context)throw Error('No audio')
       context=new Context()
       master=context.createGain();master.connect(context.destination)
       const n=Math.floor(context.sampleRate*.1)
       hiss=context.createBuffer(1,n,context.sampleRate)
       const data=hiss.getChannelData(0)
       let seed=961
       for(let i=0;i<n;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;data[i]=seed/2147483648-1}
     }
     master.gain.value=v*1.1
     wake()
     if(!woken){woken=true;for(const type of ['pointerdown','keydown'])listen?.(type,wake)}
     if(timer===null)timer=every(tick,200)
     tick()
   }catch{
     slider.value=0;readout.textContent='Sound unavailable'
     if(timer!==null){cancel(timer);timer=null}
   }
 }
 slider.oninput=refresh
 return {refresh,tick,get playing(){return playing}}
}
