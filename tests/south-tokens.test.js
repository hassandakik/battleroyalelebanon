import test from 'node:test'
import assert from 'node:assert/strict'
import {packTokens,restoreTokens} from '../tools/south-tokens.js'

test('module tokens reproduce exact UTF-8 source and deterministic bytes',()=>{
 const source=Buffer.from(('const position=undefined; this.position=position; // لبنان 🇱🇧 •\r\n'+
   'return `position function © ${position}`;\n').repeat(100))
 const packed=packTokens(source)
 assert.ok(packed.length<source.length)
 assert.ok(source.equals(restoreTokens(packed)))
 assert.deepEqual(packed,packTokens(source))
 for(const s of ['a','é♬','let i=0;'])assert.ok(Buffer.from(s).equals(restoreTokens(packTokens(Buffer.from(s)))))
})
test('module token decoder rejects truncation, corrupt code, output bomb and duplicate entries',()=>{
 const source=Buffer.from('position '.repeat(100))
 const packed=packTokens(source)
 for(const n of [0,8,9,packed.length-1])assert.throws(()=>restoreTokens(packed.subarray(0,n)),/Damaged/)
 for(const [offset,value] of [[0,255],[4,packed[4]^1],[8,128],[9,255],[10,255],[packed.length-1,254]]){
   const bad=packed.slice();bad[offset]=value
   assert.throws(()=>restoreTokens(bad),/Damaged/)
 }
 const bad=packed.slice()
 new DataView(bad.buffer).setUint32(0,1500001,true)
 assert.throws(()=>restoreTokens(bad),/Damaged/)
 const dup=Uint8Array.of(...packed.slice(0,9),...packed.slice(9,18),...packed.slice(9))
 dup[8]=2
 assert.throws(()=>restoreTokens(dup),/Damaged/)
})

test('extended token dictionary preserves exact Unicode and rejects invalid escape/header',()=>{
 const source=Buffer.from((Array.from({length:700},(_,i)=>'property_'+i).join(' ')+' لبنان é\n').repeat(5))
 const packed=packTokens(source)
 assert.equal(packed[8],255)
 assert.ok(source.equals(restoreTokens(packed)))
 assert.deepEqual(packed,packTokens(source))
 const bad=packed.slice()
 new DataView(bad.buffer).setUint16(9,769,true)
 assert.throws(()=>restoreTokens(bad),/Damaged/)
 assert.throws(()=>restoreTokens(packed.subarray(0,packed.length-1)),/Damaged/)
})
