import {separate,loader,moduleTag,packSouth} from '../tools/south-pack.js'
import {expand} from '../tools/south-stream.js'
import {restoreTokens} from '../tools/south-tokens.js'
import {original as fullPhysics,browserPhysics} from '../tools/physics-build.js'
import {data as districts,strip} from '../src/district-data.js'
import {encodeDistricts,decodeDistricts} from '../src/district-pack.js'
import {encodeMap,decodeMap} from '../src/map-codec.js'
import {decodeCast} from '../src/cast.js'
import {decodeSkins} from '../src/skin-pack.js'
import {readFileSync,readdirSync} from 'node:fs'
import {gzipSync,gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const read=path=>readFileSync(path,'utf8')
const pkg=JSON.parse(read('package.json')),lock=JSON.parse(read('package-lock.json'))
for(const [name,version] of Object.entries({...pkg.dependencies,...pkg.devDependencies})){
  assert.match(version,/^\d+\.\d+\.\d+$/)
  assert.equal(lock.packages['node_modules/'+name].version,version)
}
for(const [name,entry] of Object.entries(lock.packages)){
  if(!name)continue
  assert.ok(entry.integrity&&entry.resolved.startsWith('https://registry.npmjs.org/'),name)
}
const html=read('dist/Lebanon-Training.html')
const build=html.match(/name="build" content="([0-9a-f]{16})"/)?.[1]
assert.ok(build)
assert.ok(read('dist/index.html').includes(build))
assert.ok(html.includes('<title>LAST 961 | Battle Royale Lebanon</title>')&&html.includes('id="brandIntro"'))
assert.ok(!/<(?:script|link) [^>]*(?:src|href)="(?!data:)/.test(html))
assert.ok(html.includes('Apache License')&&html.includes('The MIT License'))
assert.ok(Buffer.byteLength(html)<4*1024**2)
assert.ok(gzipSync(html).length<2.75*1024**2)
const wasm=await browserPhysics()
assert.ok(gzipSync(wasm,{level:9}).length<450000)
assert.ok(read('node_modules/@dimforge/rapier3d-compat/rapier.mjs').includes(fullPhysics.toString('base64')))
const archive=gzipSync(encodeDistricts(districts,strip),{level:9})
assert.deepEqual(decodeDistricts(gunzipSync(archive)),[districts,strip])
function checkPhysics(page){
  assert.ok(page.includes(archive.toString('base64')))
  const payloads=page.match(/H4sI[A-Za-z0-9+/=]{500000,}/g)||[]
  assert.equal(payloads.filter(v=>gunzipSync(Buffer.from(v,'base64')).equals(wasm)).length,1)
  assert.ok(!page.includes(fullPhysics.toString('base64'))&&!page.includes(gzipSync(fullPhysics,{level:9}).toString('base64')))
  assert.ok(page.includes('Unused WebAssembly exports removed'))
  assert.ok(!page.includes(wasm.toString('base64'))&&page.includes('Arjun Barrett'))
}
checkPhysics(html)
// The realistic characters: one file beside the hosted page, fetched after
// the first screen, and the same bytes at the very end of each offline page.
const cast=readFileSync('public/cast.bin')
const castIn=page=>Buffer.from(page.match(/<script type="text\/plain" id="cast">([^<]+)<\/script><\/body>/)?.[1].replace(/\s+/g,'')||'','base64')
assert.ok(cast.equals(readFileSync('dist/cast.bin')),'Stale character pack')
assert.ok(castIn(html).equals(cast),'Training page carries another character pack')
assert.ok(html.indexOf('id="cast"')>html.indexOf('</pre>')&&!read('dist/game.html').includes('id="cast"'))
assert.equal((await decodeCast(cast)).avatars.length,6)
assert.ok(html.includes('Microsoft Rocketbox Avatar Library')&&html.includes('Copyright (c) 2020 Microsoft'))
// The surface photographs: one file beside the hosted page, and the same
// bytes inside each offline page just before the characters.
const skins=readFileSync('public/skins.bin')
const skinsIn=page=>Buffer.from(page.match(/<script type="text\/plain" id="skins">([^<]+)<\/script><script type="text\/plain" id="cast">/)?.[1].replace(/\s+/g,'')||'','base64')
assert.ok(skins.equals(readFileSync('dist/skins.bin')),'Stale texture pack')
assert.ok(skins.length<=300*1024,'Texture pack over its budget: '+skins.length)
assert.ok(skinsIn(html).equals(skins),'Training page carries another texture pack')
assert.ok(!read('dist/game.html').includes('id="skins"')&&!read('dist/index.html').includes('id="skins"'))
for(const {id} of decodeSkins(new Uint8Array(skins)))assert.ok(html.includes(id),'No notice for '+id)
assert.ok(html.includes('Poly Haven')&&html.includes('CC0 1.0'))
const hash=createHash('sha256')
for(const file of ['NOTICES.txt','index.html','lobby.html','tools/lobby-build.js','style.css','package-lock.json','preview.js','vite.config.js','tools/physics-build.js','tools/south-boot.js','tools/south-pack.js','tools/south-stream.js','tools/south-tokens.js','public/south.bin','public/lebanon.bin','public/cast.bin','public/skins.bin','public/drop-planner.js',...readdirSync('src').sort().map(f=>'src/'+f)]){
  hash.update(file).update(readFileSync(file))
}
assert.equal(hash.digest('hex').slice(0,16),build,'Stale build')
console.log({build,bytes:Buffer.byteLength(html),gzip:gzipSync(html).length})
// The connected map is the same game with its data inside.
const south=read('dist/Lebanon-South.html'),data=south.match(/<script type="text\/plain" id="region">([^<]+)</)?.[1]
// Inspect the actual delivered streams using the same bounded decoder as the browser.
assert.ok(south.includes('<title>LAST 961 | South Lebanon</title>')&&south.includes('id="brandIntro"'))
const engine=south.match(/<script type="text\/plain" id="engine" data-parts="([^"]+)">([^<]+)<\/script>/)
assert.ok(engine&&south.includes('Copyright (c) Filip Seman'))
const streams=engine[2].split('.'),manifest=JSON.parse(engine[1])
assert.equal(streams.length,3)
const restored=await Promise.all(streams.map((s,i)=>expand(s,manifest[i])))
assert.ok(gunzipSync(archive).equals(restored[0])&&wasm.equals(restored[1]))
assert.ok(separate(html).raw[2].equals(restoreTokens(restored[2])))
assert.ok(south.includes(moduleTag+loader()+'</script>'))
const uncompressed=html.replace('<title>LAST 961 | Battle Royale Lebanon</title>','<title>LAST 961 | South Lebanon</title>')
 .replace(moduleTag,()=>'<script type="text/plain" id="region">'+data+'</script>'+moduleTag)
assert.ok(south===await packSouth(uncompressed),'Standalone page differs from clean repack')
assert.ok(castIn(south).equals(cast),'South page carries another character pack')
assert.ok(skinsIn(south).equals(skins),'South page carries another texture pack')
checkPhysics(uncompressed)
assert.ok(south.includes(build)&&!/<(?:script|link) [^>]*(?:src|href)="(?!data:)/.test(south))
const original=gunzipSync(readFileSync('public/south.bin')),packed=Buffer.from(data,'base64')
assert.ok(packed.equals(encodeMap(original)))
assert.ok(original.equals(await decodeMap(packed)))
assert.ok(Buffer.byteLength(south)<4*1024**2)
assert.ok(gzipSync(south).length<2.75*1024**2)
console.log({south:Buffer.byteLength(south),gzip:gzipSync(south).length})
