import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three/webgpu'
import {loadout,limits} from '../src/loadout.js'
import {nearest,range} from '../src/range.js'
import {simulation,ready} from '../src/physics.js'
import {drive,overlaps,seat,exitPoint,types,vehicle,resetVehicle} from '../src/motor.js'
import {fleet} from '../src/fleet.js'
await ready
const ground=[0,-.5,0,100,1,100]
function build(t,...boxes){
 const sim=simulation([ground,...boxes])
 t.after(()=>sim.dispose())
 for(let i=0;i<18;i++)sim.tick(0,0,false)
 return sim
}
test('crouch fits low passage, preserves soles and prevents standing under ceiling',t=>{
 const s=build(t,[0,1.55,5,3,.25,3])
 const y=s.position().y
 assert.ok(s.crouch(true))
 assert.ok(Math.abs(s.position().y-y+.25)<.001)
 for(let i=0;i<80;i++)s.tick(0,-8,true)
 assert.ok(Math.abs(5-s.position().z)<.12)
 assert.equal(s.crouch(false),false)
 for(let i=0;i<80;i++)s.tick(0,-8,false)
 assert.ok(s.crouch(false))
 assert.ok(Math.abs(s.position().y-y)<.01)
})
test('vaults low cover, refuses ceilings, walls, empty space and invalid landing',t=>{
 const barrier=[0,.42,6.9,4,.84,1]
 const s=build(t,barrier)
 assert.ok(s.vault(0))
 assert.equal(s.vault(0),false)
 for(let i=0;i<42;i++)s.tick(0,0,false)
 assert.ok(s.grounded()&&s.position().z<6.08)
 assert.equal(s.vault(0),false)
 for(const b of [[[0,1,6.9,4,2,1]],[barrier,[0,2.48,7,4,.24,4]],[barrier,[0,2,5.7,4,4,1]]])
   assert.equal(build(t,...b).vault(0),false)
})
test('nearest target, occlusion, return fire and restart',t=>{
 const origin=new T.Vector3(),dir=new T.Vector3(0,0,-1)
 const targets=[9,4].map(z=>({hp:10,sphere:new T.Sphere(new T.Vector3(0,0,-z),1)}))
 assert.equal(nearest(origin,dir,targets,3),null)
 assert.equal(nearest(origin,dir,targets,50).t,targets[1])
 for(const covered of [false,true]){
   const sim=build(t,...covered?[[0,1,3,4,2,.4]]:[])
   const r=range(new T.Scene(),sim,false,()=>{})
   const camera=new T.PerspectiveCamera()
   camera.position.set(0,1.565,8)
   r.tick(camera,true,false)
   assert.equal(r.targets[0].hp,covered?100:66)
   for(let i=0;i<76;i++)r.tick(camera,false,false)
   assert.equal(r.state.hp,covered?100:84)
   r.reset();assert.equal(r.state.hp,100);assert.equal(r.targets[0].hp,100)
 }
})
test('10 Hz cadence, attachments reduce recoil, timed reload and healing interruption',()=>{
 const s=loadout(),t=loadout()
 t.take({grip:1},'grip',1)
 assert.ok(s.fire()&&t.fire()&&s.kick>t.kick)
 for(let i=1;i<=138;i++){
   s.tick();assert.equal(s.fire(),i%6===0)
 }
 assert.equal(s.mag,0);assert.equal(s.shots,24)
 s.action('reload')
 for(let i=0;i<101;i++){s.tick();assert.ok(!s.fire())}
 assert.equal(s.mag,0);s.tick();assert.equal(s.mag,24);assert.equal(s.bag.ammo,24)
 assert.ok(s.kick<.0001)
 s.hurt(60);s.action('heal');s.tick();s.hurt(5);assert.equal(s.heal,0);assert.equal(s.bag.med,1)
 s.action('heal')
 for(let i=0;i<90;i++)s.tick()
 assert.equal(s.hp,80);assert.equal(s.bag.med,0)
})
test('inventory conservation, capacity and terminal damage',()=>{
 const s=loadout()
 for(const [item,max] of Object.entries(limits)){
   const crate={[item]:max*2},sum=s.bag[item]+crate[item]
   for(let i=0;i<600;i++){
     if(i%3)s.take(crate,item,i%7)
     else s.drop(crate,item,i%5)
     assert.equal(s.bag[item]+crate[item],sum)
     assert.ok(s.bag[item]<=max&&s.bag[item]>=0&&crate[item]>=0)
   }
   for(const n of [Infinity,NaN,-3,.5])assert.equal(s.take(crate,item,n),0)
 }
 s.action('plate');assert.equal(s.armor,50)
 s.hurt(20);assert.equal(s.hp,93);assert.equal(s.armor,37)
 s.hurt(500);assert.ok(s.eliminated)
 assert.ok(!s.fire());assert.equal(s.drop({},'ammo',2),0)
})
for(const type of Object.keys(types))test(type+' seats, motion, braking, impact and recovery',()=>{
 const v=vehicle(type,0,0,0,0)
 const run=(a,b,c)=>drive(v,a,b,c,()=>0,q=>overlaps(q,[0,1,-34,20,2,.2]))
 assert.ok(!seat(v,v.seats));assert.ok(seat(v,1))
 run(1,0,false);assert.equal(v.speed,0)
 assert.ok(seat(v,0))
 let damage=0
 for(let i=0;i<330;i++)damage+=run(1,0,false)
 assert.ok(damage>0&&v.hp<100&&v.z>-34)
 assert.equal(exitPoint(v,()=>null),null)
 for(let i=0;i<80;i++)run(-1,.6,false)
 assert.ok(v.speed<0&&v.yaw>0)
 assert.ok(!seat(v,1))
 for(let i=0;i<36;i++)run(0,0,true)
 assert.equal(v.speed,0)
 assert.ok(exitPoint(v,(x,z)=>({x,z})))
 resetVehicle(v);assert.equal(v.seat,-1);assert.equal(v.z,0);assert.equal(v.hp,100)
})
test('fleet follows driver, safe exit and reset',t=>{
 const sim=build(t),state=loadout()
 const f=fleet({scene:new T.Scene(),solids:[ground]},sim,()=>{})
 for(let i=0;i<48;i++)sim.tick(0,4.5,false)
 f.enter();assert.equal(f.current.kind,'Car')
 for(let i=0;i<60;i++)f.tick(1,0,false,state)
 assert.ok(sim.position().z>17)
 f.exit();assert.ok(f.current)
 for(let i=0;i<50;i++)f.tick(0,0,true,state)
 f.exit();assert.equal(f.current,null)
 f.reset();assert.ok(f.cars.every(v=>v.z===14.2))
})
import {vehiclesOverlap} from '../src/motor.js'
import {chase} from '../src/actor.js'
test('rotated parked truck and bike preserve clearance on both axes',()=>{
 const truck=vehicle('Truck',0,0,0,Math.PI/2)
 const bike=vehicle('Bike',3,0,0,0)
 assert.ok(vehiclesOverlap(truck,bike)&&vehiclesOverlap(bike,truck))
 bike.x=0;bike.z=3
 assert.ok(!vehiclesOverlap(bike,truck)&&!vehiclesOverlap(truck,bike))
})
test('a closed door blocks the follow camera without moving the eye',t=>{
 const s=build(t,[0,1,8.7,3,2,.12])
 const eye=new T.PerspectiveCamera()
 eye.position.set(0,1.5,8)
 assert.equal(chase([],s.ray)(eye),false)
 assert.equal(eye.position.z,8)
})
test('range restores targets, recycles drops and cancels zoom on loss of optic',t=>{
 const sim=build(t),r=range(new T.Scene(),sim,false,()=>{})
 r.pickup();r.state.action('aim');assert.ok(r.state.aim)
 r.drop('optic');assert.ok(!r.state.aim);r.pickup()
 assert.equal(r.state.bag.optic,1)
 const camera=new T.PerspectiveCamera()
 camera.position.set(0,1.565,8)
 for(let i=0;i<13;i++)r.tick(camera,true,false)
 assert.equal(r.score,1);assert.equal(r.targets[0].hp,0)
 for(let i=0;i<359;i++)r.tick(camera,false,false)
 assert.equal(r.targets[0].hp,100);assert.equal(r.state.hp,100)
})
import {advance} from '../src/physics.js'
test('a fresh trigger press cannot fire retroactively during nine catch-up steps',()=>{
 const s=loadout()
 const order=[]
 advance(0,.15,last=>{
   s.tick()
   if(last)s.fire()
   order.push(s.shots)
 })
 assert.deepEqual(order,[0,0,0,0,0,0,0,0,1])
})
test('enter every parked vehicle, check occupied recovery, recover and exit',t=>{
 const sim=build(t),state=loadout()
 const f=fleet({scene:new T.Scene(),solids:[ground]},sim,()=>{})
 for(const v of f.cars){
   f.reset()
   sim.teleport({x:v.x,y:1,z:v.z-v.l/2-.8})
   for(let j=0;j<20;j++)sim.tick(0,0,false)
   f.enter();assert.equal(f.current,v)
   for(let j=0;j<120;j++)f.tick(1,0,false,state)
   for(let j=0;j<80;j++)f.tick(0,0,true,state)
   assert.ok(v.z>v.spawn.z+4)
   const other=f.cars.find(w=>w!==v)
   other.x=v.spawn.x;other.z=v.spawn.z
   f.recover();assert.notEqual(v.z,v.spawn.z)
   resetVehicle(other);f.recover()
   assert.equal(v.z,v.spawn.z);assert.equal(v.seat,0)
   f.exit();assert.equal(f.current,null)
 }
})

