// Deterministic local replay, separate from the ordinary live HTTP clock gate.
// BRL_REPLAY_DETAIL=1 adds intrusive timing of collision operations.
import assert from 'node:assert/strict'
import {readFileSync,statSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {districtGame,terrain} from '../server/district-game.js'
import {replayDigest,replayLimits} from '../server/district-replay.js'
import {solverProfile} from '../server/solver-profile.js'
import {check} from '../src/orders.js'
export function replayDistrict(records,{detail=false}={}){
 assert.ok(Array.isArray(records)&&records.length>1&&records.length<=replayLimits.steps+1,'invalid replay length')
 assert.ok(!records.some(r=>r.type==='overflow'),'replay overflow')
 const first=records[0],cfg=first.config
 assert.equal(first.type,'start')
 assert.equal(first.version,1)
 assert.ok(cfg&&Array.isArray(cfg.ids)&&cfg.ids.length>=1&&cfg.ids.length<=16&&new Set(cfg.ids).size===cfg.ids.length&&cfg.ids.every(id=>/^P[1-9][0-9]*$/.test(id)),'invalid replay participants')
 assert.ok(Array.isArray(cfg.teams)&&cfg.teams.length===cfg.ids.length&&cfg.teams.every(n=>Number.isSafeInteger(n)&&n>=0&&n<16),'invalid replay teams')
 assert.ok([1,2,4].includes(cfg.size)&&[20,40].includes(cfg.count)&&Number.isInteger(cfg.area)&&Number.isSafeInteger(cfg.seed)&&[0,1,2].includes(cfg.skill),'invalid replay config')
 const game=districtGame({...cfg,profilePhysics:detail})
 const terrainVertices=detail?new WeakSet(terrain(cfg.area).level.tiles.map(tile=>tile.vertices)):undefined
 const loot={},timings=[]
 let events=0,commands=0,releases=0,peakAttempts=0,landed=new Set()
 const verify=(record,reports,t)=>assert.equal(replayDigest(reports),record.digest,'report digest mismatch at step '+t)
 try{
   verify(first,game.reports(()=>undefined),0)
   for(const [i,r] of records.slice(1).entries()){
     assert.equal(r.type,'step')
     assert.equal(r.t,i+1,'invalid step sequence')
     assert.ok(Array.isArray(r.events))
     for(const e of r.events){
       assert.ok(++events<=replayLimits.events&&Array.isArray(e)&&Number.isInteger(e[1])&&e[1]>=0&&e[1]<cfg.ids.length,'invalid replay event')
       const id=cfg.ids[e[1]]
       if(e[0]==='release'){game.release(id);releases++;continue}
       assert.equal(e[0],'orders')
       const data=e[2];check(data)
       assert.ok((commands+=data.commands.length)<=replayLimits.commands,'command limit')
       loot[id]=data.loot
       game.receive(id,data)
     }
     const profile={},start=performance.now()
     if(detail)profile.solver=solverProfile(()=>game.step(profile),true,terrainVertices)
     else game.step(profile)
     const reports=game.reports(id=>loot[id]),ms=performance.now()-start
     verify(r,reports,r.t)
     for(const [id,p] of Object.entries(reports))if(!p.me.falling)landed.add(id)
     peakAttempts=Math.max(peakAttempts,profile.peakAttempts)
     timings.push({t:r.t,ms,...profile})
   }
   const sorted=timings.map(r=>r.ms).sort((a,b)=>a-b)
   return {steps:timings.length,events,commands,releases,peakAttempts,landed:landed.size,digest:records.at(-1).digest,
     costP95:sorted[Math.floor(sorted.length*.95)],costMax:sorted.at(-1),spikes:timings.sort((a,b)=>b.ms-a.ms).slice(0,3)}
 }finally{game.close()}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const file=process.argv[2]
 assert.ok(file,'usage: node tests/replay-room.js REPLAY.json')
 const info=statSync(file)
 assert.ok(info.isFile()&&info.size<64*1024*1024,'oversized or non-file replay')
 const raw=readFileSync(file)
 console.log(JSON.stringify(replayDistrict(JSON.parse(raw),{detail:process.env.BRL_REPLAY_DETAIL==='1'})))
}
