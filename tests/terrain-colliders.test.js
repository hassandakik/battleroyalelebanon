import assert from 'node:assert/strict'
import test from 'node:test'
import * as R from '@dimforge/rapier3d-compat'
import {ready} from '../src/physics.js'
import {terrainColliders} from '../server/terrain-colliders.js'

await ready
const tile=y=>({vertices:new Float32Array([0,y,0,0,y,5,5,y,0,5,y,5]),
 indices:new Uint32Array([0,1,2,2,1,3]),ox:40,oz:60})
test('worlds share a cooked terrain shape and retain independent colliders after eviction and close',()=>{
 const pool=terrainColliders(1),low=tile(0),high=tile(3)
 const a=new R.World({x:0,y:0,z:0}),b=new R.World({x:0,y:0,z:0})
 const ray=new R.Ray({x:41,y:8,z:61},{x:0,y:-1,z:0})
 const hit=world=>{world.step();return world.castRay(ray,10,true)?.timeOfImpact}
 try{
   const first=pool.descriptor(low),original=first.shape.intoRaw()
   const ground=a.createCollider(first),other=b.createCollider(pool.descriptor(low))
   assert.equal(first.shape.intoRaw(),original,'second world reused the cooked shape')
   assert.equal(first.shape.flags,R.TriMeshFlags.FIX_INTERNAL_EDGES)
   assert.equal(hit(a),8);assert.equal(hit(b),8)
   b.removeCollider(other,true)
   b.createCollider(pool.descriptor(high))
   assert.equal(Object.hasOwn(first.shape,'intoRaw'),false,'eviction returned ownership to Rapier')
   assert.equal(hit(a),8);assert.equal(hit(b),5)
   pool.close()
   assert.equal(hit(a),8);assert.equal(hit(b),5)
   a.removeCollider(ground,true)
   a.createCollider(first)
   assert.equal(hit(a),8,'the evicted descriptor can still cook its shape normally')
 }finally{pool.close();a.free();b.free()}
})
