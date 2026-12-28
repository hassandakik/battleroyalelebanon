import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three/webgpu'
import {range} from '../src/range.js'
import {syncSupplies} from '../src/theatre.js'

function fixture(){
 const scene=new T.Scene(),p={x:0,y:.9,z:0},sim={
   position:()=>p,ray:()=>Infinity,grounded:()=>true,vaulting:()=>false,crouched:()=>false,
   support:()=>({height:p.y-.9})
 }
 const combat=range(scene,sim,true,()=>{})
 combat.engage({cast:()=>null})
 return {scene,p,combat,camera:new T.PerspectiveCamera(70,1,.1,400)}
}
test('offline crate synchronization conserves goods, removes stale references and ignores idle membership',()=>{
 const {combat,p}=fixture(),state={loot:[{id:1,x:0,y:0,z:0,stock:{ammo:24,med:2}},{id:2,x:30,y:0,z:0,stock:{plate:1}}],lootVersion:0}
 let reads=0
 const observed={add:combat.add,remove:combat.remove,get crates(){reads++;return combat.crates},get crateRevision(){return combat.crateRevision}}
 const sync=syncSupplies(observed,state,true)
 sync()
 assert.equal(combat.crates.length,2)
 const [near,far]=combat.crates
 const first=reads
 for(let i=0;i<120;i++)sync()
 assert.equal(reads,first,'no repeated membership scan when neither collection changed')
 // Pickup empties the near case. A bot consumes the other at the same tick.
 combat.pickup()
 assert.equal(combat.state.bag.ammo,72)
 assert.equal(combat.state.bag.med,3)
 state.loot.splice(1,1);state.lootVersion++
 sync()
 assert.deepEqual(state.loot,[]);assert.equal(combat.crates.length,0)
 assert.ok(!near.object.parent&&!far.object.parent)
 // Drop a new case with a shared stock record, then add another item to it.
 p.x=4;combat.drop('ammo');sync()
 assert.equal(state.loot.length,1);assert.equal(combat.crates.length,1)
 const c=state.loot[0],box=combat.crates[0],version=state.lootVersion
 assert.equal(c.stock,box.stock);assert.equal(c.stock.ammo,12)
 combat.drop('med');sync()
 assert.equal(c.stock.med,1);assert.equal(state.lootVersion,version)
 assert.equal(state.loot[0],c);assert.equal(combat.crates[0],box)
 combat.pickup();sync()
 assert.equal(state.loot.length,0);assert.equal(combat.crates.length,0)
 assert.equal(combat.state.bag.ammo,72);assert.equal(combat.state.bag.med,3)
})
test('online loot revisions retain existing meshes, with no local-authority mutations',()=>{
 const {combat}=fixture(),one={id:1,x:0,y:0,z:0,stock:{ammo:1}},two={id:2,x:10,y:0,z:0,stock:{ammo:1}}
 const state={loot:[one,two],lootVersion:1},sync=syncSupplies(combat,state,false)
 sync();const [a,b]=combat.crates
 for(let i=0;i<100;i++)sync()
 assert.equal(combat.crates[0],a)
 state.loot=[two,{id:3,x:4,y:0,z:2,stock:{ammo:1}}];state.lootVersion++
 sync()
 assert.equal(combat.crates[0],b);assert.equal(combat.crates.length,2);assert.ok(!a.object.parent)
 assert.equal(state.loot.length,2);assert.equal(state.lootVersion,2)
})
test('district supply visuals attach only the original visible radius without changing pickups or shifts',()=>{
 const {combat,scene,p,camera}=fixture()
 const a=combat.add(0,0,0,{ammo:24}),b=combat.add(130,0,0,{ammo:24}),c=combat.add(0,0,500,{med:1})
 camera.position.set(0,0,0);combat.render(camera,null,true)
 assert.equal(a.object.parent,scene);assert.equal(a.object.visible,true)
 assert.equal(b.object.parent,null);assert.equal(c.object.parent,null)
 assert.equal(combat.crates.length,3)
 // Detached stock is still available when the player reaches the case.
 p.x=130;assert.equal(combat.nearby(),b)
 camera.position.x=130;combat.render(camera,null,true)
 assert.equal(a.object.parent,null);assert.equal(b.object.parent,scene)
 combat.shift(256,-256);camera.position.set(-126,0,256)
 combat.render(camera,null,true)
 assert.equal(b.object.parent,scene);assert.deepEqual(b.object.position.toArray(),[-126,0,256])
 assert.deepEqual(c.object.position.toArray(),[-256,0,756])
 combat.render(camera,null,false);assert.ok(combat.crates.every(q=>q.object.parent===null))
 combat.render(camera,null,true);assert.equal(b.object.parent,scene)
 combat.reset();assert.equal(combat.crates.length,2);assert.ok([a,b,c].every(q=>!q.object.parent))
 combat.render(camera,null,true);assert.ok(combat.crates.every(q=>q.object.parent===scene))
})
