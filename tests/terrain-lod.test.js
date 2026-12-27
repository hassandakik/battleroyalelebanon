import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {country,decode} from '../src/region.js'
import {distantRelief,farRelief,reliefError} from '../src/terrain-lod.js'
const data=decode(gunzipSync(readFileSync('public/lebanon.bin')),true)
test('far countryside reduces submitted terrain faces without changing near collision or terrain seams',t=>{
 const noop=()=>{}
 globalThis.document={createElement:()=>({getContext:()=>new Proxy({},{get:(o,k)=>o[k]??noop})})}
 t.after(()=>delete globalThis.document)
 const level=country(data,12),sim={stream(tiles){this.tiles=tiles}},view=level.viewer(sim)
 const p={x:1040,z:850}
 const settle=(p,tier)=>{for(let i=0;i<90;i++)view(p,tier)}
 const meshes=()=>{const list=[];level.scene.traverse(o=>{
   if(o.isMesh&&o.geometry.attributes.position.count===4225&&level.roof.grounds.has(o.material))list.push(o)
 });return list}
 const faces=()=>meshes().reduce((n,o)=>n+o.geometry.index.count/3,0)
 settle(p,'High')
 const high=faces(),orig=new Map(meshes().map(o=>[o.parent,Array.from(o.geometry.index.array)]))
 const collider=new Map([...sim.tiles].map(q=>[q,q.indices]))
 settle(p,'Low')
 const low=faces()
 console.log({high,low,tiles:meshes().length})
 assert.ok(low<high*.85,'far terrain must reduce the total triangle workload by at least 15%')
 let close=0,far=0,peak=0,indexBytes=0
 const joins=new Map();let shared=0
 for(const o of meshes()){
   const distance=Math.hypot(Math.max(0,o.parent.position.x-p.x,p.x-o.parent.position.x-256),Math.max(0,o.parent.position.z-p.z,p.z-o.parent.position.z-256))
   if(distance<128){close++;assert.deepEqual(Array.from(o.geometry.index.array),orig.get(o.parent))}
   if(o.geometry.index.count<orig.get(o.parent).length){
     far++;peak=Math.max(peak,inspect(o.geometry.attributes.position.array,o.geometry.index.array))
     indexBytes+=o.geometry.index.array.byteLength
   }
   const {position,normal}=o.geometry.attributes
   for(let k=0;k<4225;k++)if(k%65===0||k%65===64||k<65||k>=4160){
     const key=[o.parent.position.x+position.getX(k),o.parent.position.z+position.getZ(k)].join(',')
     const value=[position.getY(k),normal.getX(k),normal.getY(k),normal.getZ(k)]
     if(joins.has(key)){assert.deepEqual(value,joins.get(key));shared++}
     joins.set(key,value)
   }
 }
 console.log({close,far,peak,indexBytes,shared})
 assert.ok(shared>500)
 assert.ok(close>0&&far>0)
 for(const q of sim.tiles)if(collider.has(q))assert.equal(q.indices,collider.get(q))
 settle(p,'High')
 assert.equal(faces(),high)
 for(const o of meshes())assert.deepEqual(Array.from(o.geometry.index.array),orig.get(o.parent))
})

// Check every triangle and edge; reject cracks, inverted faces and missing
// area. Sample heights relative to the original 4 m diagonal convention.
function inspect(vertices,faces){
 const h=k=>vertices[k*3+1],u=k=>k%65,v=k=>Math.floor(k/65)
 const edges=new Map()
 let area=0,peak=0
 for(let i=0;i<faces.length;i+=3){
   const [a,b,c]=faces.subarray(i,i+3)
   assert.ok(a<4225&&b<4225&&c<4225)
   const twice=(v(b)-v(a))*(u(c)-u(a))-(u(b)-u(a))*(v(c)-v(a))
   assert.ok(twice>0)
   area+=twice/2
   for(const [p,q] of [[a,b],[b,c],[c,a]]){
     const key=Math.min(p,q)*4225+Math.max(p,q)
     edges.set(key,(edges.get(key)||0)+1)
   }
   for(let j=0;j<=8;j++)for(let k=0;k<=8-j;k++){
     const t=j/8,s=k/8,r=1-t-s
     const x=r*u(a)+t*u(b)+s*u(c),z=r*v(a)+t*v(b)+s*v(c)
     const ix=Math.min(63,Math.floor(x)),iz=Math.min(63,Math.floor(z)),d=x-ix,e=z-iz,l=65*iz+ix
     const original=d+e<=1?h(l)*(1-d-e)+h(l+1)*d+h(l+65)*e:
       h(l+66)*(d+e-1)+h(l+1)*(1-e)+h(l+65)*(1-d)
     peak=Math.max(peak,Math.abs(original-(h(a)*r+h(b)*t+h(c)*s)))
   }
 }
 assert.equal(area,4096)
 let border=0
 for(const [key,n] of edges){
   const a=Math.floor(key/4225),b=key%4225
   const outer=u(a)===u(b)&&[0,64].includes(u(a))||v(a)===v(b)&&[0,64].includes(v(a))
   assert.equal(n,outer?1:2)
   if(outer){assert.equal(Math.abs(u(a)-u(b))+Math.abs(v(a)-v(b)),1);border++}
 }
 assert.equal(border,256)
 assert.ok(peak<=reliefError+1e-5,'height deviation '+peak)
 return peak
}
test('adaptive relief keeps each edge vertex and bounds error against original triangles',()=>{
 const vertices=new Float32Array(4225*3),normals=new Float32Array(vertices.length)
 for(let k=0;k<4225;k++){
   const u=k%65,v=Math.floor(k/65),i=3*k
   vertices[i]=u*4;vertices[i+2]=v*4
   vertices[i+1]=u/8+v/4
   normals[i+1]=1
 }
 const flat=distantRelief(vertices,normals)
 assert.equal(flat.length/3,2048)
 assert.equal(inspect(vertices,flat),0)
 // Mixed smooth and very rough terrain, and a sharp normal transition.
 for(let k=0;k<4225;k++){
   const u=k%65,v=Math.floor(k/65),i=3*k
   vertices[i+1]+=.003*u*v+(u<16&&v<16?(u%2)*.5:0)
   if(u===24)normals[i]=.11
 }
 const mixed=distantRelief(vertices,normals)
 assert.ok(mixed.length>flat.length&&mixed.length<24576)
 console.log({mixed:mixed.length/3,peak:inspect(vertices,mixed)})
})
test('relief distance bands keep close terrain exact and avoid oscillation',()=>{
 const tile={ox:0,oz:0},at=d=>({x:256+d,z:128})
 assert.equal(farRelief(tile,at(160),'Low',false),false)
 assert.equal(farRelief(tile,at(161),'Low',false),true)
 assert.equal(farRelief(tile,at(140),'Low',true),true)
 assert.equal(farRelief(tile,at(128),'Low',true),false)
 assert.equal(farRelief(tile,at(208),'Medium',false),false)
 assert.equal(farRelief(tile,at(209),'Medium',false),true)
 assert.equal(farRelief(tile,at(176),'Medium',true),false)
 assert.equal(farRelief(tile,at(500),'High',true),false)
})
