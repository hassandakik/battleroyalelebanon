import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three/webgpu'
import {places} from '../src/geo.js'
import {district} from '../src/district.js'
import {prepare,streamer} from '../src/stream.js'
import {ready,simulation} from '../src/physics.js'
import {field} from '../src/field.js'
import {royale,rings,strikeZone} from '../src/royale.js'
import {parking} from '../src/theatre.js'
import {range} from '../src/range.js'
import {fleet} from '../src/fleet.js'
import {vehicle,overlaps} from '../src/motor.js'
import {gunfire} from '../src/effects.js'
await ready
const noop=()=>{}
globalThis.document={createElement:()=>({getContext:()=>new Proxy({},{get:(o,k)=>o[k]??noop})})}
const levels=places.map((_,i)=>district(i))
const grids=levels.map(l=>field(l.site.ground,l.solids,l.site.base))
const flat=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const run=m=>{while(!m.state.place&&m.state.t<20*400)m.step();return m.state}

test('every district has one large connected play area with clear routes',()=>{
 for(const [i,g] of grids.entries()){
   assert.ok(g.open.length>10000,places[i].name+' '+g.open.length)
   for(let n=0;n<12;n++){
     const a=g.center(g.open[Math.floor(n*g.open.length/12)]),b=g.center(g.open[Math.floor((11.5-n)*g.open.length/12)])
     const route=g.path(a,b)
     assert.deepEqual(route.at(-1),b)
     let p=a
     for(const q of route){assert.ok(g.direct(p,q),places[i].name);p=q}
   }
 }
})
test('open cells hold a standing player in the real physics world',()=>{
 for(const i of [0,4,10,14]){
   const level=district(i),sim=simulation(level.solids,level.bounds,level),g=grids[i]
   let bad=0
   for(let n=0;n<400;n++){
     const p=g.center(g.open[Math.floor(n*g.open.length/400)])
     if(!sim.free({x:p.x,y:g.ground(p.x,p.z)+1.15,z:p.z}))bad++
   }
   sim.dispose()
   assert.equal(bad,0,places[i].name)
 }
})
test('bot matches finish in all 17 districts with fights before the final ring',()=>{
 for(const [i,g] of grids.entries()){
   const m=royale({field:g,skill:i%3,seed:i+7}),s=run(m)
   assert.equal(s.place,1,places[i].name)
   assert.ok(s.t<20*330)
   assert.ok(s.players.reduce((n,p)=>n+p.kills,0)>=12,places[i].name)
   assert.equal(s.alive,1)
 }
})
test('matches replay exactly from a seed',()=>{
 const play=()=>{const s=run(royale({field:grids[2],seed:33}));return JSON.stringify([s.t,s.events,s.players.map(p=>[p.x,p.z,p.kills])])}
 assert.equal(play(),play())
})
test('each ring stays inside the last one and closes completely',()=>{
 const m=royale({field:grids[9],count:2,seed:5}),{zone,players}=m.state
 players[0].air=true;players[0].top=1e9;players[0].y=1e9
 let before=null
 while(m.state.t<20*320){
   if(zone.from!==before){before=zone.from;assert.ok(flat(zone.from,zone.to)<=zone.from.r-zone.to.r+.001)}
   m.step()
 }
 assert.equal(zone.r,0);assert.equal(zone.phase,rings.length-1)
})
test('an idle player is shot or caught by the ring and gets a correct place',()=>{
 let hp=100
 const m=royale({field:grids[0],seed:3,see:()=>true,hurt:n=>hp=Math.max(0,hp-n)})
 const p=grids[0].center(grids[0].open[9000]);m.sync({...p,y:grids[0].ground(p.x,p.z)+.9,air:false,hp})
 while(!m.state.place&&m.state.t<8000){m.sync({hp});m.step()}
 assert.equal(hp,0);assert.ok(m.state.place>=2&&m.state.place<=20)
 assert.equal(m.state.alive,m.state.place-1)
 const t=m.state.t;m.step();assert.equal(m.state.t,t)
})
test('armor, loot drops, kills and victory are accounted for once',()=>{
 const m=royale({field:grids[1],count:3,seed:8}),{state}=m,[a,b]=state.players
 assert.equal(m.hit(a,34),false,'No damage during the drop')
 for(const p of [a,b])Object.assign(p,p.land,{y:grids[1].ground(p.land.x,p.land.z),air:false})
 a.armor=50;m.hit(a,34)
 assert.equal(a.hp,89);assert.equal(a.armor,27)
 const n=state.loot.length
 m.hit(a,999);assert.equal(m.hit(a,999),false)
 assert.equal(state.loot.length,n+1);assert.equal(state.alive,2);assert.equal(state.you.kills,1)
 m.hit(b,999);assert.equal(state.place,1);assert.equal(state.you.kills,2)
})
test('shots pick the nearest figure and score the head separately',()=>{
 const near={x:0,y:0,z:10,hp:100},far={x:0,y:0,z:20,hp:100},o={x:0,y:1.15,z:0},d={x:0,y:0,z:1}
 assert.equal(strikeZone([far,near],o,d,100).p,near)
 assert.equal(strikeZone([near],o,d,5),null)
 assert.equal(strikeZone([{...near,air:true}],o,d,100),null)
 assert.equal(strikeZone([near],{...o,y:1.7},d,100).head,true)
})
test('roads provide clear parking for six vehicles in every district',()=>{
 for(const [i,g] of grids.entries()){
   let s=i+1
   const random=()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296)
   const spots=parking(levels[i].site,g,random,6)
   assert.equal(spots.length,6,places[i].name)
   for(const p of spots)assert.ok(!levels[i].solids.some(b=>overlaps(vehicle('Truck',p.x,p.y,p.z,p.yaw),b)),places[i].name)
 }
})
test('a match swaps in its own loot and vehicles, then restores the district',t=>{
 const level=prepare(district(10),10),sim=simulation(level.solids,level.bounds,level)
 t.after(()=>sim.dispose())
 streamer(level,sim)(sim.position())
 const combat=range(level.scene,sim,true,noop),cars=fleet(level,sim,noop),colliders=sim.counts().colliders
 const home=cars.cars.map(v=>[v.x,v.z])
 combat.engage({cast:()=>null})
 assert.equal(combat.crates.length,0)
 const box=combat.add(0,0,8,{ammo:24});combat.pickup()
 assert.equal(combat.state.bag.ammo,72);assert.ok(!combat.crates.includes(box))
 const spots=parking(level.site,grids[10],Math.random,6)
 cars.scatter(spots);assert.equal(cars.cars.length,6)
 assert.deepEqual(cars.cars.map(v=>[v.x,v.z]),spots.map(v=>[v.x,v.z]))
 cars.scatter(null);combat.reset()
 assert.deepEqual(cars.cars.map(v=>[v.x,v.z]),home);assert.equal(combat.crates.length,2)
 cars.scatter(spots);cars.scatter(null)
 assert.equal(sim.counts().colliders,colliders+3,'Spare vehicles are reused')
})
test('gunfire pans with the camera and ignores distant or old shots',()=>{
 const camera=new T.PerspectiveCamera(),q={x:20,z:0,shot:{t:9}}
 assert.ok(gunfire([q],8,camera)[0].pan>.9)
 camera.rotation.y=Math.PI
 assert.ok(gunfire([q],8,camera)[0].pan<-.9)
 assert.equal(gunfire([q],9,camera).length,0)
 assert.equal(gunfire([{...q,x:400}],8,camera).length,0)
})
