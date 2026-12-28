// The game in real Safari through safaridriver. Needs Safari Settings,
// Developer, "Allow remote automation", Safari closed, and `npm run build`
// (not preview:offline) for every part except rooms, which needs the latter.
//   PARTS=lobby,arena,district,pace,rooms,full node tests/safari.js
import {spawn} from 'node:child_process'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {existsSync,readFileSync,writeFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {tmpdir} from 'node:os'
import assert from 'node:assert/strict'
const parts=(process.env.PARTS||'lobby,arena,district').split(','),out=process.env.OUT||tmpdir(),port=+(process.env.DRIVER_PORT||4571)
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
const types={html:'text/html; charset=utf-8',js:'text/javascript',css:'text/css',bin:'application/octet-stream'}
// Collect errors from the first script onward; WebDriver has no early hook.
const watch="<script>window.problems=[];addEventListener('error',e=>problems.push(e.message));addEventListener('unhandledrejection',e=>problems.push(String(e.reason)));{const error=console.error;console.error=(...a)=>{problems.push(a.join(' '));error(...a)}}</script>"
const site=createServer((req,res)=>{
 const path=req.url.split('?')[0],name={'/':'index.html','/game':'game.html'}[path]||path.slice(1)
 if(!/^[\w./-]+$/.test(name)||name.includes('..')||!existsSync('dist/'+name))return res.writeHead(404).end()
 let body=readFileSync('dist/'+name)
 if(name.endsWith('.html'))body=Buffer.from(body.toString().replace(/<head>/i,'<head>'+watch))
 res.writeHead(200,{'Content-Type':types[name.split('.').pop()]||'text/plain','Content-Encoding':'gzip'}).end(gzipSync(body))
})
site.listen(0,'127.0.0.1');await once(site,'listening')
const root='http://127.0.0.1:'+site.address().port+'/'
const driver=spawn('safaridriver',['-p',String(port)],{stdio:'ignore'})
let id
async function wire(method,path,body){
 const r=await fetch('http://127.0.0.1:'+port+path,{method,headers:{'Content-Type':'application/json'},body:body&&JSON.stringify(body)})
 const {value}=await r.json()
 if(value?.error)throw Error(value.error+': '+value.message)
 return value
}
const call=(method,path,body)=>wire(method,'/session/'+id+path,body)
const run=(script,...args)=>call('POST','/execute/sync',{script,args})
const later=(script,...args)=>call('POST','/execute/async',{script,args})
const key='element-6066-11e4-a52e-4f735466cecf'
const find=async css=>(await call('POST','/element',{using:'css selector',value:css}))[key]
const click=async css=>call('POST','/element/'+await find(css)+'/click',{})
const text=css=>run('return document.querySelector(arguments[0]).textContent',css)
const seen="const e=document.querySelector(arguments[0]);return !!e&&!e.disabled&&e.getClientRects().length>0"
async function until(what,test,ms=30000){
 const end=Date.now()+ms
 for(;;){
   if(await test())return
   if(Date.now()>end){await shot('timeout');throw Error('Timed out: '+what+' · '+await run("return ['info','matchStatus','roundStatus','roomError'].map(i=>document.getElementById(i)?.textContent).join(' | ')"))}
   await sleep(100)
 }
}
const visible=(css,ms)=>until(css,()=>run(seen,css),ms)
const press=(value,ms=80)=>call('POST','/actions',{actions:[{type:'key',id:'keys',actions:[{type:'keyDown',value},{type:'pause',duration:ms},{type:'keyUp',value}]}]})
async function shot(name){writeFileSync(out+'/safari-'+name+'.png',Buffer.from(await call('GET','/screenshot'),'base64'))}
const go=url=>call('POST','/url',{url})
const clean=async()=>assert.deepEqual(await run("return (window.problems||[]).filter(p=>!/lobby-status/.test(p))"),[])
const pace=ms=>later(`const ms=arguments[0],done=arguments[1],gaps=[];let last=performance.now();const end=last+ms
 requestAnimationFrame(function f(now){gaps.push(now-last);last=now;if(now<end)return requestAnimationFrame(f)
 const s=gaps.slice(1).sort((a,b)=>a-b),at=p=>+s[Math.ceil(s.length*p)-1].toFixed(1)
 done({fps:+(s.length*1000/s.reduce((a,b)=>a+b,0)).toFixed(1),p50:at(.5),p95:at(.95),p99:at(.99),max:at(1)})})`,ms)
const prefs=q=>run("localStorage.setItem('brl.preferences.1',JSON.stringify({quality:arguments[0],period:'Noon'}));sessionStorage.setItem('brl.intro.1','1')",q)
async function district(area,quality='High'){
 await go(root+'game.html');await prefs(quality);await go(root+'game.html?area='+area)
 await visible('#royale',90000);await click('#royale');await visible('#bail')
}
async function land(){
 await run("document.activeElement?.blur()");await press(' ')
 await until('free fall',async()=>/Free fall|Parachute/.test(await text('#matchStatus')))
 await until('landing',async()=>/Ring clos/.test(await text('#matchStatus')),120000)
}
const steps={
 async lobby(){
   for(const [width,height] of [[1280,800],[600,800]]){
     await call('POST','/window/rect',{width,height})
     await go(root);await visible('#offline')
     assert.ok(await run('return document.documentElement.scrollWidth<=innerWidth'),'overflow at '+width)
     await sleep(500);await shot('lobby-'+width);await clean()
   }
   await call('POST','/window/rect',{width:1280,height:800})
   const began=Date.now();await click('#offline');await visible('#solo',60000)
   console.log('lobby passed, Play to arena menu',Date.now()-began,'ms')
   console.log(await run("return performance.getEntriesByType('mark').map(m=>m.name.slice(4)+' '+Math.round(m.startTime)).concat(performance.getEntriesByType('resource').map(r=>r.name.split('/').pop().slice(0,12)+' '+Math.round(r.startTime)+'-'+Math.round(r.responseEnd))).join(', ')"))
 },
 async arena(){
   await go(root+'game.html');await prefs('High');await go(root+'game.html')
   await visible('#battle',60000);console.log(await text('#info'))
   await click('#battle');await click('#solo');await visible('#combatHUD')
   const first=await pace(5000);await until('round',async()=>/alive/.test(await text('#roundStatus')))
   await run("document.activeElement?.blur()")
   await press('w',600);await press('j');await sleep(500);await shot('arena')
   await press('\uE00C');await visible('#resumeSolo');await click('#resumeSolo')
   await until('resumed',()=>run("return !document.querySelector('#combatHUD').hidden&&document.querySelector('#panel').hidden"))
   await clean();console.log('arena passed, first 5 s',JSON.stringify(first))
 },
 async district(){
   await district(0);await shot('transport');await land();await shot('ground')
   assert.match(await text('#rounds'),/24 \/ 48/);await press('j',120)
   await until('shot',async()=>/^2[0-3] \//.test(await text('#rounds')))
   // Safari grants pointer lock to automation, so check mouse fire through it.
   assert.ok(await run('return !!document.pointerLockElement'),'mouse lock')
   const rounds=await text('#rounds')
   await call('POST','/actions',{actions:[{type:'pointer',id:'mouse',parameters:{pointerType:'mouse'},actions:[{type:'pointerMove',x:640,y:400,duration:0},{type:'pointerDown',button:0},{type:'pause',duration:250},{type:'pointerUp',button:0}]}]})
   await until('mouse shot',async()=>await text('#rounds')!==rounds)
   await press('\uE00C');await visible('#reset');await clean();console.log('district passed',await text('#matchStatus'))
 },
 async pace(){
   for(const area of (process.env.AREAS||'0,100,212').split(',')){
     await district(area,process.env.QUALITY||'High');const drop=await pace(10000)
     await land();const ground=await pace(10000)
     console.log('area',area,await text('#info'),'\n  drop  ',JSON.stringify(drop),'\n  ground',JSON.stringify(ground));await clean()
   }
 },
 async full(){
   await district(+(process.env.AREA||0));await land()
   await visible('#summary',1500000);console.log(await text('#summary'))
   assert.match(await text('#summary'),/Victory|#\d+ of \d+/);await shot('result')
   await click('#royale');await until('rematch',async()=>/alive/.test(await text('#matchStatus')));await clean()
   console.log('full match and rematch passed')
 },
 // Safari and Chrome share one private room on the real room server.
 async rooms(){
   const {local}=await import('../server/local.js'),{chromium}=await import('playwright')
   const server=local();await once(server,'listening')
   const chrome=await chromium.launch({executablePath:process.env.CHROME})
   try{
     const base='http://127.0.0.1:'+server.address().port+'/Lebanon-Training.html'
     const mate=await chrome.newPage({viewport:{width:900,height:600},reducedMotion:'reduce'}),errors=[]
     mate.on('pageerror',e=>errors.push(e.message))
     await go(base);await prefs('Low');await go(base);await run(watch.slice(8,-9))
     await visible('#battle',90000);await click('#battle');await click('#private');await visible('#roomCode')
     const code=(await text('#roomCode')).split(' ').at(-1)
     await mate.goto(base);await mate.click('#battle');await mate.fill('#invite',code);await mate.click('#join')
     await until('roster',async()=>/2 connected/.test(await text('#who')))
     await click('#chatOpt');await mate.check('#chatOpt')
     await call('POST','/element/'+await find('#words')+'/value',{text:'Marhaba from Safari\uE007'})
     await mate.waitForFunction(()=>document.querySelector('#log').textContent.includes('Marhaba from Safari'))
     await mate.fill('#words','Hello from Chrome');await mate.press('#words','Enter')
     await until('chat',async()=>(await text('#log')).includes('Hello from Chrome'))
     await click('#launch');await visible('#combatHUD');await mate.waitForSelector('#combatHUD:visible')
     await until('live round',async()=>/alive/.test(await text('#roundStatus')));await sleep(5000)
     const status=[await text('#roundStatus'),await mate.textContent('#roundStatus')]
     assert.ok(status.every(s=>/alive/.test(s)));await shot('room');await clean();assert.deepEqual(errors,[])
     console.log('Safari and Chrome joined, chatted both ways and played',status.map(s=>s.split('\n')[0]))
   }finally{await Promise.race([chrome.close(),sleep(3000)]);server.closeAllConnections();server.close()}
 }
}
let failed=false
try{
 await sleep(1000)
 const caps=await wire('POST','/session',{capabilities:{alwaysMatch:{browserName:'safari'}}})
 id=caps.sessionId;console.log('Safari',caps.capabilities.browserVersion,'macOS',caps.capabilities['safari:platformVersion'])
 await call('POST','/timeouts',{script:120000,pageLoad:90000})
 await call('POST','/window/rect',{width:1280,height:800})
 for(const part of parts)await steps[part]()
}catch(error){failed=true;console.error(error)}
finally{
 if(id)await call('DELETE','').catch(()=>{})
 driver.kill();site.closeAllConnections();site.close()
}
process.exit(failed?1:0)
