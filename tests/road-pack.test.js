import {readFileSync} from 'node:fs'
import {gunzipSync,gzipSync} from 'node:zlib'
import {packRoads,restoreRoads} from '../src/road-pack.js'
import assert from 'node:assert/strict'
import test from 'node:test'
const original=readFileSync('public/south.bin'),raw=gunzipSync(original),packed=packRoads(raw)
test('grouped map restores every original byte, keeps legacy input and saves at least 100 kB',()=>{
 assert.equal(restoreRoads(raw),raw)
 assert.ok(raw.equals(restoreRoads(packed)))
 assert.ok(gzipSync(packed,{level:9}).length<=original.length-100000)
})
test('reject missing columns, invalid offsets and truncated or trailing road bytes',()=>{
 for(const n of [4,35,36,packed.length-1])assert.throws(()=>restoreRoads(packed.subarray(0,n)),/Invalid packed/)
 const bad=Buffer.from(packed)
 bad.writeUInt32LE(0xffffffff,8)
 assert.throws(()=>restoreRoads(bad),/Invalid packed/)
 assert.throws(()=>restoreRoads(Buffer.concat([packed,Buffer.of(0)])),/Invalid packed/)
 assert.throws(()=>packRoads(raw.subarray(0,-1)),/Invalid packed/)
})
