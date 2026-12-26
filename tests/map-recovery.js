// Boot a damaged copy of the offline map beside the original training game.
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,copyFileSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {gunzipSync,gzipSync} from 'node:zlib'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright'
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
 args:['--no-sandbox','--disable-webgpu','--enable-unsafe-swiftshader']})
const dir=mkdtempSync(join(tmpdir(),'brl-map-'))
try{
 const south=join(dir,'Lebanon-South.html'),training=join(dir,'Lebanon-Training.html')
 copyFileSync('dist/Lebanon-Training.html',training)
 const raw=gunzipSync(readFileSync('public/south.bin'))
 const partial=raw.subarray(0,raw.readUInt32LE(0)+12)
 const html=readFileSync('dist/Lebanon-South.html','utf8')
 const region=/(<script type="text\/plain" id="region">)([^<]+)/
 const columns=gunzipSync(Buffer.from(html.match(region)[2],'base64'))
 // Keep the gzip envelope valid but remove a byte from the last column.
 const damaged=gzipSync(columns.subarray(0,-1))
 for(const payload of [partial,damaged]){
   writeFileSync(south,html.replace(region,(_,tag)=>tag+payload.toString('base64')))
   const p=await browser.newPage({viewport:{width:390,height:760},hasTouch:true})
   if(payload===damaged)await p.addInitScript(()=>Object.defineProperty(window,'DecompressionStream',{value:undefined}))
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
   console.log(payload===partial?'Truncated map':'Damaged columns on fallback','returned to playable rooftop training')
   await p.close()
 }
}finally{await browser.close();rmSync(dir,{recursive:true})}
