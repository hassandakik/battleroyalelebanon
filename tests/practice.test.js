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
