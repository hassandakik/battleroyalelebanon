// Build the actual navigation field from existing authoritative terrain.
// Timing excludes terrain setup, checksums and path generation.
import {createHash} from 'node:crypto'
import {field,withinField} from '../src/field.js'
import {terrain} from '../server/district-game.js'
const hash=createHash('sha256'),results=[]
for(const area of [0,100,200,208,212,226]){
 const {level}=terrain(area),reach=(level.half||216)+24
 const solids=level.solids.filter(b=>withinField(b,reach)),times=[]
 for(let n=0;n<3;n++){
   global.gc?.()
   const start=performance.now()
   const g=field(level.site.ground,solids,level.site.base,{half:level.half||216,size:level.cell||3,inside:level.inside})
   times.push(performance.now()-start)
   hash.update(JSON.stringify([area,g.open,g.lanes]))
   // Keep deterministic route destinations and A* ordering in the digest.
   for(const drive of [false,true]){
     const list=drive?g.lanes:g.open
     for(const [a,b] of [[.1,.9],[.8,.2],[.3,.7]]){
       hash.update(JSON.stringify(g.path(g.center(list[Math.floor(list.length*a)]),g.center(list[Math.floor(list.length*b)]),drive)))
     }
   }
 }
 results.push({area,times:times.map(n=>+n.toFixed(3)),median:+times.sort((a,b)=>a-b)[1].toFixed(3)})
}
console.log(JSON.stringify({results,digest:hash.digest('hex'),total:results.reduce((n,r)=>n+r.times.reduce((a,b)=>a+b,0),0)}))
