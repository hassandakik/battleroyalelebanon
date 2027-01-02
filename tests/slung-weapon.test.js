import assert from 'node:assert/strict'
import test from 'node:test'
import {inspectSlung} from './slung-weapon.js'
import {stowed} from '../src/arsenal.js'
import {actor} from '../src/actor.js'
import {rifleBatch,slingBatch} from '../src/models.js'
import {Matrix4,Vector3} from 'three/webgpu'

test('all twelve long-gun meshes clear sampled skinned clothing and backpacks across motion, slopes and transitions',async()=>{
 const result=await inspectSlung()
 console.log('Slung weapon clearance',result)
 assert.equal(result.samples,12672)
 assert.equal(result.receiverHits,0)
 assert.equal(result.partHits,0)
 assert.equal(result.partPoses,0)
 assert.ok(result.minGround>.20,'flat ground clearance '+result.minGround)
})

test('one batch follows actual banked torso surface, clears on reuse, and preserves capacity',()=>{
 const b=actor(),batch=rifleBatch(2,'lmg'),strap=slingBatch(1),matrix=new Matrix4(),at=new Vector3(),offset=new Vector3()
 b.rig.position.set(8,3,-4);b.rig.rotation.set(.12,1.7,-.23)
 b.pose(0,0,false,1,0,null,1,true,0)
 batch.begin();strap.begin();batch.add(b.weapon);batch.stow(b.sling,strap);batch.stow(b.sling,strap);batch.end();strap.end()
 assert.equal(batch.mesh.count,2);assert.equal(strap.mesh.count,1);assert.equal(strap.mesh.geometry.index.count/3,72)
 batch.mesh.getMatrixAt(1,matrix)
 at.setFromMatrixPosition(matrix)
 const near=offset.set(batch.mesh.geometry.boundingBox.min.x,0,0).applyMatrix4(matrix)
 assert.ok(Math.abs(near.distanceTo(b.sling.getWorldPosition(new Vector3()))-.018)<1e-7)
 assert.ok(at.distanceTo(b.sling.localToWorld(new Vector3(-batch.mesh.geometry.boundingBox.min.x+.018,0,0)))<1e-6)
 const loop=new Matrix4();strap.mesh.getMatrixAt(0,loop);assert.deepEqual(loop.elements,matrix.elements)
 batch.begin();strap.begin();batch.end();strap.end();assert.equal(batch.mesh.count,0);assert.equal(batch.mesh.visible,false);assert.equal(strap.mesh.visible,false)
 b.model.skeleton.dispose();b.model.geometry.dispose();b.model.material.dispose();batch.dispose();strap.dispose()
})

test('spare selection never duplicates the held gun and handles a vacant main slot',()=>{
 for(const [input,expected] of [
   [{guns:['carbine','smg'],gun:'carbine'},'smg'],[{guns:[null,'smg'],gun:'pistol'},'smg'],
   [{guns:['carbine',null],gun:'carbine'},null],[{guns:[null,null],gun:'pistol'},null],
   [{guns:['carbine','smg'],gun:'pistol'},'carbine'],[{guns:['carbine','smg'],gun:'pistol',back:null},null]
 ])assert.equal(stowed(input),expected)
})
