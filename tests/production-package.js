// Use the same offline limits as recovery for *every* standalone artifact.
// The development build also has its own map integrity checks in release.js.
import './release.js'
import {readdirSync,readFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {inspect} from '../tools/recovery.js'
import assert from 'node:assert/strict'

assert.deepEqual(readFileSync('dist/lebanon.bin'),readFileSync('public/lebanon.bin'),'Stale national data')
const pages=readdirSync('dist').filter(f=>/^Lebanon-.*\.html$/.test(f)).sort()
assert.ok(pages.includes('Lebanon-Training.html')&&pages.includes('Lebanon-South.html'))
const violations=[]
for(const name of pages){
 const file='dist/'+name,html=readFileSync(file)
 const raw=html.length,gzip=gzipSync(html).length
 const overRaw=Math.max(0,raw-Math.ceil(3.5*1024**2)+1)
 const overGzip=Math.max(0,gzip-Math.ceil(1.5*1024**2)+1)
 console.log(name,{raw,gzip,overRaw,overGzip})
 if(overRaw||overGzip){
   violations.push(name)
   // Marginal costs are diagnostic only. Never use a stripped page to
   // decide acceptance. Different surrounding bytes affect deflate blocks.
   const text=html.toString()
   const map=text.match(/id="region">([^<]+)/)?.[1]
   for(const [payload] of text.matchAll(/H4sI[A-Za-z0-9+/=]{50000,}/g)){
     const kind=payload===map?'South':payload.length>500000?'Rapier':'districts'
     const marginal=gzip-gzipSync(text.replace(payload,'')).length
     console.log(kind,{base64:payload.length,marginal})
   }
 }
 else inspect(file)
}
assert.deepEqual(violations,[],'Phase 01 standalone package budget exceeded')

// The extra web tactical planner is independent of the offline payload.
const planner=readFileSync('dist/drop-planner.js')
assert.ok(gzipSync(planner).length<4*1024,'Planner web module budget exceeded')
assert.ok(readFileSync('dist/game.html','utf8').includes('src="./drop-planner.js"'))
for(const name of pages)assert.ok(!readFileSync('dist/'+name,'utf8').includes('src="./drop-planner.js"'))
console.log('Web planner',{raw:planner.length,gzip:gzipSync(planner).length})
