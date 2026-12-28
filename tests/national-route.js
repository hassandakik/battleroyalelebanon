// Follow neighbouring raster cells. This checks streaming, not drivable roads.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {decode,country} from '../src/region.js'
import {ready,simulation} from '../src/physics.js'
import {clientSimulation} from '../src/client-physics.js'
import {fleet} from '../src/fleet.js'
await ready
const noop=()=>{}
globalThis.document={createElement:()=>({getContext:()=>new Proxy({},{get:(o,k)=>o[k]??noop})})}
const data=decode(gunzipSync(readFileSync('public/lebanon.bin')),true)
const {nx,nz,cell}=data.head
const point=({x,z})=>Math.floor(z/cell)*nx+Math.floor(x/cell)
const xy=k=>[(k%nx+.5)*cell,(Math.floor(k/nx)+.5)*cell]
const next=new Uint32Array(nx*nz),parent=new Int32Array(nx*nz)
const home=data.spots[8],remaining=new Map(data.spots.map(t=>[point(t),t]))
assert.equal(remaining.size,27)
// Exercise the explicit browser cache as well as the direct-read baseline.
const level=country(data,8),sim=(process.env.POSE_CACHE==='1'?clientSimulation:simulation)(level.solids,level.bounds,level)
let cars,shifts=0,steps=0,tiles=0,chunks=0,doors=0,solids=0,models=0,distance=0,previous
const view=level.viewer(sim,(dx,dz)=>{shifts++;cars.shift(dx,dz)})
cars=fleet(level,sim,noop)
function probe(east,south){
 const o=level.site.where(),x=east-o.x,z=south-o.z
 const y=level.ground(x,z)
 assert.ok(Number.isFinite(y))
 sim.teleport({x,y:y+70,z})
 for(let i=0;i<4;i++)chunks=Math.max(chunks,view(sim.position(),'Low'))
 const p=sim.position(),at=level.site.where()
 assert.ok(Math.hypot(p.x+at.x-east,p.z+at.z-south)<.01)
 const hit=sim.ray(p,{x:0,y:-1,z:0},120)
 assert.ok(Number.isFinite(hit),'missing collision at '+[east,south])
 cars.view(p)
 const live=cars.cars.filter(v=>v.model.root.parent===level.scene).length
 assert.equal(live,cars.cars.filter(v=>Math.hypot(v.x-p.x,v.z-p.z)<=700).length)
 assert.ok(live<=8,'distant fleet roots accumulated')
 models=Math.max(models,live)
 const counts=sim.counts()
 tiles=Math.max(tiles,counts.tiles)
 doors=Math.max(doors,level.doors.length)
 solids=Math.max(solids,level.solids.length)
 assert.equal(counts.colliders,counts.tiles+counts.props+level.doors.length+cars.cars.length+1)
 assert.ok(level.doors.length<=12,'remote town residency accumulated')
 if(previous)distance+=Math.hypot(east-previous[0],south-previous[1])
 previous=[east,south]
 steps++
}
function path(from){
 parent.fill(-1)
 let tail=1
 next[0]=from
 parent[from]=from
 function visit(k){
   if(parent[k]!==-1||!data.inside(...xy(k)))return
   parent[k]=current
   next[tail++]=k
 }
 let current
 for(let head=0;head<tail;head++){
   current=next[head]
   if(remaining.has(current)){
     const route=[current]
     while(current!==from)route.push(current=parent[current])
     return route.reverse()
   }
   if(current%nx)visit(current-1)
   if(current%nx<nx-1)visit(current+1)
   if(current>=nx)visit(current-nx)
   if(current<nx*(nz-1))visit(current+nx)
 }
 throw Error('unreachable town')
}
try{
 let start=point(home)
 for(let n=0;n<=data.spots.length;n++){
   if(!remaining.size)remaining.set(point(home),home)
   const route=path(start)
   for(const k of route){
     const [x,z]=xy(k)
     if(previous)probe((x+previous[0])/2,(z+previous[1])/2)
     probe(x,z)
   }
   start=route.at(-1)
   const t=remaining.get(start)
   probe(t.x,t.z)
   assert.equal(level.site.nearest(sim.position()).place.name,t.place.name)
   remaining.delete(start)
   global.gc?.()
   const {heapUsed,arrayBuffers,rss}=process.memoryUsage()
   console.log(JSON.stringify({town:t.place.name,steps,distance,shifts,tiles,chunks,doors,solids,models,heapUsed,arrayBuffers,rss}))
 }
 assert.equal(start,point(home))
 assert.ok(shifts>=20&&tiles<40&&chunks<70)
 console.log('National streaming route completed')
}finally{sim.dispose()}
