import test from 'node:test'
import assert from 'node:assert/strict'
import {deviceTest,route} from '../src/device-test.js'
import {climate,rainfall} from '../src/climate.js'
import {actor} from '../src/actor.js'
import {Scene,PerspectiveCamera} from 'three/webgpu'

test('three timed passes exclude warmup and keep stalls',()=>{
 const run=deviceTest(0)
 for(let i=0;i<=3900;i++){
   const result=run.next(i*100,()=>({textures:8}))
   if(i%1300===0&&i)assert.equal(result,i===3900?'finished':'next')
 }
 assert.deepEqual(run.results.map(x=>[x.weather,x.seconds,x.frames]),[['Clear',120,1200],['Rain',120,1200],['Fog',120,1200]])
 assert.deepEqual(route(971),route(251))
 const long=deviceTest(0,true)
 for(let t=0;t<=1210000;t+=10)if(t<=11000||t>11600)long.next(t,()=>({}))
 assert.equal(long.results[0].seconds,1200)
 assert.equal(long.results[0].stallsOver100ms,1)
 assert.equal(long.resources.length,243)
})
test('two day cycles have continuous light, fog and rain including pause',()=>{
 const advance=climate()
 let s=advance(0,'Cycle','Changing')
 for(let i=0;i<28800;i++){
  const d=s.direction.clone(),next=advance(1/60,'Cycle','Changing')
  for(const key of ['day','rain','mist','noon'])assert.ok(Math.abs(next[key]-s[key])<.025)
  assert.ok(d.distanceTo(next.direction)<.002)
  if(i%60===0)assert.deepEqual(advance(0,'Cycle','Changing'),next)
  s=next
 }
 assert.ok(Math.abs(s.hour-17.25)<1e-8)
})
test('rain segments terminate at cover across every tier',()=>{
 const scene=new Scene(),camera=new PerspectiveCamera()
 const update=rainfall(scene,[[0,2,0,14,2,14]])
 const {geometry:g}=scene.getObjectByName('Rain')
 let samples=0
 for(const tier of ['Low','Medium','High'])for(let i=0;i<100;i++){
   camera.position.x=Math.sin(i*.1)*5
   update(camera,{seconds:i/25,rain:1},tier)
   for(let j=0;j<g.drawRange.count;j++){
     const p=g.attributes.position
     if(Math.abs(p.getX(j))<=7&&Math.abs(p.getZ(j))<=7){
       assert.ok(p.getY(j)>=3);samples++
     }
   }
 }
 assert.ok(samples>10000)
})
test('garment weights and operator transforms remain valid through reverse, strafe and landing',()=>{
 const a=actor(),w=a.model.geometry.attributes.skinWeight
 let blended=0
 for(let i=0;i<w.count;i++){
   assert.ok(Math.abs(w.getX(i)+w.getY(i)-1)<1e-6)
   if(w.getY(i)>0&&w.getY(i)<1)blended++
 }
 assert.ok(blended>100)
 for(const outfit of ['Cedar','Coast','Dune']){
   a.outfit(outfit)
   for(let i=0;i<360;i++){
     a.pose(1/60,i<300?8:0,i>150&&i<185,Math.cos(i*.02),Math.sin(i*.02))
     a.rig.updateMatrixWorld()
     for(const b of a.model.skeleton.bones)assert.ok(b.matrixWorld.elements.every(Number.isFinite))
   }
 }
})

import {ready,simulation} from '../src/physics.js'
import {Vector3} from 'three/webgpu'
test('both boot soles follow the same 15 degree plane facing uphill, downhill and across',async t=>{
 await ready
 const sim=simulation([[0,-.5,0,48,1,60],[0,.67,3,4,.2,6,Math.PI/12]])
 t.after(()=>sim.dispose())
 for(let i=0;i<18;i++)sim.tick(0,0,false)
 for(let i=0;i<75;i++)sim.tick(0,-4,false)
 const {normal,height}=sim.support(),n=new Vector3().copy(normal)
 assert.ok(height>.5&&Math.abs(n.y-Math.cos(Math.PI/12))<.001)
 const {rig,pose,model}=actor()
 for(const yaw of [0,Math.PI,-Math.PI/2,Math.PI/2]){
   rig.rotation.y=yaw
   pose(.1,0,false,1,0,normal)
   rig.updateMatrixWorld()
   for(const s of [1,-1]){
     const boot=model.skeleton.getBoneByName('boot'+s)
     for(const z of [-.19,.08]){
       const sole=boot.localToWorld(new Vector3(0,-.093,z))
       assert.ok(Math.abs(sole.dot(n))<.002)
     }
   }
 }
 sim.tick(0,0,true)
 assert.equal(sim.support(),null)
})
test('planted boots stay within 4 mm between frames at walk and sprint speed',()=>{
 const a=actor()
 for(const [forward,side] of [[1,0],[-1,0],[0,1],[0,-1],[.6,.8]])for(const speed of [4.5,8]){
   a.reset()
   let count=0,last
   const foot=a.model.skeleton.getBoneByName('boot1')
   for(let i=0;i<660;i++){
     a.pose(1/60,speed,false,forward,side)
     a.rig.position.set(i*speed*side/60,0,-i*speed*forward/60)
     const point=foot.localToWorld(new Vector3(0,-.093,0))
     if(i>60&&Math.abs(last.y)<.001&&Math.abs(point.y)<.001){
       assert.ok(last.distanceTo(point)<.004,JSON.stringify({speed,forward,side,last,point}))
       count++
     }
     last=point
   }
   assert.ok(count>5,JSON.stringify({count,speed,forward,side}))
 }
})

