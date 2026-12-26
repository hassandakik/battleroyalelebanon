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
const base='http://127.0.0.1:'+server.address().port+'/'
const errors=[]
async function open(url){
 const page=await browser.newPage({viewport:gpu?{width:800,height:480}:{width:390,height:740},hasTouch:!gpu})
 page.on('pageerror',e=>{console.error(e.message);errors.push(e.message)})
 page.on('console',m=>{if(m.type()==='error'||/validation error/i.test(m.text())){console.error(m.text());errors.push(m.text())}})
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
 if(!process.argv.includes('--rooms')){
   const page=await open(pathToFileURL('dist/Lebanon-Training.html').href)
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
   await page.screenshot({path:'/tmp/drop'+gpu+'.jpg'})
   await page.click('#roundPause')
   const frozen=await page.innerText('#roundStatus')
   await page.waitForTimeout(400);assert.equal(await page.innerText('#roundStatus'),frozen)
   await page.click('#resumeSolo')
   await page.waitForFunction(()=>document.querySelector('#roundStatus').textContent.match(/Closing|Ring/),null,{timeout:90000})
   await page.keyboard.down('j')
   await page.waitForFunction(()=>!document.querySelector('#ammo').textContent.includes('24 rounds'))
   await page.screenshot({path:'/tmp/round'+gpu+'.jpg'})
   await page.keyboard.up('j')
   await page.waitForSelector('#lobby',{timeout:180000})
   console.log('Offline result',await page.innerText('#headline'))
   assert.match(await page.innerText('#headline'),/Victory|Defeat/)
   await page.click('#solo')
   await page.waitForFunction(()=>/10 alive · 0 kills/.test(document.querySelector('#roundStatus').textContent))
   await page.click('#roundPause');await page.click('#backBattle')
   await page.click('#start');await page.waitForSelector('#hud')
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
   await b.uncheck('#voiceOpt')
   await b.evaluate(()=>{navigator.mediaDevices.getUserMedia=()=>Promise.reject(Error('denied'))})
   await b.click('#voiceOpt')
   await b.waitForFunction(()=>document.querySelector('#voiceState').textContent.includes('declined'))
   assert.ok(!await b.isChecked('#voiceOpt'))
   console.log('Two-way synthetic RTP, opt-out, remote close and denial passed')
   await b.getByText('Report',{exact:true}).click()
   await a.waitForFunction(()=>document.querySelector('#reports').textContent.includes('reported'))
   await a.click('#launch')
   for(const page of [a,b])await page.waitForSelector('#combatHUD')
   await a.click('#signal');await a.waitForFunction(()=>document.querySelector('#feed').textContent.includes('pinged'))
   await a.click('#roundPause')
   await a.getByText('Remove',{exact:true}).click()
   await b.waitForSelector('#createOptions')
   await a.click('#leaveRoom')
   await a.waitForSelector('#createOptions')
   console.log('Two browsers joined, accepted friendship, opted into chat, reported, played, pinged, removed and left')
 }
 assert.deepEqual(errors,[])
}finally{server.close();await browser.close()}
