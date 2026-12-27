import {readFileSync} from 'node:fs'
import {gunzipSync,gzipSync} from 'node:zlib'
import {encodeMap,decodeMap} from '../src/map-codec.js'
import {packRoads,restoreRoads} from '../src/road-pack.js'
import test from 'node:test'
import assert from 'node:assert/strict'
const raw=gunzipSync(readFileSync('public/south.bin'))
const packed=encodeMap(raw)
test('South restores every byte including junctions and shares no state across loads',async()=>{
 const updates=[]
 const original=Buffer.from(packed)
 const decoded=await decodeMap(packed,v=>updates.push(v))
 assert.ok(updates.length>0&&updates.every((n,i)=>n>=0&&n<=100&&(!i||n>=updates[i-1])))
 assert.ok(raw.equals(decoded))
 assert.ok(original.equals(packed))
 assert.ok(original.equals(encodeMap(raw)))
 const previous=packRoads(raw)
 assert.ok(gzipSync(packed,{level:9}).length<gzipSync(previous,{level:9}).length-90000)
 for(const bytes of [previous,raw])assert.ok(raw.equals(restoreRoads(await decodeMap(bytes))))
})
test('South rejects corrupt state, invalid sizes, modified coordinates and trailing data',async()=>{
 for(const n of [4,19,20,packed.length-1])await assert.rejects(decodeMap(packed.subarray(0,n)))
 for(const i of [4,8,12,16,packed.length-5]){
   const copy=Buffer.from(packed)
   copy.writeUInt32LE(0xffffffff,i)
   await assert.rejects(decodeMap(copy))
 }
 await assert.rejects(decodeMap(Buffer.concat([packed,Buffer.of(0)])))
 assert.throws(()=>encodeMap(raw.subarray(0,-1)))
})
