// Play both packaged clients against the loopback room server.
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {chromium} from 'playwright'
import {local} from '../server/local.js'

const host=local(0)
await once(host,'listening')
const browser=await chromium.launch({executablePath:process.env.CHROME,args:[
 '--no-sandbox','--enable-unsafe-swiftshader','--disable-webgpu'
]})
try {
 for(const field of [false,true]){
   const page=await browser.newPage({viewport:{width:620,height:380},hasTouch:true})
   const errors=[],sent=[]
   page.on('pageerror',error=>errors.push(error.message))
   page.on('request',request=>{
     if(!request.url().endsWith('/match')||request.method()!=='POST')return
     const {op,input,duty}=request.postDataJSON()
     if(op!=='poll')return
     sent.push(field?duty?.commands?.map(c=>({move:!!(c.a||c.b),fire:!!(c.f&4)}))??[]:
       input?[{move:!!(input.dx||input.dz),fire:!!input.fire}]:[])
   })
   await page.addInitScript(()=>localStorage.setItem('brl.preferences.1',JSON.stringify({quality:'Low',mode:'Touch'})))
   await page.goto('http://127.0.0.1:'+host.address().port+'/Lebanon-Training.html'+(field?'?area=0':''))
   await page.click(field?'#online':'#battle')
   if(!field)await page.selectOption('#format','TDM')
   await page.click('#private')
   await page.waitForSelector('#launch:visible')
   const room=await page.textContent('#roomCode')
   await page.click('#launch')
   if(field){await page.waitForSelector('#bail:visible');await page.keyboard.press('Space')}
   const pad=field?'#stick':'#movePad',trigger=field?'#trigger':'#shoot'
   await page.waitForSelector(trigger+':visible',{timeout:90000})
   const cdp=await page.context().newCDPSession(page)
   const touch=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
   const point=async(selector,id)=>{
     const {x,y,width,height}=await page.locator(selector).boundingBox()
     return {x:x+width/2,y:y+height/2,id}
   }
   const left=await point(pad,1),right=await point(trigger,2)
   const knob=()=>page.locator(pad+' > :first-child').evaluate(el=>el.style.transform)
   async function carryMovementAndFire(from){
     for(let retry=0;retry<50;retry++){
       if(sent.slice(from).flat().some(c=>c.move&&c.fire))return
       await page.waitForTimeout(100)
     }
     assert.fail('the room client did not send movement and fire')
   }
   const start=sent.length
   await touch('touchStart',left,right)
   left.y-=27
   await touch('touchMove',left,right)
   await page.keyboard.down('j')
   await carryMovementAndFire(start)
   assert.notEqual(await knob(),'')
   await page.context().setOffline(true)
   await page.waitForSelector('#roomError[data-offline]',{state:'attached'})
   assert.equal(await knob(),'','the interruption retained the movement stick')
   left.y+=15
   await touch('touchMove',left,right)
   await page.evaluate(()=>dispatchEvent(new KeyboardEvent('keydown',{code:'KeyJ',repeat:true})))
   await page.waitForTimeout(900)
   const before=sent.length
   await page.context().setOffline(false)
   await page.waitForFunction(()=>document.querySelector('#roomError').textContent==='Reconnected')
   assert.equal(await page.textContent('#roomCode'),room)
   await touch('touchMove',left,right)
   await page.waitForTimeout(600)
   assert.ok(sent.length>before)
   assert.equal(sent.slice(before).flat().some(c=>c.move||c.fire),false,'old commands crossed the reconnect')
   assert.equal(await knob(),'')
   if(process.env.OUT)await page.screenshot({path:process.env.OUT+'/reconnected-'+(field?'field':'roof')+'.jpg'})
   await touch('touchEnd')
   await page.keyboard.up('j')
   const fresh=sent.length
   await touch('touchStart',left,right)
   left.y-=18
   await touch('touchMove',left,right)
   await carryMovementAndFire(fresh)
   await touch('touchEnd')
   if(!field){
     await page.context().setOffline(true)
     await page.waitForSelector('#roomError[data-offline]',{state:'attached'})
     await page.keyboard.press('Escape')
     await page.waitForSelector('#continue:visible')
     await page.context().setOffline(false)
   }
   assert.deepEqual(errors,[])
   console.log(field?'District reconnect passed':'Rooftop reconnect passed')
   await page.close()
 }
}finally{
 await browser.close()
 host.close();host.closeAllConnections()
}
