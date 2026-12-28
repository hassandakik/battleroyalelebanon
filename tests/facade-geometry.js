import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {district} from '../src/district.js'
import {prepare} from '../src/stream.js'
import {country,decode} from '../src/region.js'
import {simulation,ready} from '../src/physics.js'
const noop=()=>{}
globalThis.document={createElement:()=>({getContext:()=>new Proxy({},{get:(o,k)=>o[k]??noop})})}
await ready
const data=decode(gunzipSync(readFileSync('public/lebanon.bin')),true)
const digest=createHash('sha256'),bodies=createHash('sha256')
let meshes=0,triangles=0,parts=0,maxParts=0,colliders=0
function record(l){
 l.scene.traverse(o=>{
   if(!o.isMesh)return
   meshes++;triangles+=o.geometry.index.count/3
   digest.update(JSON.stringify([o.position.toArray(),o.rotation.toArray(),o.userData.chunk]))
   for(const g of [...Object.values(o.geometry.attributes),o.geometry.index])digest.update(Buffer.from(g.array.buffer,g.array.byteOffset,g.array.byteLength))
 })
 for(const b of l.solids){if(b[7]){parts+=b[7].length;maxParts=Math.max(maxParts,b[7].length)}else bodies.update(JSON.stringify(b))}
 colliders+=l.solids.length
}
for(let i=0;i<27;i++)record(district(i))
for(const i of [0,1])record(prepare(district(i),i))
for(const i of [0,8,12]){
 const l=country(data,i),sim=simulation(l.solids,l.bounds,l)
 const view=l.viewer(sim);for(let z=0;z<60;z++)view({x:0,y:80,z:0},'Low')
 record(l);sim.dispose()
}
console.log({geometry:digest.digest('hex'),bodies:bodies.digest('hex'),meshes,triangles,colliders,parts,maxParts})
