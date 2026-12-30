import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {exposure} from '../src/surfaces.js'
import {city} from '../src/world.js'

const [baselinePath]=process.argv.slice(2)
assert.ok(baselinePath,'Pass the path to the baseline src/surfaces.js')
const {exposure:baseline}=await import(pathToFileURL(baselinePath))
const {solids}=city()
const edge=[
 [17.95,.6,21.98,2.4,1.2,3.7],[-17.96,.2,-21.99,2.5,.5,.5],
 [17.6,.7,21.3,1,1.4,1.4],[0,2,0,5,1,5],[35,.6,24,3,1.2,1]
]
let texels=0
for(const boxes of [solids,edge])for(const n of [64,127,256,512]){
 const before=baseline(boxes,n),after=exposure(boxes,n)
 assert.ok(Buffer.from(before.image.data.buffer).equals(Buffer.from(after.image.data.buffer)),'size '+n)
 for(const key of ['format','generateMipmaps','minFilter','magFilter','wrapS','wrapT'])
   assert.equal(after[key],before[key],key+' at '+n)
 texels+=after.image.data.length
 before.dispose();after.dispose()
}
console.log({rooftopSolids:solids.length,texels})
const measure=build=>{
 const start=performance.now(),passes=20
 for(let i=0;i<passes;i++)build(solids).dispose()
 return (performance.now()-start)/passes
}
for(let i=0;i<3;i++){measure(baseline);measure(exposure)}
const before=[],after=[]
for(let i=0;i<11;i++){
 if(i%2){after.push(measure(exposure));before.push(measure(baseline))}
 else{before.push(measure(baseline));after.push(measure(exposure))}
}
const median=values=>+values.sort((x,y)=>x-y)[values.length>>1].toFixed(3)
console.log({baselineMs:median(before),currentMs:median(after)})
