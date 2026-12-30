import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {coverMap} from '../src/climate.js'
import {district} from '../src/district.js'
import {places} from '../src/geo.js'
import {prepare} from '../src/stream.js'

const [baselinePath]=process.argv.slice(2)
assert.ok(baselinePath,'Pass the path to the baseline src/climate.js')
const {coverMap:baseline}=await import(pathToFileURL(baselinePath))
const routes=[0,14,23].map(area=>{
 const level=prepare(district(area,undefined,false),area)
 const positions=[[0,0],[0,36],...level.lots.slice(0,12),...level.lots.slice(-12)]
 if(level.site.route)positions.push([level.site.route.ox+240,36],[level.site.route.ox-240,36])
 return {name:places[area].name,solids:level.solids,positions}
})
const roofs=[
 [0,10,0,20,8,20,true,[[0,0,0,20,8,20],[3,5,-2,11,5,11,2],[0,5,0,10,3,10,1]]],
 [0,9,12,48,8,5],
 // Thin boxes at the signed boundary retain the original clip rounding.
 [-32.01,31,0,.02,6,10],[0,31,-32.01,10,6,.02],
 ...[-1,1].flatMap(sign=>[-.01,0,.01].flatMap(offset=>[
   [sign*(33+offset),22,0,2,6,10],[0,25,sign*(33+offset),10,6,2]
 ]))
]
const fixtures=[
 {name:'Roof overlaps and clip boundaries',solids:roofs,positions:[[0,0],[.0625,-.1],[-.0625,.1],[1,-3],[50,60]]},
 {name:'Empty window',solids:[],positions:[[0,0]]}
]
const a=new Float32Array(256*256),b=new Float32Array(a.length)
let maps=0
for(const {name,solids,positions} of [...routes,...fixtures]){
 for(const [x,z] of positions){
   for(const height of [-Infinity,-10]){
     const before=baseline(solids,x,z,height,a),after=coverMap(solids,x,z,height,b)
     assert.ok(Buffer.from(a.buffer).equals(Buffer.from(b.buffer)),
       name+' differs at '+x+', '+z+' with base '+height)
     for(const [dx,dz] of [[0,0],[31.99,-31.99],[32,0],[0,-32]]){
       assert.equal(after(x+dx,z+dz),before(x+dx,z+dz))
     }
     maps++
   }
 }
}
console.log('Bit-identical rain cover', {maps,cells:maps*a.length})

const median=times=>times.sort((x,y)=>x-y)[Math.floor(times.length/2)]
for(const {name,solids,positions} of routes){
 function measure(build){
   const start=performance.now()
   for(let i=0;i<12;i++){
     for(const [x,z] of positions)build(solids,x,z,-Infinity,a)
   }
   return (performance.now()-start)/(12*positions.length)
 }
 for(let i=0;i<4;i++){measure(baseline);measure(coverMap)}
 const before=[],after=[]
 for(let i=0;i<13;i++){
   if(i%2){
     after.push(measure(coverMap))
     before.push(measure(baseline))
   }else{
     before.push(measure(baseline))
     after.push(measure(coverMap))
   }
 }
 console.log(name,{solids:solids.length,windows:positions.length,
   baselineMs:+median(before).toFixed(3),currentMs:+median(after).toFixed(3)})
}