test('open optic tracks the camera through recoil without blocking the aim ray',t=>{
 const scene=new T.Scene(),combat=range(scene,build(t),false,()=>{})
 const gun=scene.children[0],optic=gun.children[0]
 const camera=new T.PerspectiveCamera(35,1,.05,400)
 camera.position.set(3,1.65,-2)
 combat.pickup();combat.state.action('aim')
 assert.ok(combat.state.aim)
 for(const [pitch,yaw,kick] of [[0,0,0],[.5,-2,.14],[-1.3,1.6,.03]]){
   camera.rotation.set(pitch,yaw,0,'YXZ')
   camera.updateMatrixWorld()
   combat.state.kick=kick
   combat.render(camera,null,true)
   scene.updateMatrixWorld()
   const center=optic.getWorldPosition(new T.Vector3()).project(camera)
   assert.ok(optic.visible&&Math.hypot(center.x,center.y)<1e-6)
   const ray=new T.Raycaster()
   ray.setFromCamera(new T.Vector2(0,0),camera)
   assert.equal(ray.intersectObject(gun,true).length,0)
 }
})
test('drone ring counts down to retaliation and resets after a hit or restart',t=>{
 const combat=range(new T.Scene(),build(t),false,()=>{})
 const camera=new T.PerspectiveCamera()
 camera.position.set(0,1.565,8)
 const drone=combat.targets[0]
 const draw=()=>{combat.render(camera,null,true);return drone.halo.scale.x}
 combat.tick(camera,true,false)
 assert.equal(draw(),1)
 while(drone.timer>30)combat.tick(camera,false,false)
 let size=draw()
 assert.equal(size,1.45)
 for(let i=0;i<30;i++){
   assert.equal(combat.state.hp,100)
   combat.tick(camera,false,false)
   const next=draw()
   assert.ok(next<size)
   size=next
 }
 assert.equal(combat.state.hp,84)
 assert.equal(size,1)
 combat.reset()
 assert.equal(draw(),1)
})
test('return tracer stops at cover and stays fixed until expiry',t=>{
 const camera=new T.PerspectiveCamera()
 for(const covered of [false,true]){
   const sim=build(t,...covered?[[0,1,3,4,2,.4]]:[])
   const scene=new T.Scene(),combat=range(scene,sim,false,()=>{})
   const line=scene.getObjectByName('Drone return fire')
   const drone=combat.targets[0]
   drone.timer=1
   combat.state.armor=50
   combat.tick(camera,false,false);combat.render(camera,null,true)
   assert.equal(line.visible,true)
   assert.equal(line.geometry.drawRange.count,2)
   const z=line.geometry.attributes.position.getZ(1)
   assert.ok(Math.abs(z-(covered?2.8:8))<.01)
   assert.equal(combat.state.hp,covered?100:95)
   for(let i=0;i<8;i++){
     sim.tick(2,0,false)
     combat.tick(camera,false,false);combat.render(camera,null,true)
     assert.equal(line.geometry.attributes.position.getZ(1),z)
   }
   assert.equal(line.visible,false)
   combat.reset()
   assert.equal(line.visible,false)
 }
})

