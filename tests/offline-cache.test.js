import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
import {prefix,cacheName,strategy,key,keep,fallbacks} from '../src/offline-cache.js'
import {secure,ios} from '../src/install.js'
import {workerScript,installScript,lobbyPage} from '../tools/lobby-build.js'
import {icons,render} from '../tools/icons.js'

const scope='https://play.test/',get=(path,mode='cors',more={})=>strategy({method:'GET',url:new URL(path,scope).href,mode,...more},scope)
test('pages and unfingerprinted files use the network first; only fingerprinted assets use the cache first',()=>{
 for(const path of ['','index.html','game.html','Lebanon-Training.html','game','?area=212&menu=bots','game.html?area=3'])assert.equal(get(path,'navigate'),'network',path)
 for(const path of ['index.html','game.html','south.bin','lebanon.bin','drop-planner.js','install.js','manifest.webmanifest','icon-192.png','sw.js'])assert.equal(get(path),'network',path)
 for(const path of ['assets/index-DjK6kf8S.js','assets/index-DWDLVO23.css','assets/index-a_b-C1d2.js'])assert.equal(get(path),'cache',path)
 // Anything under assets/ without a fingerprint is not trusted to be immutable.
 for(const path of ['assets/index.js','assets/logo.png','assets/deep/index-DjK6kf8S.js'])assert.equal(get(path),'pass',path)
})
test('other origins, other methods, ranges and room server calls pass straight through',()=>{
 for(const url of ['https://rooms.example.test/match','https://play.test.evil.example/index.html','wss://play.test/socket','http://play.test/index.html','https://tile.openstreetmap.org/1/1/1.png','not a url'])
   assert.equal(strategy({method:'GET',url,mode:'cors'},scope),'pass',url)
 for(const method of ['POST','HEAD','PUT','DELETE'])assert.equal(strategy({method,url:scope+'index.html',mode:'cors'},scope),'pass')
 assert.equal(get('south.bin','cors',{range:true}),'pass')
 for(const path of ['lobby-status','featured','match','api/rooms.html','evidence/report.html','notes.txt','data.json'])assert.equal(get(path),'pass',path)
 assert.equal(get('evidence/report.html','navigate'),'pass')
 // A site installed under a folder never handles its siblings.
 const nested='https://host.test/play/'
 assert.equal(strategy({method:'GET',url:'https://host.test/play/game.html',mode:'navigate'},nested),'network')
 assert.equal(strategy({method:'GET',url:'https://host.test/other/game.html',mode:'navigate'},nested),'pass')
 assert.equal(strategy({method:'GET',url:'https://host.test/play/assets/index-DjK6kf8S.js',mode:'cors'},nested),'cache')
})
test('only complete same-origin answers of the expected kind are stored',()=>{
 const ok={status:200,type:'basic',redirected:false},html={...ok,contentType:'text/html; charset=utf-8'},js={...ok,contentType:'text/javascript'}
 assert.ok(keep(html,scope,scope)&&keep(html,scope+'game.html?area=1',scope)&&keep(html,scope+'game',scope))
 assert.ok(keep(js,scope+'assets/index-DjK6kf8S.js',scope)&&keep({...ok,contentType:'application/octet-stream'},scope+'south.bin',scope))
 // A static host that answers a missing file with its home page.
 assert.ok(!keep(html,scope+'assets/index-DjK6kf8S.js',scope)&&!keep(html,scope+'south.bin',scope))
 assert.ok(!keep(js,scope,scope)&&!keep({...ok,contentType:null},scope+'game.html',scope))
 for(const bad of [{status:404},{status:206},{status:304},{status:0,type:'opaqueredirect'},{type:'opaque'},{type:'cors'},{redirected:true}])
   assert.ok(!keep({...html,...bad},scope+'game.html',scope),JSON.stringify(bad))
 assert.ok(!keep(html,'https://elsewhere.test/index.html',scope))
})
test('launch parameters share one entry and offline pages fall back to their other static names',()=>{
 assert.equal(key(scope+'game.html?area=212&menu=bots#x'),scope+'game.html')
 assert.deepEqual(fallbacks(scope+'?area=1',scope),[scope])
 assert.deepEqual(fallbacks(scope+'index.html',scope),[scope+'index.html',scope])
 assert.deepEqual(fallbacks(scope+'game.html?area=2',scope),[scope+'game.html',scope+'game'])
 assert.deepEqual(fallbacks(scope+'game?area=2',scope),[scope+'game',scope+'game.html'])
 assert.deepEqual(fallbacks(scope+'south.bin',scope),[scope+'south.bin'])
 assert.equal(cacheName('abc'),prefix+'abc')
})

