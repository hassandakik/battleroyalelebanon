// Runs one online district match. The hub calls step() twenty times a second.
import {prepare} from '../src/stream.js'
import {district} from '../src/district.js'
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import {connected,country,decode} from '../src/region.js'
import {ready,simulation} from '../src/physics.js'
import {field,withinField} from '../src/field.js'
import {royale} from '../src/royale.js'
import {crewed,adrift} from '../src/fleet.js'
import {kinds} from '../src/motor.js'
import {soldier} from '../src/soldier.js'
import {check} from '../src/orders.js'
import {parking} from '../src/parking.js'
import {moorings} from '../src/mooring.js'
import {helipads} from '../src/helipad.js'
import {travel} from '../src/lift.js'
import {approach,drop} from '../src/drill.js'
import {flight,flightAt} from '../src/insertion.js'
import {snapshot,snapshotBatch} from '../src/duty.js'
import {collisionWindow} from './collision-window.js'
import {layout,setup,sabotage3d} from '../src/sabotage3d.js'
import {threadTime,cpuSince} from './thread-time.js'
import {terrainColliders} from './terrain-colliders.js'
import {physicsProfile} from './physics-profile.js'
await ready
const cache=new Map()
let map
let whole
const lebanon=()=>whole??=decode(gunzipSync(readFileSync(new URL('../public/lebanon.bin',import.meta.url))),true)
const south=()=>map??=decode(gunzipSync(readFileSync(new URL('../public/south.bin',import.meta.url))))
export function terrain(area){
 let entry=cache.get(area)
 if(!entry){
   const level=area>=200?country(lebanon(),area-200,false).server():area>=connected?country(south(),area-connected,false).server():prepare(district(area,undefined,false),area),reach=(level.half||216)+24
   const grid=field(level.site.ground,level.solids.filter(b=>withinField(b,reach)),level.site.base,{half:level.half||216,size:level.cell||3,inside:level.inside})
   level.scene=null // No drawing resources were built.
   entry={level:{...level,half:grid.half,solidWindow:collisionWindow(level.solids),roofMeshes:new Map()},grid}
   if(cache.size>=6)cache.delete(cache.keys().next().value)
 }
 cache.delete(area);cache.set(area,entry)
 return entry
}
export function districtGame({ids,teams,size,area,skill=1,seed,count=20,profilePhysics=false,transport=false,plant=false}){
 const {level:base,grid}=terrain(area)
 const terrainPool=area>=connected&&process.env.BRL_TERRAIN_POOL==='1'?terrainColliders():null
 const level={...base,terrainCollider:terrainPool?.descriptor,hosted:true,doors:base.doors.map(d=>({shape:d.shape,axis:d.axis,open:false,...(d.lift?{lift:{...d.lift,at:0}}:{})}))}
 let s=seed;const random=()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296)
 // Sabotage 3D has its own ground, no vehicles and no aircraft.
 const rounds=plant?layout(grid,seed):null
 const vehicles=rounds?[]:[...parking(level.site,grid,random,level.vehicles||6).map((p,i)=>crewed(kinds[i%kinds.length],p.x,p.y,p.z,p.yaw)),
   ...moorings(level,grid,seed).map(p=>crewed(p.kind,p.x,p.y,p.z,p.yaw))]
 // Helicopters come last, on a sequence of their own.
 if(!rounds)vehicles.push(...helipads(level,grid,seed,vehicles).map(p=>crewed(p.kind,p.x,p.y,p.z,p.yaw)))
 const people=new Map(),probe=profilePhysics?physicsProfile():null,lifts=level.doors.filter(d=>d.lift)
 const plane=transport&&!rounds?flight(level,grid,seed):null
 const match=royale({field:grid,count,crates:level.crates||70,scale:level.scale||1,long:!!level.long,size,skill,seed,plane,vehicles,doors:level.doors,humans:ids.map((id,i)=>({id,team:teams[i]})),...(rounds?setup:{}),
   see:(p,q)=>people.get(q.id)?.seen(p)??false,hurt:(q,n,by,cause)=>people.get(q.id).hurt(n,by,cause),
   knock:q=>people.get(q.id)?.knock(),rise:q=>people.get(q.id)?.rise()})
 const turn=random()*Math.PI*2
 for(const p of match.state.players)if(!p.bot){
   // Squads start side by side. Rival squads are spread around the first circle.
   const a=turn+p.team*Math.PI*2/Math.ceil(ids.length/size),mates=ids.filter(id=>match.get(id).team===p.team).indexOf(p.id)
   const at=approach(level,a),x=at.x+mates*4,z=at.z
   const own=level.guard?{...level,limit:level.guard()}:level
   const sim=simulation(own.solids,own.bounds,own)
   people.set(p.id,soldier({level:own,sim:probe?probe.simulation(sim):sim,match,id:p.id,vehicles,plane,field:grid,start:plane?flightAt(plane,0):{x,y:grid.ground(x,z)+drop.height,z}}))
 }
 if(rounds)sabotage3d(match,rounds,{field:grid,seed,muster:(p,at,fresh,cash)=>people.get(p.id)?.muster(at,fresh,cash),hold:(p,at)=>people.get(p.id)?.hold(at)})
 return {
   state:match.state,area,people,
   step(profile){
     if(match.state.winner!==null)return
     // Lifts move once a tick for everyone and wait for anyone in the way.
     for(const d of lifts)if(d.lift.at!==(d.open?d.lift.rise:0))travel(d,.05,match.state.players.filter(p=>p.hp>0&&!p.ride))
     // A helicopter left in the air comes down here, once for everyone.
     for(const v of vehicles)if(v.aloft)for(let i=0;i<3;i++)adrift(level,vehicles,v)
     if(!profile){for(const p of people.values())p.tick();match.step();return}
     probe?.reset()
     const start=performance.now(),cpu=threadTime()
     let commands=0,peak=0
     for(const p of people.values()){
       const n=p.tick(true);commands+=n;peak=Math.max(peak,n)
     }
     const bots=performance.now(),botCpu=threadTime()
     if(probe)profile.physics=probe.take()
     match.step()
     const end=performance.now()
     Object.assign(profile,{humanMs:bots-start,botMs:end-bots,
       humanCpuMs:cpuSince(cpu,botCpu),botCpuMs:cpuSince(botCpu),
       commandAttempts:commands,peakAttempts:peak})
   },
   receive(id,data){
     const p=people.get(id)
     if(!p||data===undefined)return
     check(data)
     p.receive(data.commands,data.view)
   },
   report(id,loot){return people.has(id)?snapshot(match.state,id,people.get(id).report(),loot):undefined},
   reports(loot){
     const report=snapshotBatch(match.state)
     return Object.fromEntries([...people].map(([id,p])=>[id,report(id,p.report(),loot(id))]))
   },
   release(id){match.release(id);people.get(id)?.close();people.delete(id)},
   close(){try{for(const p of people.values())p.close()}finally{people.clear();terrainPool?.close()}}
 }
}
