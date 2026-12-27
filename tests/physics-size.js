// Offline sizing experiment only. Run with a separate Binaryen 123.0.0
// installation. Nothing is written into the game or its dependencies.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import * as full from '../src/physics.js'
import {city} from '../src/world.js'
import {tiles} from '../src/land.js'
import {plan,places} from '../src/geo.js'

const root=resolve(process.argv[2],'node_modules/binaryen')
assert.equal(JSON.parse(readFileSync(join(root,'package.json'))).version,'123.0.0')
const {default:binaryen}=await import(pathToFileURL(join(root,'index.js')))
const pkg='node_modules/@dimforge/rapier3d-compat/'
const original=readFileSync(pkg+'rapier_wasm3d_bg.wasm')
const source=readFileSync(pkg+'rapier.mjs','utf8')
const module=binaryen.readBinary(original)
module.setFeatures(binaryen.Features.All)
const exports=WebAssembly.Module.exports(new WebAssembly.Module(original))
const keep=/^(__|memory|raw(vector|rotation|integrationparameters|kinematiccharactercontroller|charactercollision|point|ray|shapecasthit|collidershapecasthit))|_(new|step|createCollider|createRigidBody|castRay|castRayAndGetNormal|castShape|intersectionWithShape|rbSetTranslation|rbTranslation|rbSetNextKinematicTranslation|coSetTranslation|coTranslation|coSetRotation|coSetEnabled|coIsEnabled|coSetHalfHeight|cuboid|ball|capsule|trimesh|remove|len|forEachColliderHandle|forEachRigidBodyHandle|forEachJointHandle)$/
for(const {name} of exports)if(!keep.test(name))module.removeExport(name)
module.runPasses(['remove-unused-module-elements','vacuum'])
const bytes=Buffer.from(module.emitBinary())
console.log('Exports',exports.length,module.getNumExports(),'gzip',...[original,bytes].map(b=>gzipSync(b,{level:9}).length))
module.dispose()
const dir=mkdtempSync(join(tmpdir(),'brl-physics-'))
try{
 const changed=source.replace(original.toString('base64'),bytes.toString('base64'))
 assert.ok(changed!==source)
 writeFileSync(join(dir,'rapier.mjs'),changed)
 const file=join(dir,'physics.mjs')
 writeFileSync(file,readFileSync('src/physics.js','utf8').replace('@dimforge/rapier3d-compat','./rapier.mjs'))
 const reduced=await import(pathToFileURL(file))
 await Promise.all([full.ready,reduced.ready])
 const training=city()
 const terrain=tiles(plan(places[14]).ground)
 for(const scene of [training,{solids:[],tiles:terrain,streaming:true}]){
   const sims=[full,reduced].map(api=>api.simulation(scene.solids,scene.bounds,scene))
   function compare(op,...args){
     const [a,b]=sims.map(sim=>sim[op](...args))
     assert.deepEqual(structuredClone(a),structuredClone(b),op)
   }
   try{
     if(scene.streaming){
       const doors=sims.map(()=>({shape:[0,1,6,2,2,.2],open:false}))
       const cars=sims.map((sim,i)=>{
         sim.addDoors([doors[i]])
         return sim.vehicle(2,1.4,4)
       })
       compare('interact')
       assert.ok(doors.every(d=>d.open))
       for(const d of doors)d.open=false
       compare('doors')
       for(const drive of cars)drive({x:3,y:1,z:8},Math.PI/3,true)
       compare('nudge',{x:.03,y:0,z:0})
       compare('cameraSweep',{x:0,y:1,z:8},{x:1,y:0,z:0},8)
       compare('shift',256,-256);compare('position')
       compare('shift',-256,256)
       for(const drive of cars)drive(null,0,false)
     }
     const count=scene===training?72000:3600
     for(let i=0;i<count;i++){
       if(i%600===0){
         compare('reset')
         if(scene.streaming)compare('stream',new Set(i%1200?terrain:terrain.slice(4)),{x:0,z:8})
         compare('counts')
       }
       if(i%150===0)compare('crouch',i%300===0)
       if(i%120===0)compare('vault',0)
       for(const s of sims)s.tick(5*Math.sin(i/45),-5*Math.cos(i/85),i%103===1)
       const [a,b]=sims.map(s=>s.position())
       assert.equal(a.x,b.x);assert.equal(a.y,b.y);assert.equal(a.z,b.z)
       assert.equal(sims[0].grounded(),sims[1].grounded())
       if(i%20===0){
         compare('clearance');compare('support')
         compare('ray',a,{x:0,y:-1,z:0},20)
         compare('cameraSweep',a,{x:0,y:0,z:-1},20)
       }
     }
     console.log(count,'matching ticks',scene===training?'training':'streamed terrain')
   }finally{for(const s of sims)s.dispose()}
 }
}finally{rmSync(dir,{recursive:true,force:true})}
