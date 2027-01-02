import test from 'node:test'
import assert from 'node:assert/strict'
import {normalFov,opticFov,scopeFov,lookScale,lenses} from '../src/sight.js'
import {lockMouse} from '../src/recovery.js'
import {controls} from '../src/input.js'
import {keep,edge} from '../src/arrange.js'
import {finale,finaleSeconds} from '../src/finale.js'
import {bodyHits as struck} from '../src/spatter.js'

const half=fov=>Math.tan(fov*Math.PI/360)
test('the field of view setting keeps the standard lenses and the optic and scope magnification',()=>{
 // The red dot and the 6× scope came later; the first three keep their values.
 const three=l=>({normal:l.normal,optic:l.optic,scope:l.scope})
 assert.deepEqual(three(lenses()),{normal:normalFov,optic:opticFov,scope:scopeFov})
 assert.deepEqual(three(lenses('70')),{normal:normalFov,optic:opticFov,scope:scopeFov},'the saved slider value is text')
 for(const base of [60,70,100]){const l=lenses(base);assert.deepEqual([1,1.5,2,4,6].map(l.at),[l.normal,l.dot,l.optic,l.scope,l.long]);assert.ok(l.long<l.scope&&l.scope<l.optic&&l.optic<l.dot&&l.dot<l.normal)}
 for(const base of [60,85,100]){
   const l=lenses(base)
   assert.equal(l.normal,base)
   assert.ok(Math.abs(half(base)/half(l.optic)-half(normalFov)/half(opticFov))<1e-9,'optic '+base)
   assert.ok(Math.abs(half(base)/half(l.scope)-half(normalFov)/half(scopeFov))<1e-9,'scope '+base)
   // Aiming through a lens turns the view as far on screen as it did before.
   assert.equal(lookScale(base,base),1)
   assert.ok(Math.abs(lookScale(l.optic,base)-lookScale(opticFov))<1e-9)
 }
 assert.equal(lenses(20).normal,60);assert.equal(lenses(170).normal,100);assert.equal(lenses('x').normal,normalFov)
 assert.equal(lookScale(normalFov),1);assert.ok(Math.abs(lookScale(opticFov)-half(opticFov)/half(normalFov))<1e-12)
})
test('raw mouse input is asked for only when wanted, and falls back to an ordinary lock',async()=>{
 const asked=[]
 const canvas=answer=>({requestPointerLock(options){asked.push(options);return answer(options)}})
 lockMouse(canvas(()=>Promise.resolve()),false)
 assert.deepEqual(asked,[undefined])
 asked.length=0
 lockMouse(canvas(()=>Promise.resolve()),true)
 assert.deepEqual(asked,[{unadjustedMovement:true}])
 // Unsupported: the same canvas is locked again without the option.
 asked.length=0
 lockMouse(canvas(o=>o?Promise.reject(Object.assign(Error('no'),{name:'NotSupportedError'})):Promise.resolve()),true)
 await new Promise(r=>setTimeout(r))
 assert.deepEqual(asked,[{unadjustedMovement:true},undefined])
 // A refusal for any other reason is not retried, and nothing is thrown.
 asked.length=0
 lockMouse(canvas(()=>Promise.reject(Object.assign(Error('no'),{name:'NotAllowedError'}))),true)
 await new Promise(r=>setTimeout(r))
 assert.equal(asked.length,1)
 // An old browser that throws on the option, or returns nothing.
 asked.length=0
 lockMouse(canvas(o=>{if(o)throw TypeError('bad')}),true)
 assert.deepEqual(asked,[{unadjustedMovement:true},undefined])
 lockMouse({requestPointerLock(){}},true);lockMouse({},true)
 // Without a page the default is an ordinary lock.
 asked.length=0;lockMouse(canvas(()=>undefined));assert.deepEqual(asked,[undefined])
})
test('invert look flips only the vertical axis, for the mouse and the controller',t=>{
 const surface=()=>Object.assign(new EventTarget(),{firstElementChild:{style:{}},setPointerCapture(){}})
 const events={}
 globalThis.document={querySelector:surface}
 globalThis.addEventListener=(name,fn)=>{(events[name]??=[]).push(fn)}
 t.after(()=>{delete globalThis.document;delete globalThis.addEventListener})
 const run=inverted=>{
   for(const k of Object.keys(events))delete events[k]
   const canvas={setPointerCapture(){}},camera={rotation:{set(x,y){this.x=x;this.y=y}}}
   const input=controls(canvas,()=>true,()=>2,()=>inverted)
   document.pointerLockElement=canvas
   for(const move of events.mousemove)move({movementX:30,movementY:40,buttons:0})
   input.orient(camera)
   return [camera.rotation.x,camera.rotation.y]
 }
 const [pitch,yaw]=run(false),[flipped,same]=run(true)
 assert.ok(pitch<0,'mouse down looks down')
 assert.equal(flipped,-pitch);assert.equal(same,yaw)
})
test('a moved button stays out of the free space kept at either edge',()=>{
 const r={left:700,right:780,top:300,bottom:380,width:80,height:80}
 // The strips join the display's own safe areas: left, top, right, bottom.
 const strips=[30,0,40,0]
 assert.deepEqual(keep(r,500,0,800,400,[0,0,0,0]),[20,0])
 assert.deepEqual(keep(r,500,0,800,400,strips),[-20,0],'the right strip holds it 40 px in')
 assert.deepEqual(keep(r,-5000,0,800,400,strips),[-670,0],'the left strip holds it 30 px in')
 assert.deepEqual(keep(r,-50,-40,800,400,strips),[-50,-40],'a place clear of both strips is kept exactly')
 assert.deepEqual(keep({left:10,right:790,top:0,bottom:40,width:780,height:40},30,5,800,400,strips),[-5,5],'too wide for what is left: centred between the strips')
 // The setting is capped so a small phone keeps room for both thumbs.
 assert.equal(edge('60',1000),60);assert.equal(edge(60,844),844*.07);assert.equal(edge(60,320),320*.04);assert.equal(edge(60,480),480*.04);assert.equal(edge(undefined,400),0);assert.equal(edge(-8,400),0)
 assert.equal(edge(60,844,390),844*.07);assert.equal(edge(60,640,360),26);assert.equal(edge(60,480,300),0);assert.equal(edge(8,640,360),8)
})
test('the slow-motion finish is offline, for a win, optional, and only changes the picture rate',()=>{
 const won={won:true},lost={won:false},offline={link:null},room={link:{}}
 const f=finale()
 assert.equal(f.hold(offline,won,1000,true,false),true)
 assert.equal(f.rate(1000),.25)
 assert.equal(f.hold(offline,won,1000+finaleSeconds*500,true,false),true)
 assert.equal(f.rate(1000+finaleSeconds*500),.25)
 const late=1000+finaleSeconds*1000*.9
 assert.ok(f.rate(late)>.25&&f.rate(late)<1,'eases back to full speed')
 assert.equal(f.hold(offline,won,1000+finaleSeconds*1000,true,false),false)
 assert.equal(f.rate(1000+finaleSeconds*1000),1)
 // Decided once: it cannot start again for the same match.
 assert.equal(f.hold(offline,won,999999,true,false),false)
 for(const [fight,result,wanted,calm,why] of [[room,won,true,false,'a room is never slowed'],[offline,lost,true,false,'only a win'],[offline,won,false,false,'turned off'],[offline,won,true,true,'reduced motion']]){
   const g=finale()
   assert.equal(g.hold(fight,result,0,wanted,calm),false,why)
   assert.equal(g.rate(0),1,why)
 }
 const again=finale()
 assert.equal(again.hold(offline,won,0,true,false),true);again.clear();assert.equal(again.rate(1),1)
})
test('hit puffs appear where a shot met a rival, once, and never for a miss or the viewer',()=>{
 const me={id:'You',team:0,x:0,y:0,z:0,hp:100}
 const foe={id:'Dana',team:1,bot:true,x:10,y:2,z:5,hp:100},mate={id:'Rami',team:0,bot:true,x:3,y:0,z:0,hp:100}
 const all=[me,foe,mate],seen=new Map()
 assert.deepEqual(struck(all,seen,me),[])
 // A bot's hit lands on the chest; its miss passes at least 0.4 m above.
 mate.shot={x:10,y:3.1,z:5,t:7,hit:true}
 assert.deepEqual(struck(all,seen,me),[{x:10,y:3.1,z:5}])
 assert.deepEqual(struck(all,seen,me),[],'one puff per shot')
 mate.shot={x:10.05,y:3.55,z:5,t:9}
 assert.deepEqual(struck(all,seen,me),[],'a miss over the head')
 mate.shot={x:10,y:3.1,z:5,t:11,hit:false}
 assert.deepEqual(struck(all,seen,me),[],'a shot marked as a miss')
 // In a room the flag is not sent: the place alone decides, crouched too.
 foe.duck=true;mate.shot={x:10,y:2.7,z:5,t:13}
 assert.equal(struck(all,seen,me).length,1)
 foe.duck=false
 // A person's shot ends on the figure, head included.
 const person={id:'Sam',team:0,bot:false,x:1,y:0,z:1,hp:100,shot:{x:10.2,y:3.75,z:5.1,t:4}}
 assert.equal(struck([me,foe,person],new Map(),me).length,1)
 person.shot={x:14,y:3,z:9,t:5}
 assert.equal(struck([me,foe,person],new Map(),me).length,0,'a shot that ended on a wall behind')
 // Shots at the viewer, at squad mates, at people in the air or unseen draw nothing.
 foe.shot={x:0,y:1.1,z:0,t:3,hit:true}
 assert.deepEqual(struck(all,new Map(),me),[])
 assert.equal(struck(all,new Map(),null).length,1,'seen on a squad mate one is watching')
 foe.shot=null;mate.shot={x:10,y:3.1,z:5,t:20,hit:true}
 for(const veil of [{air:true},{hidden:true},{team:0}]){
   assert.deepEqual(struck([me,{...foe,...veil},mate],new Map(),me),[])
 }
})
