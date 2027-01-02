import test from 'node:test'
import assert from 'node:assert/strict'
import {actor} from '../src/actor.js'
import {canopy} from '../src/arena.js'
import {blank,readRecord,credit,journal} from '../src/practice.js'
import {sample,direction,cues} from '../src/effects.js'

const round=(winner=2,kills=1,mode='Royale',id='You')=>({players:[{team:2,kills,id}],winner,mode})
test('overhead rig keeps weighted skin, canopy keeps all twelve cords within budget',()=>{
 const body=actor([],true).model,full=actor().model
 const geometry=body.geometry
 assert.equal(full.geometry.index.count/3,16308)
 assert.ok(geometry.index.count/3<=4000)
 assert.deepEqual(body.skeleton.bones.map(b=>b.name),full.skeleton.bones.map(b=>b.name))
 const weights=geometry.attributes.skinWeight
 for(let i=0;i<weights.count;i++)
   assert.ok(Math.abs(weights.getX(i)+weights.getY(i)+weights.getZ(i)+weights.getW(i)-1)<1e-5)
 const sail=canopy()
 assert.equal(sail.children.length,2)
 assert.ok(sail.children[0].material.vertexColors)
 assert.equal(sail.children[1].geometry.attributes.position.count,24)
})
test('local practice separates modes, rejects incomplete and room results, bounds history',()=>{
 const b=blank()
 for(const s of [round(null),round(2,-1),round(2,3,'FFA','P1'),round(2,3,'unknown')])
   assert.equal(credit(b,s),b)
 let data=credit(b,round())
 assert.equal(b.xp,0)
 assert.equal(data.xp,70)
 data=credit(data,round(-1,2,'TDM'))
 data=credit(data,round(1,0,'FFA'))
 assert.deepEqual(data.history.map(r=>r.result),['Loss','Draw','Win'])
 assert.equal(data.xp,130)
 for(let i=0;i<8;i++)data=credit(data,round(0,3))
 assert.deepEqual(data.modes.Royale,{kills:25,rounds:9,wins:1,best:3})
 assert.equal(data.history.length,5)
 assert.equal(data.xp,530)
 data.modes.FFA.wins=2
 assert.deepEqual(readRecord(data),blank())
 assert.deepEqual(readRecord({...blank(),history:[null]}),blank())
})
test('blocked storage falls back to session, repeated finish only counts once and reset is ordered',async()=>{
 const book=journal(async()=>{throw Error('blocked')})
 const game=round()
 const results=await Promise.all([book.finish(game),book.finish(game),book.finish(round())])
 assert.deepEqual(results.map(r=>r.xp),[70,70,140])
 assert.ok(book.temporary)
 await Promise.all([book.reset(),book.finish(game)])
 assert.deepEqual(await book.read(),blank())
})
test('sound pans to either side, falls with distance and is attenuated by rooftop walls',()=>{
 const me={x:0,z:0}
 const l=direction(me,{x:-2,z:0}),r=direction(me,{x:2,z:0})
 assert.ok(l.pan<0&&-l.pan===r.pan&&l.level===r.level)
 const far=direction(me,{x:8,z:0})
 assert.ok(far.level<r.level)
 assert.ok(direction(me,{x:-8,z:0}).level<far.level*.35)
 for(const kind of ['wind','step','hit','fire','land']){
   const pcm=sample(kind,48000)
   assert.ok(pcm.every(n=>Number.isFinite(n)&&Math.abs(n)<1))
   assert.ok(pcm.some(n=>Math.abs(n)>.02))
   assert.equal(Math.abs(pcm[0])+Math.abs(pcm.at(-1)),0)
 }
})
test('audio events follow ticks, landing, footsteps and confirmed hits without replay',()=>{
 const events=cues(),p={id:'You',x:0,z:0,y:1,hp:100}
 const run=t=>events({players:[p],t},p).map(e=>e.kind)
 assert.deepEqual(run(0),[])
 p.y=0
 assert.deepEqual(run(1),['land'])
 p.speed=7;p.shot={t:4,hit:true}
 assert.deepEqual(run(6).sort(),['fire','hit','step'])
 assert.deepEqual(cues(6)({players:[p],t:7},p),[])
 assert.deepEqual(run(6),[])
 assert.deepEqual(run(7),[])
})
test('one team marker batch and one ground contact batch service a full room',async()=>{
 const {indicators}=await import('../src/arena.js')
 const {rifle}=await import('../src/models.js')
 const markers=indicators()
 const list=Array.from({length:100},(_,i)=>({hp:100,team:i%2,y:i%4,x:i,z:-i}))
 markers.update(list,list[0])
 assert.equal(markers.rings.count,100)
 assert.equal(markers.shadows.count,25)
 list[0].hp=0
 markers.update(list,list[0])
 assert.equal(markers.rings.count,99)
 assert.equal(markers.shadows.count,24)
 markers.update([],null)
 assert.equal(markers.rings.count,0)
 assert.equal(markers.shadows.count,0)
 assert.equal(rifle(true).root.children.length,0)
 // The sight, the grip and two muzzle devices that stay hidden until fitted.
 const parts=rifle().root.children
 assert.equal(parts.length,4)
 assert.equal(parts.filter(c=>c.visible).length,2)
})
test('damage, zone and reload cues are edge-triggered with bounded samples',()=>{
 const p={id:'You',x:0,z:0,hp:100,y:0},events=cues()
 const frame=t=>events({mode:'Royale',radius:3,t,players:[p]},p).map(e=>e.kind)
 frame(0);p.hp=75
 assert.deepEqual(frame(1),['hurt'])
 p.reload=30
 assert.deepEqual(frame(2),['reload'])
 assert.deepEqual(frame(3),[])
 p.x=4;p.hp=65
 assert.deepEqual(frame(4),['ring'])
 for(const kind of ['hurt','reload','ring','engine','rain','prop','chute']){
   const pcm=sample(kind,48000)
   assert.ok(pcm.every(x=>Number.isFinite(x)&&Math.abs(x)<1)&&pcm.some(x=>x>.05))
 }
})
test('100-player camera reuses rigs without discarding a shot from beyond the screen',async()=>{
 const {PerspectiveCamera,Scene}=await import('three/webgpu')
 const {arena}=await import('../src/arena.js')
 const scene=new Scene(),camera=new PerspectiveCamera(70,1,.05,650)
 const view=arena(scene,camera)
 const players=Array.from({length:100},(_,id)=>({id,team:id,hp:100,x:id?80:0,y:0,z:0,yaw:0,speed:0}))
 const s={players,radius:10,t:1,mode:'FFA'}
 players[99].shot={t:1,x:0,z:0,hit:true}
 const count=()=>{
   let rigs=0,shots=0
   scene.traverse(m=>{
     if(m.isSkinnedMesh)rigs++
     if(m.isLineSegments&&m.visible&&m.geometry.drawRange.count===2)shots++
   })
   return {rigs,shots}
 }
 view.draw(s,players[0],.05)
 assert.deepEqual(count(),{rigs:1,shots:1})
 players[1].x=2;view.draw(s,players[0],.05)
 assert.deepEqual(count(),{rigs:2,shots:1})
 for(let i=2;i<100;i++){
   players[i-1].x=80;players[i].x=3
   s.t++
   view.draw(s,players[0],.05)
 }
 assert.deepEqual(count(),{rigs:2,shots:0})
 console.log('Camera pool high water',count())
})