test('sentry batches pack live targets, preserve the hit sphere and ignore camera-only turns',t=>{
 const scene=new T.Scene(),combat=range(scene,build(t),false,()=>{})
 const camera=new T.PerspectiveCamera(),matrix=new T.Matrix4()
 const body=scene.getObjectByName('Sentry housings'),signals=scene.getObjectByName('Sentry signals')
 const draw=enabled=>combat.render(camera,null,enabled)
 draw(true)
 assert.equal(body.count,3)
 assert.ok(body.castShadow&&body.receiveShadow)
 const [a,b,c]=combat.targets
 const initial=a.root.quaternion.clone()
 camera.rotation.y=Math.PI
 draw(true)
 assert.ok(initial.equals(a.root.quaternion))
 assert.equal(a.sphere.radius,.73)
 b.hp=0;draw(true)
 for(const mesh of [body,signals]){
   assert.equal(mesh.count,2)
   mesh.getMatrixAt(1,matrix)
   assert.ok(c.root.position.distanceTo(new T.Vector3().setFromMatrixPosition(matrix))<1e-5)
 }
 draw(false)
 assert.ok(!body.visible&&!signals.visible)
 combat.reset();draw(true)
 assert.equal(body.count,3);assert.equal(signals.count,3)
})

test('warning respects cover and range, hit bearing follows yaw, and expires after 42 ticks',t=>{
 for(const covered of [false,true]){
   const sim=build(t,...covered?[[1.5,1,8,.2,3,3]]:[])
   const combat=range(new T.Scene(),sim,false,()=>{})
   const camera=new T.PerspectiveCamera(),a=combat.targets[0]
   const render=()=>combat.render(camera,null,true)
   a.timer=30
   a.root.position.set(33,1.5,8);render()
   assert.equal(a.warning,false)
   a.root.position.set(6,1.5,8);render()
   assert.equal(a.warning,!covered)
   if(!covered)assert.ok(Math.abs(a.angle-Math.PI/2)<1e-4)
   a.timer=1
   combat.tick(camera,false,false);render()
   assert.equal(a.warning,false)
   assert.equal(a.wound,covered?0:42)
   if(!covered){
     sim.teleport({x:-3,y:1,z:-2})
     camera.rotation.y=Math.PI;render()
     assert.ok(Math.abs(Math.sin(a.angle)+1)<1e-5)
   }
   for(let i=0;i<42;i++)combat.tick(camera,false,false)
   assert.equal(a.wound,0)
   combat.reset();render()
   assert.ok(!a.warning&&!a.wound)
 }
})

