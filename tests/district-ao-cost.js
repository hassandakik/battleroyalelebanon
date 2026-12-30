import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {districtExposure} from '../src/land.js'
import {district} from '../src/district.js'
import {places} from '../src/geo.js'

const [baselinePath]=process.argv.slice(2)
assert.ok(baselinePath,'Pass the path to the baseline src/land.js')
const {districtExposure:baseline}=await import(pathToFileURL(baselinePath))
const districts=places.map((place,i)=>{
 const {solids,site}=district(i,undefined,false)
 return {name:place.name,solids,ground:site.ground}
})
const edge={
 name:'fractional overlap, slope, edge clipping and raised covers',
 ground:(x,z)=>x*.002+z*.004,
 solids:[[255.7,2,255.8,22.4,10,31],[-255.3,.3,255.6,2,.7,7],
   [250.8,1,255.5,5.4,1,4],[0,15,0,80,1,80],
   [-15.1,0,32.7,2.1,2,3.4,null,true],[300,1,300,2,10,2],[-255.5,-1,-255.5,6,2,6]]
}
let texels=0,dark=0
for(const {name,solids,ground} of [...districts,edge]){
 const before=baseline(solids,ground),after=districtExposure(solids,ground)
 assert.ok(Buffer.from(before.image.data.buffer).equals(Buffer.from(after.image.data.buffer)),name)
 for(const key of ['format','generateMipmaps','minFilter','magFilter'])
   assert.equal(after[key],before[key],name+' '+key)
 texels+=after.image.data.length
 dark+=after.image.data.reduce((n,texel)=>n+(texel<255),0)
 before.dispose();after.dispose()
}
assert.ok(dark>0)
console.log({districts:districts.length,texels,dark})

function measure(build){
 const start=performance.now(),passes=5
 for(let i=0;i<passes;i++)for(const {solids,ground} of districts)build(solids,ground).dispose()
 return (performance.now()-start)/(passes*districts.length)
}
for(let i=0;i<3;i++){measure(baseline);measure(districtExposure)}
const before=[],after=[]
for(let i=0;i<11;i++){
 if(i%2){
   after.push(measure(districtExposure));before.push(measure(baseline))
 }else{
   before.push(measure(baseline));after.push(measure(districtExposure))
 }
}
const median=values=>+values.sort((x,y)=>x-y)[values.length>>1].toFixed(3)
console.log({baselineMs:median(before),currentMs:median(after)})