// The real built worker in a small stand-in for the browser's worker scope.
function world(build,network,stores=new Map()){
 const handlers={},state={}
 const caches={
   open:async name=>{
     if(!stores.has(name))stores.set(name,new Map())
     const entries=stores.get(name)
     return {put:async(k,r)=>{entries.set(k,r)},match:async k=>entries.get(k)?.clone()}
   },
   keys:async()=>[...stores.keys()],delete:async name=>stores.delete(name)
 }
 const self={registration:{scope},addEventListener:(type,f)=>handlers[type]=f,skipWaiting(){state.skipped=true},clients:{claim:async()=>{state.claimed=true}}}
 const calls=[]
 new Function('self','caches','fetch',workerScript(build))(self,caches,async(request,options)=>{
   const url=typeof request==='string'?request:request.url
   calls.push(url)
   return network(url,options)
 })
 async function fire(type,more={}){
   const waits=[]
   let reply
   handlers[type]({...more,waitUntil:p=>waits.push(p),respondWith:p=>{reply=p}})
   const result=reply&&await reply.then(r=>r,e=>e)
   await Promise.all(waits)
   return reply?result:undefined
 }
 const ask=(path,mode='cors',method='GET',signal=new AbortController().signal)=>fire('fetch',{request:{method,url:new URL(path,scope).href,mode,signal,headers:{has:()=>false}}})
 // What the page reads, then a moment for the copy that is stored afterwards.
 const text=async(...a)=>{const r=await ask(...a),body=await r.text();await new Promise(done=>setTimeout(done,5));return body}
 return {fire,ask,text,stores,state,calls}
}
// A same-origin network answer, as the worker's own fetch would see it.
const reply=(body,contentType='text/html',{headers={'content-type':contentType},...more}={})=>Object.defineProperties(new Response(body,{headers}),
 Object.fromEntries(Object.entries({type:'basic',...more}).map(([k,value])=>[k,{value}])))
