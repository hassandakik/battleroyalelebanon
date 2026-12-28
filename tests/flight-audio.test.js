import test from 'node:test'
import assert from 'node:assert/strict'
import {effects} from '../src/effects.js'

test('insertion loops, opening cue and pause use only the current subject',t=>{
 const old=globalThis.AudioContext,voices=[]
 const param=()=>({value:0,setTargetAtTime(value){this.value=value}})
 function node(){return {connect(v){return v},disconnect(){}}}
 globalThis.AudioContext=class{
   sampleRate=1000;state='running';currentTime=0;destination=node()
   createGain(){return {...node(),gain:param()}}
   createStereoPanner(){return {...node(),pan:param()}}
   createBuffer(channels,length,rate){return {length,copyToChannel(){}}}
   createBufferSource(){
     const voice={...node(),playbackRate:param(),start(){voices.push(this)},stop(){this.stopped=true;this.onended?.()}}
     return voice
   }
 }
 t.after(()=>{globalThis.AudioContext=old})
 const slider={value:'25'},notice={}
 const audio=effects(slider,notice)
 const combat={state:{hp:100,reload:0,shots:0}}
 const draw=flight=>audio.explore(.05,0,false,combat,null,0,{position:{},rotation:{y:0}},null,flight)
 const prop=()=>voices.filter(v=>v.buffer.length===2000&&v.loop)
 const parachute=()=>voices.filter(v=>v.buffer.length===420&&!v.loop)
 audio.start(-1)
 draw({boarded:true,falling:true})
 assert.equal(prop().length,2,'wind plus one propeller loop')
 draw({boarded:true,falling:true})
 assert.equal(prop().length,2)
 draw({falling:true})
 assert.ok(prop()[1].stopped)
 draw({falling:true,chute:true})
 draw({falling:true,chute:true})
 assert.equal(parachute().length,1)
 audio.pause()
 assert.ok(voices.every(v=>v.stopped))
 draw({boarded:true})
 assert.equal(prop().length,2)
 audio.start(-1)
 draw({falling:true,chute:true})
 assert.equal(parachute().length,1,'resume in chute must not replay the opening cue')
 draw({falling:true})
 slider.value='0';slider.oninput()
 assert.ok(voices.every(v=>v.stopped),'mute also shuts down all loops')
 slider.value='25';slider.oninput()
 draw({falling:true,chute:true})
 assert.equal(parachute().length,1,'unmute during descent must not replay a missed opening cue')
})

test('extended chute chase keeps the lens clear of the canopy and obeys collision retraction',async()=>{
 const {PerspectiveCamera,Vector3}=await import('three/webgpu')
 const {chase}=await import('../src/actor.js')
 const camera=new PerspectiveCamera()
 const view=chase([],()=>100)
 camera.position.set(0,1.565,0)
 camera.rotation.set(-.4,0,0,'YXZ')
 assert.equal(view(camera,undefined,1),true)
 assert.ok(Math.hypot(camera.position.x,camera.position.z)>6)
 const heading=camera.getWorldDirection(new Vector3())
 // The canopy is centered 3.5 m above the feet. The center ray must
 // pass below the cloth, leaving the landing approach legible.
 const distance=-camera.position.z/heading.z
 assert.ok(distance>0 && camera.position.y+heading.y*distance<3.5)
 const blocked=chase([],()=>.5)
 camera.position.set(0,1.565,0)
 assert.equal(blocked(camera,undefined,1),false)
 assert.equal(camera.position.z,0)
})
