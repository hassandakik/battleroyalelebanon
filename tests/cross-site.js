// The published arrangement on this machine: the site on one https address,
// the room server on another, two browsers in one room. Needs CHROME and
// openssl. Builds dist with a room server address, then restores it.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {once} from 'node:events'
import {createServer} from 'node:https'
import {request} from 'node:http'
import {cpSync,existsSync,mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {extname,join} from 'node:path'
import {chromium} from 'playwright'
import {local} from '../server/local.js'
const dir=mkdtempSync(join(tmpdir(),'brl-site-'))
execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','2','-subj','/CN=rooms.test','-keyout',join(dir,'key'),'-out',join(dir,'cert')],{stdio:'ignore'})
const tls={key:readFileSync(join(dir,'key')),cert:readFileSync(join(dir,'cert'))}
const listen=async handler=>{const s=createServer(tls,handler).listen(0,'127.0.0.1');await once(s,'listening');return s}
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css'}
let room
const site=await listen((req,res)=>{
 const name=new URL(req.url,'https://x').pathname.slice(1)||'index.html',file=join(dir,'dist',name)
 if(!existsSync(file))return res.writeHead(404).end()
 res.writeHead(200,{'Content-Type':types[extname(name)]||'application/octet-stream'}).end(readFileSync(file))
})
const proxy=await listen((req,res)=>{
 const up=request({port:room.address().port,path:req.url,method:req.method,headers:{...req.headers,'x-last961-client':req.socket.remoteAddress}},r=>{res.writeHead(r.statusCode,r.headers);r.pipe(res)})
 up.on('error',()=>res.destroy());req.pipe(up)
})
const at=s=>'https://127.0.0.1:'+s.address().port,home=at(site),rooms=at(proxy)
const build=env=>{for(const c of [['node_modules/vite/bin/vite.js','build'],['preview.js']]){
 execFileSync(process.execPath,c,{env:{...process.env,...env},stdio:'ignore'})
 if(env.BRL_ROOM_SERVER&&c[1])cpSync('dist',join(dir,'dist'),{recursive:true})
}}
let browser
try{
 build({BRL_ROOM_SERVER:rooms})
 for(const f of ['Lebanon-Training.html','Lebanon-South.html','index.html'])assert.ok(!readFileSync('dist/'+f,'utf8').includes(rooms),f+' must not call the public server')
 room=local(0,undefined,undefined,{origin:rooms,sites:[home],clientHeader:'x-last961-client'});await once(room,'listening')
 const direct='http://127.0.0.1:'+room.address().port,ask=(path,origin,method='GET')=>new Promise(done=>request(direct+path,{method,headers:{host:new URL(rooms).host,...(origin?{origin}:{})}},r=>{r.resume();done(r)}).end())
 assert.equal((await ask('/lobby-status','https://elsewhere.test')).statusCode,403)
 assert.equal((await ask('/match','https://elsewhere.test','OPTIONS')).statusCode,403)
 assert.equal((await ask('/lebanon.bin',home)).statusCode,403,'the site may use the rooms only')
 const pre=await ask('/match',home,'OPTIONS')
 assert.equal(pre.statusCode,204);assert.equal(pre.headers['access-control-allow-origin'],home);assert.equal(pre.headers['access-control-allow-credentials'],undefined)
 browser=await chromium.launch({executablePath:process.env.CHROME})
 const visit=async()=>{
   const page=await (await browser.newContext({ignoreHTTPSErrors:true,viewport:{width:1000,height:700}})).newPage()
   page.errors=[];page.on('pageerror',e=>page.errors.push(e.message));page.on('console',m=>m.type()==='error'&&page.errors.push(m.text()))
   await page.goto(home);await page.waitForSelector('#presence[data-live=yes]')
   assert.equal(await page.locator('#inviteRow').isVisible(),true)
   return page
 }
 const a=await visit(),b=await visit()
 console.log('Lobby reached the separate room server')
 await a.click('#matchmaking')
 await a.waitForSelector('#private:visible',{timeout:60000});await a.click('#private')
 await a.waitForFunction(()=>/Invite [a-f0-9]{10}$/.test(document.querySelector('#roomCode').textContent),null,{timeout:20000})
 const code=(await a.textContent('#roomCode')).slice(-10)
 await b.fill('#inviteCode',code);await b.click('#enterCode')
 await b.waitForSelector('#join:visible',{timeout:60000});await b.click('#join')
 await a.waitForFunction(()=>/2 connected/.test(document.querySelector('#who').textContent),null,{timeout:60000})
 await a.click('#launch')
 for(const p of [a,b])await p.waitForFunction(()=>document.querySelector('#panel').hidden,null,{timeout:30000})
 await a.waitForTimeout(3000)
 for(const p of [a,b])assert.deepEqual(p.errors,[])
 const c=await (await browser.newContext({ignoreHTTPSErrors:true})).newPage()
 await c.goto(home+'/game.html?area=0');await c.waitForSelector('#online:visible',{timeout:60000});await c.click('#online')
 await c.waitForFunction(()=>/Next:/.test(document.querySelector('#featuredStatus').textContent),null,{timeout:20000})
 console.log('Two browsers created, joined and started a room across addresses; district page reads the schedule')
}finally{
 await Promise.race([browser?.close(),new Promise(r=>setTimeout(r,3000))])
 for(const s of [site,proxy,room])if(s){s.close();s.closeAllConnections()}
 rmSync(dir,{recursive:true,force:true});build({BRL_ROOM_SERVER:''})
}
process.exit()
