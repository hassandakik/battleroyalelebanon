import test from 'node:test'
import assert from 'node:assert/strict'
import {simulation,ready} from '../src/physics.js'
import {walk,glide,drop,posture,feet,eyes,muzzles,chests} from '../src/drill.js'
import {strikeZone} from '../src/royale.js'
import {valid} from '../src/orders.js'
import {snapshot,blankState,restore} from '../src/duty.js'
await ready
const ground=[0,-.5,0,200,1,200]
function build(t,...boxes){
 const sim=simulation([ground,...boxes])
 t.after(()=>sim.dispose())
 for(let i=0;i<18;i++)sim.tick(0,0,false)
 return sim
}
const run=(s,n,c)=>{for(let i=0;i<n;i++)walk(s,{a:0,b:-1,run:false,yaw:0,jump:false,...c})}

test('lying down lowers the body, keeps the soles in place and reports each posture',t=>{
 const s=build(t),y=s.position().y
 assert.equal(posture(s),0)
 assert.ok(s.lie(true));assert.equal(posture(s),2);assert.ok(s.prone()&&s.crouched())
 assert.ok(Math.abs(s.position().y-(y-.52))<.001)
 assert.ok(Math.abs((s.position().y-feet[2])-(y-feet[0]))<.001,'soles stay on the ground')
 assert.ok(s.crouch(true));assert.equal(posture(s),1);assert.ok(Math.abs(s.position().y-(y-.25))<.001)
 assert.ok(s.lie(true));assert.ok(s.lie(false));assert.equal(posture(s),0);assert.ok(Math.abs(s.position().y-y)<.001)
 // Crouch from prone stands up as well.
 s.lie(true);assert.ok(s.crouch(false));assert.equal(posture(s),0)
 for(const list of [feet,eyes,muzzles,chests])assert.ok(list.length===3&&list[0]>list[1]&&list[1]>list[2])
 // Not in the air.
 for(let i=0;i<3;i++)s.tick(0,0,i===0)
 assert.equal(s.grounded(),false);assert.equal(s.lie(true),false)
})

test('crawling is slow, a little faster with Run, and Jump gets up without leaving the ground',t=>{
 const s=build(t)
 s.lie(true)
 let z=s.position().z
 run(s,60);const slow=z-s.position().z
 assert.ok(slow>1&&slow<1.15,'crawl '+slow)
 z=s.position().z;run(s,60,{run:true});const fast=z-s.position().z
 assert.ok(fast>1.6&&fast<1.75,'fast crawl '+fast)
 const y=s.position().y
 run(s,1,{b:0,jump:true})
 assert.equal(posture(s),0);run(s,6,{b:0})
 assert.ok(s.grounded()&&Math.abs(s.position().y-(y+.52))<.02,'stood up without a hop')
})

test('prone fits under a low ceiling and gets up only as far as it allows',t=>{
 // Underside at 0.75 m: too low to crouch (1.27 m), enough to lie (0.7 m).
 const s=build(t,[0,1,2,4,.5,4])
 assert.ok(s.crouch(true));run(s,150)
 assert.ok(s.position().z>3.9,'a crouched player is stopped at '+s.position().z)
 assert.ok(s.lie(true));run(s,150)
 assert.ok(s.position().z<3,'a prone player goes under: '+s.position().z)
 assert.equal(s.lie(false),false);assert.equal(s.crouch(false),false);assert.equal(posture(s),2)
 run(s,1,{b:0,jump:true});assert.equal(posture(s),2,'Jump cannot stand up here either')
 run(s,400,{run:true})
 assert.ok(s.position().z<-.2);assert.ok(s.lie(false));assert.equal(posture(s),0)
 // Under a 1.4 m ceiling getting up stops at a crouch.
 const low=build(t,[0,1.65,20,6,.5,6])
 low.stance(1);low.teleport({x:0,y:feet[1]+.02,z:20})
 for(let i=0;i<10;i++)low.tick(0,0,false)
 assert.ok(low.lie(true));assert.ok(low.lie(false));assert.equal(posture(low),1)
})

test('Crouch at a sprint slides, fades to a crouched walk and never outruns a sprint',t=>{
 const s=build(t)
 run(s,40,{run:true})
 const z0=s.position().z
 assert.ok(s.crouch(true,true));assert.ok(s.sliding()&&s.crouched()&&!s.prone())
 // The slide keeps its line whatever the stick does.
 run(s,45,{a:1,b:0,run:true})
 const slid=z0-s.position().z
 assert.ok(!s.sliding()&&s.crouched())
 assert.ok(slid>4.2&&slid<6,'slide length '+slid);assert.ok(Math.abs(s.position().x)<.05)
 assert.ok(slid<=8*45/60,'no faster than sprinting')
 const z1=s.position().z;run(s,60,{run:true});assert.ok(Math.abs(z1-s.position().z-2.3)<.1,'then a crouched walk')
 // Walking, already crouched, airborne or a posture set by the game: no slide.
 const w=build(t);run(w,40);assert.ok(w.crouch(true,true));assert.equal(w.sliding(),false)
 const k=build(t);run(k,40,{run:true});assert.ok(k.crouch(true));assert.equal(k.sliding(),false)
 const j=build(t);run(j,40,{run:true});run(j,3,{run:true,jump:true});assert.equal(j.grounded(),false)
 assert.ok(j.crouch(true,true));assert.equal(j.sliding(),false)
 // Standing up or lying down ends a slide.
 const e=build(t);run(e,40,{run:true});e.crouch(true,true);run(e,5,{run:true});assert.ok(e.lie(true));assert.equal(e.sliding(),false)
})

