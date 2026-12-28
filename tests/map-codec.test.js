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
test('BRL4, BRL5, BRL6 and BRL7 height, road and junction contexts remain readable',async()=>{
 // 2x2 terrain, one four-point way. Encoded by 2012fa1.
 const old=Buffer.from('42524c342b00000018c5869722009304180000007b226e78223a322c226e7a223a322c2277617973223a317d92592808200e0518100032b8300003008000','hex')
 const data=Buffer.from('180000007b226e78223a322c226e7a223a322c2277617973223a317d020401050401041e2a030709000204','hex')
 const v5=Buffer.from('42524c352b00000018c5869722009304180000007b226e78223a322c226e7a223a322c2277617973223a317d92592808200e0518100032b8300003008000','hex')
 const v6=Buffer.from('42524c362b00000018c586970402a22d180000007b226e78223a322c226e7a223a322c2277617973223a317de62182008001e15003038000420003008000','hex')
 const v7=Buffer.from('42524c372b00000018c586970402a22d180000007b226e78223a322c226e7a223a322c2277617973223a317de62182008001e15003038000420003008000','hex')
 for(const bytes of [old,v5,v6,v7])assert.ok(data.equals(await decodeMap(bytes)))
 const current=encodeMap(data)
 assert.equal(Buffer.from(current.subarray(0,4)).toString(),'BRL8')
 assert.ok(data.equals(await decodeMap(current)))
 assert.ok(packed.length<593234,'connected map must improve on the BRL7 size')
})