test('camera clears off-axis edges, follows origin shifts and forgets streamed-out walls',t=>{
 const wall=[.48,1.7,10,.1,1,.18],s=simulation([wall],null,{streaming:true})
 t.after(()=>s.dispose())
 const eye=new T.PerspectiveCamera()
 const follow=chase([],s.cameraSweep)
 function draw(x){
   eye.position.set(x,1.5,8)
   assert.ok(follow(eye))
   return eye.position.z
 }
 s.stream(new Set(),s.position())
 const dir=new T.Vector3(.54,.31,3.1).normalize()
 assert.equal(s.ray({x:0,y:1.5,z:8},dir,3.16),Infinity)
 assert.ok(draw(0)<9.9,'near plane clips a corner the centre ray misses')
 s.shift(256,0);wall[0]-=256
 assert.ok(draw(-256)<9.9)
 assert.ok(draw(0)>11)
 wall.gone=true
 s.stream(new Set(),s.position())
 assert.ok(draw(-256)>11)
})

test('live camera falls back at a closed door and recovers on opening',t=>{
 const s=simulation([],null,{doors:[{shape:[0,1.5,8.7,3,2,.12],open:false}]})
 t.after(()=>s.dispose())
 const follow=chase([],s.cameraSweep),eye=new T.PerspectiveCamera()
 eye.position.set(0,1.5,8)
 assert.equal(follow(eye),false)
 assert.equal(eye.position.z,8)
 assert.ok(s.interact())
 assert.ok(follow(eye))
 assert.ok(eye.position.z>11)
})

