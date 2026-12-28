import test from 'node:test'
import assert from 'node:assert/strict'
import {compress} from 'lzma1'
import {checksum,expand} from '../tools/south-stream.js'

test('South engine streams validate size, dictionary, packed and decoded checksums',async()=>{
 const raw=Buffer.from('Across Lebanon • لبنان '.repeat(5000))
 for(const lc of [1,2,3,4]){
   const bytes=Buffer.from(compress(raw,{lc,lp:0,pb:0}))
   const entry=[lc,raw.length,checksum(bytes),checksum(raw)]
   const enc=bytes.toString('base64')
   const progress=[]
   assert.ok(raw.equals(await expand(enc,entry,e=>progress.push(e.progress))))
   assert.equal(progress.at(-1),1)
   await assert.rejects(expand(enc.slice(0,-4),entry))
   await assert.rejects(expand(enc,[...entry.slice(0,3),0]))
   for(const [offset,value] of [[1,2097153],[5,1500001],[9,1]]){
     const bad=Buffer.from(bytes)
     bad.writeUInt32LE(value,offset)
     await assert.rejects(expand(bad.toString('base64'),[lc,offset===5?value:raw.length,checksum(bad),entry[3]]),/Damaged/)
   }
   bytes[bytes.length-7]^=1
   await assert.rejects(expand(bytes.toString('base64'),entry),/Damaged/)
 }
})
