// CPU-only pose/weapon anchor cost; the same diagnostic can be copied to
// the exact parent. No rendering, hardware frame timing or GPU claims.
import {readFileSync} from 'node:fs'
import {Vector3} from 'three/webgpu'
import {decodeCast} from '../src/cast.js'
import {troupe} from '../src/figure.js'
import {operatorSkins,actor} from '../src/actor.js'
const prone=process.env.PRONE==='1'
const cast=troupe(await decodeCast(readFileSync('public/cast.bin'))),pool=operatorSkins()
const own=actor(),realistic=Array.from({length:cast.count},(_,i)=>cast.make(i))
const pooled=Array.from({length:40},()=>pool.make()),out=[],scratch=new Vector3()
for(const [kind,bodies] of [['own',[own]],['remote',pooled],['realistic',realistic]]){
 const times=[]
 for(let i=0;i<480;i++){
   const pitch=Math.sin(i*.035)*1.25,run=i%180<90,duck=i%120>=90,start=performance.now()
   const lying=prone&&i%180<140
   for(const [n,body] of bodies.entries()){
     body.hold?.(i%240<120?'carbine':'hush')
     body.rig.rotation.y=i*.023+n*.13
     body.pose(1/60,lying?(run?1.1:0):run?4.5:0,false,1,0,null,1,duck||lying,pitch,false,false,lying?1:0)
     if(body.weapon)body.weapon.updateWorldMatrix(true,false)
     else body.model.skeleton.getBoneByName('glove1').getWorldPosition(scratch)
   }
   if(i>=120)times.push(performance.now()-start)
 }
 times.sort((a,b)=>a-b)
 out.push({kind,bodies:bodies.length,samples:times.length,
   medianMs:+times[Math.floor(times.length/2)].toFixed(4),p95Ms:+times[Math.floor(times.length*.95)].toFixed(4)})
}
for(const b of [own,...pooled,...realistic])b.model.skeleton.dispose()
own.model.geometry.dispose();own.model.material.dispose();pool.dispose();cast.dispose()
console.log(JSON.stringify(out))