test('close cover catches a shot below the camera, never awards a hit and clears the cue',t=>{
 const sim=build(t,[0,.76,6,3,1.52,.25])
 const combat=range(new T.Scene(),sim,false,()=>{})
 const camera=new T.PerspectiveCamera()
 camera.position.set(0,1.7,8)
 combat.tick(camera,true,false)
 assert.ok(combat.blocked>0)
 assert.equal(combat.targets[0].hp,100)
 assert.equal(combat.hit,0)
 for(let i=0;i<24;i++)combat.tick(camera,false,false)
 assert.equal(combat.blocked,0)
 combat.tick(camera,true,false)
 assert.ok(combat.blocked>0)
 combat.reset()
 assert.equal(combat.blocked,0)
})

test('reticle progress writes only on visible changes, including damage interrupting healing',async()=>{
 const {drawSight}=await import('../src/sight.js')
 const state=loadout()
 let offset=null,writes=0
 const elapsed={getAttribute:()=>offset,setAttribute(k,v){offset=v;writes++}}
 const el={classList:{toggle(){}},dataset:{},querySelector:()=>elapsed}
 const draw=()=>drawSight(el,{state},false)
 state.hurt(16);state.action('heal')
 for(let i=0;i<45;i++)state.tick()
 draw();assert.equal(el.dataset.task,'heal');assert.equal(offset,'0.5')
 for(let i=0;i<120;i++)draw()
 assert.equal(writes,1,'identical rendered frames must reuse the previous SVG stroke')
 state.hurt(10);draw();assert.equal(el.dataset.task,'')
 state.fire();state.action('reload')
 for(let i=0;i<51;i++)state.tick()
 draw();assert.equal(el.dataset.task,'reload');assert.equal(offset,'0.5')
 assert.equal(writes,1,'the same fraction is valid after changing the action')
 state.tick();draw()
 assert.equal(Number(offset),50/102)
 assert.equal(writes,2)
 for(let i=0;i<50;i++)state.tick()
 draw();assert.equal(el.dataset.task,'')
})

test('a chase camera retracts immediately and eases back at the same rate across frame rates',()=>{
 const positions=[]
 for(const rate of [30,60,120]){
   const eye=new T.PerspectiveCamera()
   let hit=Infinity
   const follow=chase([],()=>hit)
   function frame(){
     eye.position.set(0,1.5,8)
     assert.ok(follow(eye,1/rate))
     return eye.position.z
   }
   const open=frame()
   hit=1.35
   const close=frame()
   assert.ok(close<9.35)
   hit=Infinity
   let z=close
   for(let i=0;i<rate/10;i++){
     const last=z
     z=frame()
     assert.ok(z>last&&z<open)
   }
   positions.push(z)
   hit=1.2
   assert.ok(frame()<9.2)
   hit=Infinity
   for(let i=0;i<rate;i++)z=frame()
   assert.ok(open-z<.001)
 }
 assert.ok(Math.max(...positions)-Math.min(...positions)<1e-6)
})

