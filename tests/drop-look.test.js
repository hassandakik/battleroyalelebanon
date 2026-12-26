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
