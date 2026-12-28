// Diagnostic on a national-sized fixed map. Output equality (digest) is
// required before comparing timings across builds; no device FPS claim.
import {createHash} from 'node:crypto'
import {field} from '../src/field.js'
const g=field(()=>0,[[0,1,0,120,2,60],[180,1,100,25,2,30],[-220,1,80,45,2,65]],100,
 {half:1000,size:5,home:false,inside:(x,z)=>x>-555&&x<950&&z>-660&&z<570&&Math.hypot(x+190,z+220)>150})
let seed=82
const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
const points=Array.from({length:2000},()=>[(rnd()-.5)*2400,(rnd()-.5)*2400,rnd()>.5])
for(let i=0;i<100;i++)g.closest(...points[i])
const result=new Uint32Array(points.length),start=performance.now()
for(let i=0;i<points.length;i++)result[i]=g.closest(...points[i])
console.log(JSON.stringify({queries:points.length,walkable:g.open.length,driveable:g.lanes.length,
 ms:+(performance.now()-start).toFixed(3),digest:createHash('sha256').update(result).digest('hex')}))
