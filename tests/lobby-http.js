import assert from 'node:assert/strict'
import {once} from 'node:events'
import {gzipSync} from 'node:zlib'
import {local} from '../server/local.js'
import {lobbyStatus} from '../src/lobby-routes.js'
const host=local()
await once(host,'listening')
const base='http://127.0.0.1:'+host.address().port
const read=async path=>fetch(base+path)
async function status(){
 const r=await read('/lobby-status')
 assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store')
 return lobbyStatus(await r.json())
}
async function post(data){
 const r=await fetch(base+'/match',{method:'POST',headers:{'Content-Type':'application/json',Origin:base},body:JSON.stringify(data)})
 assert.equal(r.status,200)
 return r.json()
}
try{
 const home=await read('/'),html=await home.text(),game=await read('/Lebanon-Training.html'),gameHtml=await game.text()
 assert.ok(html.includes('id="offline"')&&html.includes('name="rooms" content="on"'))
 assert.ok(!html.includes('WebGPURenderer')&&!html.includes('WebAssembly'))
 assert.ok(gameHtml.includes('id="combatHUD"')&&gameHtml.includes('name="rooms" content="on"'))
 assert.ok(gzipSync(html).length<12*1024)
 assert.match(gameHtml,/src="\.\/drop-planner\.js"/)
 const southHtml=await (await read('/Lebanon-South.html')).text()
 assert.match(southHtml,/src="\.\/drop-planner\.js"/)
 assert.ok(gzipSync(southHtml).length<2.75*1024**2,'Hosted South HTML budget')
 const planner=await read('/drop-planner.js')
 assert.equal(planner.status,200);assert.match(planner.headers.get('content-type'),/javascript/)
 assert.match(await planner.text(),/installPlanner/)
 assert.equal((await fetch(base+'/drop-planner.js',{headers:{Origin:'https://not-this-server.test'}})).status,403)
 // The server list and ranked standing arrive after the first screen.
 const extras=await read('/lobby-online.js'),extrasText=await extras.text()
 assert.equal(extras.status,200);assert.match(extras.headers.get('content-type'),/javascript/)
 assert.match(extrasText,/serverList/)
 assert.ok(gzipSync(extrasText).length<10*1024,'Lobby extras budget')
 assert.equal((await fetch(base+'/lobby-online.js',{headers:{Origin:'https://not-this-server.test'}})).status,403)
 assert.ok(!/<script[^>]*src=/.test(html),'The lobby page itself names no script file')
 const redirect=await fetch(base+'/?area=212',{redirect:'manual'})
 assert.equal(redirect.status,302);assert.equal(redirect.headers.get('location'),'/Lebanon-Training.html?area=212')
 assert.equal((await fetch(base+'/lobby-status',{headers:{Origin:'https://not-this-server.test'}})).status,403)
 assert.deepEqual(await status(),{version:1,players:0,waiting:0,active:0})
 const a=await post({op:'hello'}),b=await post({op:'hello'})
 assert.equal((await status()).players,0)
 const cfg={mode:'Circuit',cap:10,size:2},r=await post({key:a.key,op:'queue',...cfg})
 assert.equal(r.code,(await post({key:b.key,op:'queue',...cfg})).code)
 assert.deepEqual(await status(),{version:1,players:2,waiting:2,active:0})
 await post({key:a.key,op:'start'})
 assert.deepEqual(await status(),{version:1,players:2,waiting:0,active:1})
 await post({key:b.key,op:'leave'});await post({key:a.key,op:'leave'})
 assert.deepEqual(await status(),{version:1,players:0,waiting:0,active:0})
 console.log('Independent lobby',Buffer.byteLength(html),'raw,',gzipSync(html).length,'gzip; game',Buffer.byteLength(gameHtml),'raw,',gzipSync(gameHtml).length,'gzip; actual room status verified')
}finally{host.close();host.closeAllConnections()}
