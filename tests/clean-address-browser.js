// Opens maps from the built site behind a server that answers as Cloudflare
// Pages does: /game.html moves to /game, and an address with no file gets the
// home page. The South map used to send itself away from /game without end.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {readFile} from 'node:fs/promises'
import {extname,join,normalize} from 'node:path'
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'}
// Files the host does not have: preview.js writes them for the offline package only.
const absent=new Set(['Lebanon-South.html','Lebanon-Training.html'])
let pages=0
const server=createServer(async(req,res)=>{
 const url=new URL(req.url,'http://x'),name=normalize(url.pathname).slice(1)
 if(name.endsWith('.html')&&!absent.has(name)){res.writeHead(308,{Location:'/'+(name==='index.html'?'':name.slice(0,-5))+url.search}).end();return}
 const file=!name?'index.html':extname(name)?name:name+'.html'
 if(file.endsWith('.html'))pages++
 const body=absent.has(name)?null:await readFile(join('dist',file)).catch(()=>null)
 res.writeHead(200,{'Content-Type':body?types[extname(file)]||'application/octet-stream':'text/html'}).end(body||await readFile('dist/index.html'))
})
server.listen(0,'127.0.0.1');await once(server,'listening')
const root='http://127.0.0.1:'+server.address().port,args=['--no-sandbox','--enable-unsafe-swiftshader','--disable-webgpu']
const browser=await chromium.launch({...(process.env.CHROME?{executablePath:process.env.CHROME}:{}),args})
try{
 const page=await browser.newPage({viewport:{width:900,height:540}}),errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(()=>localStorage.setItem('brl.preferences.1',JSON.stringify({period:'Noon',quality:'Low'})))
 // A district, the South and the national map each open once, where they were asked for.
 for(const area of [9,100,212]){
   pages=0
   await page.goto(root+'/game.html?area='+area,{timeout:30000})
   await page.waitForSelector('#royale:enabled',{timeout:60000})
   await page.waitForTimeout(500)
   assert.equal(new URL(page.url()).pathname,'/game');assert.equal(new URL(page.url()).searchParams.get('area'),String(area))
   assert.equal(pages,1,'area '+area+' loaded '+pages+' pages')
 }
 assert.deepEqual(errors,[])
 console.log('District, South and national maps open at a clean address')
}finally{await browser.close();server.close()}
