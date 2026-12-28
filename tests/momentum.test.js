import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three/webgpu'
import {simulation,ready} from '../src/physics.js'
import {clientSimulation} from '../src/client-physics.js'
import {walk,duck,slide} from '../src/drill.js'
import {actor} from '../src/actor.js'
import {districtGame} from '../server/district-game.js'
import {valid} from '../src/orders.js'
await ready
const ground=[0,-.5,0,400,1,400],ahead={a:0,b:-1,run:true,yaw:0,jump:false},rest={a:0,b:0,run:false,yaw:0,jump:false}
function build(t,make=simulation,...boxes){
 const sim=make([ground,...boxes])
 t.after(()=>sim.dispose())
 for(let i=0;i<18;i++)sim.tick(0,0,false)
 return sim
}
const go=(sim,c,n)=>{for(let i=0;i<n;i++)walk(sim,c)}
const pace=(sim,c)=>{const p=sim.position();walk(sim,c);const q=sim.position();return Math.hypot(q.x-p.x,q.z-p.z)*60}
test('running answers on the first tick, reaches the same top speed and stops within half a metre',t=>{
 const s=build(t)
 const first=pace(s,ahead)
 assert.ok(first>.9&&first<1.1,'first tick '+first)
 go(s,ahead,7)
 assert.ok(Math.abs(pace(s,ahead)-8)<.01)
 const from=s.position().z
 go(s,rest,8)
 assert.ok(from-s.position().z<.5,'stopping distance')
 assert.ok(pace(s,rest)<.001)
 go(s,{...ahead,run:false},10)
 assert.ok(Math.abs(pace(s,{...ahead,run:false})-4.5)<.01)
})
test('steering is weaker in the air but keeps the running jump',t=>{
 const s=build(t)
 go(s,ahead,20);walk(s,{...ahead,jump:true})
 go(s,ahead,3);assert.ok(!s.grounded())
 const back={...ahead,b:1}
 go(s,back,4)
 assert.ok(s.motion.z<-5,'momentum carries through the jump')
 while(!s.grounded())walk(s,back)
 go(s,back,20);assert.ok(Math.abs(s.motion.z-8)<.01)
})
test('crouch slides only from a sprint, slows down and returns a held sprint to its feet',t=>{
 const s=build(t)
 go(s,{...ahead,run:false},30)
 assert.ok(duck(s)&&s.crouched()&&!s.motion.slide);assert.ok(duck(s)&&!s.crouched())
 go(s,ahead,20)
 const from=s.position().z
 assert.ok(duck(s)&&s.crouched()&&s.motion.slide===slide.ticks)
 let last=Infinity
 for(let i=0;i<slide.ticks;i++){
   assert.ok(s.crouched())
   const v=pace(s,ahead);assert.ok(v<last+.01&&v<=slide.from+.01);last=v
 }
 const far=from-s.position().z
 assert.ok(far>4.5&&far<5.8,'slide distance '+far)
 assert.ok(!s.crouched()&&!s.motion.slide)
 // Without a held sprint the person stays low.
 go(s,rest,100);go(s,ahead,20);duck(s);go(s,rest,slide.ticks+1)
 assert.ok(s.crouched()&&!s.motion.slide)
})
test('repeated slides and slide jumps never outrun a sprint',t=>{
 const plain=build(t);go(plain,ahead,1200)
 const run=8-plain.position().z
 for(const hop of [0,1,6,20,40]){
   const s=build(t)
   for(let i=0,since=0;i<1200;i++,since++){
     if(!s.crouched()&&!s.motion.rest&&duck(s))since=0
     walk(s,{...ahead,jump:!!hop&&since===hop})
     if(s.crouched()&&!s.motion.slide)duck(s)
   }
   const total=8-s.position().z
   assert.ok(total<=run+.5,'hop '+hop+' covered '+total+' against '+run)
 }
})
test('walls end a slide and low ceilings keep the person down',t=>{
 const wall=build(t,simulation,[0,1,1,6,2,.5])
 go(wall,ahead,24)
 assert.ok(duck(wall)&&wall.motion.slide)
 go(wall,ahead,46)
 assert.ok(!wall.motion.slide&&!wall.crouched(),'a held sprint stands up at the wall')
 go(wall,rest,100);go(wall,ahead,60)
 assert.ok(duck(wall)&&wall.crouched()&&!wall.motion.slide,'pushing against a wall is not a sprint')
 assert.ok(wall.position().z>1.25+.3)
 const low=build(t,simulation,[0,1.55,-1,4,.25,12])
 go(low,ahead,14);assert.ok(duck(low)&&low.motion.slide)
 go(low,ahead,slide.ticks)
 assert.ok(low.crouched(),'no headroom to stand')
 walk(low,{...ahead,jump:true});assert.ok(low.crouched())
 // A jump under cover cannot lift the capsule through the ceiling.
 assert.ok(low.position().y<.9)
})
test('teleport, reset and stance changes clear stored motion on both simulations',t=>{
 for(const make of [simulation,clientSimulation]){
   const s=build(t,make)
   go(s,ahead,20);duck(s);assert.ok(s.motion.slide)
   s.crouch(false);assert.equal(s.motion.slide,0)
   s.teleport({x:0,y:1,z:8});assert.deepEqual({...s.motion},{x:0,z:0,pace:0,slide:0,rest:0})
   go(s,ahead,20);s.reset();assert.deepEqual({...s.motion},{x:0,z:0,pace:0,slide:0,rest:0})
 }
})
test('browser and server simulations replay the same mixed input exactly',t=>{
 const a=build(t),b=build(t,clientSimulation)
 let seed=7;const r=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 let c=ahead,slid=0
 for(let i=0;i<3000;i++){
   if(i%25===0)c={a:Math.round(r()*2-1),b:-Math.round(r()*1.4),run:r()<.8,yaw:r()*6,jump:false}
   const low=r()<.02
   if(low)assert.equal(duck(a),duck(b))
   const jump=r()<.02;walk(a,{...c,jump});walk(b,{...c,jump})
   slid+=!!a.motion.slide
   const p=a.position(),q=b.position()
   assert.ok(p.x===q.x&&p.y===q.y&&p.z===q.z,'tick '+i);assert.deepEqual({...a.motion},{...b.motion})
 }
 assert.ok(slid>50)
})
test('the server reports slides to other players and accepts only the crouch order for them',()=>{
 const game=districtGame({ids:['P1','P2'],teams:[0,0],size:2,area:9,seed:4})
 let n=0
 const send=k=>game.receive('P1',{commands:Array.from({length:3},(_,i)=>({n:++n,a:0,b:-1,y:0,f:1,...(k&&!i?{k:[k]}:{})})),view:1e9})
 while(game.report('P1').me.falling){send();game.step()}
 let seen=false
 for(let turn=0;turn<40&&!seen;turn++){
   send(turn%8===7?'crouch':null);game.step()
   const me=game.report('P1').me,row=game.report('P2').players.find(p=>p[0]==='P1')
   seen=me.motion[2]>0
   assert.equal(!!(row[2]&256),seen)
 }
 assert.ok(seen,'slide observed')
 assert.ok(!valid({n:1,a:0,b:0,y:0,f:0,k:['slide']}))
 game.close()
})
test('slide pose keeps both boots at the ground and eases in and out',()=>{
 const body=actor(),lowest=()=>{
   body.rig.updateMatrixWorld(true)
   return Math.min(...['ankle0','ankle1','foot-1','foot1'].map(n=>body.model.skeleton.getBoneByName(n)).filter(Boolean).concat(body.model.skeleton.bones.filter(b=>/boot|foot|ankle/i.test(b.name))).map(b=>b.getWorldPosition(new T.Vector3()).y))
 }
 for(let i=0;i<60;i++)body.pose(1/60,8,false)
 let hip=body.model.skeleton.bones[0].position.y,jump=0
 for(let i=0;i<48;i++){
   body.pose(1/60,8,false,1,0,null,0,true,0,false,false,true)
   const y=body.model.skeleton.bones[0].position.y;jump=Math.max(jump,Math.abs(y-hip));hip=y
 }
 assert.ok(hip>.38&&hip<.46,'hips '+hip);assert.ok(jump<.16,'largest hip step '+jump)
 const y=lowest();assert.ok(y>.03&&y<.2,'lowest ankle '+y)
 for(let i=0;i<90;i++)body.pose(1/60,0,false)
 assert.ok(body.model.skeleton.bones[0].position.y>.85)
})
