import test from 'node:test'
import assert from 'node:assert/strict'
import {hub} from '../server/hub.js'
import {featured} from '../server/district-host.js'
import {known,national} from '../src/region.js'
import {places} from '../src/geo.js'

const duration=20*60*1000
function setup(now=0){
 let time=now
 const district={known,featured,count:()=>40,start({ids,teams,area}){
   return {area,state:{winner:null,players:ids.map((id,i)=>({id,team:teams[i]}))},step(){}}
 }}
 const h=hub(undefined,district,()=>time)
 const act=(person,op,data={})=>h.request({key:person.key,op,...data})
 const person=()=>h.request({op:'hello'})
 return {h,act,person,set:t=>time=t}
}
const config={mode:'District',size:1,cap:16,area:9,skill:1}
test('featured deployment visits every original national start once, with exact shared boundaries',()=>{
 const {h,set}=setup(),seen=new Set()
 for(let i=0;i<places.length;i++){
   set(i*duration)
   const a=h.featured()
   assert.ok(known(a.area)&&a.area>=national)
   assert.ok(known(a.next)&&a.next>=national)
   assert.equal(a.remaining,duration)
   assert.ok(!seen.has(a.area));seen.add(a.area)
   set((i+1)*duration-1)
   assert.deepEqual(h.featured(),{...a,remaining:1})
   set((i+1)*duration)
   assert.equal(h.featured().area,a.next)
 }
 assert.equal(seen.size,places.length)
 set(places.length*duration)
 assert.equal(h.featured().area,national)
})
test('featured queue uses server time and merges only compatible rooms; boundary never moves existing players',()=>{
 const {h,act,person,set}=setup(duration-1)
 const [a,b,c,d,e,f]=Array.from({length:6},person)
 const first=h.featured()
 const left=act(a,'queue',{...config,featured:true})
 assert.equal(left.area,first.area)
 // Deliberately stale/forged location and clock do not choose the featured start.
 const right=act(b,'queue',{...config,area:9999,featured:true,time:999999999})
 assert.equal(right.code,left.code)
 assert.equal(act(c,'queue',{...config,featured:true,skill:2}).area,first.area)
 assert.notEqual(act(c,'poll').code,left.code)
 assert.notEqual(act(d,'queue',{...config,featured:true,size:2}).code,left.code)
 set(duration)
 const next=act(e,'queue',{...config,featured:true})
 assert.equal(next.area,first.next)
 assert.notEqual(next.code,left.code)
 assert.equal(act(a,'poll').area,first.area)
 act(a,'start')
 assert.equal(h.rooms.get(left.code).game.area,first.area)
 assert.equal(act(b,'poll').area,first.area)
 assert.equal(act(f,'create',config).area,9)
})
test('manual, invite and arena behavior stays independent; invalid featured actions rejected',()=>{
 const {h,act,person}=setup()
 const [a,b,c,d]=Array.from({length:4},person)
 const privateRoom=act(a,'create',config)
 assert.equal(act(b,'join',{code:privateRoom.code}).area,9)
 assert.throws(()=>act(c,'create',{...config,featured:true}))
 assert.throws(()=>act(c,'queue',{...config,mode:'Royale',featured:true}))
 assert.throws(()=>act(c,'queue',{...config,featured:'true'}))
 assert.equal(act(c,'queue',config).area,9)
 const feature=act(d,'queue',{...config,featured:true})
 assert.notEqual(feature.code,act(c,'poll').code)
 assert.equal(feature.area,h.featured().area)
 assert.throws(()=>act(d,'queue',{...config,featured:true}),/Leave first/)
})
test('waiting room reports missing people, countdown, cancellation and actual launch',()=>{
 const {h,act,person}=setup()
 const [a,b,c]=Array.from({length:3},person)
 const first=act(a,'queue',config)
 assert.deepEqual(first.waiting,{need:1,seconds:0})
 assert.deepEqual(act(b,'queue',config).waiting,{need:0,seconds:4})
 h.advance()
 for(let i=0;i<20;i++)h.advance()
 assert.deepEqual(act(a,'poll').waiting,{need:0,seconds:3})
 act(b,'leave')
 assert.deepEqual(act(a,'poll').waiting,{need:1,seconds:0})
 // Rejoining before an advance must create a fresh countdown.
 assert.deepEqual(act(c,'queue',config).waiting,{need:0,seconds:4})
 for(let i=0;i<81;i++)h.advance()
 assert.equal(act(a,'poll').waiting,undefined)
})
