// Pass a directory with surfaces.mjs and compress.mjs from the reference commit.
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import {aggregate,exposure,guideLight} from '../src/surfaces.js'
import {bc4} from '../src/compress.js'
const load=name=>import(pathToFileURL(resolve(process.argv[2],name+'.mjs')).href)
const previous=[(await load('surfaces')).aggregate,(await load('compress')).bc4]
const current=[aggregate,bc4]
function sample([make,encode]){
  const start=performance.now()
  const {packed,bump}=make()
  const mid=performance.now()
  const mips=encode(bump.image.data,bump.image.width)
  const end=performance.now()
  return {data:[packed.image.data,bump.image.data,mips],ms:[mid-start,end-mid,end-start]}
}
const reference=sample(previous).data
assert.deepEqual(sample(current).data,reference)
const results={before:[],after:[]}
for(let i=0;i<9;i++){
  const order=i%2?['after','before']:['before','after']
  for(const key of order){
    const {data,ms}=sample(key==='before'?previous:current)
    assert.deepEqual(data,reference)
    results[key].push(ms)
  }
}
for(const [name,rows] of Object.entries(results)){
  const median=i=>rows.map(times=>times[i]).sort((a,b)=>a-b)[4].toFixed(2)
  console.log(name,'median ms', {aggregate:median(0),bc4:median(1),total:median(2)})
}
console.log('Identical packed and bump data plus',reference[2].length,'BC4 levels')

// Exact texel payload, including the 2x2 and 1x1 BC4 block padding.
// This excludes any backend-specific GPU allocation overhead.
function mipBytes(tex){
  const {width,data}=tex.image
  let sum=0
  for(let n=width;n>=1;n/=2)sum+=n*n*data.byteLength/(width*width)
  return sum
}
const {packed,bump}=aggregate()
const shared=mipBytes(packed)+mipBytes(exposure([]))+mipBytes(guideLight())
const R8=shared+mipBytes(bump)
const BC4=shared+reference[2].reduce((total,mip)=>total+mip.data.byteLength,0)
assert.ok(BC4<R8&&R8<4.5*1024**2)
console.log('Deck texture payload in bytes',{R8,BC4})
