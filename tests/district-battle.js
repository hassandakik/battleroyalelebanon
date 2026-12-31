// Plays the packaged district match in a browser: drop, landing, loot, combat,
// pause and restart. FULL=1 waits for the result screen and a rematch.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {tmpdir} from 'node:os'
const gpu=process.env.GPU==='1',areas=(process.env.AREA||'0').split(',')
const browser=await chromium.launch({...(process.env.CHROME?{executablePath:process.env.CHROME}:{}),args:[
  '--no-sandbox','--enable-unsafe-swiftshader',...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])
]})
try{
 for(const area of areas){
   const south=+area>=100,total=south?100:20,crowd=total+' alive[^]*Free fall'
   const phone=process.env.PHONE==='1'
   const page=await browser.newPage(phone?{viewport:{width:390,height:760},hasTouch:true}:{viewport:{width:900,height:540}})
   const errors=[]
   page.on('pageerror',e=>errors.push(e.stack))
   page.on('console',m=>{if(m.type()==='error'||/validation error/i.test(m.text()))errors.push(m.text())})
   await page.addInitScript(()=>localStorage.setItem('brl.preferences.1',JSON.stringify({period:'Noon',quality:'Low',fieldVolume:'5'})))
   await page.goto(pathToFileURL(south?'dist/Lebanon-South.html':'dist/Lebanon-Training.html').href+'?area='+area)
   await page.waitForSelector('#royale:enabled',{timeout:90000})
   const shot=name=>page.screenshot({path:(process.env.OUT||tmpdir())+'/district-'+area+(gpu?'-gpu-':'-')+(phone?'phone-':'')+name+'.jpg'})
   const status=()=>page.textContent('#matchStatus')
   await shot('menu')
   if(process.env.SQUAD)await page.selectOption('#royaleSquad',process.env.SQUAD)
   await page.click('#royale')
   await page.waitForSelector('#bail:visible')
   await shot('transport')
   if(phone)await page.tap('#bail');else await page.keyboard.press('Space')
   await page.waitForFunction(s=>new RegExp(s).test(document.querySelector('#matchStatus').textContent),crowd)
   if(process.env.SQUAD==='4'){
     const counts=await page.locator('#matchStatus b').evaluateAll(badges=>badges.map(b=>({
       hp:b.style.getPropertyValue('--hp'),text:b.textContent,lines:b.getClientRects().length
     })))
     assert.equal(counts.length,3)
     for(const b of counts){
       assert.equal(b.hp,'100%')
       assert.match(b.text,/ 100$/)
       assert.equal(b.lines,1)
     }
   }
   await shot('fall')
   await page.waitForFunction(()=>/Parachute/.test(document.querySelector('#matchStatus').textContent),null,{timeout:120000})
   await shot('chute')
   await page.waitForFunction(()=>/Ring clos/.test(document.querySelector('#matchStatus').textContent),null,{timeout:240000})
   await page.waitForTimeout(1500)
   await shot('landed')
   assert.match(await page.textContent('#rounds'),/24 \/ 48/)
   if(phone)await page.tap('#trigger');else await page.keyboard.press('j')
   await page.waitForFunction(()=>/^(2[0-3]) \//.test(document.querySelector('#rounds').textContent),null,{timeout:30000})
   await page.keyboard.press('Escape')
   await page.waitForSelector('#reset:visible')
   assert.equal(await page.textContent('#reset'),'Restart battle')
   await page.click('#reset')
   await page.waitForSelector('#bail:visible')
   // On the rematch verify the deadline forces a safe departure without input.
   await page.waitForFunction(s=>new RegExp(s).test(document.querySelector('#matchStatus').textContent),crowd)
   if(process.env.FULL==='1'){
     await page.waitForSelector('#summary:visible',{timeout:1500000})
     console.log(await page.textContent('#summary'))
     assert.match(await page.textContent('#summary'),/Victory|#\d+ of \d+/)
     await shot('result')
     assert.match(await page.textContent('#districtRecord'),/1 played/)
     await page.click('#royale')
     await page.waitForFunction(s=>new RegExp(s).test(document.querySelector('#matchStatus').textContent),total+' alive')
   }
   await page.keyboard.press('Escape');await page.click('#exit')
   assert.ok(await page.isVisible('#royale'))
   assert.ok(!await page.isVisible('#matchStatus'))
   assert.deepEqual(errors,[])
   console.log('District '+area+' passed',(await status()).replace('\n',' / '))
   await page.close()
 }
}finally{await browser.close()}
