import {canvasStub} from './canvas-stub.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {guns} from '../src/arsenal.js'
import {limits} from '../src/loadout.js'
import {district} from '../src/district.js'
import {field} from '../src/field.js'
import {royale,rings,longRings} from '../src/royale.js'
import {snapshot,blankState,restore} from '../src/duty.js'
globalThis.document={createElement:canvasStub}
const level=district(0),grid=field(level.site.ground,level.solids,level.site.base)
const doors=()=>level.doors.map(d=>({...d,open:false}))
const flat=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)

test('long matches use eight shrinking, hardening stages',()=>{
 assert.equal(longRings.length,8);assert.equal(rings.length,5)
 for(const list of [rings,longRings]){
   for(let i=1;i<list.length;i++){
     assert.ok(list[i].r<list[i-1].r&&list[i].damage>=list[i-1].damage&&list[i].wait<=list[i-1].wait)
   }
   assert.equal(list.at(-1).r,0)
 }
 const m=royale({field:grid,count:4,seed:3,long:true,scale:4,doors:doors(),humans:[]})
 assert.equal(m.state.stages.length,8);assert.equal(m.state.stages[0].r,longRings[0].r*4)
 const total=m.state.stages.reduce((n,s)=>n+s.wait+s.shrink,0)
 assert.ok(total>14*60&&total<17*60,'about a quarter of an hour: '+total)
 assert.equal(royale({field:grid,count:4,seed:3,doors:doors(),humans:[]}).state.stages.length,5)
})

test('a supply drop comes down inside the next circle and opens with the best loot',()=>{
 const m=royale({field:grid,count:6,seed:9,doors:doors(),humans:[{id:'A'}]}),{state}=m
 // Keep everyone alive and out of the way for the length of the test.
 const idle=()=>{for(const p of state.players)Object.assign(p,{hp:100,air:true,boarded:false,y:900,top:1000,land:{x:0,z:0},lean:{x:0,z:0}})}
 idle()
 assert.deepEqual(state.drops,[])
 let seen=null
 while(!seen&&state.t<20*400){idle();m.step();seen=state.drops[0]}
 assert.ok(seen,'a drop was called');assert.equal(state.zone.phase,1)
 assert.equal(seen.done,0);assert.ok(seen.y-seen.land>140)
 assert.ok(flat(seen,state.zone.to)<=state.zone.to.r,'inside the next circle')
 assert.ok(grid.walkable(seen.x,seen.z))
 // In flight the wire carries it and no case exists yet.
 const cases=state.loot.length
 const view=blankState();restore(view,JSON.parse(JSON.stringify(snapshot(state,'A',{ack:0,hp:1,at:[0,0,0],notes:[]}))),'A')
 assert.equal(view.drops.length,1);assert.ok(Math.abs(view.drops[0].y-seen.y)<.01);assert.equal(view.drops[0].done,0)
 let ticks=0
 while(!seen.done&&ticks++<20*40){idle();m.step()}
 assert.ok(ticks>20*22&&ticks<20*27,'about twenty five seconds under the canopy: '+ticks)
 assert.equal(seen.y,seen.land);assert.equal(state.loot.length,cases+1)
 const box=state.loot.at(-1)
 assert.equal(box.drop,true);assert.equal(box.id,seen.id)
 assert.ok(box.stock.sniper===1||box.stock.lmg===1)
 for(const k of Object.keys(box.stock))assert.ok(guns[k]||Object.hasOwn(limits,k),k)
 assert.ok(box.stock.plate===3&&box.stock.scope===1&&box.stock.helmet===1)
 // The beacon stays for a minute and a half, then only the case remains.
 for(let i=0;i<20*91&&state.winner===null;i++){idle();m.step()}
 assert.ok(!state.drops.includes(seen));assert.ok(state.loot.includes(box))
})

test('the last small circles get no drop',()=>{
 const m=royale({field:grid,count:6,seed:2,doors:doors(),humans:[{id:'A'}]}),{state}=m
 const called=new Set()
 while(state.zone.until!==Infinity&&state.t<20*600){
   for(const p of state.players)Object.assign(p,{hp:100,air:true,boarded:false,y:900,top:1000,land:{x:0,z:0},lean:{x:0,z:0}})
   m.step()
   for(const d of state.drops)called.add(d.id)
 }
 assert.equal(state.zone.phase,rings.length-1)
 assert.ok(called.size>=1&&called.size<=3,'drops: '+called.size)
})
