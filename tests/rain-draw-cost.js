import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {Scene,Vector3} from 'three/webgpu'
import {coverMap,rainfall} from '../src/climate.js'
import {city} from '../src/world.js'
import {district} from '../src/district.js'

const [path]=process.argv.slice(2)
assert.ok(path,'Pass the absolute path to the parent src/climate.js')
const {coverMap:oldCover,rainfall:oldRain}=await import(pathToFileURL(path))
const roofs=[[0,2,0,48,1,24],[0,6,0,14,6,14,true,[[0,0,0,14,6,14],[2,3,-1,5,3,6,2]]]]
let segments=0
for(const [x,z] of [[0,0],[.0625,-.1],[-128.125,256.0625]]){
 const solids=roofs.map(([a,y,b,...rest])=>[x+a,y,z+b,...rest])
 for(const base of [-Infinity,-10]){
   const before=oldCover(solids,x,z,base),after=coverMap(solids,x,z,base)
   for(let i=-129;i<=129;i++)for(const dx of [0,.01,.20])for(const dz of [-32,-32+.01,-5,0,6.99,12,31.99,32]){
     const head=x+i/4+dx,end=head+.05,depth=z+dz
     assert.equal(after(head,depth),before(head,depth))
     const floor=Math.max(before(head,depth),before(end,depth))
     assert.equal(after(head,depth,end),floor)
     for(const bottom of [-20,2.45,9,20])assert.equal(Math.max(after(head,depth,end,bottom),bottom),Math.max(floor,bottom))
     segments++
   }
 }
}
console.log({coverSegments:segments})

function fixture(make,solids,isDistrict){
 const scene=new Scene(),camera={position:new Vector3()},origin={x:0,z:0},live=solids.slice()
 const rain=make(scene,live,isDistrict,origin)
 const object=scene.getObjectByName('Rain'),geometry=object.geometry,position=geometry.attributes.position
 return {camera,origin,live,rain,object,geometry,position}
}
const routes=[['Training',city().roof.solids,false],['Bsharri',district(14,undefined,false).solids,true]]
const tiers=['Low','Medium','High']
for(const [name,solids,isDistrict] of routes){
 const before=fixture(oldRain,solids,isDistrict),after=fixture(rainfall,solids,isDistrict)
 for(let i=0;i<384;i++){
   const seconds=Math.floor(i/2)/60,state={seconds,rain:i%24>21?0:.75}
   for(const f of [before,after]){
     const rebase=i>=192?256:0
     f.origin.x=rebase
     f.camera.position.set(20*Math.sin(seconds)-rebase,2+i%98*.4,34*Math.cos(seconds))
     if(i===128)f.live.length=0
     f.rain(f.camera,state,tiers[Math.floor(i/26)%3],Math.floor(i/64))
   }
   const a=before.position,b=after.position
   assert.equal(after.object.visible,before.object.visible)
   assert.deepEqual(after.geometry.drawRange,before.geometry.drawRange)
   assert.deepEqual(b.updateRanges,a.updateRanges)
   assert.equal(b.version,a.version)
   assert.ok(Buffer.from(b.array.buffer).equals(Buffer.from(a.array.buffer)),name+' frame '+i)
 }
 function sample(make){
   const f=fixture(make,solids,isDistrict),state={seconds:0,rain:1}
   f.rain(f.camera,state,'High',0)
   const start=performance.now()
   for(let i=1;i<=1600;i++){
     state.seconds=i/60
     f.camera.position.set(i%250*.04,6,10-i%250*.07)
     f.rain(f.camera,state,'High',0)
   }
   return (performance.now()-start)/1.6
 }
 const parent=[],candidate=[]
 for(let i=-4;i<13;i++){
   let a,b
   if(i%2){b=sample(rainfall);a=sample(oldRain)}else{a=sample(oldRain);b=sample(rainfall)}
   if(i>=0){parent.push(a);candidate.push(b)}
 }
 const median=times=>+times.sort((a,b)=>a-b)[6].toFixed(2)
 console.log(name,{matchedFrames:384,highMedianUs:{parent:median(parent),candidate:median(candidate)}})
}
