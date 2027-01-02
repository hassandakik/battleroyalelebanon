// CPU-only seated animation diagnostic. No rendering or device qualification.
// Run with an otherwise idle host. The same script accepts the prior mount
// target type because it passes motorModel.rider() through just like main.
import {readFileSync} from 'node:fs'
import {decodeCast} from '../src/cast.js'
import {troupe} from '../src/figure.js'
import {actor,operatorSkins} from '../src/actor.js'
import {vehicle} from '../src/motor.js'
import {motorModel} from '../src/models.js'

const cast=troupe(await decodeCast(readFileSync('public/cast.bin'))),pool=operatorSkins()
const plain=actor(),overhead=pool.make(),figures=Array.from({length:cast.count},(_,i)=>cast.make(i))
const motors=['Bike','Quad','Boat'].map(kind=>{const v=vehicle(kind,3,1,8,0);return [v,motorModel(v,null)]})
const results=[]
try{
 for(const [name,bodies] of [['builtIn',[plain]],['pooled',[overhead]],['realistic',figures]]){
   const times=[]
   for(let i=0;i<3600;i++){
     const [v,m]=motors[i%3],body=bodies[Math.floor(i/3)%bodies.length]
     v.yaw=i*.037;v.bank=.2*Math.sin(i*.07);v.slope=.14*Math.cos(i*.05);m.draw()
     const ride=m.rider(body.rig)
     const start=performance.now()
     body.pose(0,0,false,1,0,null,0,true,null,true,false,0,ride)
     if(i>=600)times.push(performance.now()-start)
   }
   times.sort((a,b)=>a-b)
   results.push({name,samples:times.length,medianMs:+times[Math.floor(times.length/2)].toFixed(4),p95Ms:+times[Math.floor(times.length*.95)].toFixed(4)})
 }
}finally{
 for(const b of [plain,overhead,...figures])b.model.skeleton.dispose()
 plain.model.geometry.dispose();plain.model.material.dispose();pool.dispose();cast.dispose()
 for(const [,m] of motors)m.root.traverse(o=>{o.geometry?.dispose();o.material?.dispose()})
}
console.log(JSON.stringify(results))
