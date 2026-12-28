import assert from 'node:assert/strict'
import {readFileSync,writeFileSync,copyFileSync,mkdtempSync,rmSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {gzipSync} from 'node:zlib'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import * as full from '../src/physics.js'
import {city} from '../src/world.js'
import {tiles} from '../src/land.js'
import {plan,places} from '../src/geo.js'

import {original,browserPhysics} from '../tools/physics-build.js'
const bytes=await browserPhysics()
const source=readFileSync('node_modules/@dimforge/rapier3d-compat/rapier.mjs','utf8')
console.log('Physics gzip',...[original,bytes].map(b=>gzipSync(b,{level:9}).length))
assert.ok(gzipSync(bytes,{level:9}).length<450000)
const dir=mkdtempSync(join(tmpdir(),'brl-physics-'))
try{
 const changed=source.replace(original.toString('base64'),bytes.toString('base64'))
 assert.ok(changed!==source)
 writeFileSync(join(dir,'rapier.mjs'),changed)
 const file=join(dir,'physics.mjs')
 writeFileSync(file,readFileSync('src/physics.js','utf8').replace('@dimforge/rapier3d-compat','./rapier.mjs'))
 copyFileSync('src/roof-shape.js',join(dir,'roof-shape.js'))
 const reduced=await import(pathToFileURL(file))
 await Promise.all([full.ready,reduced.ready])
 // Compare full/reduced collision queries and post-landing movement on
 // every shared roof primitive as well as the terrain replay below.
 const roof=[0,5,0,42,3,12,0,[[-12,0,0,12,2.6,10,0],[0,0,0,7,.37,10,1],[12,0,0,2.24,1.62,2.24,2]]]
 const roofSims=[full,reduced].map(api=>api.simulation([roof]))
 try{
   function equal(op,...args){
     const [a,b]=roofSims.map(s=>s[op](...args))
     assert.deepEqual(structuredClone(a),structuredClone(b),op)
     return a
   }
   for(const [x,z] of [[-12,0],[-14,1],[0,0],[2,2],[12,0],[12.4,.4]]){
     const p={x,y:15,z},down={x:0,y:-1,z:0}
     assert.ok(Number.isFinite(equal('ray',p,down,20)))
     const gap=equal('landing',p,20)
     assert.ok(Number.isFinite(gap)&&gap>0)
     equal('teleport',{...p,y:p.y-gap})
     for(let i=0;i<60;i++){equal('tick',0,0,false);equal('position');equal('grounded')}
   }
   console.log('360 matching roof contact ticks, six drop probes')
 }finally{for(const s of roofSims)s.dispose()}
 const training=city()
 for(const place of [null,...places]){
   const terrain=place&&tiles(plan(place).ground)
   const scene=place?{solids:[],tiles:terrain,streaming:true}:training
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
     console.log(count,'matching ticks',place?.name??'training')
   }finally{for(const s of sims)s.dispose()}
 }
 if(process.argv.includes('--suite')){
   // Route bare imports in the test processes to the verified browser module.
   const hook=join(dir,'subset.mjs')
   writeFileSync(hook,`import {registerHooks} from 'node:module'
     registerHooks({resolve(id,context,next){
       return id==='@dimforge/rapier3d-compat'
         ? {url:new URL('./rapier.mjs',import.meta.url).href,shortCircuit:true}
         : next(id,context)
     }})`)
   for(const args of [['--test','tests/*.test.js'],['tests/soak.js']]){
     const result=spawnSync(process.execPath,['--import',pathToFileURL(hook).href,...args],{stdio:'inherit'})
     if(result.error)throw result.error
     assert.equal(result.status,0,args.join(' '))
   }
 }
}finally{rmSync(dir,{recursive:true,force:true})}
