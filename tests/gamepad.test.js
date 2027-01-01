import test from 'node:test'
import assert from 'node:assert/strict'
import {controls,gamepad,deadzone} from '../src/input.js'

const surface=()=>Object.assign(new EventTarget(),{firstElementChild:{style:{}},setPointerCapture(){}})
const pad=(axes=[0,0,0,0],down=[])=>({index:0,id:'Primary',connected:true,mapping:'standard',axes,buttons:Array.from({length:17},(_,i)=>({pressed:down.includes(i)}))})

test('a standard controller moves, looks, jumps once per press and runs on a full push',t=>{
 globalThis.document={querySelector:()=>surface()}
 const events=new EventTarget()
 globalThis.addEventListener=events.addEventListener.bind(events)
 const old=Object.getOwnPropertyDescriptor(globalThis,'navigator')
 let pads=[]
 Object.defineProperty(globalThis,'navigator',{configurable:true,value:{getGamepads:()=>pads}})
 t.after(()=>{delete globalThis.document;delete globalThis.addEventListener;if(old)Object.defineProperty(globalThis,'navigator',old);else delete globalThis.navigator})
 let active=true
 const input=controls(surface(),()=>active,()=>2)
 assert.equal(gamepad(),null)
 assert.deepEqual(input.sample(),{a:0,b:0,run:false,yaw:0,jump:false})
 // Unmapped or disconnected devices are ignored.
 pads=[null,{...pad([1,1,1,1]),mapping:''},{...pad([1,1,1,1]),connected:false}]
 assert.equal(gamepad(),null)
 assert.equal(deadzone(.1),0);assert.equal(deadzone(-.1),0);assert.equal(deadzone(1),1);assert.equal(deadzone(-1),-1)
 assert.ok(Math.abs(deadzone(.59)-.5)<1e-9)
 // Stick drift inside the dead zone does nothing.
 pads=[pad([.1,-.12,.15,.05])]
 assert.deepEqual(input.sample(),{a:0,b:0,run:false,yaw:0,jump:false})
 pads=[pad([.59,-.59,0,0])]
 let c=input.sample()
 assert.deepEqual([c.a,c.b,c.run],[.5,-.5,false])
 pads=[pad([0,-1,0,0])]
 c=input.sample();assert.deepEqual([c.a,c.b,c.run],[0,-1,true])
 pads=[pad([0,-.5,0,0],[10])]
 assert.equal(input.sample().run,true,'L3 runs')
 // The right stick turns right for +x and never changes movement.
 pads=[pad([0,0,1,0])]
 c=input.sample();assert.ok(c.yaw<0&&c.a===0&&c.b===0)
 const turned=c.yaw
 pads=[pad([0,0,-1,0])];assert.ok(input.sample().yaw>turned)
 // A is one jump per press.
 pads=[pad([0,0,0,0],[0])]
 assert.equal(input.sample().jump,true);assert.equal(input.sample().jump,false)
 pads=[pad()];assert.equal(input.sample().jump,false)
 pads=[pad([0,0,0,0],[0])];assert.equal(input.sample().jump,true)
 // Nothing is read while the game is not active.
 active=false;pads=[pad([1,1,1,1],[0])]
 const before=input.yaw()
 c=input.sample();assert.deepEqual([c.a,c.b,c.run,c.yaw],[0,0,false,before])
 active=true
 assert.deepEqual(input.sample(),{a:0,b:0,run:false,yaw:before,jump:false})
 pads=[pad()];assert.equal(input.sample().jump,false)
 pads=[pad([0,0,0,0],[0])];assert.equal(input.sample().jump,true)
 input.clear()
 pads=[pad([0,-1,1,0],[0])]
 assert.deepEqual(input.sample(),{a:0,b:0,run:false,yaw:before,jump:false},'clear blocks held axes and buttons')
 pads=[pad([.03,0,.15,0])];assert.equal(input.sample().jump,false,'neutral permits ordinary stick drift')
 pads=[pad([0,0,0,0],[0])];assert.equal(input.sample().jump,true)
 const disconnected=Object.assign(new Event('gamepaddisconnected'),{gamepad:pads[0]})
 events.dispatchEvent(disconnected)
 assert.equal(input.sample().jump,false,'even a same-slot reconnect needs neutral')
 pads=[pad()];assert.equal(input.sample().jump,false)
 pads=[{...pad([0,-1,0,0],[0]),index:1,id:'Replacement'}]
 assert.deepEqual(input.sample(),{a:0,b:0,run:false,yaw:before,jump:false})
 pads=[{...pad(),index:1,id:'Replacement'}];assert.equal(input.sample().jump,false)
 pads=[{...pad([0,-1,0,0],[0]),index:1,id:'Replacement'}]
 c=input.sample();assert.deepEqual([c.b,c.run,c.jump],[-1,true,true])
 globalThis.navigator.getGamepads=()=>{throw new DOMException('Gamepad access disabled','SecurityError')}
 assert.equal(gamepad(),null)
 assert.deepEqual(input.sample(),{a:0,b:0,run:false,yaw:before,jump:false})
})