test('a pre-click animation timestamp still records the first resource checkpoint',()=>{
 for(const long of [false,true]){
   const test=deviceTest(500,long)
   assert.match(test.next(489,()=>({textures:9})),/Warm up 10 s/)
   test.next(516,()=>{throw Error('duplicate initial checkpoint')})
   assert.deepEqual(test.resources,[{weather:long?'Changing':'Clear',at:0,textures:9}])
   assert.equal(test.results.length,0)
 }
})

test('streamed rain cover updates without camera motion and releases removed roofs',()=>{
 const scene=new Scene(),camera=new PerspectiveCamera(),solids=[]
 const update=rainfall(scene,solids,true),state={seconds:2,rain:1}
 const {geometry:g}=scene.getObjectByName('Rain'),position=g.attributes.position
 function inspect(){
   let leaks=0
   for(let j=0;j<g.drawRange.count;j++){
     if(Math.abs(position.getX(j))<=7&&Math.abs(position.getZ(j))<=7&&position.getY(j)<3)leaks++
   }
   return leaks
 }
 update(camera,state,'High',0)
 const exposed=inspect(),count=g.drawRange.count
 assert.ok(exposed>0)
 solids.push([0,2,0,14,2,14])
 update(camera,state,'High',1)
 assert.equal(inspect(),0,'new streamed roof must stop rain immediately')
 assert.ok(g.drawRange.count<count)
 solids.length=0
 update(camera,state,'High',2)
 assert.equal(inspect(),exposed,'retired roof must not hide rain')
 assert.equal(g.drawRange.count,count)
 // Rebase or replace walls while precipitation is not currently visible.
 update(camera,{...state,rain:0},'High',2)
 solids.push([0,2,0,14,2,14])
 update(camera,state,'High',3)
 assert.equal(inspect(),0)
})

test('rain submits only its live prefix and does not re-upload a frozen frame',()=>{
 const scene=new Scene(),camera=new PerspectiveCamera(),state={seconds:2,rain:1}
 const update=rainfall(scene,[]),g=scene.getObjectByName('Rain').geometry,p=g.attributes.position
 for(const tier of ['Low','Medium','High']){
   update(camera,state,tier)
   assert.deepEqual(p.updateRanges,[{start:0,count:g.drawRange.count*3}])
   const version=p.version
   update(camera,state,tier)
   assert.equal(p.version,version,'unchanged rain must not dirty the GPU buffer')
 }
 camera.position.x=.01
 const version=p.version
 update(camera,state,'High')
 assert.equal(p.version,version+1)
})

test('rain occupies a decorrelated volume at all tiers and advances continuously',()=>{
 const scene=new Scene(),camera=new PerspectiveCamera(),state={seconds:2,rain:1}
 const update=rainfall(scene,[],true),g=scene.getObjectByName('Rain').geometry,p=g.attributes.position
 camera.position.y=40
 const periods=[28,20,28]
 function sample(tier,seconds){
   update(camera,{...state,seconds},tier)
   return Array.from({length:g.drawRange.count/2},(_,i)=>[p.getX(i*2),p.getY(i*2),p.getZ(i*2)])
 }
 // A regular diagonal lattice has a high Fourier peak at a small integer
 // pair of frequencies. Test horizontal and vertical planes of the volume.
 for(const [tier,n,max] of [['Low',240,.22],['Medium',640,.15],['High',1200,.11]]){
   const a=sample(tier,2)
   assert.equal(a.length,n)
   let peak=0
   for(const [u,v] of [[0,1],[0,2],[1,2]])for(let f=1;f<=12;f++)for(let k=-12;k<=12;k++){
     let x=0,y=0
     for(const q of a){
       const phase=2*Math.PI*(q[u]*f/periods[u]+q[v]*k/periods[v])
       x+=Math.cos(phase);y+=Math.sin(phase)
     }
     peak=Math.max(peak,Math.hypot(x,y)/n)
   }
   console.log('rain lattice',tier,peak)
   assert.ok(peak<max,'visible repeating rain bands at '+tier)
   const b=sample(tier,2.05)
   for(let i=0;i<n;i++)for(let j=0;j<3;j++){
     const delta=b[i][j]-a[i][j]-[.1,-.85,0][j]
     assert.ok(Math.abs(delta-periods[j]*Math.round(delta/periods[j]))<1e-5,'drop motion must be continuous except at the volume boundary')
   }
   assert.deepEqual(sample(tier,2),a,'same time must reproduce the pattern')
 }
})

test('rain follows the same absolute drops across a connected origin shift',()=>{
 const scene=new Scene(),camera=new PerspectiveCamera(),origin={x:8000,z:17000}
 const update=rainfall(scene,[],true,origin),state={seconds:2,rain:1},g=scene.getObjectByName('Rain').geometry,p=g.attributes.position
 camera.position.set(6250,40,-350)
 update(camera,state,'High',0)
 const old=Array.from(p.array)
 const dx=6144,dz=-256
 origin.x+=dx;origin.z+=dz;camera.position.x-=dx;camera.position.z-=dz
 update(camera,state,'High',1)
 assert.equal(g.drawRange.count,2400)
 for(let i=0;i<old.length;i+=3){
   assert.ok(Math.abs(old[i]-dx-p.array[i])<.001)
   assert.equal(old[i+1],p.array[i+1])
   assert.ok(Math.abs(old[i+2]-dz-p.array[i+2])<.001)
 }
})
