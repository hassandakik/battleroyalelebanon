// Diagnostic of actual authoritative room setup, including the navigation
// grid. Cold national map decoding is kept separate in the per-area output.
// This measures CPU and JS geometry construction, not GPU allocation.
import {createHash} from 'node:crypto'
import * as T from 'three/webgpu'
import {terrain} from '../server/district-game.js'
let canvases=0,geometries=0,seen=new WeakSet()
const noop=()=>{}
globalThis.document={createElement(){canvases++;return {getContext:()=>new Proxy({},{get:(o,k)=>o[k]??noop})}}}
const original=T.BufferGeometry.prototype.setAttribute
T.BufferGeometry.prototype.setAttribute=function(...args){
 if(!seen.has(this)){seen.add(this);geometries++}
 return original.apply(this,args)
}
const areas=[0,1,4,8,12,14,100,107,111,200,208,212,226]
const hash=createHash('sha256'),results=[]
try{
 for(const area of areas){
   global.gc?.();seen=new WeakSet();canvases=geometries=0
   const start=performance.now(),cpu=process.threadCpuUsage()
   const {level,grid}=terrain(area)
   const ms=performance.now()-start,{user,system}=process.threadCpuUsage(cpu)
   // Preserve all ordered collision and door descriptors, walkable/driveable
   // topology, tile origins and sample physical arrays in the digest.
   hash.update(JSON.stringify([area,level.solids,level.doors.map(({shape,axis,open})=>[shape,axis,open]),grid.open,grid.lanes,
     level.tiles.map(t=>[t.id,t.x,t.z,t.i,t.j,t.ox,t.oy,t.oz])]))
   for(const t of [level.tiles[0],level.tiles[Math.floor(level.tiles.length/2)],level.tiles.at(-1)]){
     for(const a of [t.vertices,t.indices])hash.update(Buffer.from(a.buffer,a.byteOffset,a.byteLength))
   }
   results.push({area,ms:+ms.toFixed(3),cpu:+((user+system)/1000).toFixed(3),canvases,geometries,
     solids:level.solids.length,tiles:level.tiles.length,open:grid.open.length,lanes:grid.lanes.length})
 }
 console.log(JSON.stringify({results,totalMs:results.reduce((s,r)=>s+r.ms,0),cpuMs:results.reduce((s,r)=>s+r.cpu,0),
   canvases:results.reduce((s,r)=>s+r.canvases,0),geometries:results.reduce((s,r)=>s+r.geometries,0),digest:hash.digest('hex')}))
}finally{T.BufferGeometry.prototype.setAttribute=original}