test('camera skips offscreen ground markers and keeps nearest eligible aim in roster order',async()=>{
 const {PerspectiveCamera,Scene}=await import('three/webgpu')
 const {arena}=await import('../src/arena.js')
 const scene=new Scene(),camera=new PerspectiveCamera(70,1,.05,650)
 const view=arena(scene,camera)
 const players=Array.from({length:100},(_,id)=>({id,team:id,hp:100,x:id?80:0,y:0,z:0,yaw:.3,speed:0}))
 const me=players[0],state={players,radius:10,t:1,mode:'FFA'}
 Object.assign(players[1],{x:1,y:3,chute:true})
 Object.assign(players[2],{x:1,team:0})
 Object.assign(players[3],{x:1,hp:0})
 players[4].x=2
 players[5].x=-2
 view.draw(state,me,.05)
 const markers=[]
 scene.traverse(m=>{if(m.isInstancedMesh&&['RingGeometry','CircleGeometry'].includes(m.geometry.type))markers.push(m.count)})
 assert.deepEqual(markers.sort(),[4,5])
 assert.equal(view.aim(me,null,state),Math.PI/2)
 players[5].x=-1
 assert.equal(view.aim(me,null,state),-Math.PI/2)
 assert.equal(view.aim(me,null,{players:players.slice(0,4)}),me.yaw)
})

