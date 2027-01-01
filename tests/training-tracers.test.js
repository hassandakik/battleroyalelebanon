import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Scene,Vector3} from 'three/webgpu'
import {range} from '../src/range.js'

test('training tracer buffers follow shots, expiry and origin changes',()=>{
 const scene=new Scene(),player=new Vector3(0,2,0),camera=new PerspectiveCamera()
 camera.position.copy(player)
 const sim={position:()=>player,ray:()=>Infinity,vaulting:()=>false,crouched:()=>false}
 const training=range(scene,sim,false,()=>{})
 const trace=scene.getObjectByName('Drone return fire')
 const {geometry}=trace,positions=geometry.attributes.position
 const render=(enabled=true)=>training.render(camera,null,enabled)
 const pose=()=>Array.from(positions.array.slice(0,geometry.drawRange.count*3))
 const shift=(from,dx,dz)=>from.map((value,i)=>i%3===0?Math.fround(value-dx):i%3===2?Math.fround(value-dz):value)
 const [first,second]=training.targets

 first.timer=1
 training.tick(camera,false,false);render()
 assert.equal(geometry.drawRange.count,2)
 assert.equal(trace.visible,true)
 const original=pose(),version=positions.version
 for(let i=0;i<120;i++)render()
 console.log('Repeated tracer uploads across 120 fixed renders:',positions.version-version)
 assert.equal(positions.version,version)
 assert.deepEqual(pose(),original)
 assert.deepEqual(positions.updateRanges,[{start:0,count:6}])
 render(false);assert.equal(trace.visible,false)
 render();assert.equal(trace.visible,true)
 assert.equal(positions.version,version)

 for(let i=0;i<4;i++)training.tick(camera,false,false)
 second.timer=1
 training.tick(camera,false,false);render()
 assert.equal(geometry.drawRange.count,4)
 const pair=pose()
 training.shift(256,-256);render()
 assert.deepEqual(pose(),shift(pair,256,-256))
 for(let i=0;i<3;i++)training.tick(camera,false,false)
 render();assert.equal(geometry.drawRange.count,2)
 assert.deepEqual(pose(),shift(pair.slice(6),256,-256))
 for(let i=0;i<5;i++)training.tick(camera,false,false)
 render();assert.equal(trace.visible,false)
 assert.equal(geometry.drawRange.count,0)

 training.reset()
 training.tick(camera,true,false);render()
 const beam=scene.children.find(o=>o.isLine&&!o.isLineSegments)
 const shot=beam.geometry.attributes.position
 const endpoints=Array.from(shot.array)
 assert.equal(beam.visible,true)
 training.shift(-256,256);render()
 assert.deepEqual(Array.from(shot.array),shift(endpoints,-256,256))
})
