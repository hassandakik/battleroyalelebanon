// Actual district and national pathfinding work. Each process starts with
// empty navigation caches. Timings exclude room generation and route hashing.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {terrain} from '../server/district-game.js'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
const legacy=process.env.LEGACY?await import(pathToFileURL(resolve(process.env.LEGACY,'server/district-game.js'))):null

const hash=createHash('sha256'),results=[]
let seed=82
const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
for(const area of [0,1,100,200,208,212]){
 const startSetup=performance.now(),{grid}=terrain(area),setupMs=performance.now()-startSetup,points=[],times=[]
 const old=legacy?.terrain(area).grid
 if(old){assert.deepEqual(grid.open,old.open);assert.deepEqual(grid.lanes,old.lanes)}
 for(let i=0;i<128;i++){
   const drive=i%2===1,list=drive?grid.lanes:grid.open
   const a=grid.center(list[Math.floor(random()*list.length)])
   // Include near squad goals, long rotations and obstructed targets.
   const b=i%4===0?{x:a.x+(random()-.5)*120,z:a.z+(random()-.5)*120}:
     i%4===1?{x:(random()-.5)*grid.half*2.1,z:(random()-.5)*grid.half*2.1}:grid.center(list[Math.floor(random()*list.length)])
   points.push([a,b,drive])
 }
 let waypoints=0,empty=0,cpu=0,unsafePaths=0,unsafeSegments=0
 for(const [a,b,drive] of points){
   const start=performance.now(),usage=process.threadCpuUsage()
   const route=grid.path(a,b,drive)
   const elapsed=performance.now()-start,time=process.threadCpuUsage(usage)
   times.push(elapsed);cpu+=(time.user+time.system)/1000
   waypoints+=route.length;empty+=!route.length
   if(route.length)assert.deepEqual(route.at(-1),grid.center(grid.closest(b.x,b.z,drive)))
   let p=a
   for(const q of route){assert.ok(grid.direct(p,q,drive));p=q}
   if(old){
     p=a;let unsafe=0
     for(const q of old.path(a,b,drive)){
       if(!grid.direct(p,q,drive))unsafe++
       p=q
     }
     unsafeSegments+=unsafe;unsafePaths+=unsafe>0
   }
   hash.update(JSON.stringify([area,a,b,drive,route]))
 }
 times.sort((a,b)=>a-b)
 results.push({area,paths:points.length,empty,waypoints,ms:+times.reduce((a,b)=>a+b,0).toFixed(3),cpu:+cpu.toFixed(3),
   p95:+times[Math.floor(times.length*.95)].toFixed(3),max:+times.at(-1).toFixed(3),setupMs:+setupMs.toFixed(3),
   ...(old?{legacyUnsafePaths:unsafePaths,legacyUnsafeSegments:unsafeSegments}:{})})
}
console.log(JSON.stringify({results,totalMs:results.reduce((s,r)=>s+r.ms,0),cpuMs:results.reduce((s,r)=>s+r.cpu,0),digest:hash.digest('hex')}))