test('a prone figure is hit low along its length, and missed above it',()=>{
 // Facing +Z (yaw 0): head 0.78 m ahead of the centre, legs behind.
 const p={hp:100,air:false,prone:true,duck:true,x:0,y:0,z:0,yaw:0}
 const from=(x,y,z)=>strikeZone([p],{x,y,z},{x:-1,y:0,z:0},50)
 assert.equal(from(10,.32,.78)?.head,true)
 assert.equal(from(10,.27,.3)?.head,false)
 assert.ok(from(10,.2,-.65));assert.equal(from(10,.3,1.3),null,'nothing beyond the head')
 assert.equal(from(10,1.1,0),null,'a chest-height shot passes over')
 assert.ok(strikeZone([{...p,prone:false}],{x:10,y:1.1,z:0},{x:-1,y:0,z:0},50),'the same shot hits a croucher')
 // Turned to face +X the length runs along X.
 const side={...p,yaw:Math.PI/2}
 assert.equal(strikeZone([side],{x:.78,y:.32,z:10},{x:0,y:0,z:-1},50)?.head,true)
 assert.equal(strikeZone([side],{x:0,y:.32,z:10},{x:0,y:0,z:-1},50)?.head,false)
})

test('Prone is an accepted order and travels in the snapshot with the gun on the back',()=>{
 assert.ok(valid({n:1,a:0,b:0,y:0,f:0,k:['prone']}))
 const me={id:'A',team:0,hp:100,kills:0,x:0,y:0,z:0,yaw:0,speed:0,gun:'sniper',guns:['smg','sniper'],prone:true,duck:true}
 const mate={...me,id:'B',prone:false,gun:'lmg',guns:['lmg',null]}
 const state={...blankState(),players:[me,mate],alive:2,teams:1}
 const view=blankState();restore(view,JSON.parse(JSON.stringify(snapshot(state,'A',{ack:0,hp:100,at:[0,0,0],notes:[]}))),'A')
 assert.deepEqual(view.players.map(p=>[p.prone,p.duck,p.gun,p.back]),[[true,true,'sniper','smg'],[false,true,'lmg',null]])
})

test('holding Run dives, Jump opens the canopy and a later press cuts it until the forced opening height',t=>{
 const s=build(t),flags={chute:false},fall=(n,c={})=>{let down=false;for(let i=0;i<n&&!down;i++)down=glide(s,()=>0,90,null,{a:0,b:-1,yaw:0,jump:false,run:false,...c},flags);return down}
 s.teleport({x:0,y:400,z:0})
 let a=s.position();fall(60);let b=s.position()
 assert.ok(Math.abs(a.y-b.y-25)<.01&&Math.abs(a.z-b.z-15)<.01,'free fall')
 a=b;fall(60,{run:true});b=s.position()
 assert.ok(Math.abs(a.y-b.y-40)<.01&&Math.abs(a.z-b.z-8)<.01,'dive')
 fall(1,{jump:true});assert.equal(flags.chute,true)
 fall(10,{jump:true});assert.equal(flags.chute,true,'a held key does not cut at once')
 a=s.position();fall(60);b=s.position();assert.ok(Math.abs(a.y-b.y-7)<.01&&Math.abs(a.z-b.z-9)<.01,'canopy')
 a=b;fall(60,{run:true});b=s.position();assert.ok(Math.abs(a.y-b.y-12)<.01&&Math.abs(a.z-b.z-6)<.01,'steep canopy')
 fall(1,{jump:true});assert.equal(flags.chute,false,'cut away')
 // Low down the canopy opens by itself and cannot be cut.
 s.teleport({x:0,y:drop.open-5,z:0});flags.wait=0
 fall(1);assert.equal(flags.chute,true);fall(1,{jump:true});assert.equal(flags.chute,true)
 assert.equal(fall(2000),true,'lands');assert.ok(s.position().y<1.2)
})

test('footsteps carry by pace, fade with distance and stop for quiet movers',async()=>{
 const {earshot,footsteps}=await import('../src/effects.js')
 const base={hp:100,air:false,ride:false,down:0,prone:false,duck:false,speed:0}
 assert.equal(earshot({...base,speed:8}),26);assert.equal(earshot({...base,speed:4.5}),11)
 for(const quiet of [{speed:2.25},{speed:4.5,duck:true},{speed:1.7,prone:true},{speed:8,ride:true},{speed:8,air:true},{speed:8,hp:0},{speed:3,down:1}])assert.equal(earshot({...base,...quiet}),0)
 const camera={position:{x:0,y:1,z:0},rotation:{y:0}},strides=new Map(),me={...base,id:'me',x:0,z:0,speed:8}
 const runner={...base,id:'r',x:10,z:0,speed:8},walker={...base,id:'w',x:-5,z:0,speed:5},far={...base,id:'f',x:40,z:0,speed:8},sneak={...base,id:'s',x:2,z:0,speed:2.25}
 let heard=[]
 for(let i=0;i<60;i++)heard.push(...footsteps(strides,[me,runner,walker,far,sneak],me,camera,1/60))
 // One second: a runner covers 8 m (five strides of 1.5 m), a walker 5 m (three).
 assert.equal(heard.filter(e=>e.pan>0).length,5);assert.equal(heard.filter(e=>e.pan<0).length,3)
 assert.ok(heard.every(e=>e.kind==='step'&&e.level>0))
 const near=footsteps(new Map([['r',1.49]]),[{...runner,x:3}],me,camera,1/60)[0],off=footsteps(new Map([['r',1.49]]),[{...runner,x:20}],me,camera,1/60)[0]
 assert.ok(near.level>off.level)
})
