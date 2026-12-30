import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {tiles} from '../src/land.js'
import {places,plan} from '../src/geo.js'
import {routeData} from '../src/stream.js'

const [baselinePath]=process.argv.slice(2)
assert.ok(baselinePath,'Pass the path to the baseline src/land.js')
const {tiles:baseline}=await import(pathToFileURL(baselinePath))
const {routeData:baselineRoute}=await import(new URL('./stream.js',pathToFileURL(baselinePath)))
const grounds=places.map(place=>plan(place).ground)
let samplesBefore=0,samplesAfter=0,bytes=0
for(const [i,ground] of grounds.entries()){
 const before=baseline((x,z)=>{samplesBefore++;return ground(x,z)})
 const after=tiles((x,z)=>{samplesAfter++;return ground(x,z)})
 assert.deepEqual(after,before,places[i].name)
 assert.equal(new Set(after.map(t=>t.indices.buffer)).size,16,'tiles own independent index buffers')
 for(const tile of after)bytes+=tile.vertices.byteLength+tile.uv.byteLength+tile.indices.byteLength
}
assert.equal(samplesBefore,27*16*33*33)
assert.equal(samplesAfter,27*129*129)
for(const area of [0,1]){
 const before=baselineRoute(area).tiles,after=routeData(area).tiles
 assert.deepEqual(after,before,'connector origin '+area)
 assert.equal(new Set(after.map(t=>t.indices.buffer)).size,52)
 for(const tile of after)bytes+=tile.vertices.byteLength+tile.uv.byteLength+tile.indices.byteLength
}
console.log({districts:grounds.length,tiles:grounds.length*16,connectorTiles:104,
 matchingBytes:bytes,districtSamplesBefore:samplesBefore,districtSamplesAfter:samplesAfter})

function measure(build,inputs,repetitions){
 const start=performance.now()
 for(let i=0;i<repetitions;i++)for(const input of inputs)build(input)
 return (performance.now()-start)/(repetitions*inputs.length)
}
const median=values=>+values.sort((a,b)=>a-b)[values.length>>1].toFixed(3)
for(const [label,base,build,inputs,repetitions] of [
 ['District grid',baseline,tiles,grounds,5],
 ['Connector route setup',baselineRoute,routeData,[0,1],20]
]){
 for(let i=0;i<3;i++){measure(base,inputs,repetitions);measure(build,inputs,repetitions)}
 const before=[],after=[]
 for(let i=0;i<11;i++){
  if(i%2){
   after.push(measure(build,inputs,repetitions))
   before.push(measure(base,inputs,repetitions))
  }else{
   before.push(measure(base,inputs,repetitions))
   after.push(measure(build,inputs,repetitions))
  }
 }
 console.log(label,{baselineMs:median(before),currentMs:median(after)})
}
