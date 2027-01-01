// A browser Gamepad API fixture exercises the packaged game's real input paths.
import assert from 'node:assert/strict'
import {tmpdir} from 'node:os'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright'

const gpu=process.env.GPU==='1'
const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--enable-unsafe-swiftshader',
 ...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])]})
try{
 const page=await browser.newPage({viewport:{width:680,height:430},reducedMotion:'reduce',hasTouch:true,offline:true})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(()=>{
   localStorage.setItem('brl.preferences.1',JSON.stringify({quality:'Low',mode:'Touch',shadows:'Off'}))
   let pad
   window.reads=0
   window.setTestPad=(buttons,index=0)=>{pad={index,id:'Test controller '+index,connected:true,mapping:'standard',axes:[0,0,0,0],
     buttons:Array.from({length:17},(_,i)=>({pressed:buttons.includes(i)}))}}
   window.setTestPad([])
   Navigator.prototype.getGamepads=()=>{window.reads++;return [pad]}
 })
 const open=async suffix=>{
   await page.goto(pathToFileURL(process.env.TRAINING_PAGE||'dist/Lebanon-Training.html').href+suffix)
   await page.waitForSelector('#start:enabled',{timeout:120000})
   assert.match(await page.innerText('#info'),gpu?/WebGPU/:/WebGL 2/)
 }
 async function exercise({ammo,pause,resume,name}){
   const rounds=page.locator(ammo)
   const pattern=(ammo==='#ammo'?/(\d+) rounds/:/^(\d+)\s*\//).source
   const read=text=>Number(text.match(new RegExp(pattern))?.[1])
   const count=async()=>{
     const n=read(await rounds.textContent())
     assert.ok(Number.isFinite(n),name+' must show the loaded magazine')
     return n
   }
   const poll=async()=>{
     const before=await page.evaluate(()=>window.reads)
     await page.waitForFunction(before=>window.reads>=before+12,before)
   }
   const set=async(buttons,index=0)=>page.evaluate(([buttons,index])=>window.setTestPad(buttons,index),[buttons,index])
   const spent=before=>page.waitForFunction(({ammo,pattern,before})=>
     Number(document.querySelector(ammo).textContent.match(new RegExp(pattern))?.[1])<before,{ammo,pattern,before})
   const shoot=async(index=0)=>{
     const before=await count()
     await set([7],index)
     await spent(before)
   }
   await poll()
   await shoot()
   await page.locator(pause).click()
   const paused=await count()
   await page.locator(resume).click()
   await poll()
   assert.equal(await count(),paused,name+' must ignore the trigger held across pause')
   await set([]);await poll()
   await shoot()
   await set([7],1)
   const swapped=await count()
   await poll()
   assert.equal(await count(),swapped,name+' must ignore the replacement trigger until it is released')
   await page.keyboard.press('j')
   await spent(swapped)
   await set([],1);await poll()
   await shoot(1)
   await set([],1)
   if(process.env.OUT)await page.screenshot({path:process.env.OUT+'/controller-'+name.toLowerCase()+'-'+Number(gpu)+'.jpg'})
   console.log(name+' pause, replacement controller and keyboard recovery passed',browser.version(),{gpu})
 }
 await open('?area=9')
 await page.click('#start')
 await exercise({ammo:'#rounds',pause:'#pause',resume:'#start',name:'Sidon'})
 await open('')
 await page.click('#battle')
 await page.selectOption('#format','FFA')
 await page.selectOption('#skill','Easy')
 await page.click('#solo')
 await page.waitForFunction(()=>document.querySelector('#ammo').textContent.includes('24 rounds'))
 await exercise({ammo:'#ammo',pause:'#roundPause',resume:'#resumeSolo',name:'Rooftops'})
 assert.deepEqual(errors,[])
}finally{await browser.close()}
