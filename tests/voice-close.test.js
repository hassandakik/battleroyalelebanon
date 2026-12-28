import test from 'node:test'
import assert from 'node:assert/strict'
import {voice} from '../src/voice.js'
// WebRTC never settles an operation whose connection closed meanwhile. The
// room loop awaits voice updates, so such a promise used to end all polling.
function world(){
 const made=[]
 const never=()=>new Promise(()=>{})
 class Peer{
   constructor(){made.push(this);this.closed=false}
   addTrack(){}
   close(){this.closed=true}
   createOffer(){return never()}
   createAnswer(){return never()}
   setLocalDescription(){return never()}
   setRemoteDescription(){return never()}
 }
 globalThis.RTCPeerConnection=Peer
 globalThis.Audio=class{play(){return Promise.resolve()}}
 Object.defineProperty(globalThis,'navigator',{configurable:true,value:{mediaDevices:{getUserMedia:async()=>{
   const track={stop(){}}
   return {getTracks:()=>[track],getAudioTracks:()=>[track]}
 }}}})
 return made
}
const soon=p=>Promise.race([p.then(()=>'settled'),new Promise(r=>setTimeout(()=>r('stuck'),200))])
const row=id=>({id,voice:true})
test('Turning the microphone off releases an unfinished offer',async()=>{
 const made=world(),states=[],mic=voice(()=>{},s=>states.push(s))
 await mic.start()
 const update=mic.update('P1',[row('P1'),row('P2')],[])
 await new Promise(r=>setImmediate(r))
 mic.stop()
 assert.equal(await soon(update),'settled')
 assert.ok(made[0].closed)
 assert.equal(states.at(-1),'Microphone off')
})
test('Closing one peer releases an unfinished answer and keeps later peers',async()=>{
 const made=world(),mic=voice(()=>{},()=>{})
 await mic.start()
 const offer={type:'voice',from:'P1',kind:'offer',sdp:'x'}
 const update=mic.update('P2',[row('P1'),row('P2')],[offer])
 await new Promise(r=>setImmediate(r))
 mic.close('P1')
 assert.equal(await soon(update),'settled')
 const again=mic.update('P2',[row('P1'),row('P2')],[offer])
 await new Promise(r=>setImmediate(r))
 assert.equal(made.length,2)
 assert.equal(made[1].closed,false)
 mic.stop();assert.equal(await soon(again),'settled')
})
