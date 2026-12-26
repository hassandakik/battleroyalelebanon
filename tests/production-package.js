// Use the same offline limits as recovery for *every* standalone artifact.
// The development build also has its own map integrity checks in release.js.
import './release.js'
import {readdirSync,readFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {inspect} from '../tools/recovery.js'
import assert from 'node:assert/strict'

const pages=readdirSync('dist').filter(f=>/^Lebanon-.*\.html$/.test(f)).sort()
assert.ok(pages.includes('Lebanon-Training.html')&&pages.includes('Lebanon-South.html'))
const violations=[]
for(const name of pages){
 const file='dist/'+name,html=readFileSync(file)
 const raw=html.length,gzip=gzipSync(html).length
 const overRaw=Math.max(0,raw-Math.ceil(3.5*1024**2)+1)
 const overGzip=Math.max(0,gzip-Math.ceil(1.2*1024**2)+1)
 console.log(name,{raw,gzip,overRaw,overGzip})
 if(overRaw||overGzip)violations.push(name)
 else inspect(file)
}
assert.deepEqual(violations,[],'Phase 01 standalone package budget exceeded')
