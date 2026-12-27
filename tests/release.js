import {original as fullPhysics,browserPhysics} from '../tools/physics-build.js'
import {data as districts,strip} from '../src/district-data.js'
import {encodeDistricts,decodeDistricts} from '../src/district-pack.js'
import {encodeMap,decodeMap} from '../src/map-codec.js'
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
assert.ok(!/<(?:script|link) [^>]*(?:src|href)="(?!data:)/.test(html))
assert.ok(html.includes('Apache License')&&html.includes('The MIT License'))
assert.ok(Buffer.byteLength(html)<3.5*1024**2)
assert.ok(gzipSync(html).length<1.2*1024**2)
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
const hash=createHash('sha256')
for(const file of ['NOTICES.txt','index.html','style.css','package-lock.json','preview.js','vite.config.js','tools/physics-build.js','public/south.bin',...readdirSync('src').sort().map(f=>'src/'+f)]){
  hash.update(file).update(readFileSync(file))
}
assert.equal(hash.digest('hex').slice(0,16),build,'Stale build')
console.log({build,bytes:Buffer.byteLength(html),gzip:gzipSync(html).length})
// The connected map is the same game with its data inside.
const south=read('dist/Lebanon-South.html'),data=south.match(/<script type="text\/plain" id="region">([^<]+)</)?.[1]
checkPhysics(south)
assert.ok(south.includes(build)&&!/<(?:script|link) [^>]*(?:src|href)="(?!data:)/.test(south))
const original=gunzipSync(readFileSync('public/south.bin')),packed=Buffer.from(data,'base64')
assert.ok(packed.equals(gzipSync(encodeMap(original),{level:9})))
assert.ok(original.equals(await decodeMap(gunzipSync(packed))))
assert.ok(Buffer.byteLength(south)<5*1024**2)
console.log({south:Buffer.byteLength(south),gzip:gzipSync(south).length})
