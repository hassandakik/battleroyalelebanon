import test from 'node:test'
import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import {country,decode} from '../src/region.js'
import {ready,simulation} from '../src/physics.js'
await ready
const noop=()=>{}
globalThis.document={createElement:()=>({getContext:()=>new Proxy({},{get:(o,k)=>o[k]??noop})})}
const data=decode(gunzipSync(readFileSync('public/lebanon.bin')),true)

test('remote district residency retires meshes and physics, remembers doors until reset',t=>{
 const level=country(data,8),sim=simulation(level.solids,level.bounds,level)
 t.after(()=>sim.dispose())
 const view=level.viewer(sim)
 const home=level.doors.slice()
 const visit=i=>{
   const town=data.spots[i],o=level.site.where()
   const x=town.x-o.x,z=town.z-o.z+4.3
   sim.teleport({x,y:town.site.base-data.spots[8].site.base+1.27,z})
   for(let j=0;j<60;j++)view(sim.position(),'Low')
   const d=sim.nearby()
   assert.ok(d,town.place.name)
   assert.equal(d.axis,'x')
   assert.ok(Math.abs(d.shape[0]+level.site.where().x-town.x)<.01)
   return d
 }
 const across=d=>sim.ray({x:d.shape[0],y:d.shape[1],z:d.shape[2]+.4},{x:0,y:0,z:-1},.8)
 const door=visit(14),mesh=door.mesh
 assert.ok(across(door)<.8)
 assert.ok(sim.interact())
 assert.equal(mesh.visible,false)
 assert.equal(across(door),Infinity)
 const mat=[...level.roof.grounds].find(m=>m.aoMap&&m!==[...level.roof.grounds][0])
 assert.ok(mat)
 let geometryFreed=false,materialFreed=false
 mesh.geometry.addEventListener('dispose',()=>geometryFreed=true)
 mesh.material.addEventListener('dispose',()=>materialFreed=true)
 for(const i of [12,11,0,9,10,23]){
   visit(i)
   assert.deepEqual(level.doors.slice(0,home.length),home)
   assert.ok(level.doors.length<=12)
   const {colliders,props,tiles}=sim.counts()
   assert.equal(colliders,props+tiles+level.doors.length+1)
 }
 assert.ok(!level.doors.includes(door),'evicted town door must leave live index')
 assert.equal(mesh.parent,null)
 assert.equal(door.mesh,null)
 assert.ok(geometryFreed&&materialFreed)
 assert.ok(!level.roof.grounds.has(mat))
 const restored=visit(14)
 assert.equal(restored,door)
 assert.notEqual(restored.mesh,mesh)
 assert.equal(restored.open,true)
 assert.equal(restored.mesh.visible,false)
 assert.equal(across(restored),Infinity)
 assert.ok(sim.interact())
 assert.equal(restored.mesh.visible,true)
 assert.ok(across(restored)<.8)
 assert.ok(sim.interact())
 visit(9)
 sim.reset()
 const resetDoor=visit(14)
 assert.equal(!!resetDoor.open,false)
 assert.equal(resetDoor.mesh.visible,true)
 assert.ok(across(resetDoor)<.8)
})
