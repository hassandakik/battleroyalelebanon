// The static lobby downloads the game quietly while the player chooses. Uses
// a deliberately slow static server, as measured on the public host. Needs the
// deployed artifact from `npm run build`, not the preview:offline package.
import {createServer} from 'node:http'
import {once} from 'node:events'
import {createHash} from 'node:crypto'
import {readFileSync,existsSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
assert.match(readFileSync('dist/index.html','utf8'),/<body data-engine=.*href="game\.html"/s,'Run npm run build first')
const types={html:'text/html; charset=utf-8',js:'text/javascript',css:'text/css',bin:'application/octet-stream'},files=new Map(),log=[]
function file(name){
 if(!files.has(name)&&/^[\w./-]+$/.test(name)&&!name.includes('..')&&existsSync('dist/'+name)){
   const body=gzipSync(readFileSync('dist/'+name))
   files.set(name,{body,tag:'"'+createHash('sha256').update(body).digest('hex').slice(0,16)+'"'})
 }
 return files.get(name)
}
const server=createServer(async(req,res)=>{
 const name=req.url.split('?')[0].slice(1)||'index.html',f=file(name)
 if(!f)return res.writeHead(404).end()
 const head={'Content-Type':types[name.split('.').pop()],'Cache-Control':'public, max-age=0, must-revalidate',ETag:f.tag}
 const fresh=req.headers['if-none-match']===f.tag
 log.push([name,fresh?304:200])
 if(fresh)return res.writeHead(304,head).end()
 if(stall&&/js$/.test(name)&&f.body.length>40000){res.writeHead(200,{...head,'Content-Encoding':'gzip'});res.write(f.body.subarray(0,40000));return}
 res.writeHead(200,{...head,'Content-Encoding':'gzip','Content-Length':f.body.length})
 for(let i=0;i<f.body.length&&!res.destroyed;i+=40000){res.write(f.body.subarray(i,i+40000));if(f.body.length>40000)await new Promise(r=>setTimeout(r,100))}
 res.end()
})
server.listen(0,'127.0.0.1');await once(server,'listening')
let stall=false
const root='http://127.0.0.1:'+server.address().port+'/'
const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--disable-webgpu']})
const heavy=()=>log.filter(([n])=>/assets\/.*js|\.bin/.test(n))
async function visit(saver=false){
 const context=await browser.newContext({viewport:{width:1000,height:700},reducedMotion:'reduce'}),page=await context.newPage()
 log.length=0
 page.errors=[];page.on('pageerror',e=>page.errors.push(e.message))
 await page.addInitScript(saver=>{
   const start=WebAssembly.instantiate;window.engines=0
   WebAssembly.instantiate=(...a)=>{window.engines++;return start(...a)}
   if(saver)Object.defineProperty(Navigator.prototype,'connection',{get:()=>({saveData:true})})
 },saver)
 await page.goto(root)
 return {context,page}
}
async function play(page){
 const began=Date.now()
 await page.click('#offline');await page.waitForSelector('#format',{state:'visible',timeout:60000})
 const ms=Date.now()-began
 return ms
}
try{
 const {context,page}=await visit()
 assert.deepEqual(heavy(),[],'the lobby must be ready before any game download')
 await page.waitForFunction(()=>performance.getEntriesByType('resource').some(e=>/assets\/.*js/.test(e.name)&&e.responseEnd>0),null,{timeout:20000})
 assert.equal(heavy().length,1);assert.equal(await page.evaluate(()=>window.engines),0)
 await page.click('[data-scope="south"]');await page.click('[data-scope="arena"]');await page.click('[data-scope="south"]')
 await page.waitForFunction(()=>performance.getEntriesByType('resource').some(e=>/south\.bin/.test(e.name)&&e.responseEnd>0),null,{timeout:20000})
 assert.equal(heavy().filter(([n])=>n==='south.bin').length,1,'map downloaded once')
 await page.click('[data-scope="arena"]')
 const warm=await play(page)
 assert.deepEqual(heavy().filter(([n,s])=>/js$/.test(n)&&s===200).length,1,'the game reuses the download')
 assert.deepEqual(page.errors,[]);await context.close()
 const saver=await visit(true)
 await saver.page.waitForTimeout(1500);assert.deepEqual(heavy(),[],'data saver')
 const cold=await play(saver.page)
 assert.deepEqual(saver.page.errors,[]);await saver.context.close()
 // Playing during the download keeps it, shows progress and never restarts it.
 const eager=await visit()
 await eager.page.waitForFunction(()=>performance.now()>700)
 const labels=await eager.page.evaluate(()=>{sessionStorage.labels='';const b=document.querySelector('#offline');new MutationObserver(()=>sessionStorage.labels+=b.textContent+',').observe(b,{childList:true});return true})
 const partial=await play(eager.page),shown=await eager.page.evaluate(()=>sessionStorage.labels)
 assert.ok(labels&&/Loading [1-9]\d?%/.test(shown),'progress: '+shown)
 assert.equal(heavy().filter(([n,s])=>/js$/.test(n)&&s===200).length,1,'the download is not restarted')
 assert.deepEqual(eager.page.errors,[]);await eager.context.close()
 // A stalled download is retried in the lobby after six seconds.
 stall=true
 const stuck=await visit();await stuck.page.waitForTimeout(900)
 setTimeout(()=>stall=false,3000)
 const rescued=await play(stuck.page)
 assert.ok(rescued>4000&&rescued<14000,'stalled download '+rescued)
 assert.equal(heavy().filter(([n,s])=>/js$/.test(n)&&s===200).length,2,'one stalled request and one retry')
 assert.deepEqual(stuck.page.errors,[]);await stuck.context.close()
 console.log('Playing mid-download',partial,'ms, after a stalled download',rescued,'ms')
 console.log('Slow host: lobby to arena',cold,'ms without and',warm,'ms with background download; reused once, data saver respected')
 assert.ok(warm<cold-1000)
}finally{await browser.close();server.closeAllConnections();server.close()}
