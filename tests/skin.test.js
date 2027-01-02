// The photo texture pack: what the shipped file holds, that the tool, the
// notices and the code agree about it, and that a missing or broken pack
// leaves the plain paint without an error.
import {canvasStub} from './canvas-stub.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {skinNames,layerOf,spans,flats,encodeSkins,decodeSkins} from '../src/skin-pack.js'
import {fetchSkins,wear,skinned} from '../src/skin.js'
import {collisionScenery} from '../src/scenery.js'
import {district} from '../src/district.js'
const pack=new Uint8Array(readFileSync('public/skins.bin'))
const tool=readFileSync('tools/textures.js','utf8'),notices=readFileSync('NOTICES.txt','utf8')

test('the shipped pack holds the ten pictures the code expects, within its budget',()=>{
 assert.ok(pack.length<=300*1024,'pack is '+pack.length+' bytes')
 const skins=decodeSkins(pack)
 assert.deepEqual(skins.map(s=>s.name),skinNames)
 assert.equal(skinNames.length,10)
 for(const [i,s] of skins.entries()){
   assert.equal(layerOf[s.name],i)
   assert.equal(s.metres,spans[i],s.name+' repeats every '+s.metres+' m')
   assert.equal(s.flat,flats[s.name],s.name+' average colour')
   assert.ok([256,512].includes(s.size),s.name+' '+s.size)
   // A WebP picture of the stated size.
   const d=s.picture
   assert.equal(String.fromCharCode(...d.subarray(0,4),...d.subarray(8,12)),'RIFFWEBP')
   assert.ok(d.length>400&&d.length<64*1024,s.name+' '+d.length)
   // Each comes from the tool's fixed list, by the same asset id, and is credited.
   const line=tool.match(new RegExp("\\{name:'"+s.name+"',id:'([a-z0-9_]+)',author:'([^']+)',size:(\\d+),[^}]*metres:(\\d+),md5:'[0-9a-f]{32}'\\}"))
   assert.ok(line,s.name+' in tools/textures.js')
   assert.equal(line[1],s.id);assert.equal(+line[3],s.size);assert.equal(+line[4],s.metres)
   assert.match(notices,new RegExp(s.id+'\\s+'+line[2].replace(/[.,]/g,'\\$&')+'\\s+CC0'),s.id+' in NOTICES.txt')
 }
 assert.match(notices,/Poly Haven[^]*CC0 1\.0/)
 // The tool fetches from the two Poly Haven hosts only and says nothing about this project.
 for(const url of tool.match(/https?:\/\/[a-z0-9.-]+/g))assert.match(url,/^https:\/\/(api\.)?polyhaven\.com$/)
 assert.match(tool,/dl\.polyhaven\.org/);assert.match(tool,/'User-Agent':'texture-fetch\/1\.0'/)
})

test('a pack survives a round trip and a damaged one is refused',()=>{
 const skins=decodeSkins(pack),again=encodeSkins(skins)
 assert.deepEqual(again,pack)
 assert.throws(()=>decodeSkins(pack.subarray(0,pack.length-1)),/Invalid texture pack/)
 assert.throws(()=>decodeSkins(new Uint8Array(3)),/Invalid texture pack/)
 assert.throws(()=>decodeSkins(new Uint8Array([...pack,0])),/Invalid texture pack/)
 const spoiled=pack.slice(),head=4+new DataView(pack.buffer,pack.byteOffset).getUint32(0,true)
 spoiled[head]=0x58
 assert.throws(()=>decodeSkins(spoiled),/Invalid texture pack/)
 const old=new TextEncoder().encode(JSON.stringify({version:2,skins:[]})),bad=new Uint8Array(4+old.length)
 new DataView(bad.buffer).setUint32(0,old.length,true);bad.set(old,4)
 assert.throws(()=>decodeSkins(bad),/Invalid texture pack/)
 const twice=encodeSkins([skins[0],skins[0]])
 assert.throws(()=>decodeSkins(twice),/Invalid texture pack/)
})

test('without a pack the plain paint stays and nothing throws',async()=>{
 // No page here: the request for the pack fails and is swallowed.
 assert.equal(await fetchSkins(),false)
 assert.equal(skinned(),false)
 assert.equal(wear(true),false)
 assert.equal(wear(false),false)
})

test('textured pieces change what is drawn and nothing that is collided with',t=>{
 globalThis.document={createElement:canvasStub}
 t.after(()=>{delete globalThis.document})
 // The collision kit cannot wear photos.
 assert.equal(collisionScenery().skin,undefined)
 for(const i of [0,7,12]){
   // A district built for drawing and one built for the server hold the same solids.
   const shown=district(i,undefined,true),plain=district(i,undefined,false).solids
   const brief=b=>[...b.slice(0,6),b[7]?.length||0,b.mark?.kind||'']
   assert.deepEqual(shown.solids.map(brief),plain.map(brief))
   // Its landmarks are drawn in a few merged meshes that share one material,
   // each vertex with a photo layer of the pack and a finite place on it.
   const worn=[]
   shown.scene.traverse(o=>{if(o.userData.skinned)worn.push(o)})
   // One for each landmark, and in Downtown one more for the clock and for the mosque.
   assert.ok(worn.length>=1&&worn.length<=(i?3:5),'district '+i+': '+worn.length+' textured meshes')
   assert.equal(new Set(worn.map(o=>o.material)).size,1)
   for(const o of worn){
     const {skin,uv,position}=o.geometry.attributes
     assert.equal(skin.count,position.count);assert.equal(uv.count,position.count)
     assert.ok(skin.array.every(l=>Number.isInteger(l)&&l>=0&&l<skinNames.length))
     assert.ok(uv.array.every(Number.isFinite))
     assert.equal(o.userData.chunk.vertices,position.count)
   }
 }
})
