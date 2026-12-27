import test from 'node:test'
import assert from 'node:assert/strict'
import {controls} from '../src/input.js'
import {dropView} from '../src/drill.js'

test('drop view levels smoothly, hands pitch to the player on drag and resets on a new approach',t=>{
 const canvas={setPointerCapture(){}},camera={rotation:{set(p,y){this.x=p;this.y=y}}}
 globalThis.document={querySelector:()=>({firstElementChild:{style:{}}})}
 globalThis.addEventListener=()=>{}
 t.after(()=>{delete globalThis.document;delete globalThis.addEventListener})
 const input=controls(canvas,()=>true,()=>2)
 const angle=height=>{input.orient(camera,dropView(height));return camera.rotation.x}
 input.face(1)
 let last=angle(170)
 assert.ok(last<-.75&&last>-.95)
 for(let i=169;i>=0;i--){
   const next=angle(i)
   assert.ok(next>=last&&next-last<.012)
   last=next
 }
 assert.equal(last,-.19)
 input.face(2)
 const initial=angle(150)
 canvas.onpointerdown({pointerId:1,clientX:10,clientY:50})
 canvas.onpointermove({pointerId:1,clientX:10,clientY:30})
 const manual=angle(110)
 assert.ok(manual>initial&&manual-initial<.03)
 assert.equal(angle(0),manual)
 input.clear(true)
 assert.equal(angle(0),0)
 input.face(1)
 assert.equal(angle(150),initial)
 assert.equal(camera.rotation.y,1)
})

test('scoped mouse and touch corrections preserve centre-screen travel on both axes',async t=>{
 const {normalFov,opticFov,lookScale}=await import('../src/sight.js')
 const events={}
 globalThis.document={querySelector:()=>({firstElementChild:{style:{}}})}
 globalThis.addEventListener=(name,fn)=>events[name]=fn
 t.after(()=>{delete globalThis.document;delete globalThis.addEventListener})
 assert.equal(lookScale(normalFov),1)
 for(const locked of [false,true]){
   const canvas={setPointerCapture(){}},camera={rotation:{set(x,y){this.x=x;this.y=y}}}
   const input=controls(canvas,()=>true,()=>2*lookScale(camera.fov))
   document.pointerLockElement=locked?canvas:null
   for(const fov of [normalFov,opticFov,normalFov]){
     input.clear(true)
     camera.fov=fov
     if(locked)events.mousemove({movementX:10,movementY:-10})
     else{
       canvas.onpointerdown({pointerId:1,clientX:0,clientY:0})
       canvas.onpointermove({pointerId:1,clientX:10,clientY:-10})
     }
     input.orient(camera)
     const travel=Math.tan(camera.rotation.x)/Math.tan(fov*Math.PI/360)
     assert.ok(Math.abs(travel-Math.tan(.011)/Math.tan(normalFov*Math.PI/360))<1e-6)
     assert.equal(camera.rotation.x,-camera.rotation.y)
   }
 }
})
