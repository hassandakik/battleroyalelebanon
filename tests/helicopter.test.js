// Helicopters: a few stand on open ground in every battle, placed on their
// own seeded sequence after every other vehicle. One shared flight model
// climbs, hovers, meets ground and walls, lands and comes down by itself.
import test from 'node:test'
import assert from 'node:assert/strict'
import {districtGame,terrain} from '../server/district-game.js'
import {simulation} from '../src/physics.js'
import {walk,glide,residency,approach} from '../src/drill.js'
import {fleet,crewed,adrift} from '../src/fleet.js'
import {types,kinds,fly,overlaps,support,vehicle,climb,sink,ceiling} from '../src/motor.js'
import {helipads,surface} from '../src/helipad.js'
import {moorings} from '../src/mooring.js'
import {parking} from '../src/parking.js'
import {royale} from '../src/royale.js'
import {snapshot,blankState,restore} from '../src/duty.js'
const flat=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const sequence=seed=>{let s=seed;return ()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296)}
// One person's private world, as the room server builds it.
function person(area,vehicles){
 const {level:base,grid}=terrain(area),level={...base,...(base.guard?{limit:base.guard()}:{})},notes=[]
 const sim=simulation(level.solids,level.bounds,level),stream=residency(level,sim)
 const cars=fleet(level,sim,t=>notes.push(t),{shared:vehicles,me:'P'})
 return {level,grid,sim,cars,notes,stream,
   put(x,z){sim.teleport({x,y:grid.ground(x,z)+1,z});stream(sim.position());for(let i=0;i<40;i++)walk(sim,{a:0,b:0,yaw:0})}}
}
test('helicopters stand on open, level ground, apart from each other and from every other vehicle',()=>{
 for(const area of [0,4,9,16,22,101,102,206]){
   const {level,grid}=terrain(area),ground=surface(level),most=area>=100?level.helis:1
   assert.equal(level.helis,area>=100?4:undefined)
   for(const seed of [1,2,3,7]){
     const others=[...parking(level.site,grid,sequence(seed),level.vehicles||6),...moorings(level,grid,seed)]
     const pads=helipads(level,grid,seed,others)
     assert.deepEqual(helipads(level,grid,seed,others),pads)
     assert.ok(pads.length>=1&&pads.length<=most,area+' has '+pads.length)
     for(const [i,p] of pads.entries()){
       assert.equal(p.kind,'Helicopter')
       assert.ok(Math.max(Math.abs(p.x),Math.abs(p.z))<=grid.half-40&&level.inside?.(p.x,p.z)!==false)
       // Walkable all round the rotor and nearly flat under it.
       let low=Infinity,high=-Infinity
       for(let a=0;a<16;a++)for(const r of [0,4.5,9]){
         const x=p.x+r*Math.sin(a*Math.PI/8),z=p.z+r*Math.cos(a*Math.PI/8),y=ground(x,z)
         assert.ok(grid.walkable(x,z),'open ground at '+[area,seed,x,z])
         low=Math.min(low,y);high=Math.max(high,y)
       }
       assert.ok(high-low<=1.2,'level within '+(high-low))
       // It stands on the ground, and nothing solid is under or inside it.
       const pose={...types.Helicopter,...p}
       assert.ok(p.y>=ground(p.x,p.z)&&p.y-ground(p.x,p.z)<.6)
       assert.equal(support(pose,level.solids,p.y),p.y)
       assert.ok(!level.solids.some(b=>overlaps(pose,b)))
       for(const o of others)assert.ok(flat(p,o)>=24,'clear of other vehicles')
       for(const o of pads.slice(0,i))assert.ok(flat(p,o)>=60,'apart from each other')
     }
   }
   // Each match draws its own stand.
   assert.notDeepEqual(helipads(level,grid,1),helipads(level,grid,2))
 }
 // Never part of the road parking order, which free roam and old matches share.
 assert.deepEqual(kinds,['Car','Bike','Truck','Pickup'])
 assert.deepEqual([types.Helicopter.seats,types.Helicopter.top,climb,sink,ceiling],[4,28,6,4,120])
})
test('road parking, moorings, loot and bot landings are the same with and without helicopters',()=>{
 for(const [area,seed] of [[9,4],[9,12],[22,6],[101,5],[101,12],[102,8]]){
   const {level,grid}=terrain(area),count=area>=100?40:20,random=sequence(seed)
   const roads=parking(level.site,grid,random,level.vehicles||6),berths=moorings(level,grid,seed),turn=random()*Math.PI*2
   const game=districtGame({ids:['P1'],teams:[0],size:1,area,seed,count})
   // Quad bikes and planes were added after the helicopters since; they follow them.
   const {vehicles}=game.state,tail=vehicles.slice(roads.length+berths.length),rest=tail.filter(v=>v.fly&&!v.wing)
   assert.deepEqual(tail.map(v=>v.kind),[...rest.map(()=>'Helicopter'),...tail.slice(rest.length).map(v=>v.wing?'Plane':'Quad')])
   // The room appends them after the unchanged road vehicles and boats.
   for(const [i,p] of [...roads,...berths].entries()){
     assert.equal(vehicles[i].kind,p.kind||kinds[i%kinds.length])
     assert.deepEqual([vehicles[i].x,vehicles[i].y,vehicles[i].z,vehicles[i].yaw],[p.x,p.y,p.z,p.yaw])
   }
   assert.equal(berths.length,area===101?level.boats:0)
   assert.ok(rest.length>=1&&rest.length<=(area>=100?4:1)&&rest.every(v=>v.kind==='Helicopter'&&v.fly&&v.crew.length===4))
   assert.deepEqual(rest.map(v=>[v.x,v.y,v.z,v.yaw]),helipads(level,grid,seed,[...roads,...berths]).map(p=>[p.x,p.y,p.z,p.yaw]))
   // The match's own sequence ran on undisturbed: the first person starts where they always did.
   const start=approach(level,turn),[x,,z]=game.report('P1').me.at
   assert.ok(Math.hypot(x-start.x,z-start.z)<.01)
   game.close()
   // Two matches on one seed, with and without the helicopters.
   const world=pads=>{
     const list=[...roads.map((p,i)=>crewed(kinds[i%kinds.length],p.x,p.y,p.z,p.yaw)),...[...berths,...pads].map(p=>crewed(p.kind,p.x,p.y,p.z,p.yaw))]
     return royale({field:grid,count,crates:level.crates||70,scale:level.scale||1,long:!!level.long,size:2,skill:1,seed,humans:[],vehicles:list,doors:[]})
   }
   const plain=world([]),flown=world(rest.map(v=>({...v.spawn,kind:v.kind})))
   assert.equal(flown.state.vehicles.length,plain.state.vehicles.length+rest.length)
   const picture=m=>JSON.stringify({loot:m.state.loot,shops:m.state.shops,zone:m.state.zone,players:m.state.players.map(p=>[p.id,p.team,p.x,p.y,p.z,p.land,p.lean,p.gun,p.helmet,p.frag])})
   assert.equal(picture(flown),picture(plain))
   assert.equal(plain.state.loot.length>=(level.crates||70),true)
   const landings=m=>{
     const out=new Map()
     for(let t=0;t<420;t++){
       m.step()
       for(const p of m.state.players)if(!p.air&&!out.has(p.id))out.set(p.id,[p.x,p.y,p.z,m.state.t])
     }
     return [...out]
   }
   const before=landings(plain),after=landings(flown)
   assert.equal(before.length,count);assert.deepEqual(after,before)
 }
})
test('the flight model climbs, hovers, cruises, keeps under its ceiling and lands softly',()=>{
 const level=()=>0,free=()=>false,v={...vehicle('Helicopter',0,0,0,0),seat:0}
 const run=(hand,n,deck=level,blocked=free)=>{let hit=0;for(let i=0;i<n;i++)hit+=fly(v,hand,deck,blocked);return hit}
 // On its skids it neither rolls nor turns.
 run({throttle:1,turn:1},120)
 assert.deepEqual([v.x,v.y,v.z,v.yaw,v.speed,v.aloft],[0,0,0,0,0,false])
 // Up at six metres a second.
 run({rise:1},180)
 assert.equal(v.lift,climb);assert.ok(v.aloft&&v.y>14&&v.y<18,'climbed '+v.y)
 // Hands off: it stops climbing and holds its height exactly.
 run({},60)
 const held=v.y
 run({},300)
 assert.deepEqual([v.lift,v.y,v.speed],[0,held,0])
 // Forward to top speed, nose down, straight along its heading.
 run({throttle:1},420)
 assert.equal(v.speed,types.Helicopter.top);assert.ok(v.z<-120&&v.x===0&&v.slope<-.2&&v.y===held)
 // A right turn leans into the turn.
 run({throttle:1,turn:1},60)
 assert.ok(v.yaw<-.3&&v.x>0&&v.bank<-.1)
 // Nothing pressed: it comes to a hover by itself.
 run({},600)
 assert.deepEqual([v.speed,v.lift,v.y],[0,0,held]);assert.ok(Math.abs(v.slope)<.01&&Math.abs(v.bank)<.01)
 // Backwards is slow.
 run({throttle:-1},300);assert.equal(v.speed,-8);run({},300)
 // The ceiling stands 120 m over the ground below, and follows it down.
 run({rise:1},60*30)
 assert.deepEqual([v.y,v.lift],[ceiling,0])
 run({rise:1},60*25,()=>-40)
 assert.ok(v.y<=ceiling-40+.5&&v.y>=ceiling-41,'followed the ground to '+v.y)
 // Down at up to six metres a second, eased into a touchdown that hurts nothing.
 let fastest=0,touch=0
 for(let i=0;i<4000&&v.aloft;i++){
   const y=v.y
   touch=-v.lift
   assert.equal(fly(v,{rise:-1},level,free),0)
   fastest=Math.max(fastest,(y-v.y)*60)
 }
 assert.ok(Math.abs(fastest-climb)<.01,'sank at '+fastest);assert.ok(touch>1&&touch<=1.4,'touched down at '+touch)
 assert.deepEqual([v.y,v.lift,v.aloft,v.hp],[0,0,false,100])
})
test('a gentle rise lifts it; a hillside and a wall are hard hits it can climb away from; the edge of the match is not',()=>{
 const free=()=>false,fresh=(y,speed=0)=>({...vehicle('Helicopter',0,y,0,0),seat:0,speed,aloft:true})
 // Ground rising one in three under a low pass carries it up unharmed.
 const slope=p=>Math.max(0,(-p.z-20)/3),a=fresh(2)
 for(let i=0;i<600;i++)assert.equal(fly(a,{throttle:1},slope,free),0)
 assert.ok(a.z<-150&&a.y>=slope(a)&&a.y>40&&a.hp===100&&a.speed===28)
 // A cliff face is a crash at the speed it had, as for a car.
 const cliff=p=>p.z<-40?30:0,b=fresh(5)
 let hit=0
 for(let i=0;i<600&&!hit;i++)hit=fly(b,{throttle:1},cliff,free)
 assert.ok(hit>0&&hit===Math.round((Math.sqrt(2*7*40)-4)*3)&&b.hp===100-hit,'hit '+hit)
 assert.ok(b.speed===0&&b.z>-40-.01&&b.y===5)
 // It is still flying: up and over.
 for(let i=0;i<60*6;i++)fly(b,{rise:1},cliff,free)
 assert.ok(b.y>30)
 for(let i=0;i<240;i++)assert.equal(fly(b,{throttle:1},cliff,free),0)
 assert.ok(b.z<-60)
 // A wall or another vehicle in the way: the same hit, and it may still rise past it.
 const wall=p=>p.z<-30&&p.y<20,c=fresh(5,28)
 assert.equal(fly(c,{throttle:1},()=>0,p=>p.z<-.1),72)
 assert.deepEqual([c.hp,c.speed,c.z],[28,0,0])
 const d=fresh(5)
 hit=0
 for(let i=0;i<600&&!hit;i++)hit=fly(d,{throttle:1},()=>0,wall)
 assert.ok(hit>0&&d.z>=-30&&d.speed===0)
 for(let i=0;i<60*4;i++)fly(d,{rise:1,throttle:1},()=>0,wall)
 assert.ok(d.y>20&&d.z<-30)
 // The unseen edge of the match stops it dead and unharmed.
 const g=fresh(40,28)
 for(let i=0;i<120;i++)assert.equal(fly(g,{throttle:1},()=>0,p=>p.z<-3&&'edge'),0)
 assert.ok(g.z>=-3&&g.z<-2.5&&g.speed<.2&&g.hp===100&&g.y===40,JSON.stringify(g))
 // Something overhead stops the climb without harm.
 const e=fresh(5)
 for(let i=0;i<300;i++)assert.equal(fly(e,{rise:1},()=>0,p=>p.y>10),0)
 assert.ok(e.y<=10&&e.y>9.8&&e.lift===0)
 // A wreck answers no controls.
 const f=fresh(30);f.hp=0
 for(let i=0;i<120;i++)fly(f,{rise:1,throttle:1},()=>0,free)
 assert.ok(f.y<30&&f.z===0)
})
test('with nobody at the controls it stops, sinks at a survivable rate and lands unharmed',()=>{
 const v={...vehicle('Helicopter',0,90,0,0),seat:-1,speed:24,lift:6,aloft:true}
 let fastest=0,touch=0,ticks=0
 for(;ticks<6000&&v.aloft;ticks++){
   const y=v.y
   touch=-v.lift
   assert.equal(fly(v,null,()=>0,()=>false),0)
   if(ticks>90)fastest=Math.max(fastest,(y-v.y)*60)
 }
 assert.ok(Math.abs(fastest-sink)<.01,'sank at '+fastest);assert.ok(touch>1&&touch<=1.4,'touched down at '+touch)
 assert.deepEqual([v.y,v.speed,v.lift,v.hp,v.aloft],[0,0,0,100,false])
 // About 25 seconds from 90 m, and it drifted to a stop on the way.
 assert.ok(ticks>60*20&&ticks<60*32&&v.z<-10&&v.z>-60,ticks+' ticks to '+v.z)
})
test('in a district it is boarded, flown into a building, over it, landed on its roof and left on the ground',()=>{
 const {level,grid}=terrain(9),[pad]=helipads(level,grid,3),ground=surface(level)
 const heli=crewed('Helicopter',pad.x,pad.y,pad.z,pad.yaw),me=person(9,[heli]),hits=[],state={hurt:n=>hits.push(n)}
 const tick=(throttle,turn,up,down)=>{me.cars.tick(throttle,turn,up,state,down);me.stream(me.sim.position())}
 try{
   me.put(pad.x+2.6*Math.cos(pad.yaw),pad.z-2.6*Math.sin(pad.yaw))
   assert.equal(me.cars.nearby(),heli)
   me.cars.enter()
   assert.equal(me.cars.current,heli);assert.deepEqual(me.notes,['Helicopter · Pilot']);assert.deepEqual(heli.crew,['P',null,null,null])
   // Nothing happens on the ground until it lifts.
   for(let i=0;i<60;i++)tick(1,1,false,false)
   assert.deepEqual([heli.x,heli.y,heli.z,heli.yaw,heli.aloft],[pad.x,pad.y,pad.z,pad.yaw,false])
   for(let i=0;i<150;i++)tick(0,0,true,false)
   assert.ok(heli.aloft&&me.cars.height(heli)>8)
   // In the air nobody steps out, changes seat or sends it home.
   me.cars.exit();me.cars.change();me.cars.recover()
   assert.deepEqual(me.notes.slice(1),['Land before getting out','Land to change seat','Land first']);assert.equal(me.cars.mine,0)
   // A building with a clear run at its south wall, half way up.
   const clear=v=>!level.solids.some(b=>overlaps(v,b))&&ground(v.x,v.z)<v.y-1
   const block=level.solids.find(([x,y,z,w,h,d,,roof])=>{
     if(roof||w<8||d<8||h<10||Math.max(Math.abs(x),Math.abs(z))>170)return false
     for(let run=3.4;run<=20;run+=.5)if(!clear({...heli,x,y:y+h/4,z:z+d/2+run,yaw:0}))return false
     return true
   })
   const [bx,by,bz,bw,bh,bd]=block,top=by+bh/2
   Object.assign(heli,{x:bx,y:by+bh/4,z:bz+bd/2+20,yaw:0,speed:0,lift:0})
   for(let i=0;i<400&&!hits.length;i++)tick(1,0,false,false)
   assert.equal(hits.length,1);assert.ok(heli.hp<100&&heli.hp>60&&heli.speed===0,'hp '+heli.hp)
   assert.ok(heli.z-heli.l/2>=bz+bd/2-.01&&heli.z-heli.l/2<bz+bd/2+.5,'stopped at the wall')
   const hp=heli.hp
   // Over the top and down onto whatever the roof offers.
   while(heli.y<top+6)tick(0,0,true,false)
   while(heli.z>bz+1)tick(heli.speed<6?1:0,0,false,false)
   while(heli.speed)tick(0,0,false,false)
   for(let i=0;i<2000&&heli.aloft;i++)tick(0,0,false,true)
   assert.ok(!heli.aloft&&heli.y>=top&&heli.y<top+2.5,'stands '+(heli.y-top)+' above the wall head')
   assert.ok(Math.abs(heli.x-bx)<bw/2&&Math.abs(heli.z-bz)<bd/2);assert.equal(me.cars.height(heli),0)
   assert.equal(heli.hp,hp);assert.equal(hits.length,1)
   assert.ok(!level.solids.some(b=>overlaps(heli,b)))
   // Back over the stand, down, and out beside it.
   while(heli.y<top+6)tick(0,0,true,false)
   Object.assign(heli,{x:pad.x,y:pad.y+12,z:pad.z,yaw:pad.yaw,speed:0,lift:0})
   for(let i=0;i<2000&&heli.aloft;i++)tick(0,0,false,true)
   assert.deepEqual([heli.x,heli.y,heli.z,heli.aloft],[pad.x,pad.y,pad.z,false])
   me.cars.change()
   assert.equal(me.cars.mine,1);assert.deepEqual(heli.crew,[null,'P',null,null])
   // A passenger cannot fly it.
   for(let i=0;i<120;i++)tick(1,0,true,false)
   assert.deepEqual([heli.y,heli.aloft],[pad.y,false])
   me.cars.exit()
   const out=me.sim.position()
   assert.equal(me.cars.current,null);assert.deepEqual(heli.crew,[null,null,null,null])
   assert.ok(flat(out,heli)<4&&Math.abs(out.y-.89-grid.ground(out.x,out.z))<.3)
   console.log({pad:[pad.x,pad.z],building:[bx,bz,bw,bh,bd],roof:heli.hp,stood:top})
 }finally{me.sim.dispose()}
})
test('it crosses the sea and stops unharmed at the edge of a district and of a region',()=>{
 for(const area of [9,101]){
   const {level,grid}=terrain(area),[pad]=helipads(level,grid,5),ground=surface(level)
   const heli=crewed('Helicopter',pad.x,pad.y,pad.z,pad.yaw),me=person(area,[heli]),state={hurt(){assert.fail('no crash at the edge')}}
   try{
     me.put(pad.x+2.6*Math.cos(pad.yaw),pad.z-2.6*Math.sin(pad.yaw));me.cars.enter()
     // West, holding 50 to 60 m over whatever is below, until it will go no farther.
     let wet=0,far=0,still=0
     for(let i=0;i<60*150&&still<120;i++){
       const h=me.cars.height(heli),turn=Math.atan2(Math.sin(Math.PI/2-heli.yaw),Math.cos(Math.PI/2-heli.yaw))
       me.cars.tick(h>30?1:0,Math.max(-1,Math.min(1,-turn*2)),h<50,state,h>60);me.stream(me.sim.position())
       if(level.waterline!==undefined&&ground(heli.x,heli.z)<=level.waterline+.01)wet++
       far=Math.max(far,-heli.x);still=h>30&&heli.speed<.5?still+1:0
     }
     const edge=area>=100?level.half:(level.bounds?.x??222)-3
     assert.ok(far>edge-2&&far<=edge+.01&&-heli.x>edge-2,area+' reached '+far+' of '+edge)
     assert.equal(heli.hp,100);assert.ok(heli.aloft&&me.cars.height(heli)>30)
     // The district has no sea. The region has a coast, and it is flown over.
     assert.equal(wet>600,area===101,area+' over water for '+wet)
     console.log({area,edge,far,wet})
   }finally{me.sim.dispose()}
 }
})
test('leaving in the air drops the rider under a canopy while the helicopter comes down by itself',()=>{
 const {level,grid}=terrain(9),[pad]=helipads(level,grid,3)
 const heli=crewed('Helicopter',pad.x,pad.y,pad.z,pad.yaw),me=person(9,[heli]),state={hurt(){assert.fail('no crash')}}
 try{
   me.put(pad.x+2.6*Math.cos(pad.yaw),pad.z-2.6*Math.sin(pad.yaw));me.cars.enter()
   for(let i=0;i<420;i++){me.cars.tick(i>120?1:0,0,true,state);me.stream(me.sim.position())}
   const height=me.cars.height(heli)
   assert.ok(heli.y-pad.y>35&&height>20&&heli.speed>20,'at '+height)
   // Where the caller cannot let the rider fall, they stay in.
   assert.notEqual(me.cars.exit(),'jump');assert.equal(me.cars.current,heli);assert.equal(me.notes.at(-1),'Land before getting out')
   assert.equal(me.cars.exit(true),'jump')
   const p=me.sim.position()
   assert.equal(me.cars.current,null);assert.deepEqual(heli.crew,[null,null,null,null])
   assert.ok(Math.abs(flat(p,heli)-(heli.w/2+.8))<.01&&Math.abs(p.y-heli.y-1)<.01&&me.sim.free(p))
   assert.ok(heli.aloft&&heli.speed===0)
   // The rider falls as from the transport: the canopy opens by itself below 45 m.
   const flags={chute:false},top=heli.y
   let falling=true,drops=0,sinking=0,fastest=0
   for(let i=0;i<3000&&(falling||heli.aloft);i++){
     if(falling){drops++;falling=!glide(me.sim,level.site.ground,level.half-4,level.inside,{a:0,b:0,yaw:0,jump:false,run:false},flags);me.stream(me.sim.position())}
     else walk(me.sim,{a:0,b:0,yaw:0})
     if(heli.aloft){const y=heli.y;adrift(level,[heli],heli);fastest=Math.max(fastest,(y-heli.y)*60);sinking++}
   }
   for(let i=0;i<30;i++)walk(me.sim,{a:0,b:0,yaw:0})
   const feet=me.sim.position()
   assert.ok(!falling&&flags.chute&&me.sim.grounded()&&feet.y>grid.ground(feet.x,feet.z),'the rider landed')
   // The machine sinks at four metres a second, lands where it was left and is not harmed.
   assert.ok(!heli.aloft&&Math.abs(fastest-sink)<.01&&sinking>height/sink*60)
   assert.ok(Math.abs(top-heli.y-height)<.01&&me.cars.height(heli)===0&&heli.hp===100&&heli.lift===0,[top,heli.y,height,me.cars.height(heli),heli.lift]+'')
   assert.ok(!level.solids.some(b=>overlaps(heli,b)))
   // An empty one on the ground is left alone.
   const rest=[heli.x,heli.y,heli.z]
   for(let i=0;i<60;i++)adrift(level,[heli],heli)
   assert.deepEqual([heli.x,heli.y,heli.z],rest)
   console.log({jumped:height,rider:drops,machine:sinking})
 }finally{me.sim.dispose()}
})
test('bots never take a helicopter, keep out of its seats and judge its riders by their height',()=>{
 const {level,grid}=terrain(9)
 const pads=[1,2,3].flatMap(seed=>helipads(level,grid,seed)),helis=pads.map(p=>crewed('Helicopter',p.x,p.y,p.z,p.yaw))
 const m=royale({field:grid,count:20,size:2,seed:11,humans:[],vehicles:helis,doors:[]})
 for(let t=0;t<2400&&m.state.winner===null;t++){
   m.step()
   for(const v of helis){assert.ok(!v.crew.some(Boolean));assert.deepEqual([v.x,v.y,v.z],[v.spawn.x,v.spawn.y,v.spawn.z])}
 }
 // A squad mate takes a seat beside a leader waiting in a car, and never in a helicopter.
 for(const kind of ['Car','Helicopter']){
   const ride=crewed(kind,pads[0].x,pads[0].y,pads[0].z,0)
   const g=royale({field:grid,count:4,size:2,seed:3,humans:[{id:'P'}],vehicles:[ride],doors:[]}),mate=g.state.players.find(p=>p.bot&&p.team===g.get('P').team)
   ride.crew[0]='P'
   for(let i=0;i<60;i++){
     g.sync('P',{x:ride.x,y:ride.y,z:ride.z,air:false,chute:false,ride,speed:0})
     if(!mate.ride)Object.assign(mate,{x:ride.x+3,y:ride.y,z:ride.z,air:false,chute:false,route:[]})
     g.step()
   }
   assert.equal(mate.ride,kind==='Car'?ride:null);assert.equal(ride.crew.includes(mate.id),kind==='Car')
 }
 // Straight overhead at 110 m is out of a bot's sight; low down it is a target.
 const heli=helis[0],hurts=[]
 const g=royale({field:grid,count:2,size:1,seed:5,humans:[{id:'P'}],vehicles:[heli],doors:[],see:()=>true,hurt:(p,n)=>{hurts.push(n);return 100}})
 const bot=g.state.players.find(p=>p.bot),base=grid.ground(heli.x,heli.z)
 heli.crew[0]='P'
 for(const [height,shot] of [[110,false],[4,true]]){
   hurts.length=0
   for(let i=0;i<400;i++){
     g.sync('P',{x:heli.x,y:base+height,z:heli.z,air:false,chute:false,ride:heli,speed:0})
     Object.assign(bot,{x:heli.x+9,y:grid.ground(heli.x+9,heli.z),z:heli.z,air:false,chute:false,route:[],med:0})
     g.step()
   }
   assert.equal(hurts.length>0,shot,'from '+height+' m')
 }
})
test('a pilot knocked down keeps the seat, and gear lost in the air falls to open ground',()=>{
 const {level,grid}=terrain(9),[pad]=helipads(level,grid,3)
 for(const kind of ['Car','Helicopter']){
   const ride=crewed(kind,pad.x,pad.y,pad.z,0),knocked=[]
   const g=royale({field:grid,count:4,size:2,seed:3,humans:[{id:'P1',team:0},{id:'P2',team:0}],vehicles:[ride],doors:[],knock:q=>knocked.push(q.id)})
   const high=kind==='Car'?pad.y:pad.y+60
   ride.crew[0]='P1';ride.y=high
   g.sync('P1',{x:ride.x,y:high,z:ride.z,air:false,chute:false,ride,speed:0})
   g.sync('P2',{x:ride.x+40,y:pad.y,z:ride.z,air:false,chute:false})
   g.down('P1')
   assert.deepEqual(knocked,['P1']);assert.equal(g.get('P1').down,1)
   assert.equal(ride.crew[0],kind==='Car'?null:'P1');assert.equal(g.get('P1').ride,kind==='Car'?null:ride)
   // A second fall is final. Their gear lies where a survivor can reach it.
   const cases=g.state.loot.length
   g.down('P1')
   assert.equal(g.get('P1').hp,0);assert.deepEqual(ride.crew,[null,null,null,null]);assert.equal(g.state.loot.length,cases+1)
   const gear=g.state.loot.at(-1)
   assert.ok(grid.walkable(gear.x,gear.z)&&flat(gear,ride)<12);assert.equal(gear.y,kind==='Car'?high:grid.ground(gear.x,gear.z))
 }
})
test('only helicopters carry a 2 on the wire, and older rows still read',()=>{
 const game=districtGame({ids:['P1'],teams:[0],size:1,area:101,seed:5,count:40}),{vehicles}=game.state
 const wire=JSON.parse(JSON.stringify(snapshot(game.state,'P1',game.people.get('P1').report()))),state=blankState()
 restore(state,wire,'P1')
 // Since fuel follows the mark in every row, a road vehicle writes 0 there.
 assert.deepEqual(wire.vehicles.map(row=>row[7]),vehicles.map(v=>v.wing?4:v.fly?2:v.float?1:v.kind==='Quad'?3:0))
 assert.deepEqual(state.vehicles.map(v=>v.kind),vehicles.map(v=>v.wing?'Plane':v.fly?'Helicopter':v.float?'Boat':v.kind==='Quad'?'Quad':undefined))
 assert.ok(vehicles.some(v=>v.fly)&&vehicles.some(v=>v.float))
 // Height travels as the row's y.
 const heli=vehicles.find(v=>v.fly),n=vehicles.indexOf(heli)
 heli.y+=57.25
 restore(state,JSON.parse(JSON.stringify(snapshot(game.state,'P1',game.people.get('P1').report()))),'P1')
 assert.ok(Math.abs(state.vehicles[n].y-heli.y)<.006)
 // Rows written before boats and helicopters, and unknown marks, are road vehicles.
 restore(state,{...wire,vehicles:wire.vehicles.map(row=>row.slice(0,7))},'P1')
 assert.ok(state.vehicles.every(v=>v.kind===undefined)&&state.vehicles.length===vehicles.length)
 restore(state,{...wire,vehicles:wire.vehicles.map(row=>[...row.slice(0,7),9])},'P1')
 assert.ok(state.vehicles.every(v=>v.kind===undefined))
 game.close()
})
test('the helicopter model is one small shared body with two rotors that turn for a pilot',async()=>{
 const {motorModel}=await import('../src/models.js')
 const cache=new Map(),a=crewed('Helicopter',0,0,0,0),b=crewed('Helicopter',9,3,0,1)
 const one=motorModel(a,null,cache),two=motorModel(b,null,cache)
 const triangles=one.root.children.reduce((n,m)=>n+m.geometry.index.count/3,0)
 console.log('Helicopter',one.root.children.length,'meshes',triangles,'triangles')
 assert.equal(one.root.children.length,3);assert.ok(triangles>=200&&triangles<=600)
 assert.equal(one.root.children[0].geometry,two.root.children[0].geometry)
 assert.equal(one.root.children[1].material,two.root.children[1].material)
 // The body fits its collision box and stands on its skids; only the rotor reaches past it.
 const [body,main,tail]=one.root.children
 body.geometry.computeBoundingBox();main.geometry.computeBoundingBox()
 const {min,max}=body.geometry.boundingBox
 assert.ok(max.x-min.x<=a.w&&max.z-min.z<=a.l+.1&&Math.abs(min.y)<.01&&max.y<=a.h+.1,JSON.stringify([min,max]))
 assert.ok(main.position.y+main.geometry.boundingBox.max.y<=a.h+.1&&main.geometry.boundingBox.max.x>a.w)
 // Empty on the ground the rotors stand still.
 for(let i=0;i<30;i++){one.draw();two.draw()}
 assert.ok(main.rotation.y===0&&tail.rotation.x===0)
 // With a pilot they run up, and the body takes the lean of the flight model.
 a.crew[0]='P';a.slope=-.2;a.bank=.1
 let last=0,step=0
 for(let i=0;i<200;i++){one.draw();two.draw();step=main.rotation.y-last;last=main.rotation.y}
 assert.ok(step>.7&&step<1&&tail.rotation.x>main.rotation.y)
 assert.deepEqual([one.root.rotation.x,one.root.rotation.z,two.root.position.x,two.root.position.y],[-.2,.1,9,3])
 assert.equal(two.root.children[1].rotation.y,0)
 // Left empty it keeps turning while it moves, then runs down.
 a.crew[0]=null
 for(let i=0;i<60;i++){a.y-=.05;one.draw()}
 const turning=main.rotation.y
 one.draw();assert.ok(main.rotation.y-turning>.5)
 for(let i=0;i<900;i++)one.draw()
 const still=main.rotation.y
 one.draw();assert.equal(main.rotation.y,still)
})
