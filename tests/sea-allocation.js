// Measure typed geometry buffers only. Neither GPU memory nor total heap.
import assert from 'node:assert/strict'
import * as T from 'three/webgpu'
import {coast} from '../src/coast.js'
import {aggregate} from '../src/surfaces.js'
import {climate} from '../src/climate.js'
import {pathToFileURL} from 'node:url'

const scene=new T.Scene(),camera=new T.PerspectiveCamera()
scene.fog=new T.FogExp2()
const advance=climate()
const draw=coast(scene,20,true,aggregate(256).bump)
const sea=scene.getObjectByName('Sea')
const bytes=g=>Object.values(g.attributes).reduce((n,a)=>n+a.array.byteLength,g.index.array.byteLength)
const initial=sea.geometry
const tick=tier=>draw(advance(.016,'Noon','Clear'),camera,tier)
tick('Low')
const cheap=sea.geometry
tick('High')
const detailed=sea.geometry
console.log({initial:bytes(initial),low:bytes(cheap),waves:bytes(detailed)})
assert.ok(initial===cheap,'The detailed sea grid was created before High or Medium was requested')
assert.ok(bytes(cheap)<=12320&&bytes(detailed)<=1634336)
assert.equal(bytes(detailed),889356)
function expectOriginalGrid(geometry,half){
 const old=new T.PlaneGeometry(half*2,half*2,192,192).rotateX(-Math.PI/2)
 const p=old.attributes.position
 for(let i=0;i<p.count;i++){
   const x=p.getX(i)/half,z=p.getZ(i)/half
   p.setXYZ(i,half*x*(.32+.68*x*x),0,half*z*(.32+.68*z*z))
 }
 assert.deepEqual(geometry.attributes.position.array,p.array)
 assert.deepEqual(geometry.index.array,old.index.array)
}
function fixture(create,travels){
 const scene=new T.Scene(),camera=new T.PerspectiveCamera()
 scene.fog=new T.FogExp2()
 const tick=create(scene,travels?20:undefined,travels)
 const state=climate()(.016,'Noon','Clear')
 return ()=>{
   tick(state,camera,'High')
   return scene.getObjectByName('Sea').geometry
 }
}
expectOriginalGrid(detailed,512)
expectOriginalGrid(fixture(coast,false)(),310)
for(let i=0;i<30;i++){
 camera.position.set(40*i,25,-40*i)
 tick('Low')
 assert.ok(sea.geometry===cheap)
 assert.ok(Math.abs(sea.position.x-camera.position.x)<=32&&Math.abs(sea.position.z-camera.position.z)<=32)
 tick(i%2?'Medium':'High')
 assert.ok(sea.geometry===detailed)
}
if(process.env.BASE_COAST){
 const {coast:baseline}=await import(pathToFileURL(process.env.BASE_COAST))
 const time=draw=>{
   const start=performance.now()
   draw()
   return performance.now()-start
 }
 const median=samples=>+samples.sort((a,b)=>a-b)[Math.floor(samples.length/2)].toFixed(3)
 for(const travels of [false,true]){
   const before=[],after=[]
   for(let i=-6;i<21;i++){
     const old=fixture(baseline,travels),next=fixture(coast,travels)
     let a,b
     if(i%2){b=time(next);a=time(old)}else{a=time(old);b=time(next)}
     if(i>=0){before.push(a);after.push(b)}
   }
   console.log(travels?'South':'Training',{firstHighMedianMs:{parent:median(before),candidate:median(after)}})
 }
}
