// Run from each checkout with Node 24. The hook times the real normal
// builder on the actual tiles opened by each route, without changing it.
import {registerHooks} from 'node:module'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'

const moduleURL=pathToFileURL(resolve('src/region.js')).href
const originalCall='const shading=normals(tile,bed)'
const digest=createHash('sha256'),times=[]
const repetitions=60
let tiles=0,cpuMs=0
globalThis.measureNormals=(normals,tile,bed)=>{
 tiles++
 const before=process.threadCpuUsage()
 const start=performance.now()
 let shading
 for(let i=0;i<repetitions;i++)shading=normals(tile,bed)
 times.push(performance.now()-start)
 const cpu=process.threadCpuUsage(before)
 cpuMs+=(cpu.user+cpu.system)/1000
 digest.update(Buffer.from(shading.buffer))
 return shading
}
registerHooks({load(url,context,next){
 const file=next(url,context)
 if(url!==moduleURL)return file
 const source=file.source.toString()
 if(!source.includes(originalCall))throw Error('Normal generation call not found')
 return {...file,source:source.replace(originalCall,'const shading=globalThis.measureNormals(normals,tile,bed)')}
}})
const {country,decode}=await import(moduleURL)
const noop=()=>{}
globalThis.document={createElement:()=>({getContext:()=>new Proxy({},{get:(o,k)=>o[k]??noop})})}
for(const [asset,national] of [['south.bin',false],['lebanon.bin',true]]){
 const data=decode(gunzipSync(readFileSync('public/'+asset)),national)
 for(const id of (national?[8,12,14,23]:[0,1,3,7,8,11])){
   const level=country(data,id),show=level.viewer({stream(){}})
   const p={x:700,y:100,z:520}
   for(let frame=0;frame<40;frame++)show(p,'High')
 }
}
console.log(JSON.stringify({tiles,vectors:tiles*4225,repetitions,digest:digest.digest('hex'),cpuMs,
 totalMs:times.reduce((a,b)=>a+b,0),medianMs:times.sort((a,b)=>a-b)[times.length>>1]}))