test('Rooftops buffered shots preserve aim across keys, clicks and hover',async t=>{
 const {PerspectiveCamera,Scene}=await import('three/webgpu')
 const {arena}=await import('../src/arena.js')
 const {arenaInput}=await import('../src/arena-input.js')
 const surface=()=>Object.assign(new EventTarget(),{setPointerCapture(){},hasPointerCapture:()=>false})
 const canvas=surface(),pad={firstChild:{style:{}}},shoot=surface(),arenaReload={},arenaUse={}
 const elements={view:{querySelector:()=>canvas},movePad:pad,shoot,arenaReload,arenaUse}
 const events=new EventTarget()
 globalThis.document={getElementById:id=>elements[id]}
 globalThis.addEventListener=events.addEventListener.bind(events)
 globalThis.innerWidth=480
 globalThis.innerHeight=300
 t.after(()=>{
   for(const key of ['document','addEventListener','innerWidth','innerHeight'])delete globalThis[key]
 })
 const emit=(target,type,fields)=>target.dispatchEvent(Object.assign(new Event(type),fields))
 const key=(type,fields={})=>emit(events,type,{code:'KeyJ',...fields})
 const camera=new PerspectiveCamera(60,1.6,.05,650),view=arena(new Scene(),camera)
 const p={id:'You',x:0,y:0,z:0,hp:100,yaw:0,team:0,speed:0}
 const foe={...p,id:'Rival',x:2,team:1}
 const state={players:[p,foe],t:0,mode:'FFA'}
 view.draw(state,p,0)
 const {command,clear}=arenaInput(()=>true,()=>p,(player,pointer)=>view.aim(player,pointer,state),()=>{})
 emit(canvas,'pointermove',{pointerType:'mouse',pointerId:1,clientX:24,clientY:150})
 const mouseYaw=command().yaw
 assert.ok(mouseYaw<0,'the cursor points away from the rival')
 key('keydown');key('keyup')
 let shot=command()
 assert.equal(shot.fire,true)
 assert.equal(shot.yaw,Math.PI/2)
 shot=command()
 assert.equal(shot.fire,false)
 assert.equal(shot.yaw,mouseYaw)
 key('keydown')
 assert.equal(command().yaw,Math.PI/2)
 assert.equal(command().fire,true)
 clear()
 key('keyup')
 assert.equal(command().fire,false)
 key('keydown',{ctrlKey:true});key('keyup')
 assert.equal(command().fire,false)
 const pointer=(target,type,x,buttons)=>emit(target,type,{
   pointerType:'mouse',pointerId:1,button:0,buttons,clientX:x,clientY:150
 })
 const hover=x=>pointer(canvas,'pointermove',x,0)
 hover(456)
 const rightYaw=command().yaw
 assert.ok(rightYaw>0)
 assert.equal(command().fire,false,'hover alone should not fire')
 pointer(canvas,'pointerdown',24,1)
 pointer(events,'pointerup',24,0)
 hover(456)
 shot=command()
 assert.equal(shot.fire,true)
 assert.equal(shot.yaw,mouseYaw,'the queued canvas shot should use the click position')
 shot=command()
 assert.equal(shot.fire,false)
 assert.equal(shot.yaw,rightYaw,'hover should resume after the shot')
 pointer(canvas,'pointerdown',24,1)
 pointer(canvas,'pointermove',456,1)
 assert.equal(command().yaw,rightYaw,'held fire should track the cursor')
 pointer(events,'pointerup',456,0)
 assert.equal(command().fire,false)
 for(const activate of [()=>{
   pointer(shoot,'pointerdown',456,1)
   pointer(events,'pointerup',456,0)
 },()=>shoot.onclick({detail:0})]){
   activate();hover(24)
   shot=command()
   assert.equal(shot.fire,true)
   assert.equal(shot.yaw,Math.PI/2,'a queued Fire activation should auto-aim')
   shot=command()
   assert.equal(shot.fire,false)
   assert.equal(shot.yaw,mouseYaw)
 }
 pointer(canvas,'pointerdown',24,1)
 pointer(events,'pointercancel',24,0)
 assert.equal(command().fire,false)
 pointer(canvas,'pointerdown',24,1)
 pointer(events,'pointerup',24,0)
 clear()
 assert.equal(command().fire,false)
})

