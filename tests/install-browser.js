// Installed-app support in an actual browser, over http on localhost: the
// manifest and icons, the service worker's caching, a reload with the host
// gone, and a new build taking over. Needs the deployed artifact from
// `npm run build`, not the preview:offline package, whose lobby has no files
// beside it. Real install prompts need real devices.
import {createServer} from 'node:http'
import {once} from 'node:events'
import {createHash} from 'node:crypto'
import {readFileSync,existsSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {workerScript} from '../tools/lobby-build.js'
import {cacheName} from '../src/offline-cache.js'
const read=name=>readFileSync('dist/'+name,'utf8')
const home=read('index.html'),build=home.match(/name="build" content="([0-9a-f]{16})"/)?.[1]
assert.ok(build&&/<body data-engine=/.test(home)&&existsSync('dist/sw.js')&&existsSync('dist/install.js'),'Run npm run build first')
assert.equal(read('sw.js'),workerScript(build),'the built worker carries the page build id')
const engine=read('game.html').match(/src="\.\/(assets\/[\w-]+\.js)"/)[1],styles=read('game.html').match(/href="\.\/(assets\/[\w-]+\.css)"/)[1]
// The saved single-file pages are made of these three files: no trace of the
// worker, manifest or installer can reach them.
for(const name of ['game.html',engine,styles])assert.ok(!/serviceWorker|rel="manifest"|install\.js|sw\.js|beforeinstallprompt/.test(read(name)),name)

// A static host like the public one: revalidated files, 404 for anything else.
const types={html:'text/html; charset=utf-8',js:'text/javascript',css:'text/css',bin:'application/octet-stream',png:'image/png',webmanifest:'application/manifest+json'}
const site={down:false,slow:null,stall:null,dropped:0,files:new Map(),hits:[]}
const server=createServer(async(req,res)=>{
 if(site.down)return req.socket.destroy()
 const name=new URL(req.url,'http://x').pathname.slice(1)||'index.html',type=types[name.split('.').pop()]
 site.hits.push(name)
 const body=site.files.get(name)??(type&&/^[\w./-]+$/.test(name)&&!name.includes('..')&&existsSync('dist/'+name)?readFileSync('dist/'+name):null)
 if(body==null)return res.writeHead(404,{'Content-Type':'text/plain'}).end('missing')
 if(site.slow?.test(name))await new Promise(r=>setTimeout(r,1500))
 const tag='"'+createHash('sha256').update(body).digest('hex').slice(0,16)+'"',head={'Content-Type':type,'Cache-Control':'public, max-age=0, must-revalidate',ETag:tag}
 if(req.headers['if-none-match']===tag)return res.writeHead(304,head).end()
 res.writeHead(200,head)
 // A host that stops sending halfway, as the public one has been seen to do.
 if(site.stall?.test(name)){res.on('close',()=>site.dropped++);return res.write(body.subarray(0,20000))}
 res.end(body)
})
// Another origin, standing in for a room server: every answer is different.
const far={down:false,count:0}
const other=createServer((req,res)=>far.down?req.socket.destroy():res.writeHead(200,{'Content-Type':'text/plain','Access-Control-Allow-Origin':'*'}).end(String(++far.count)))
server.listen(0,'127.0.0.1');other.listen(0,'127.0.0.1')
await Promise.all([once(server,'listening'),once(other,'listening')])
const root='http://127.0.0.1:'+server.address().port+'/',elsewhere='http://127.0.0.1:'+other.address().port+'/index.html'
const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--disable-webgpu']})
const errors=[]
async function open(options={},before){
 const context=await browser.newContext({viewport:{width:1000,height:700},reducedMotion:'reduce',...options}),page=await context.newPage()
 page.on('pageerror',e=>errors.push(e.message))
 if(before)await page.addInitScript(before)
 return {context,page}
}
// The worker for this page is active, controls it and holds exactly one cache.
async function until(page,check,arg,what){
 for(const end=Date.now()+30000;Date.now()<end;await page.waitForTimeout(100))if(await page.evaluate(check,arg))return
 assert.fail('Timed out: '+what)
}
const controlled=(page,id)=>until(page,async name=>{
 const r=await navigator.serviceWorker.getRegistration(),keys=await caches.keys()
 return !!navigator.serviceWorker.controller&&r?.active?.state==='activated'&&!r.installing&&!r.waiting&&keys.length===1&&keys[0]===name
},cacheName(id),'worker '+id)
const stored=page=>page.evaluate(async()=>(await Promise.all((await caches.keys()).map(async k=>(await (await caches.open(k)).keys()).map(r=>r.url)))).flat().sort())
const titled=(title,body=home)=>body.replace(/<title>[^<]*<\/title>/,'<title>'+title+'</title>')
const cut=async(page,work)=>{site.down=true;try{return await work()}finally{site.down=false}}
try{
 const {context,page}=await open()
 await page.goto(root)
 // The worker registers, takes control of the first visit and stores the menu.
 await controlled(page,build)
 assert.equal(await page.evaluate(()=>navigator.serviceWorker.controller.scriptURL),root+'sw.js')
 assert.ok((await stored(page)).includes(root))
 // The manifest and every icon it names load and parse.
 const link=await page.getAttribute('link[rel=manifest]','href')
 const manifest=await page.evaluate(async href=>{const r=await fetch(href);return {status:r.status,type:r.headers.get('content-type'),url:r.url,data:await r.json()}},link)
 assert.equal(manifest.status,200);assert.match(manifest.type,/manifest\+json/)
 assert.equal(manifest.data.name,'LAST 961');assert.equal(manifest.data.display,'standalone')
 assert.equal(new URL(manifest.data.start_url,manifest.url).href,root);assert.equal(new URL(manifest.data.scope,manifest.url).href,root)
 const images=[...manifest.data.icons.map(i=>[i.src,+i.sizes.split('x')[0]]),[await page.getAttribute('link[rel=apple-touch-icon]','href'),180]]
 assert.deepEqual(images.map(i=>i[1]),[192,512,512,180])
 for(const [src,size] of images){
   const seen=await page.evaluate(async src=>{const r=await fetch(src),b=await createImageBitmap(await r.blob());return [r.status,r.headers.get('content-type'),b.width,b.height]},new URL(src,manifest.url).href)
   assert.deepEqual(seen,[200,'image/png',size,size],src)
 }
 assert.equal(await page.getAttribute('meta[name=theme-color]','content'),manifest.data.theme_color)
 // The browser's own manifest parser agrees.
 const cdp=await context.newCDPSession(page),parsed=await cdp.send('Page.getAppManifest')
 assert.equal(parsed.url,root+link);assert.deepEqual(parsed.errors,[])
 const blockers=(await cdp.send('Page.getInstallabilityErrors')).installabilityErrors.map(e=>e.errorId)

 // Once stored, fingerprinted files need no request; the rest ask the host every time.
 const twice=async path=>{
   const pull=()=>page.evaluate(async p=>{const r=await fetch(p);await r.arrayBuffer();return r.status},path)
   assert.equal(await pull(),200)
   await until(page,async u=>!!await caches.match(u),root+path,'stored '+path)
   const before=site.hits.filter(n=>n===path).length
   for(let i=0;i<2;i++)assert.equal(await pull(),200)
   return site.hits.filter(n=>n===path).length-before
 }
 assert.equal(await twice(engine),0);assert.equal(await twice(styles),0)
 assert.equal(await twice('game.html'),2);assert.equal(await twice('drop-planner.js'),2);assert.equal(await twice('south.bin'),2)
 // The page gives up on a stalled download: the worker lets go of it too, keeps
 // nothing of it, and the next attempt starts clean.
 site.stall=/^lebanon\.bin$/
 assert.equal(await page.evaluate(async()=>{
   const stop=new AbortController(),r=await fetch('lebanon.bin',{signal:stop.signal}),reader=r.body.getReader()
   const {value}=await reader.read()
   stop.abort()
   return reader.read().then(()=>'read on',()=>value.length>0&&'stopped')
 }),'stopped')
 const gaveUp=Date.now()
 for(const end=gaveUp+10000;!site.dropped&&Date.now()<end;)await page.waitForTimeout(50)
 assert.equal(site.dropped,1,'the stalled request is closed, not held open by the worker')
 const released=Date.now()-gaveUp
 site.stall=null
 assert.equal(await page.evaluate(()=>caches.match('lebanon.bin').then(r=>!!r)),false)
 assert.equal(await page.evaluate(()=>fetch('lebanon.bin').then(r=>r.arrayBuffer()).then(b=>b.byteLength)),readFileSync('dist/lebanon.bin').length)
 // Room server calls and other origins are not the worker's business.
 assert.equal(await page.evaluate(()=>fetch('/lobby-status').then(r=>r.status)),404)
 assert.deepEqual(await page.evaluate(async u=>[await (await fetch(u)).text(),await (await fetch(u)).text()],elsewhere),['1','2'])
 const kept=await stored(page)
 for(const name of ['',engine,styles,'drop-planner.js','game.html','south.bin','manifest.webmanifest','icon-192.png'])assert.ok(kept.includes(root+name),name)
 assert.ok(kept.every(u=>u.startsWith(root)&&!u.includes('lobby-status')&&!u.includes('?')))

 // The host is gone: the menu still opens, with whatever launch parameters.
 await cut(page,async()=>{
   await page.reload()
   assert.equal(await page.locator('#offline').isVisible(),true)
   assert.equal(await page.textContent('h1'),'LAST 961')
   await page.goto(root+'index.html?menu=bots')
   assert.equal(await page.locator('#offline').isVisible(),true)
   // What was fetched before is there; what never was, and other origins, fail honestly.
   assert.deepEqual(await page.evaluate(async list=>Promise.all(list.map(p=>fetch(p).then(r=>r.status,()=>0))),[engine,'game.html?area=3','south.bin','lebanon.bin','icon-512.png','/lobby-status']),[200,200,200,200,200,0])
   assert.equal(await page.evaluate(()=>fetch('never-fetched.bin').then(r=>r.status,()=>0)),0)
   assert.equal(await page.evaluate(u=>fetch(u).then(r=>r.text()),elsewhere),'3')
   far.down=true
   assert.equal(await page.evaluate(u=>fetch(u).then(()=>'answered',()=>'failed'),elsewhere),'failed')
   far.down=false
   // The game page and its engine open from the stored copies too.
   await page.goto(root+'game.html?menu=bots',{waitUntil:'domcontentloaded'})
   assert.equal(await page.locator('#start').count(),1)
   await page.waitForFunction(()=>performance.getEntriesByType('resource').filter(e=>/\/assets\//.test(e.name)&&e.responseStatus===200).length===2,null,{timeout:30000})
 })
 await page.goto(root)
 assert.equal(await page.title(),'LAST 961 | Battle Royale Lebanon')

 // Online, a changed page shows at once, with the same worker and cache.
 site.files.set('index.html',titled('Second edition'))
 await page.reload()
 assert.equal(await page.title(),'Second edition')
 await controlled(page,build)
 await cut(page,async()=>{await page.reload();assert.equal(await page.title(),'Second edition')})

 // A new build: new page at once, then its worker replaces the old cache.
 const next='0123456789abcdef'
 site.files.set('index.html',titled('Third edition').replaceAll(build,next));site.files.set('sw.js',workerScript(next))
 await page.reload()
 assert.equal(await page.title(),'Third edition')
 assert.equal(await page.getAttribute('meta[name=build]','content'),next)
 await controlled(page,next)
 const after=await stored(page)
 assert.ok(after.every(u=>!/game\.html|south\.bin|drop-planner/.test(u)),'nothing from the previous build remains: '+after)
 await cut(page,async()=>{
   await page.reload()
   assert.equal(await page.title(),'Third edition');assert.equal(await page.locator('#offline').isVisible(),true)
 })
 // Going back to the first build is just another new build.
 site.files.clear()
 await page.reload()
 assert.equal(await page.title(),'LAST 961 | Battle Royale Lebanon')
 await controlled(page,build)

 // Install button: hidden until the browser offers, even if the offer comes
 // before the installer file has arrived; asks once; hides once installed.
 assert.equal(await page.locator('#install').isHidden(),true);assert.equal(await page.locator('#installHint').isHidden(),true)
 const offer=()=>page.evaluate(()=>{
   const e=new Event('beforeinstallprompt',{cancelable:true})
   e.prompt=()=>{window.prompted=(window.prompted||0)+1;return Promise.resolve()}
   dispatchEvent(e)
   return e.defaultPrevented
 })
 site.slow=/^install\.js$/
 await page.reload({waitUntil:'domcontentloaded'})
 assert.equal(await offer(),true,'the browser banner is held back')
 assert.equal(await page.locator('#install').isHidden(),true)
 await page.locator('#install').waitFor({state:'visible',timeout:10000})
 site.slow=null
 await page.click('#install')
 assert.equal(await page.evaluate(()=>window.prompted),1);assert.equal(await page.locator('#install').isHidden(),true)
 await page.evaluate(()=>document.getElementById('install').click())
 assert.equal(await page.evaluate(()=>window.prompted),1,'one offer is one prompt')
 await offer();assert.equal(await page.locator('#install').isVisible(),true)
 await page.evaluate(()=>dispatchEvent(new Event('appinstalled')))
 assert.equal(await page.locator('#install').isHidden(),true)
 await context.close()

 // Phones: the button and the iPhone hint fit both ways round.
 const iphone='Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1'
 for(const viewport of [{width:390,height:844},{width:844,height:390},{width:320,height:568}]){
   const phone=await open({viewport,hasTouch:true,userAgent:iphone})
   await phone.page.goto(root)
   await phone.page.locator('#installHint').waitFor({state:'visible',timeout:10000})
   assert.match(await phone.page.textContent('#installHint'),/Share, then “Add to Home Screen”/)
   assert.equal(await phone.page.locator('#install').isHidden(),true)
   await phone.page.evaluate(()=>{const e=new Event('beforeinstallprompt',{cancelable:true});e.prompt=()=>{};dispatchEvent(e)})
   assert.equal(await phone.page.locator('#install').isVisible(),true)
   assert.equal(await phone.page.evaluate(()=>document.documentElement.scrollWidth),viewport.width)
   const box=await phone.page.locator('#install').boundingBox()
   assert.ok(box.height>=44&&box.x>=0&&box.x+box.width<=viewport.width)
   await phone.context.close()
 }
 // Already on the home screen: no hint.
 const added=await open({viewport:{width:390,height:844},hasTouch:true,userAgent:iphone},()=>Object.defineProperty(Navigator.prototype,'standalone',{get:()=>true}))
 await added.page.goto(root)
 await until(added.page,()=>navigator.serviceWorker.getRegistration().then(r=>!!r),null,'installer on the home screen')
 assert.equal(await added.page.locator('#installHint').isHidden(),true)
 await added.context.close()

 // Opened from disk: no installer, no worker, no button, no requests beside the page.
 const disk=await open(),asked=[]
 disk.page.on('request',r=>asked.push(r.url()))
 await disk.page.goto(pathToFileURL('dist/index.html').href)
 await disk.page.waitForTimeout(1000)
 assert.ok(asked.every(u=>!/install\.js|sw\.js/.test(u)),asked.join(' '))
 assert.equal(await disk.page.evaluate(()=>navigator.serviceWorker.getRegistrations().then(r=>r.length,()=>0)),0)
 assert.equal(await disk.page.locator('#install').isHidden(),true);assert.equal(await disk.page.locator('#installHint').isHidden(),true)
 assert.equal(await disk.page.locator('#offline').isVisible(),true)
 await disk.context.close()
 assert.deepEqual(errors,[])
 console.log('Installable app: manifest and',images.length,'icons parsed; worker',build,'controlled the first visit; menu and game page reopened with the host gone;',
   'an abandoned stalled download was released after',released,'ms; build',next,'replaced the cache; install button, iPhone hint and file: page verified. Headless install blockers reported by the browser:',blockers.join(', ')||'none')
}finally{await browser.close();server.closeAllConnections();server.close();other.closeAllConnections();other.close()}
