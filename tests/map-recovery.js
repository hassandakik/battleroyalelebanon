// Boot a damaged copy of the offline map beside the original training game.
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,copyFileSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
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
 writeFileSync(south,html.replace(/(<script type="text\/plain" id="region">)[^<]+/,(_,tag)=>tag+partial.toString('base64')))
 const p=await browser.newPage({viewport:{width:390,height:760},hasTouch:true})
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
 console.log('Truncated map returned to playable rooftop training')
}finally{await browser.close();rmSync(dir,{recursive:true})}