test('a moving vehicle blocks camera queries even without a player physics tick',t=>{
 const sim=build(t)
 const car=sim.vehicle(2,3,4),eye={x:0,y:1.6,z:0},back={x:0,y:0,z:1}
 car({x:8,y:1.5,z:3},0,true)
 sim.teleport({x:0,y:1,z:0})
 assert.equal(sim.cameraSweep(eye,back,5),Infinity)
 car({x:0,y:1.5,z:3},Math.PI/2,true)
 const hit=sim.cameraSweep(eye,back,5)
 assert.ok(hit>1.83&&hit<1.85)
 sim.shift(256,0)
 assert.equal(sim.cameraSweep(eye,back,5),Infinity)
 car({x:0,y:1.5,z:3},Math.PI/2,true)
 assert.equal(sim.cameraSweep(eye,back,5),hit)
 car({x:0,y:1.5,z:3},0,false)
 assert.equal(sim.cameraSweep(eye,back,5),Infinity)
})

test('vehicle camera keeps the truck in view below a low span without crossing walls',t=>{
 const roof=[0,3.45,3,14,.5,24],wall=[0,2,7,14,4,.2]
 for(const obstacle of [[],[wall]]){
   const sim=build(t,roof,...obstacle)
   const f=fleet({scene:new T.Scene(),solids:[ground]},sim,()=>{})
   const v=f.cars[2],eye=new T.PerspectiveCamera()
   for(const z of [0,1,2]){
     Object.assign(v,{x:0,y:0,z,yaw:0})
     f.refresh()
     eye.rotation.set(z===1?.5:-.16,0,0,'YXZ')
     f.camera(eye,v,1/60)
     assert.ok(eye.position.y<=3.04&&eye.position.y>v.h,JSON.stringify(eye.position))
     assert.ok(eye.position.z>z+v.l/2)
     if(obstacle.length)assert.ok(eye.position.z<6.75)
   }
 }
})

test('the last round begins a full reload even if the trigger is released immediately',t=>{
 const sim=build(t),combat=range(new T.Scene(),sim,false,()=>{})
 const camera=new T.PerspectiveCamera()
 camera.position.set(0,2,8);camera.lookAt(0,30,8)
 const s=combat.state
 s.mag=1;s.bag.ammo=7
 combat.tick(camera,true,false)
 assert.equal(s.mag,0);assert.equal(s.shots,1);assert.equal(s.reload,102)
 for(let i=0;i<101;i++){
   combat.tick(camera,false,false)
   assert.equal(s.mag,0);assert.equal(s.bag.ammo,7)
   assert.equal(s.reload,101-i)
 }
 combat.tick(camera,false,false)
 assert.equal(s.reload,0);assert.equal(s.mag,7);assert.equal(s.bag.ammo,0)
 for(let i=0;i<120;i++)combat.tick(camera,false,false)
 assert.equal(s.shots,1);assert.equal(s.mag,7)
 combat.reset();assert.equal(combat.state.mag,24);assert.equal(combat.state.reload,0)
})

test('dry magazines cannot create ammo or start phantom reloads',()=>{
 const s=loadout();s.mag=1;s.bag.ammo=0
 assert.ok(s.fire());assert.equal(s.reload,0)
 for(let i=0;i<120;i++){s.tick();assert.ok(!s.fire());assert.equal(s.reload,0)}
 assert.equal(s.shots,1);assert.equal(s.mag,0)
 s.take({ammo:3},'ammo',3)
 assert.ok(!s.fire());assert.equal(s.reload,102)
 for(let i=0;i<102;i++)s.tick()
 assert.equal(s.mag,3);assert.equal(s.bag.ammo,0);assert.equal(s.shots,1)
})
