import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {country,decode} from '../src/region.js'
import {ready,simulation} from '../src/physics.js'
await ready
const data=decode(gunzipSync(readFileSync('public/south.bin')))
test('South skips hidden ground and shares shading across independently streamed borders',t=>{
 const noop=()=>{}
 globalThis.document={createElement:()=>({getContext:()=>new Proxy({},{get:(o,k)=>o[k]??noop})})}
 t.after(()=>delete globalThis.document)
 const level=country(data,0),sim=simulation(level.solids,level.bounds,level)
 t.after(()=>sim.dispose())
 const stream=level.viewer(sim)
 let matches=0,empty=0,peak=0
 for(const p of [sim.position(),{x:1100,z:730},{x:1200,z:960}]){
   for(let i=0;i<70;i++)stream(p,'Low')
   const edges=new Map()
   level.scene.traverse(o=>{
     if(!o.isMesh||o.geometry.attributes.position.count!==65*65||!level.roof.grounds.has(o.material))return
     const {index,attributes:{position,normal,uv}}=o.geometry
     if(!index.count)empty++
     const faces=index.array
     let face=0
     for(let v=0;v<=64;v++)for(let u=0;u<=64;u++){
       const k=v*65+u
       assert.equal(uv.getX(k),u/64)
       assert.equal(uv.getY(k),1-v/64)
       if(u===64||v===64)continue
       const x=4*u+2+o.parent.position.x+data.spots[0].x,z=4*v+2+o.parent.position.z+data.spots[0].z
       if(data.spots.some(t=>Math.abs(t.x-x)<256&&Math.abs(t.z-z)<256))continue
       for(const n of [k,k+65,k+1,k+65,k+66,k+1])assert.equal(faces[face++],n)
     }
     assert.equal(face,faces.length)
     const used=new Set(faces)
     for(const k of used){
       const x=position.getX(k),z=position.getZ(k)
       if(x&&x!==256&&z&&z!==256)continue
       const key=[x+o.parent.position.x,z+o.parent.position.z].join(',')
       const v=[normal.getX(k),normal.getY(k),normal.getZ(k)]
       assert.ok(Math.abs(Math.hypot(...v)-1)<1e-6&&v[1]>0)
       if(edges.has(key)){
         const other=edges.get(key)
         matches++
         peak=Math.max(peak,Math.hypot(...v.map((n,j)=>n-other[j])))
       }else edges.set(key,v)
     }
   })
 }
 console.log({matches,empty,peak})
 assert.ok(matches>500)
 assert.equal(peak,0)
 assert.equal(empty,0)
})
