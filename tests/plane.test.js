// Light planes: two stand on the large maps, each with a long open run ahead
// of its nose, placed on a seeded sequence of their own after every other
// vehicle. One shared fixed-step flight model needs speed to fly, stalls
// below it, turns by banking, meets ground and walls, and lands on open
// ground. Bots leave them alone.
import test from 'node:test'
import assert from 'node:assert/strict'
import {districtGame,terrain} from '../server/district-game.js'
import {simulation} from '../src/physics.js'
import {walk,glide,residency} from '../src/drill.js'
import {fleet,crewed,adrift} from '../src/fleet.js'
import {types,kinds,fly,aviate,vehicle,sink,stall,unstick,approach,gentle,brisk,reach} from '../src/motor.js'
import {airstrips,run,verge} from '../src/airstrip.js'
import {lineup,coachwork} from '../src/lineup.js'
import {quadStands} from '../src/quad.js'
import {stations} from '../src/fuel.js'
import {helipads,surface} from '../src/helipad.js'
import {moorings} from '../src/mooring.js'
import {parking} from '../src/parking.js'
import {royale} from '../src/royale.js'
import {snapshot,blankState,restore} from '../src/duty.js'
const flat=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const sequence=seed=>{let s=seed;return ()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296)}
// What stood ready before planes existed.
function earlier(level,grid,seed,random=sequence(seed)){
 const spots=[...coachwork(parking(level.site,grid,random,level.vehicles||6),seed),...moorings(level,grid,seed)]
 spots.push(...helipads(level,grid,seed,spots))
 const pumps=stations(level,grid,seed,spots)
 spots.push(...quadStands(level,grid,seed,[...spots,...pumps]))
 return {spots,pumps,random}
}
// A plane on a wide flat field with a full tank and somebody at the controls.
const flatland=()=>0,open=()=>false
function craft(fuel=100){const v=crewed('Plane',0,0,0,0);v.fuel=fuel;v.crew[0]='P';v.seat=0;return v}
const steps=(v,n,hand,deck=flatland,blocked=open)=>{let hit=0;for(let i=0;i<n;i++)hit+=fly(v,hand,deck,blocked);return hit}
// Off the ground and level at about this height, at full throttle.
function airborne(height=60,fuel=100){
 const v=craft(fuel)
 steps(v,200,{throttle:1})
 for(let i=0;i<6000&&v.y<height;i++)steps(v,1,{throttle:1,rise:1})
 steps(v,90,{throttle:1})
 assert.ok(v.y>=height&&v.lift===0&&v.speed>stall+8,'up and level')
 return v
}
test('planes stand only on the large maps, each with a long, open, gentle run ahead and clear of everything else',()=>{
 for(const area of [0,9,22]){
   const {level,grid}=terrain(area)
   assert.equal(level.planes,undefined)
   for(const seed of [1,2,3])assert.ok(!lineup(level,grid,seed,sequence(seed)).spots.some(p=>p.kind==='Plane'),'no plane in a district')
 }
 for(const area of [101,102,206]){
   const {level,grid}=terrain(area),ground=surface(level)
   assert.equal(level.planes,2)
   for(const seed of [1,2,3,7,12]){
     const {spots,pumps}=earlier(level,grid,seed),taken=[...spots,...pumps]
     const stands=airstrips(level,grid,seed,taken)
     assert.deepEqual(airstrips(level,grid,seed,taken),stands)
     assert.equal(stands.length,2,area+' seed '+seed+' has '+stands.length)
     for(const p of stands){
       assert.equal(p.kind,'Plane');assert.ok(Math.hypot(p.x,p.z)>=40)
       const fx=-Math.sin(p.yaw),fz=-Math.cos(p.yaw)
       let last=ground(p.x,p.z)
       const first=last
       assert.ok(p.y>=first&&p.y-first<1)
       for(let d=-9;d<=run;d+=3){
         const x=p.x+fx*d,z=p.z+fz*d,y=ground(x,z)
         assert.ok(Math.max(Math.abs(x),Math.abs(z))<=grid.half-30,'inside the map')
         for(const o of [-verge,0,verge])assert.ok(grid.walkable(x-fz*o,z+fx*o),'open ground along the run')
         assert.ok(Math.abs(y-last)<=.4&&Math.abs(y-first)<=5,'a gentle run')
         for(const o of taken)assert.ok(Math.hypot(o.x-x,o.z-z)>=15,'nothing stands on the run')
         last=y
       }
     }
     assert.ok(flat(stands[0],stands[1])>=120)
     assert.deepEqual(airstrips(level,grid,seed,taken,0),[])
   }
   assert.notDeepEqual(airstrips(level,grid,1),airstrips(level,grid,2))
 }
 // Never part of the road parking order.
 assert.deepEqual(kinds,['Car','Bike','Truck','Pickup'])
 assert.ok(types.Plane.fly&&types.Plane.wing&&types.Plane.seats===2&&!types.Helicopter.wing)
})
test('everything set out before the planes, the tanks, loot, bot landings and the first start are the same with and without them',()=>{
 for(const [area,seed] of [[101,5],[101,12],[102,8],[206,3]]){
   const {level,grid}=terrain(area),count=40
   const before=earlier(level,grid,seed),{spots,pumps}=lineup(level,grid,seed,sequence(seed))
   const n=before.spots.length,planes=spots.slice(n)
   // The shared line-up only appends, and the match's own sequence is as far on as it was.
   assert.deepEqual(spots.slice(0,n),before.spots);assert.deepEqual(pumps,before.pumps)
   assert.ok(planes.length===2&&planes.every(p=>p.kind==='Plane'))
   assert.deepEqual(planes,airstrips(level,grid,seed,[...before.spots,...before.pumps]))
   const random=sequence(seed);lineup(level,grid,seed,random)
   assert.equal(random(),before.random())
   // The room builds exactly that, in that order.
   const game=districtGame({ids:['P1'],teams:[0],size:1,area,seed,count}),{vehicles}=game.state
   assert.deepEqual(vehicles.map(v=>[v.kind,v.x,v.y,v.z,v.yaw]),spots.map((p,i)=>[p.kind||kinds[i%kinds.length],p.x,p.y,p.z,p.yaw]))
   assert.ok(vehicles.slice(n).every(v=>v.kind==='Plane'&&v.wing&&v.crew.length===2&&v.fuel>=35&&!v.aloft&&v.lift===0))
   game.close()
   // Two matches on one seed, with and without the planes.
   const world=list=>royale({field:grid,count,crates:level.crates||70,scale:level.scale||1,long:!!level.long,size:2,skill:1,seed,humans:[],doors:[],pumps,
     vehicles:list.map((p,i)=>crewed(p.kind||kinds[i%kinds.length],p.x,p.y,p.z,p.yaw,p.body))})
   const plain=world(before.spots),flown=world(spots)
   assert.deepEqual(flown.state.vehicles.slice(0,n).map(v=>v.fuel),plain.state.vehicles.map(v=>v.fuel))
   const picture=m=>JSON.stringify({loot:m.state.loot,shops:m.state.shops,zone:m.state.zone,players:m.state.players.map(p=>[p.id,p.team,p.x,p.y,p.z,p.land,p.lean,p.gun,p.helmet,p.frag])})
   assert.equal(picture(flown),picture(plain))
   const landings=m=>{
     const out=new Map()
     for(let t=0;t<420;t++){
       m.step()
       for(const p of m.state.players)if(!p.air&&!out.has(p.id))out.set(p.id,[p.x,p.y,p.z,m.state.t])
     }
     return [...out]
   }
   assert.deepEqual(landings(flown),landings(plain))
 }
})
test('it needs speed to leave the ground, climbs, holds its height with the controls let go and keeps under its ceiling',()=>{
 const v=craft()
 // Standing still, and rolling too slowly, pulling up does nothing.
 assert.equal(steps(v,60,{rise:1}),0);assert.deepEqual([v.x,v.y,v.z,v.speed,v.aloft],[0,0,0,0,false])
 steps(v,150,{throttle:1,rise:1})
 assert.ok(v.speed>unstick-4&&v.speed<unstick&&v.y===0&&!v.aloft,'still on its wheels at '+v.speed)
 const roll=-v.z
 // A little faster and it is off, within sixty metres of where it stood.
 steps(v,60,{throttle:1,rise:1})
 assert.ok(v.aloft&&v.y>1&&v.lift>0&&roll<60,JSON.stringify([v.y,v.lift,roll]))
 steps(v,600,{throttle:1,rise:1})
 assert.ok(v.y>60&&Math.abs(v.lift-8)<.01&&v.speed>40&&v.slope>.1,'a steady climb')
 // Nothing held: it levels off, slows to its approach speed and stays up.
 steps(v,900,{})
 const height=v.y
 assert.ok(Math.abs(v.speed-approach)<.01&&v.lift===0&&v.aloft&&Math.abs(v.slope)<.01)
 steps(v,600,{})
 assert.equal(v.y,height);assert.equal(v.hp,100)
 // Throttle forward it reaches its top speed and no more.
 steps(v,900,{throttle:1})
 assert.equal(v.speed,v.top);assert.equal(v.y,height)
 // Held in a climb it stops under its ceiling.
 steps(v,3000,{throttle:1,rise:1})
 assert.ok(v.y>reach-1&&v.y<reach+2,'at '+v.y)
 // Nose down it gathers a little more than its top speed, and levels out when let go.
 steps(v,240,{throttle:1,rise:-1})
 assert.ok(v.lift<-9&&v.speed>v.top&&v.speed<=v.top*1.1&&v.slope<-.1)
 steps(v,120,{throttle:1})
 assert.equal(v.lift,0)
 // The same hands give the same flight, step for step.
 const a=craft(),b=craft()
 for(let i=0;i<1500;i++){
   const hand={throttle:i<900?1:i%7?0:-1,turn:Math.sin(i/90),rise:i>180&&i<700?1:i>1200?-1:0}
   fly(a,hand,flatland,open);aviate(b,hand,flatland,open)
 }
 assert.deepEqual(a,b)
})
test('it turns by banking, tighter when slow, and steers on its wheels',()=>{
 const fast=airborne(),slow=airborne()
 steps(slow,600,{})
 const round=(v,hand)=>{const yaw=v.yaw,y=v.y;steps(v,300,hand);return [(yaw-v.yaw)/5,v.y-y]}
 const [quick]=round(fast,{throttle:1,turn:1}),[tight,fell]=round(slow,{turn:1})
 // A right turn: the right wing drops and the heading swings round to the right.
 assert.ok(fast.bank<-.7&&fast.bank>=-.81&&quick>.2&&tight>quick*1.5,JSON.stringify({bank:fast.bank,quick,tight}))
 assert.equal(fell,0)
 // Radius of turn: under fifty metres at approach speed, a wide sweep at full speed.
 assert.ok(slow.speed/tight<50&&fast.speed/quick>120&&fast.speed/quick<220)
 const left=airborne();steps(left,300,{throttle:1,turn:-1})
 assert.ok(left.bank>.7&&left.yaw>.5&&Math.abs(left.yaw+fast.yaw)<1e-9)
 // Let go, the wings come level and it flies straight.
 steps(fast,240,{throttle:1})
 const yaw=fast.yaw;steps(fast,60,{throttle:1})
 assert.ok(Math.abs(fast.bank)<.01&&Math.abs(fast.yaw-yaw)<.001)
 // On the ground it steers without leaning, and not at all standing still.
 const taxi=craft();steps(taxi,60,{turn:1})
 assert.equal(taxi.yaw,0)
 steps(taxi,120,{throttle:taxi.speed<6?1:0,turn:1})
 assert.ok(taxi.yaw<-.5&&taxi.bank===0&&!taxi.aloft&&taxi.y===0)
})
test('below its stalling speed it drops nose down until it has its speed again, or meets the ground hard',()=>{
 const v=airborne(90)
 // Brake held in the air takes the speed off and the wings let go.
 let n=0
 while(v.speed>=stall&&n++<900)steps(v,1,{throttle:-1})
 const top=v.y
 assert.ok(n<600&&Math.abs(top-v.y)<.001,'it held its height down to the stall')
 steps(v,90,{throttle:-1})
 assert.ok(v.speed<stall&&v.lift<-5&&v.slope<-.3&&v.y<top-5,JSON.stringify([v.speed,v.lift,v.slope,v.y]))
 // Pulling up does not help while it is stalled.
 const sinking=v.lift;steps(v,30,{throttle:-1,rise:1})
 assert.ok(v.lift<=sinking)
 // Brake released, the nose finds speed and it flies again, lower than it was.
 let fell=0
 while(v.speed<stall&&fell++<600)steps(v,1,{})
 steps(v,180,{})
 assert.ok(fell<400&&v.aloft&&v.lift===0&&v.speed>=stall&&v.y<top-15&&v.y>20&&v.hp===100,JSON.stringify([fell,v.y,v.speed]))
 // Stalled close to the ground there is no room: a hard landing hurts it and whoever flies it.
 const low=airborne(12)
 let hit=0
 for(let i=0;i<900&&low.aloft;i++)hit+=steps(low,1,{throttle:-1})
 assert.ok(!low.aloft&&hit>10&&low.hp===100-hit&&low.y===0,JSON.stringify({hit,hp:low.hp}))
})
test('it lands whole on open ground when slow and shallow, by hand or held Down, and is hurt coming in steep or fast',()=>{
 // Held Down with the throttle let go it comes in by itself and rolls to a stop.
 const auto=airborne(50)
 let hit=0,steepest=0,touched=0
 for(let i=0;i<3000&&(auto.aloft||auto.speed);i++){
   const was=auto.aloft
   hit+=steps(auto,1,{rise:-1});steepest=Math.min(steepest,auto.lift)
   if(was&&!auto.aloft)touched=auto.speed
 }
 assert.ok(!auto.aloft&&auto.speed===0&&auto.y===0&&hit===0&&auto.hp===100)
 assert.ok(touched>stall&&touched<=brisk&&steepest>=-10.01,JSON.stringify({touched,steepest}))
 // By hand: down to a few metres, level, brake off the speed, settle, brake on the wheels.
 const hand=airborne(40)
 while(hand.y>4)steps(hand,1,{rise:-1})
 steps(hand,60,{})
 let last=0
 for(let i=0;i<1200&&hand.aloft;i++){last=hand.lift;steps(hand,1,{throttle:hand.speed>stall+3?-1:0,rise:-1})}
 assert.ok(!hand.aloft&&hand.hp===100&&-last<=gentle&&hand.speed<brisk)
 const rolling=hand.speed,from=hand.z
 steps(hand,240,{throttle:-1})
 assert.ok(rolling>stall&&hand.speed<=0&&hand.speed>=-4&&from-hand.z<40,'wheel brakes stop it within forty metres')
 // It can be turned round on the ground and taken off again.
 steps(hand,120,{});steps(hand,200,{throttle:1});steps(hand,120,{throttle:1,rise:1})
 assert.ok(hand.aloft&&hand.hp===100)
 // Too fast along the ground costs a little; flown into it nose down costs a lot.
 const quick=airborne(20)
 let scrape=0
 for(let i=0;i<900&&quick.aloft;i++)scrape+=steps(quick,1,{throttle:1,rise:-1})
 assert.ok(quick.speed>brisk&&scrape>0&&scrape<60&&quick.hp===100-scrape&&!quick.aloft,JSON.stringify({scrape,speed:quick.speed}))
 const dive=airborne(60),hill=q=>q.z<-2000?90:0
 dive.z=-1700
 let crash=0
 for(let i=0;i<900&&dive.hp&&dive.z>-2100;i++)crash+=steps(dive,1,{throttle:1},hill)
 assert.ok(crash>=100&&dive.hp===0&&dive.speed===0,'a hillside met at speed wrecks it '+crash)
})
test('a wall is a hard hit, gentle ground carries its wheels, and the edge of the match turns it round unharmed',()=>{
 // A wall across its path in the air: it stops there, hurt, and falls.
 const v=airborne(30),before=v.z,wall=q=>q.z<before-40
 let hit=0
 for(let i=0;i<120&&!hit;i++)hit=steps(v,1,{throttle:1},flatland,wall)
 assert.ok(hit>100&&v.hp===0&&v.speed===0&&v.z>=before-40.5,JSON.stringify({hit,hp:v.hp}))
 // Wrecked, it comes down no faster than a helicopter with nobody in it.
 let fastest=0
 for(let i=0;i<1200&&v.aloft;i++){const y=v.y;steps(v,1,{throttle:1,rise:1},flatland,wall);fastest=Math.max(fastest,(y-v.y)*60)}
 assert.ok(!v.aloft&&fastest<=sink+.01)
 // Rolling: a gentle rise is ridden up, a bank stops it with a knock.
 const slope=q=>Math.max(0,(-q.z-20)*.1),up=craft()
 assert.equal(steps(up,240,{throttle:up.speed<12?1:0},slope),0)
 assert.ok(up.y>1&&!up.aloft&&up.hp===100)
 const bank=q=>q.z<-30?1.5:0,into=craft()
 let knock=0
 for(let i=0;i<300;i++)knock+=steps(into,1,{throttle:into.speed<12?1:0},bank)
 assert.ok(knock>0&&into.z>-31&&into.y===0&&into.hp<100)
 // The edge of the match: no harm, no stop, and it is soon flying back inside.
 const edge=q=>Math.max(Math.abs(q.x),Math.abs(q.z))>1000?'edge':false
 for(const [x,z,yaw] of [[0,-900,0],[900,300,-Math.PI/2],[-700,-950,.4],[950,950,-.8]]){
   const p=airborne(60);Object.assign(p,{x,z,yaw})
   let out=0,hits=0,met=0
   const fence=q=>{const e=edge(q);if(e&&!met)met=1;return e}
   for(let i=0;i<1800&&met<300;i++){hits+=steps(p,1,{throttle:1},flatland,fence);out=Math.max(out,Math.abs(p.x),Math.abs(p.z));if(met)met++}
   assert.ok(met===300&&out<=1000&&hits===0&&p.hp===100&&p.aloft&&p.speed>40&&p.y>55,JSON.stringify({x,z,met,out,hits,speed:p.speed,y:p.y}))
   // Five seconds on it is inside and no longer closing on the edge it came to:
   // flying away from it, or along it with room to spare out of a corner.
   const side=Math.abs(p.x)>Math.abs(p.z)?'x':'z',away=-(side==='x'?-Math.sin(p.yaw):-Math.cos(p.yaw))*Math.sign(p[side])
   assert.ok(Math.max(Math.abs(p.x),Math.abs(p.z))<975&&away>-.01,JSON.stringify({at:[p.x,p.z],yaw:p.yaw,away}))
   // With a hundred metres to see it coming it banks away and never reaches the edge.
   // Set down right beside it, it wheels round at the edge instead.
   assert.ok(Math.max(Math.abs(x),Math.abs(z))>900?out<=1000:out<990,'came to '+out)
 }
})
test('it burns fuel by the throttle, glides down when the tank is dry, and sinks to a stop with nobody at the controls',()=>{
 const idle=craft(50);steps(idle,600,{})
 assert.equal(idle.fuel,50,'standing with the throttle closed burns nothing')
 const full=airborne(60,50),cruise=airborne(60,50)
 steps(cruise,900,{})
 const a=full.fuel,b=cruise.fuel
 steps(cruise,600,{});steps(full,600,{throttle:1})
 assert.ok(a-full.fuel>2*(b-cruise.fuel-0)&&b-cruise.fuel>1&&a-full.fuel<10,JSON.stringify([a-full.fuel,b-cruise.fuel]))
 // Dry: the engine stops, it cannot hold its height, and it can still be steered to a landing.
 const dry=airborne(80);dry.fuel=3
 let n=0
 while(dry.fuel>0&&n++<3000)steps(dry,1,{throttle:1})
 assert.equal(dry.fuel,0)
 const top=dry.y;steps(dry,300,{throttle:1,rise:1,turn:1})
 assert.ok(dry.y<top-8&&dry.lift<=-3.4&&dry.lift>=-3.51&&dry.yaw<-.5&&dry.speed<dry.top,JSON.stringify([top,dry.y,dry.lift,dry.speed]))
 let hit=0
 for(let i=0;i<3000&&dry.aloft;i++)hit+=steps(dry,1,{throttle:1})
 assert.ok(!dry.aloft&&hit===0&&dry.hp===100&&dry.speed<=brisk&&dry.speed>=stall,'a glide ends in a whole landing at '+dry.speed)
 steps(dry,900,{throttle:1})
 assert.equal(dry.speed,0,'and it will not go again')
 // Nobody at the controls: it stops and sinks like a helicopter.
 const empty=airborne(70)
 let fastest=0,sinking=0
 for(;sinking<3000&&empty.aloft;sinking++){const y=empty.y;steps(empty,1,null);fastest=Math.max(fastest,(y-empty.y)*60)}
 assert.ok(!empty.aloft&&empty.speed===0&&empty.hp===100&&Math.abs(fastest-sink)<.01&&empty.lift===0,JSON.stringify({fastest,speed:empty.speed}))
 // A plane with no gauge, as in free roam, never runs dry.
 const free=airborne(40);delete free.fuel
 steps(free,6000,{throttle:1,turn:.3})
 assert.ok(free.aloft&&free.speed>40&&free.fuel===undefined)
})
// One person's private world, as the room server builds it.
function person(area,vehicles){
 const {level:base,grid}=terrain(area),level={...base,...(base.guard?{limit:base.guard()}:{})},notes=[]
 const sim=simulation(level.solids,level.bounds,level),stream=residency(level,sim)
 const cars=fleet(level,sim,t=>notes.push(t),{shared:vehicles,me:'P'})
 return {level,grid,sim,cars,notes,stream,
   put(x,z){sim.teleport({x,y:grid.ground(x,z)+1,z});stream(sim.position());for(let i=0;i<40;i++)walk(sim,{a:0,b:0,yaw:0})}}
}
test('on the South map it is boarded, taken off along its run, jumped from under a canopy, and comes down by itself',()=>{
 const {level,grid}=terrain(101),{spots}=lineup(level,grid,5,sequence(5)),stand=spots.find(p=>p.kind==='Plane')
 const plane=crewed('Plane',stand.x,stand.y,stand.z,stand.yaw),me=person(101,[plane]),state={hurt(){assert.fail('no crash')}}
 plane.fuel=80
 try{
   me.put(stand.x+3.2*Math.cos(stand.yaw),stand.z-3.2*Math.sin(stand.yaw))
   assert.equal(me.cars.nearby(),plane);me.cars.enter()
   assert.equal(me.cars.current,plane);assert.equal(me.notes.at(-1),'Plane · Pilot')
   // Throttle forward along the run; Up once it is fast enough.
   let lifted=0
   for(let i=0;i<700;i++){
     me.cars.tick(1,0,plane.speed>=unstick,state);me.stream(me.sim.position())
     if(!lifted&&plane.aloft)lifted=flat(plane,stand)
   }
   const height=me.cars.height(plane)
   assert.ok(lifted>0&&lifted<run&&height>40&&plane.speed>40&&plane.hp===100,JSON.stringify({lifted,height,speed:plane.speed}))
   assert.ok(plane.fuel<80)
   // No seat change and no stepping out in the air; the caller may let the rider fall.
   assert.notEqual(me.cars.exit(),'jump');assert.equal(me.cars.current,plane);assert.equal(me.notes.at(-1),'Land before getting out')
   assert.equal(me.cars.exit(true),'jump')
   const p=me.sim.position()
   assert.equal(me.cars.current,null);assert.deepEqual(plane.crew,[null,null])
   assert.ok(Math.abs(p.y-plane.y-1)<.01&&me.sim.free(p)&&plane.aloft&&plane.speed===0)
   // The rider falls as from the transport and the canopy opens; the plane sinks by itself.
   const flags={chute:false},top=plane.y
   let falling=true,fastest=0
   for(let i=0;i<4000&&(falling||plane.aloft);i++){
     if(falling){falling=!glide(me.sim,level.site.ground,level.half-4,level.inside,{a:0,b:0,yaw:0,jump:false,run:false},flags);me.stream(me.sim.position())}
     else walk(me.sim,{a:0,b:0,yaw:0})
     if(plane.aloft){const y=plane.y;adrift(level,[plane],plane);fastest=Math.max(fastest,(y-plane.y)*60)}
   }
   for(let i=0;i<30;i++)walk(me.sim,{a:0,b:0,yaw:0})
   assert.ok(!falling&&flags.chute&&me.sim.grounded(),'the rider landed')
   assert.ok(!plane.aloft&&Math.abs(fastest-sink)<.01&&plane.hp===100&&plane.y<top-30&&me.cars.height(plane)===0)
   console.log({lifted,height,top,landed:[plane.x,plane.y,plane.z]})
 }finally{me.sim.dispose()}
})
test('bots never take a plane, even one standing beside them on a long way to go',()=>{
 const {level,grid}=terrain(101)
 for(const seed of [5,8]){
   const {spots,pumps}=lineup(level,grid,seed,sequence(seed)),stands=spots.filter(p=>p.kind==='Plane')
   const planes=stands.map(p=>crewed('Plane',p.x,p.y,p.z,p.yaw))
   const m=royale({field:grid,count:24,crates:120,scale:level.scale,long:true,size:2,skill:1,seed,humans:[],doors:[],pumps,vehicles:planes})
   for(let t=0;t<2400&&m.state.winner===null;t++){
     // Keep a few bots standing at the wing with far to travel.
     if(t%200===40)for(const [i,p] of m.state.players.filter(p=>p.hp>0&&!p.air).slice(0,4).entries())Object.assign(p,{x:stands[i%2].x+4,z:stands[i%2].z+4,y:grid.ground(stands[i%2].x+4,stands[i%2].z+4),route:[],ride:null})
     m.step()
     for(const v of planes){assert.ok(!v.crew.some(Boolean));assert.deepEqual([v.x,v.y,v.z,v.speed],[v.spawn.x,v.spawn.y,v.spawn.z,0])}
   }
 }
})
test('only planes carry a 4 on the wire, the browser rebuilds them by it, and older rows still read',()=>{
 const game=districtGame({ids:['P1'],teams:[0],size:1,area:101,seed:5,count:40}),{vehicles}=game.state
 try{
   const wire=JSON.parse(JSON.stringify(snapshot(game.state,'P1',game.people.get('P1').report()))),state=blankState()
   restore(state,wire,'P1')
   assert.deepEqual(wire.vehicles.map(row=>row[7]),vehicles.map(v=>v.kind==='Plane'?4:v.kind==='Quad'?3:v.fly?2:v.float?1:0))
   assert.equal(vehicles.filter(v=>v.kind==='Plane').length,2);assert.equal(vehicles.at(-1).kind,'Plane')
   let turn=0
   const built=state.vehicles.map(v=>crewed(v.kind||kinds[turn++%kinds.length],v.x,v.y,v.z,v.yaw,v.body))
   for(const [i,v] of vehicles.entries())assert.deepEqual([built[i].kind,built[i].w,built[i].l,built[i].h,built[i].seats,built[i].crew.length,built[i].wing,built[i].fly,built[i].lift],[v.kind,v.w,v.l,v.h,v.seats,v.crew.length,v.wing,v.fly,v.lift])
   // A room from before planes sends none; its rows read as they did.
   const past=blankState()
   restore(past,{...wire,vehicles:wire.vehicles.filter(r=>r[7]!==4)},'P1')
   assert.deepEqual(past.vehicles.map(v=>v.kind),vehicles.filter(v=>v.kind!=='Plane').map(v=>v.kind==='Quad'?'Quad':v.fly?'Helicopter':v.float?'Boat':undefined))
 }finally{game.close()}
})
test('the plane model is one shared body with a propeller that turns for a pilot and is redrawn as it turns',async()=>{
 const {canvasStub}=await import('./canvas-stub.js')
 globalThis.document={createElement:canvasStub}
 const {motorModel}=await import('../src/models.js')
 const cache=new Map(),a=crewed('Plane',0,0,0,0),b=crewed('Plane',30,5,0,1),heli=motorModel(crewed('Helicopter',0,0,0,0),null,cache)
 const one=motorModel(a,null,cache),two=motorModel(b,null,cache)
 const triangles=one.root.children.reduce((n,m)=>n+m.geometry.index.count/3,0)
 console.log('Plane',one.root.children.length,'meshes',triangles,'triangles')
 assert.equal(one.root.children.length,2);assert.ok(triangles>=300&&triangles<=700)
 assert.equal(one.root.children[0].geometry,two.root.children[0].geometry)
 assert.notEqual(one.root.children[0].geometry,heli.root.children[0].geometry)
 const [body,prop]=one.root.children
 body.geometry.computeBoundingBox();prop.geometry.computeBoundingBox()
 const {min,max}=body.geometry.boundingBox
 // The wheels stand on the origin; the body is as long as its box and the wings reach well past it.
 assert.ok(Math.abs(min.y)<.001&&max.y<=a.h+.15&&max.z-min.z<=a.l+.02&&max.z-min.z>a.l-.3&&max.x-min.x>=8&&max.x-min.x<=9.5,JSON.stringify([min,max]))
 // The propeller is on the nose, ahead of the body.
 assert.ok(prop.position.z<min.z&&prop.position.x===0&&prop.geometry.boundingBox.max.y>.8)
 // Standing empty it is still. Nothing is redrawn.
 one.draw();two.draw()
 const rest=prop.matrix.clone()
 for(let i=0;i<30;i++)one.draw()
 assert.ok(prop.rotation.z===0&&prop.matrix.equals(rest))
 // With a pilot it runs up, and its matrix follows every frame.
 a.crew[0]='P'
 let last=prop.rotation.z,turned=0
 for(let i=0;i<120;i++){
   const was=prop.matrix.clone();one.draw()
   if(prop.rotation.z>last&&!prop.matrix.equals(was))turned++
   last=prop.rotation.z
 }
 assert.equal(turned,120);assert.ok(prop.rotation.z>30)
 assert.ok(two.root.children[1].rotation.z===0,'each plane turns its own')
 // The body takes the plane's pitch and bank.
 Object.assign(a,{x:4,y:50,z:-9,yaw:.7,slope:.2,bank:-.6});one.draw()
 assert.deepEqual([one.root.position.x,one.root.position.y,one.root.position.z,one.root.rotation.x,one.root.rotation.y,one.root.rotation.z],[4,50,-9,.2,.7,-.6])
 // Left empty on the ground it runs down again.
 a.crew[0]=null
 for(let i=0;i<900;i++)one.draw()
 const still=prop.rotation.z;one.draw()
 assert.equal(prop.rotation.z,still)
})
