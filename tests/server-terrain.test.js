import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {district} from '../src/district.js'
import {prepare} from '../src/stream.js'
import {country,decode} from '../src/region.js'
import {terrain} from '../server/district-game.js'

const dummy=()=>({getContext:()=>new Proxy({},{get:(o,k)=>o[k]??(()=>{})})})
const drawing=()=>{globalThis.document={createElement:dummy}}
const noDrawing=()=>{globalThis.document={createElement(){throw Error('An authoritative room must not create canvases')}}}
const doorData=l=>l.doors.map(({shape,axis,open})=>({shape,axis,open}))
function same(a,b){
 assert.deepEqual(b.solids,a.solids)
 assert.deepEqual(doorData(b),doorData(a))
 assert.deepEqual(b.bounds,a.bounds)
 assert.equal(b.tiles.length,a.tiles.length)
 for(const [i,t] of a.tiles.entries()){
   const u=b.tiles[i]
   for(const k of ['x','z','id','ox','oy','oz','i','j'])assert.equal(u[k],t[k])
   assert.deepEqual(u.vertices,t.vertices)
   assert.deepEqual(u.indices,t.indices)
 }
 assert.equal(b.scene.children.length,0)
 assert.ok(b.tiles.every(t=>!t.mesh&&!t.material))
 assert.ok(b.doors.every(d=>!d.mesh))
 for(const [x,z] of [[0,0],[17,-18],[-200,200],[500,-490]])
   assert.equal(b.site.ground(x,z),a.site.ground(x,z))
}
function dispose(level){level.scene.traverse(o=>{o.geometry?.dispose();o.material?.map?.dispose();o.material?.dispose()})}

test('all 27 rooms and both corridor origins have exact collision without drawing',t=>{
 const original=globalThis.document
 t.after(()=>{if(original===undefined)delete globalThis.document;else globalThis.document=original})
 for(let area=0;area<27;area++){
   drawing()
   const visual=prepare(district(area),area)
   noDrawing()
   const physics=prepare(district(area,undefined,false),area)
   same(visual,physics);dispose(visual)
   if(area<2){
     assert.deepEqual(physics.site.route.offset,visual.site.route.offset)
     assert.equal(physics.site.route.ground(-500,30),visual.site.route.ground(-500,30))
   }
 }
})

test('connected South and nationwide room terrain uses identical physical tiles and fixtures',t=>{
 const original=globalThis.document
 t.after(()=>{if(original===undefined)delete globalThis.document;else globalThis.document=original})
 for(const national of [false,true]){
   const data=decode(gunzipSync(readFileSync(national?'public/lebanon.bin':'public/south.bin')),national)
   for(const start of national?[0,8,12]:[0,5,11]){
     drawing()
     const visual=country(data,start).server()
     noDrawing()
     const physics=country(data,start,false).server()
     same(visual,physics);dispose(visual)
   }
 }
})

test('actual authority initializes without any DOM calls in district and connected rooms',t=>{
 const original=globalThis.document
 t.after(()=>{if(original===undefined)delete globalThis.document;else globalThis.document=original})
 assert.equal(original,undefined,'Importing the authority must not install a fake DOM')
 delete globalThis.document
 assert.ok(terrain(4).grid.open.length>10000)
 assert.equal(typeof globalThis.document,'undefined')
 noDrawing()
 for(const area of [0,1,14,100,111,200,208,212,226]){
   const {level,grid}=terrain(area)
   assert.equal(level.scene,null)
   assert.ok(level.solids.length>100&&level.tiles.length>=16&&grid.open.length>10000)
   assert.ok(level.tiles.every(t=>!t.mesh&&!t.material))
   assert.ok(level.doors.every(d=>!d.mesh))
 }
})