const offline=()=>{throw new TypeError('Failed to fetch')}
test('the built worker never answers a page from the cache while the network answers',async()=>{
 const build='1111111111111111',script=workerScript(build)
 assert.ok(script.includes('"'+build+'"')&&script.includes(prefix)&&!script.includes('__BUILD__')&&script.length<4096)
 assert.notEqual(script,workerScript('2222222222222222'))
 let version=1,down=false
 const site=url=>{
   if(down)offline()
   if(url.includes('assets/'))return reply('engine '+version,'text/javascript')
   if(url.endsWith('.bin'))return reply('map '+version,'application/octet-stream')
   return reply('page '+version)
 }
 const w=world(build,site)
 await w.fire('install');await w.fire('activate')
 assert.ok(w.state.skipped&&w.state.claimed)
 assert.deepEqual([...w.stores.keys()],[cacheName(build)])
 assert.equal(await w.text('','navigate'),'page 1')
 assert.equal(await w.text('game.html?area=2','navigate'),'page 1')
 assert.equal(await w.text('south.bin'),'map 1')
 assert.equal(await w.text('assets/index-DjK6kf8S.js'),'engine 1')
 version=2
 // Online: the new deployment shows at once. Only the fingerprinted file is reused.
 assert.equal(await w.text('','navigate'),'page 2')
 assert.equal(await w.text('index.html','navigate'),'page 2')
 assert.equal(await w.text('game.html','navigate'),'page 2')
 assert.equal(await w.text('south.bin'),'map 2')
 const before=w.calls.length
 assert.equal(await w.text('assets/index-DjK6kf8S.js'),'engine 1')
 assert.equal(w.calls.length,before,'a cached fingerprinted file needs no request')
 // Offline: the latest stored copies answer, whatever the launch parameters.
 down=true
 assert.equal(await w.text('?menu=bots','navigate'),'page 2')
 assert.equal(await w.text('index.html','navigate'),'page 2')
 assert.equal(await w.text('game.html?area=9','navigate'),'page 2')
 assert.equal(await w.text('game','navigate'),'page 2')
 assert.equal(await w.text('south.bin'),'map 2')
 assert.ok(await w.ask('lebanon.bin') instanceof TypeError,'nothing stored, so the failure is reported')
 assert.ok(await w.ask('assets/index-AAAAAAAA.js') instanceof TypeError)
 // Unhandled requests get no answer from the worker at all.
 assert.equal(await w.ask('lobby-status'),undefined)
 assert.equal(await w.ask('match','cors','POST'),undefined)
 assert.equal(await w.fire('fetch',{request:{method:'GET',url:'https://rooms.example.test/lobby-status',mode:'cors',headers:{has:()=>false}}}),undefined)
})
test('a new build replaces the previous cache and leaves unrelated storage alone',async()=>{
 const stores=new Map([['someone-else',new Map()]])
 const first=world('1111111111111111',()=>reply('old menu'),stores)
 await first.fire('install');await first.fire('activate')
 const second=world('2222222222222222',()=>reply('new menu'),stores)
 await second.fire('install')
 assert.deepEqual([...stores.keys()].sort(),[cacheName('1111111111111111'),cacheName('2222222222222222'),'someone-else'].sort())
 await second.fire('activate')
 assert.deepEqual([...stores.keys()].sort(),[cacheName('2222222222222222'),'someone-else'].sort())
 assert.equal(await stores.get(cacheName('2222222222222222')).get(scope).text(),'new menu')
 // Installing without a connection still completes, and bad answers are not stored.
 const dark=world('3333333333333333',offline,new Map())
 await dark.fire('install');await dark.fire('activate')
 assert.ok(dark.state.claimed)
 const wrong=world('4444444444444444',()=>reply('<html>missing</html>','text/html'),new Map())
 assert.equal(await wrong.text('assets/index-DjK6kf8S.js'),'<html>missing</html>')
 assert.equal(wrong.stores.get(cacheName('4444444444444444'))?.size||0,0)
 const moved=world('5555555555555555',()=>reply(null,'text/html',{status:0,type:'opaqueredirect'}),new Map())
 assert.equal((await moved.ask('game.html','navigate')).type,'opaqueredirect')
 assert.equal(moved.stores.get(cacheName('5555555555555555'))?.size||0,0)
})
test('a finished download is stored; one the page abandons or the host stalls is let go',async t=>{
 const feeds=[],events=[]
 const slow=()=>{
   let feed
   const body=new ReadableStream({start(c){feed=c},cancel(){events.push('closed '+feeds.indexOf(feed))}})
   feeds.push(feed)
   return reply(body,'application/octet-stream',{headers:new Headers({'content-type':'application/octet-stream','content-encoding':'gzip','content-length':'7'})})
 }
 const w=world('6666666666666666',slow),name=cacheName('6666666666666666'),bytes=text=>new TextEncoder().encode(text)
 const kept=()=>w.stores.get(name)?.get(scope+'lebanon.bin')
 const tick=()=>new Promise(done=>setImmediate(done))
 t.mock.timers.enable({apis:['setTimeout']})
 // The page reads the real answer as it arrives; nothing unfinished is stored.
 const stop=new AbortController(),answer=await w.ask('lebanon.bin','cors','GET',stop.signal),first=answer.body.getReader()
 assert.equal(answer.type,'basic','the page gets the network answer itself, not a copy')
 feeds[0].enqueue(bytes('half '))
 assert.equal(new TextDecoder().decode((await first.read()).value),'half ')
 await tick();assert.equal(kept(),undefined)
 // The page gives up: the worker lets go at once, so the request really ends.
 stop.abort();await first.cancel();await tick()
 assert.deepEqual(events,['closed 0']);assert.equal(kept(),undefined)
 // The page leaves without a word and the host has stalled: let go after four silent seconds.
 const second=(await w.ask('lebanon.bin')).body.getReader()
 feeds[1].enqueue(bytes('half '));await second.read();second.cancel();await tick()
 t.mock.timers.tick(3900);await tick();assert.deepEqual(events,['closed 0'])
 t.mock.timers.tick(200);await tick();assert.deepEqual(events,['closed 0','closed 1']);assert.equal(kept(),undefined)
 // A stalled copy never disturbs a page that is still reading.
 const patient=(await w.ask('lebanon.bin')).body.getReader()
 feeds[2].enqueue(bytes('slow '));await patient.read()
 t.mock.timers.tick(5000);await tick()
 feeds[2].enqueue(bytes('but whole'));feeds[2].close()
 assert.equal(new TextDecoder().decode((await patient.read()).value),'but whole');assert.equal((await patient.read()).done,true)
 await tick();assert.equal(kept(),undefined);assert.deepEqual(events,['closed 0','closed 1'])
 // A download the network breaks off is not stored either.
 const broken=(await w.ask('lebanon.bin')).body.getReader()
 feeds[3].enqueue(bytes('half '));await broken.read()
 feeds[3].error(new TypeError('network error'))
 await assert.rejects(broken.read());await tick();assert.equal(kept(),undefined)
 // Steady progress, however slow, is stored once complete.
 const whole=w.ask('lebanon.bin').then(r=>r.text())
 await tick();feeds[4].enqueue(bytes('whole '));t.mock.timers.tick(3000);await tick()
 feeds[4].enqueue(bytes('map'));t.mock.timers.tick(3000);await tick();feeds[4].close()
 assert.equal(await whole,'whole map');await tick();await tick()
 assert.equal(await kept().text(),'whole map')
 assert.deepEqual([...kept().headers],[['content-type','application/octet-stream']],'the stored copy is already unpacked')
 // The worker never holds an event open for the length of a download.
 assert.ok(!/waitUntil/.test(workerScript('6666666666666666').split('"fetch"')[1]))
})
test('the worker is registered only on https or localhost, never from a saved file',()=>{
 const at=href=>secure(new URL(href))
 assert.ok(at('https://battleroyalelebanon.pages.dev/')&&at('http://localhost:5173/')&&at('http://127.0.0.1:8080/')&&at('http://[::1]:8080/'))
 assert.ok(!at('file:///C:/Users/me/Downloads/Lebanon-Training.html')&&!at('http://192.168.1.20:8080/')&&!at('http://localhost.example.test/')&&!at('ftp://localhost/'))
 assert.ok(ios({userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X)'})&&ios({userAgent:'Macintosh',platform:'MacIntel',maxTouchPoints:5}))
 assert.ok(!ios({userAgent:'Mozilla/5.0 (Linux; Android 14)',platform:'Linux armv8l',maxTouchPoints:5})&&!ios({userAgent:'Macintosh',platform:'MacIntel',maxTouchPoints:0}))
 // The lobby leaves file: pages alone; the standalone game pages carry none of this.
 assert.match(readFileSync('src/lobby.js','utf8'),/if\(engine&&location\.protocol!=='file:'\)import\(new URL\('install\.js',location\.href\)\.href\)/)
 // The game page, which becomes the saved offline pages, names none of it.
 assert.ok(!/serviceWorker|manifest|install|sw\.js/.test(readFileSync('index.html','utf8')))
 assert.ok(installScript().length<2048)
})
test('the manifest, its icons and the lobby tags describe an installable app',()=>{
 const manifest=JSON.parse(readFileSync('public/manifest.webmanifest','utf8')),page=lobbyPage('1234567890abcdef')
 assert.equal(manifest.name,'LAST 961');assert.ok(manifest.short_name.length<=12)
 assert.equal(manifest.display,'standalone');assert.equal(manifest.start_url,'./');assert.equal(manifest.scope,'./')
 assert.equal(manifest.orientation,undefined,'the game also plays in portrait')
 for(const colour of [manifest.theme_color,manifest.background_color])assert.ok(readFileSync('lobby.html','utf8').includes(colour))
 assert.ok(page.includes('<link rel="manifest" href="manifest.webmanifest">')&&page.includes('<meta name="theme-color" content="'+manifest.theme_color+'">'))
 assert.ok(page.includes('<link rel="apple-touch-icon" href="apple-touch-icon.png">')&&/<button id="install" hidden>/.test(page)&&/<p id="installHint" class="hint" hidden>/.test(page))
 const listed=Object.fromEntries(manifest.icons.map(i=>[i.src,i]))
 assert.deepEqual(Object.keys(listed).sort(),['icon-192.png','icon-512.png','icon-maskable-512.png'])
 assert.equal(listed['icon-maskable-512.png'].purpose,'maskable')
 for(const [name,[size,shape]] of Object.entries(icons)){
   const file=readFileSync('public/'+name)
   assert.ok(file.length<8192,name+' size')
   assert.deepEqual([...file.subarray(0,8)],[137,80,78,71,13,10,26,10])
   assert.equal(file.readUInt32BE(16),size);assert.equal(file.readUInt32BE(20),size)
   if(listed[name])assert.equal(listed[name].sizes,size+'x'+size)
   // Same pixels as the generator draws today, whatever zlib wrote them.
   const length=file.readUInt32BE(33),rows=inflateSync(file.subarray(41,41+length)),pixels=render(size,shape)
   assert.equal(file.subarray(37,41).toString(),'IDAT');assert.equal(rows.length,size*(size*4+1))
   for(let y=0;y<size;y++){
     const at=y*(size*4+1)
     assert.equal(rows[at],0)
     assert.ok(rows.subarray(at+1,at+1+size*4).equals(pixels.subarray(y*size*4,(y+1)*size*4)),name+' row '+y)
   }
   // Maskable and Apple icons have no clear corners; the ordinary ones are rounded.
   assert.equal(pixels[3],shape.radius?0:255)
   assert.equal(pixels[(size*size/2+size/2)*4+3],255)
 }
})