test('a crowded arena shares immutable palette meshes while preserving each rig pose and team colors',async()=>{
 const {PerspectiveCamera,Scene}=await import('three/webgpu')
 const {arena}=await import('../src/arena.js')
 const scene=new Scene(),camera=new PerspectiveCamera(70,1.6,.05,650),view=arena(scene,camera)
 const players=Array.from({length:40},(_,id)=>({id,team:id%2,hp:100,x:id?1.5*(id%8-4):0,y:0,z:id?1.5*(Math.floor(id/8)-2):0,yaw:id*.1,speed:id%2?5:0}))
 const me=players[0],state={players,radius:20,t:1,mode:'Royale'}
 view.draw(state,me,.1)
 const rigs=[]
 scene.traverse(m=>{if(m.isSkinnedMesh)rigs.push(m)})
 assert.equal(rigs.length,40)
 assert.equal(new Set(rigs.map(m=>m.geometry)).size,3,'one immutable geometry per used palette, not one per actor')
 assert.equal(new Set(rigs.map(m=>m.material)).size,1)
 assert.equal(new Set(rigs.map(m=>m.skeleton)).size,40)
 const [own,enemy,friend]=rigs
 assert.notEqual(enemy.skeleton.bones[0],friend.skeleton.bones[0])
 const refs=Object.fromEntries(['Cedar','Coast','Dune'].map(name=>{const a=actor([],true);a.outfit(name);return [name,a.model.geometry.attributes.color.array]}))
 assert.deepEqual(own.geometry.attributes.color.array,refs.Cedar)
 assert.deepEqual(enemy.geometry.attributes.color.array,refs.Dune)
 assert.deepEqual(friend.geometry.attributes.color.array,refs.Coast)
 const other=rigs[3],otherPose=other.skeleton.bones.map(b=>b.quaternion.toArray())
 enemy.skeleton.bones[0].rotation.x+=.1
 assert.deepEqual(other.skeleton.bones.map(b=>b.quaternion.toArray()),otherPose)
 // Reuse a slot for a different team without repainting another body.
 players[1].team=0;view.draw(state,me,.1)
 assert.equal(enemy.geometry,friend.geometry)
 assert.deepEqual(other.geometry.attributes.color.array,refs.Dune)
 assert.deepEqual(own.geometry.attributes.color.array,refs.Cedar)
})

test('match-owned operator palettes are released once without touching another match or the training actor',async()=>{
 const {operatorSkins}=await import('../src/actor.js')
 const first=operatorSkins(),second=operatorSkins(),training=actor()
 const a=first.make(),b=first.make(),c=second.make()
 a.outfit('Coast');b.outfit('Dune')
 const cedar=first.make()
 const resources=[a.model.geometry,b.model.geometry,cedar.model.geometry,a.model.material]
 let disposed=0,foreign=0
 for(const resource of resources)resource.addEventListener('dispose',()=>disposed++)
 for(const resource of [c.model.geometry,c.model.material,training.model.geometry,training.model.material])
   resource.addEventListener('dispose',()=>foreign++)
 first.dispose();first.dispose()
 assert.equal(disposed,4);assert.equal(foreign,0)
 assert.notEqual(c.model.geometry,cedar.model.geometry)
 c.outfit('Coast')
 assert.notEqual(c.model.geometry,a.model.geometry)
 second.dispose()
 assert.equal(foreign,2)
})

test('visible grounded arena operators share one rifle draw and preserve hand transforms',async()=>{
 const {PerspectiveCamera,Scene,Matrix4,Vector3}=await import('three/webgpu')
 const {arena}=await import('../src/arena.js')
 const scene=new Scene(),camera=new PerspectiveCamera(70,1.6,.05,650),view=arena(scene,camera)
 const players=Array.from({length:40},(_,id)=>({id,team:id%2,hp:100,x:id?1.5*(id%8-4):0,y:0,z:id?1.5*(Math.floor(id/8)-2):0,yaw:id*.1,speed:id%2?5:0}))
 const me=players[0],state={players,radius:20,t:1,mode:'Royale'}
 const frame=()=>view.draw(state,me,.1)
 frame()
 const weapons=[],rigs=[]
 scene.traverse(o=>{
   if(o.isMesh&&o.geometry.index?.count===324&&o.geometry.attributes.position.count===216&&o.material.metalness===.21)weapons.push(o)
   if(o.isSkinnedMesh)rigs.push(o)
 })
 assert.equal(weapons.length,1,'crowd must not submit forty separate rifle meshes')
 const batch=weapons[0]
 assert.ok(batch.isInstancedMesh)
 assert.equal(batch.count,40)
 assert.equal(batch.castShadow,true);assert.equal(batch.receiveShadow,true)
 const actual=new Matrix4(),expected=new Matrix4(),hand=new Vector3()
 for(const [i,p] of players.entries()){
   rigs[i].skeleton.getBoneByName('glove1').getWorldPosition(hand);hand.y+=.05
   batch.getMatrixAt(i,actual);expected.makeRotationY(p.yaw+Math.PI).setPosition(hand)
   assert.ok(actual.elements.every((v,k)=>Math.abs(v-expected.elements[k])<1e-6))
 }
 for(const p of players)p.y=3
 frame();assert.equal(batch.count,0);assert.equal(batch.visible,false)
 for(const p of players)p.y=0
 players[1].hp=0;players[2].x=80
 frame();assert.equal(batch.count,38);assert.equal(batch.visible,true)
 players[1].hp=100;players[2].x=-3
 frame();assert.equal(batch.count,40)
})
