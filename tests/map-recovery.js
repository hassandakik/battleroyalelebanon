// Boot a damaged copy of the offline map beside the original training game.
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,copyFileSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {gunzipSync,gzipSync} from 'node:zlib'
import {pathToFileURL} from 'node:url'
import {packRoads} from '../src/road-pack.js'
import {chromium} from 'playwright'
import {compress} from 'lzma1'
import {checksum,expand} from '../tools/south-stream.js'
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
 args:['--no-sandbox','--disable-webgpu','--enable-unsafe-swiftshader']})
const dir=mkdtempSync(join(tmpdir(),'brl-map-'))
try{
 const south=join(dir,'Lebanon-South.html'),training=join(dir,'Lebanon-Training.html')
 copyFileSync('dist/Lebanon-Training.html',training)
 const raw=gunzipSync(readFileSync('public/south.bin'))
 const partial=raw.subarray(0,raw.readUInt32LE(0)+12)
 const html=readFileSync('dist/Lebanon-South.html','utf8')
 // A broken engine must still offer a usable exit without running that module.
 const broken=html.replace(/(id="engine" data-parts="[^"]+">)./,(_,prefix)=>prefix+'!')
 assert.notEqual(broken,html)
 const engineTag=/(id="engine" data-parts=")([^"]+)">([^<]+)/
 const [,prefix,manifestText,streamText]=html.match(engineTag)
 const parts=JSON.parse(manifestText),streams=streamText.split('.'),tokens=await expand(streams[2],parts[2])
 // The compressed stream and its checksums remain valid; the inner
 // dictionary stream must independently reject the changed module hash.
 tokens[4]^=1
 const lc=parts[2][0],packed=compress(tokens,{level:9,lc,pb:0,lp:0,dictSize:2097152,niceLen:128})
 parts[2]=[lc,tokens.length,checksum(packed),checksum(tokens)]
 streams[2]=Buffer.from(packed).toString('base64')
 const corrupted=html.replace(engineTag,()=>prefix+JSON.stringify(parts)+'">'+streams.join('.'))
 assert.notEqual(corrupted,html)
 for(const [scenario,copy] of [['Damaged engine',broken],['Damaged module tokens',corrupted]]){
   writeFileSync(south,copy)
   const engine=await browser.newPage({offline:true})
   await engine.addInitScript(()=>{window.calls=0;if(location.pathname.endsWith('Lebanon-South.html'))WebAssembly.instantiate=()=>{window.calls++;throw Error('Unexpected physics startup')}})
   await engine.goto(pathToFileURL(south).href)
   await engine.getByText('South Lebanon engine unavailable.',{exact:false}).waitFor()
   assert.equal(await engine.locator('#view canvas').count(),0)
   assert.equal(await engine.evaluate(()=>window.calls),0)
   await engine.click('#course')
   await engine.waitForURL(pathToFileURL(training).href)
   await engine.click('#start')
   await engine.waitForSelector('#hud:visible')
   await engine.close()
   console.log(scenario,'returned to playable rooftop training')
 }
 const region=/(<script type="text\/plain" id="region">)([^<]+)/
 const archive=Buffer.from(html.match(region)[2],'base64')
 // Exercise both raw BRL8 and earlier gzip-wrapped inner validation.
 const columns=packRoads(raw)
 const wrong=Buffer.from(archive)
 wrong[8]^=1
 for(const [scenario,payload] of [
   ['Truncated map',partial],['Damaged legacy columns',gzipSync(columns.subarray(0,-1))],
   ['Truncated entropy stream',archive.subarray(0,-1)],['Checksum mismatch',wrong],['Wrapped checksum mismatch',gzipSync(wrong)]
 ]){
   writeFileSync(south,html.replace(region,(_,tag)=>tag+payload.toString('base64')))
   const p=await browser.newPage({viewport:{width:390,height:760},hasTouch:true})
   if(payload!==partial)await p.addInitScript(()=>Object.defineProperty(window,'DecompressionStream',{value:undefined}))
   const errors=[]
   p.on('pageerror',e=>errors.push(e.message))
   await p.goto(pathToFileURL(south).href)
   await p.getByText('South Lebanon map unavailable.',{exact:false}).waitFor()
   assert.equal(await p.textContent('#start'),'Reload')
   await p.tap('#course')
   await p.waitForURL(pathToFileURL(training).href)
   await p.waitForSelector('#start:enabled')
   await p.tap('#start')
   await p.waitForSelector('#hud:visible')
   assert.deepEqual(errors,[])
   console.log(scenario,'returned to playable rooftop training')
   await p.close()
 }
}finally{await browser.close();rmSync(dir,{recursive:true})}
