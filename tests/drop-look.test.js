import test from 'node:test'
import assert from 'node:assert/strict'
import {controls} from '../src/input.js'
import {dropView} from '../src/drill.js'

function surface(){
 return Object.assign(new EventTarget(),{
   firstElementChild:{style:{}},
   setPointerCapture(id){this.captured=id}
 })
}
test('Jump accepts keyboard and assistive activation without repeating a pointer press',t=>{
 const jump=surface()
 globalThis.document={querySelector:id=>id==='#jump'?jump:surface()}
 globalThis.addEventListener=()=>{}
 t.after(()=>{delete globalThis.document;delete globalThis.addEventListener})
 let active=true
 const input=controls(surface(),()=>active,()=>2)
 jump.onclick?.({detail:0})
 assert.equal(input.sample().jump,true)
 assert.equal(input.sample().jump,false)
 jump.onpointerdown({button:2})
 assert.equal(input.sample().jump,false)
 jump.onpointerdown({button:0})
 assert.equal(input.sample().jump,true)
 jump.onclick?.({detail:1})
 assert.equal(input.sample().jump,false)
 jump.hasPointerCapture=id=>id===3
 let released
 jump.releasePointerCapture=id=>{released=id}
 for(const pointerType of ['mouse','pen']){
   released=undefined
   const move=(button,buttons)=>jump.onpointermove({button,buttons,pointerType,pointerId:3,currentTarget:jump})
   move(-1,2)
   assert.equal(released,3)
   assert.equal(input.sample().jump,false)
   move(0,3)
   assert.equal(input.sample().jump,true)
   move(-1,3);move(2,1);move(0,2)
   assert.equal(input.sample().jump,false)
 }
 active=false
 jump.onclick?.({detail:0})
 assert.equal(input.sample().jump,false)
})

test('Field movement works with keyboard focus on an action button',t=>{
 const events={}
 globalThis.document={querySelector:surface}
 globalThis.addEventListener=(name,fn)=>events[name]=fn
 t.after(()=>{delete globalThis.document;delete globalThis.addEventListener})
 let active=true,prevented=false
 const input=controls(surface(),()=>active,()=>2)
 const press=(code,focused=true)=>events.keydown({
   code,target:{closest:()=>focused},preventDefault(){prevented=true}
 })
 press('KeyW');press('ShiftLeft');press('Space')
 assert.deepEqual(input.sample(),{a:0,b:-1,run:true,yaw:0,jump:false})
 assert.equal(prevented,false,'Space on the focused button keeps its native activation')
 events.keyup({code:'KeyW'});events.keyup({code:'ShiftLeft'})
 press('Space',false)
 assert.deepEqual(input.sample(),{a:0,b:0,run:false,yaw:0,jump:true})
 assert.equal(prevented,true,'Space outside the focused button belongs to the field')
 active=false
 press('KeyD');press('Space')
 assert.deepEqual(input.sample(),{a:0,b:0,run:false,yaw:0,jump:false})
})

test('drop view levels smoothly, hands pitch to the player on drag and resets on a new approach',t=>{
 const canvas={setPointerCapture(){}},camera={rotation:{set(p,y){this.x=p;this.y=y}}}
 globalThis.document={querySelector:surface}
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
 canvas.onpointerdown({currentTarget:canvas,pointerId:1,clientX:10,clientY:50})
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
 globalThis.document={querySelector:surface}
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
       canvas.onpointerdown({currentTarget:canvas,pointerId:1,clientX:0,clientY:0})
       canvas.onpointermove({pointerId:1,clientX:10,clientY:-10})
     }
     input.orient(camera)
     const travel=Math.tan(camera.rotation.x)/Math.tan(fov*Math.PI/360)
     assert.ok(Math.abs(travel-Math.tan(.011)/Math.tan(normalFov*Math.PI/360))<1e-6)
     assert.equal(camera.rotation.x,-camera.rotation.y)
   }
 }
})

test('trigger drag follows the first owner and releases on cancellation or lost capture',t=>{
 const canvas=surface(),fire=surface()
 globalThis.document={querySelector:id=>id==='#trigger'?fire:surface()}
 globalThis.addEventListener=()=>{}
 t.after(()=>{delete globalThis.document;delete globalThis.addEventListener})
 const input=controls(canvas,()=>true,()=>2)
 const press=id=>input.beginLook({currentTarget:fire,pointerId:id,clientX:40,clientY:0})
 const drag=id=>fire.onpointermove({pointerId:id,clientX:50,clientY:0})
 press(1);press(2)
 assert.equal(fire.captured,1)
 drag(2)
 assert.equal(input.yaw(),0)
 drag(1)
 assert.equal(input.yaw(),-.011)
 fire.onpointercancel({pointerId:1})
 press(3);drag(3)
 assert.equal(input.yaw(),-.022)
 fire.dispatchEvent(Object.assign(new Event('lostpointercapture'),{pointerId:3}))
 canvas.onpointerdown({currentTarget:canvas,pointerId:4,clientX:40,clientY:0})
 canvas.onpointermove({pointerId:4,clientX:50,clientY:0})
 assert.equal(input.yaw(),-.033)
})

test('parachute haze uses actual roof clearance and returns continuously at touchdown',async()=>{
 const {ready,simulation}=await import('../src/physics.js')
 const {landingHeight,dropMist}=await import('../src/drill.js')
 await ready
 const sim=simulation([[0,-.5,0,60,1,60],[0,8,0,12,16,12]])
 try{
   const ground=()=>0
   assert.ok(Math.abs(landingHeight(sim,{x:0,y:41.9,z:0},ground)-25)<1e-4)
   assert.ok(Math.abs(landingHeight(sim,{x:15,y:25.9,z:0},ground)-25)<1e-4)
   const near=landingHeight(sim,{x:0,y:16.91,z:0},ground)
   assert.ok(near<.011&&dropMist(near)<1e-6)
   assert.ok(dropMist(landingHeight(sim,{x:100,y:25.9,z:100},ground))>.499)
 }finally{sim.dispose()}
})
