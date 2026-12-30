// Check the packaged roster and touch controls on short simulated viewports.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright'
import {squadStatus} from '../src/squad-status.js'

const offline=process.env.OFFLINE_PAGE||'dist/Lebanon-Training.html'
const gpu=process.env.GPU==='1'
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--enable-unsafe-swiftshader',
 ...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])]})
const overlap=(a,b)=>a.left<b.right-.25&&b.left<a.right-.25&&a.top<b.bottom-.25&&b.top<a.bottom-.25
const viewport={width:360,height:250}
const options={viewport,hasTouch:true,offline:true,reducedMotion:'reduce'}
try{
 const page=await browser.newPage(options)
 const html=readFileSync(offline,'utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'')
 await page.setContent(html.replace(/env\(safe-area-inset-(\w+)\)/g,'var(--test-$1)'))
 await page.evaluate('window.paintRoster='+squadStatus.toString())
 let count=0
 for(const [width,height] of [[360,250],[375,254],[390,256],[420,270],[461,250],[480,250],[512,250],[540,250],[568,290],[600,260],[740,250]]){
   await page.setViewportSize({width,height})
   for(const cutout of [true,false])for(const [notice,blocked] of [
     ['Face a low obstacle at arm’s length',false],
     ['Find supplies · stay inside the ring',false],
     ['Loot nearby',true],
     ['VeryLongTeammateWithAnExtendedName marked a very distant spot',true],
     ['',true]
   ]){
     const geometry=await page.evaluate(({cutout,notice,blocked})=>{
       const el=id=>document.getElementById(id),x=cutout?36:0
       for(const [edge,value] of Object.entries({left:x,right:x,top:0,bottom:cutout?21:0}))
         document.documentElement.style.setProperty('--test-'+edge,value+'px')
       el('panel').hidden=el('brandIntro').hidden=true
       for(const id of ['hud','playUI','actions','trigger','mobile','radar','credit','zoom','mark','matchStatus','use','quickRide'])el(id).hidden=false
       el('hud').classList.add('fight')
       el('metrics').hidden=false;el('metrics').textContent='144 FPS'
       const self={team:1}
       const mates=['GhassanZein','VeryLongTeammate','Marwan961','Short'].map((id,i)=>({id,team:1,hp:[100,35,70,0][i]}))
       window.paintRoster('40 alive · 12 kills\nOutside · 1625 m to the ring',[self,...mates],self)
       el('rounds').textContent='24 / 96   2×   GRIP'
       el('health').textContent='HP 100   /   ARM 100   ·   0 down · Crouched'
       el('use').textContent=blocked?'Step clear':'Open'
       el('quickRide').textContent='Ride'
       const message=el('message'), sight=el('reticle')
       message.textContent=notice
       sight.classList.toggle('blocked',blocked)
       const items=[...document.querySelectorAll('#message,#use,#quickRide,#mark,#matchStatus,#radar,#pause,#zoom,#stick,#jump,#trigger,#footActions button,#reticle,#credit,#metrics,#vitals')]
       const buttons=['use','quickRide'].map(id=>el(id))
       const labelsFit=buttons.every(b=>{
         const r=b.getBoundingClientRect()
         return b.scrollWidth<=b.clientWidth&&b.scrollHeight<=b.clientHeight&&r.left>=x-.25&&r.right<=innerWidth-x+.25
       })
       const boxes=items.filter(e=>e.offsetWidth).map(e=>[e.id||e.textContent,e.getBoundingClientRect().toJSON()])
       const touch=items.filter(e=>e.matches('button,#stick')).every(e=>{
         const r=e.getBoundingClientRect()
         return r.width>=40&&r.height>=40&&document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('button,#stick')===e
       })
       const badges=[...el('matchStatus').querySelectorAll('b')].map(b=>{
         const range=document.createRange()
         range.selectNode(b.lastChild)
         return {text:b.textContent,readable:range.getBoundingClientRect().right<=b.getBoundingClientRect().right+0.25}
       })
       return {boxes,badges,touch,labelsFit,noticeFits:message.scrollWidth<=message.clientWidth,
         inlineCover:getComputedStyle(message,'::before').content.includes('COVER'),
         sightCover:getComputedStyle(sight,'::after').display!=='none'}
     },{cutout,notice,blocked})
     const context=width+'×'+height+(cutout?' cutout ':' ') + notice
     for(const [i,[label,a]] of geometry.boxes.entries())for(const [other,b] of geometry.boxes.slice(i+1))
       assert.ok(!overlap(a,b),context+' '+label+' overlaps '+other)
     assert.ok(geometry.touch,context+' touch control')
     assert.ok(geometry.labelsFit,context+' interaction label')
     if(!notice.startsWith('VeryLong'))assert.ok(geometry.noticeFits,context+' notice clipped')
     if(notice)assert.equal(geometry.inlineCover,blocked,context+' inline cover styling')
     if(blocked)assert.equal(geometry.sightCover,!notice,context+' sight cover visibility')
     assert.deepEqual(geometry.badges.map(b=>b.text),['GhassanZein 100','VeryLongTeammate 35','Marwan961 70','Short out'])
     assert.ok(geometry.badges.every(b=>b.readable),context+' roster health')
     if(process.env.OUT&&width===360&&cutout&&notice==='Face a low obstacle at arm’s length')
       await page.screenshot({path:process.env.OUT+'/both-context-buttons.jpg'})
     count++
   }
 }
 console.log(count,'short squad layouts with rosters, notices and both interactions')
 await page.close()
 if(process.env.LIVE==='1'){
   const live=await browser.newPage(options)
   const errors=[]
   live.on('pageerror',e=>errors.push(e.message))
   await live.addInitScript(()=>{
     localStorage.setItem('brl.preferences.1',JSON.stringify({quality:'Low',mode:'Touch',reducedMotion:true}))
   })
   await live.goto(pathToFileURL(offline).href+'?area=9')
   await live.waitForSelector('#royale:enabled',{timeout:120000})
   assert.match(await live.innerText('#info'),gpu?/WebGPU/:/WebGL 2/)
   await live.selectOption('#royaleSquad','4')
   await live.tap('#royale')
   await live.tap('#bail')
   await live.waitForFunction(()=>/Free fall/.test(document.getElementById('matchStatus').textContent))
   await live.tap('#jump')
   await live.waitForFunction(()=>/Parachute/.test(document.getElementById('matchStatus').textContent))
   await live.waitForSelector('#vitals:visible',{timeout:240000})
   assert.equal(await live.locator('#matchStatus b').count(),3)
   const check=async name=>{
     const info=await live.evaluate(()=>{
       const get=id=>document.getElementById(id).getBoundingClientRect()
       return {squad:get('matchStatus').bottom,vitals:get('vitals').toJSON(),
         sight:get('reticle').toJSON(),magazine:document.getElementById('rounds').textContent,
         notice:get('message').toJSON(),actions:get('actions').top}
     })
     assert.ok(info.notice.bottom<=info.actions)
     assert.ok(info.vitals.top>=info.squad)
     assert.ok(info.sight.top-info.vitals.bottom>=2)
     assert.equal(info.sight.left+info.sight.width/2,(await live.viewportSize()).width/2)
     if(process.env.OUT)await live.screenshot({path:process.env.OUT+'/'+name+(gpu?'-gpu':'-gl')+'.jpg'})
     console.log(name,info.magazine,'roster gap',info.vitals.top-info.squad,'sight gap',info.sight.top-info.vitals.bottom)
   }
   await check('landed')
   await live.tap('#trigger')
   await live.waitForFunction(()=>/^2[0-3] \/ /.test(document.getElementById('rounds').textContent))
   await live.tap('[data-do="reload"]')
   await live.waitForSelector('#reticle[data-task=reload]')
   await check('reload')
   await live.setViewportSize({width:420,height:270})
   await live.tap('#pause')
   await live.waitForSelector('#panel:visible')
   await live.tap('#start')
   await live.waitForSelector('#vitals:visible')
   await check('resumed')
   assert.deepEqual(errors,[])
 }
}finally{await browser.close()}
