import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {local} from '../server/local.js'
import {once} from 'node:events'
const gpu=process.env.GPU==='1'
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:[
 '--no-sandbox','--enable-unsafe-swiftshader','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream',...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])
]})
const server=local()
await once(server,'listening')
const base='http://127.0.0.1:'+server.address().port+'/Lebanon-Training.html'
const errors=[],outages=new Set()
async function open(url){
 const page=await browser.newPage({viewport:gpu?{width:800,height:480}:{width:390,height:740},hasTouch:!gpu})
 page.on('pageerror',e=>{console.error(e.message);errors.push(e.message)})
 page.on('console',m=>{
   if(outages.has(page)&&m.location().url===new URL('/match',base).href&&m.text()==='Failed to load resource: net::ERR_INTERNET_DISCONNECTED')return
   if(m.type()==='error'||/validation error/i.test(m.text())){console.error(m.text());errors.push(m.text())}})
 await page.addInitScript(()=>localStorage.setItem('brl.preferences.1',JSON.stringify({period:'Noon',quality:'Low'})))
 await page.addInitScript(()=>{
   window.links=[];window.tracks=[]
   const Peer=window.RTCPeerConnection
   window.RTCPeerConnection=class extends Peer{constructor(o){super(o);window.links.push(this)}}
   if(navigator.mediaDevices){
     const media=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
     navigator.mediaDevices.getUserMedia=async o=>{
       const stream=await media(o);window.tracks.push(...stream.getTracks());return stream
     }
   }
 })
 await page.goto(url)
 await page.click('#battle')
 assert.match(await page.innerText('#info'),gpu?/WebGPU/:/WebGL 2/)
 return page
}
try{
 if(process.argv.includes('--focus')){
   const page=await open(pathToFileURL(process.env.TRAINING_PAGE||'dist/Lebanon-Training.html').href)
   const focused=async id=>assert.equal(await page.locator('#'+id+':focus').count(),1,'expected focus on '+id)
   await focused('headline')
   await page.keyboard.press('Tab')
   await focused('battleVolume')
   await page.locator('#solo').press('Enter')
   await focused('roundStatus')
   await page.keyboard.press('Tab')
   await focused('roundPause')
   await page.keyboard.press('Escape')
   await focused('resumeSolo')
   await page.keyboard.press('Enter')
   await focused('roundStatus')
   // Run the real bot match at the existing catch-up limit. Replay
   // remains on the browser clock so both its exits can be exercised.
   await page.evaluate(()=>{
     const request=requestAnimationFrame.bind(window)
     let time=performance.now()
     window.requestAnimationFrame=callback=>request(now=>{
       if(document.getElementById('panel').hidden&&!document.getElementById('zoneMap').hidden){
         time=Math.max(time+250,now)
         callback(time)
       }else callback(now)
     })
   })
   await page.waitForSelector('#watchReplay:visible',{timeout:180000})
   await focused('headline')
   await page.screenshot({path:(process.env.OUT||'/tmp')+'/rooftops-result-'+gpu+'.jpg'})
   await page.locator('#watchReplay').press('Enter')
   await focused('roundStatus')
   await page.keyboard.press('Tab')
   await focused('roundPause')
   await page.keyboard.press('Escape')
   await focused('watchReplay')
   await page.keyboard.press('Enter')
   await focused('roundStatus')
   await page.waitForSelector('#watchReplay:visible',{timeout:20000})
   await focused('watchReplay')
   await page.locator('#backBattle').press('Enter')
   await focused('battle')
   assert.deepEqual(errors,[])
   console.log('Rooftops keyboard focus passed for lobby, play, pause, result, interrupted and completed replay, and Back',browser.version(),{gpu})
   await page.close()
 }else if(!process.argv.includes('--rooms')){
   const page=await open(pathToFileURL('dist/Lebanon-Training.html').href)
   assert.equal(await page.inputValue('#battleVolume'),'0')
   await page.evaluate(()=>{
     window.fired=[];window.loops=0
     const source=AudioBufferSourceNode.prototype,start=source.start,stop=source.stop
     source.start=function(...args){
       window.fired.push(this.buffer.duration)
       if(this.loop)window.loops++
       return start.apply(this,args)
     }
     source.stop=function(...args){
       if(this.loop)window.loops--
       return stop.apply(this,args)
     }
   })
   assert.equal(await page.inputValue('#coach'),'off')
   await page.selectOption('#coach','text')
   await page.evaluate(()=>{
     const label=document.querySelector('#caption')
     new MutationObserver(()=>{if(label.textContent.includes('المظلّة'))window.sawCue=true}).observe(label,{childList:true})
   })
   await page.press('#battleVolume','ArrowRight')
   assert.equal(await page.innerText('#volumeReadout'),'5%')
   await page.selectOption('#squad','2');await page.selectOption('#skill',{index:2})
   // Observe the transient chute phase even if software rendering takes
   // longer than the input acknowledgement.
   await page.evaluate(()=>{
     const status=document.querySelector('#roundStatus')
     new MutationObserver(()=>{if(status.textContent.includes('Gliding'))window.glided=true}).observe(status,{childList:true})
   })
   await page.click('#solo')
   await page.waitForSelector('#combatHUD')
   if(gpu)await page.keyboard.press('Space')
   else await page.tap('#shoot')
   await page.waitForFunction(()=>window.glided===true)
   assert.ok(await page.evaluate(()=>window.sawCue))
   await page.screenshot({path:(process.env.OUT||'/tmp')+'/drop'+gpu+'.jpg'})
   await page.click('#roundPause')
   assert.equal(await page.evaluate(()=>window.loops),0)
   const frozen=await page.innerText('#roundStatus')
   await page.waitForTimeout(400);assert.equal(await page.innerText('#roundStatus'),frozen)
   await page.click('#resumeSolo')
   await page.waitForFunction(()=>document.querySelector('#roundStatus').textContent.match(/Closing|Ring/),null,{timeout:90000})
   await page.keyboard.down('j')
   await page.waitForFunction(()=>!document.querySelector('#ammo').textContent.includes('24 rounds'))
   await page.screenshot({path:(process.env.OUT||'/tmp')+'/round'+gpu+'.jpg'})
   await page.keyboard.up('j')
   assert.equal(await page.evaluate(()=>window.loops),1)
   await page.waitForSelector('#lobby',{timeout:180000})
   console.log('Offline result',await page.innerText('#headline'))
   assert.match(await page.innerText('#headline'),/Victory|Defeat/)
   await page.waitForFunction(()=>document.querySelector('#practiceStats').textContent.includes('1 played'))
   const stats=await page.innerText('#practiceStats'),xp=await page.innerText('#experience')
   assert.match(xp,/^[1-9][0-9]+ \/ 200 XP$/)
   assert.equal(await page.evaluate(()=>window.loops),0)
   assert.equal(await page.evaluate(()=>window.tracks.length),0)
   assert.ok(await page.evaluate(()=>window.fired.some(d=>Math.abs(d-.29)<.001)))
   await page.click('#practiceDetails summary')
   assert.match(await page.innerText('#storageNotice'),/this browser only/)
   await page.locator('#practiceCard').screenshot({path:(process.env.OUT||'/tmp')+'/record'+gpu+'.jpg'})
   await page.press('#battleVolume','Home')
   assert.equal(await page.inputValue('#battleVolume'),'0')
   await page.click('#solo')
   await page.waitForFunction(()=>/10 alive · 0 kills/.test(document.querySelector('#roundStatus').textContent))
   await page.click('#roundPause');await page.click('#backBattle')
   await page.click('#start');await page.waitForSelector('#hud')
   assert.equal(await page.evaluate(()=>window.loops),0)
   await page.reload()
   await page.click('#battle')
   await page.waitForFunction(()=>document.querySelector('#practiceStats').textContent.includes('1 played'))
   assert.equal(await page.innerText('#practiceStats'),stats)
   assert.equal(await page.innerText('#experience'),xp)
   await page.click('#practiceDetails summary')
   await page.click('#erasePractice')
   assert.equal(await page.innerText('#practiceStats'),stats)
   await page.click('#erasePractice')
   await page.waitForFunction(()=>document.querySelector('#experience').textContent==='0 / 200 XP')
   assert.match(await page.innerText('#practiceStats'),/0 played/)
   console.log('Audio start, pause, mute and practice reload, abandon, reset passed',xp)
   await page.close()
 }else{
   const a=await open(base),b=await open(base)
   await a.click('#private')
   await a.waitForSelector('#roomCode')
   const code=(await a.innerText('#roomCode')).split(' ').at(-1)
   await b.fill('#invite',code);await b.click('#join')
   await a.getByText('Add friend',{exact:true}).click()
   await b.getByText('Accept friend',{exact:true}).click()
   await a.waitForFunction(()=>document.querySelector('#roster').textContent.includes('· friend'))
   for(const page of [a,b]){
     for(const selector of ['#chatOpt','#voiceOpt','#pingOpt'])assert.ok(!await page.isChecked(selector))
     await page.check('#chatOpt');await page.check('#pingOpt')
   }
   await a.fill('#words','Rooftop ready');await a.press('#words','Enter')
   await b.waitForFunction(()=>document.querySelector('#log').textContent.includes('Rooftop ready'))
   for(const page of [a,b]){
     assert.equal(await page.evaluate(()=>window.tracks.length),0)
     await page.check('#voiceOpt')
     await page.waitForFunction(()=>window.tracks.length===1)
   }
   for(const page of [a,b])await page.waitForFunction(async()=>{
     for(const peer of window.links)for(const report of (await peer.getStats()).values()){
       if(report.type==='inbound-rtp'&&report.kind==='audio'&&report.packetsReceived>0)return true
     }
     return false
   })
   await a.uncheck('#voiceOpt')
   await a.waitForFunction(()=>window.tracks.every(track=>track.readyState==='ended'))
   await b.waitForFunction(()=>window.links.every(peer=>peer.connectionState==='closed'))
   outages.add(b)
   await b.context().setOffline(true)
   await b.waitForFunction(()=>document.querySelector('#roomError').dataset.offline==='yes'&&
     window.tracks.every(track=>track.readyState==='ended'))
   assert.equal(await b.isChecked('#voiceOpt'),false)
   await b.evaluate(()=>dispatchEvent(new Event('online')))
   assert.equal(await b.getAttribute('#roomError','data-offline'),'yes')
   await b.context().setOffline(false)
   await b.waitForFunction(()=>document.querySelector('#roomError').textContent==='Reconnected')
   assert.equal(await b.isChecked('#voiceOpt'),false)
   outages.delete(b)
   assert.equal(await b.evaluate(()=>window.tracks.length),1)
   console.log('Offline mic shutdown, false online hint and explicit re-consent passed')
   await b.evaluate(()=>{navigator.mediaDevices.getUserMedia=()=>Promise.reject(Error('denied'))})
   await b.click('#voiceOpt')
   await b.waitForFunction(()=>document.querySelector('#voiceState').textContent.includes('declined'))
   assert.ok(!await b.isChecked('#voiceOpt'))
   console.log('Two-way synthetic RTP, opt-out, remote close and denial passed')
   await b.selectOption('#reportReason','Harassment')
   await b.getByText('Report',{exact:true}).click()
   await a.waitForFunction(()=>document.querySelector('#reports').textContent.includes('reported'))
   assert.match(await a.innerText('#reports'),/Harassment/)
   await a.click('#launch')
   await Promise.all([a,b].map(page=>page.waitForSelector('#combatHUD')))
   // The feed clears after four seconds. Capture the visible update even
   // when the browser is still waiting for the tap to finish.
   await a.evaluate(()=>{
     const feed=document.querySelector('#feed')
     const observer=new MutationObserver(()=>{
       if(feed.textContent.includes('pinged')){
         window.pingSeen=feed.textContent
         observer.disconnect()
       }
     })
     observer.observe(feed,{childList:true,subtree:true,characterData:true})
   })
   await a.click('#signal')
   try{
     await a.waitForFunction(()=>!!window.pingSeen)
     console.log('Room feed',await a.evaluate(()=>window.pingSeen))
   }catch(error){
     console.log(await a.evaluate(()=>['roomError','roundStatus','feed','headline'].map(id=>document.getElementById(id).textContent)))
     throw error
   }
   await a.click('#roundPause')
   await a.getByText('Remove',{exact:true}).click()
   await b.waitForSelector('#createOptions')
   await a.click('#leaveRoom')
   await a.waitForSelector('#createOptions')
   console.log('Two browsers joined, accepted friendship, opted into chat, reported, played, pinged, removed and left')
 }
 assert.deepEqual(errors,[])
}finally{server.close();await browser.close()}
