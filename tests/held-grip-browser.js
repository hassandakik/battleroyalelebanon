// Real Training route with the actual local avatar and weapon. Read the
// renderer's object transforms via a test-only Vite transform.
import {createServer} from 'vite'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {tmpdir} from 'node:os'
const gpu=process.env.GPU==='1',out=process.env.OUT||tmpdir()+'/held-grip'
mkdirSync(out,{recursive:true})
const marker='  game?.cars?.view(camera.position,camera)'
const server=await createServer({server:{host:'127.0.0.1',port:0},plugins:[{
 name:'held-grip-fixture',transform(code,id){
   if(!id.endsWith('/src/main.js'))return
   assert.ok(code.includes(marker))
   return "import {Vector3 as FixtureVector} from 'three/webgpu'\n"+code.replace(marker,`
   if(game&&playing){
     const state=game.combat.state,id=state.held(),weapon=scene.getObjectByName('Held weapon '+id)
     if(avatar.rig.visible&&weapon?.visible){
       const s=avatar.model.skeleton,gun=state.gun()
       const targets=gun.side?[[.03,-.067,-.06],[-.047,-.067,-.112]]:[[.052,-.104,.085],state.bag.grip?[-.04,-.1,-.29]:[-.064,-.06,-.235]]
       const gap=[1,-1].map((side,i)=>{
         const bone=s.getBoneByName(avatar.figure?(side>0?'handR':'handL'):'glove'+side)
         const palm=bone.localToWorld(avatar.figure?new FixtureVector(-side*.028,-.08,0):new FixtureVector(0,-.045,0))
         return palm.distanceTo(weapon.localToWorld(new FixtureVector(...targets[i])))
       })
       // The actual draw's child at the foregrip mounting point.
       const fitting=weapon.children.find(o=>o.isMesh&&o.position.z===-.29)
       window.gripReport={id,bag:!!state.bag.grip,drawn:!!fitting?.visible,gap,figure:!!avatar.figure}
     }else window.gripReport=null
   }
   `+marker)
 }
}]})
await server.listen()
let browser
try{
 browser=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox','--enable-unsafe-swiftshader',
   ...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])]})
 const page=await browser.newPage({viewport:{width:900,height:540},reducedMotion:'reduce'})
 page.setDefaultTimeout(90000)
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(m.type()==='error'&&!/Failed to load resource/.test(m.text())||/validation error|invalid renderpipeline/i.test(m.text()))errors.push(m.text())})
 await page.addInitScript(()=>localStorage.setItem('brl.preferences.1',JSON.stringify({quality:'Low',mode:'Keyboard',period:'Noon',viewMode:'Third person'})))
 await page.goto(server.resolvedUrls.local[0]+'index.html')
 await page.waitForSelector('#start:enabled')
 assert.match(await page.innerText('#info'),gpu?/WebGPU/:/WebGL 2/)
 await page.click('#start')
 const check=async(id,bag,drawn,name)=>{
   try{
     await page.waitForFunction(([id,bag,drawn])=>{const r=window.gripReport;return r?.id===id&&r.bag===bag&&r.drawn===drawn&&r.gap[0]<1e-6&&r.gap[1]<.045},[id,bag,drawn])
   }catch(e){
     console.log(name,await page.evaluate(()=>({report:window.gripReport,hud:document.querySelector('#rounds')?.textContent,pack:!document.querySelector('#pack')?.hidden})));throw e
   }
   const r=await page.evaluate(()=>window.gripReport)
   console.log(name,r)
   await page.screenshot({path:out+'/'+name+'.png'})
 }
 await check('carbine',false,false,'before-collect')
 await page.waitForFunction(()=>document.querySelector('#message').textContent==='F · Collect supplies')
 await page.keyboard.press('f')
 await page.waitForFunction(()=>document.querySelector('#rounds').textContent.includes('GRIP'))
 await check('carbine',true,true,'grip-collected')
 await page.keyboard.press('4')
 await check('pistol',true,false,'sidearm')
 await page.keyboard.press('1')
 await check('carbine',true,true,'carbine-return')
 await page.keyboard.press('v')
 await page.waitForFunction(()=>document.querySelector('#viewMode').value==='First person'&&!window.gripReport)
 await page.keyboard.press('v')
 await check('carbine',true,true,'camera-return')
 await page.keyboard.press('Escape')
 await page.waitForSelector('#reset:visible')
 await page.click('#reset')
 await check('carbine',false,false,'reset')
 assert.deepEqual(errors,[])
 console.log(browser.version(),'real Training foregrip acquisition, swap, view and reset passed')
}finally{await browser?.close();await server.close()}
