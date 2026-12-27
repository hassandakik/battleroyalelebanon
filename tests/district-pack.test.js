import {data,strip} from '../src/district-data.js'
import {encodeDistricts,decodeDistricts} from '../src/district-pack.js'
import {gzipSync} from 'node:zlib'
import {gunzipSync} from 'three/addons/libs/fflate.module.js'
import test from 'node:test'
import assert from 'node:assert/strict'

const raw=encodeDistricts(data,strip)
test('district archive preserves every source field and export order',()=>{
 const bytes=gzipSync(raw,{level:9})
 assert.ok(bytes.length<56000)
 assert.ok(JSON.stringify(decodeDistricts(gunzipSync(bytes)))===JSON.stringify([data,strip]))
})
test('district archive refuses truncated and trailing data',()=>{
 for(const n of [0,raw.indexOf(0),raw.length>>1,raw.length-1])
   assert.throws(()=>decodeDistricts(raw.subarray(0,n)),/Invalid district/)
 assert.throws(()=>decodeDistricts(Buffer.concat([raw,Buffer.of(0)])),/Invalid district/)
})
