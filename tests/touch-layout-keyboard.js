// Keyboard-only placement inside the packaged touch layout editor.
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright'

const gpu=process.env.GPU==='1'
const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--enable-unsafe-swiftshader',
 ...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])]})
try{
 const page=await browser.newPage({viewport:{width:844,height:390},hasTouch:true,offline:true,reducedMotion:'reduce'})
 const errors=[]
 page.on('pageerror',error=>errors.push(error.message))
 await page.addInitScript(()=>localStorage.setItem('brl.preferences.1',JSON.stringify({quality:'Low',mode:'Touch',shadows:'Off'})))
 const editor=page.getByRole('dialog',{name:'Touch layout editor'})
 const position=editor.getByRole('button',{name:'Position',exact:true})
 const control=editor.getByRole('combobox',{name:'Touch control'})
 const output=editor.getByRole('status')
 const key=name=>page.keyboard.press(name)
 const focus=target=>target.evaluate(el=>el===document.activeElement)
 async function tabTo(target){
   for(let i=0;i<28;i++){
     if(await focus(target))return
     await key('Tab')
   }
   assert.fail('Could not reach '+target)
 }
 const box=id=>page.locator('#'+id).boundingBox()
 const saved=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('brl.touch-layout.1')))
 const near=(a,b)=>Math.abs(a-b)<.03
 async function start(){
   await page.goto(pathToFileURL('dist/Lebanon-Training.html').href+'?area=9')
   await page.waitForSelector('#start:enabled',{timeout:90000})
   await page.tap('#start')
   await page.locator('#rounds').waitFor()
   assert.match(await page.innerText('#info'),gpu?/WebGPU/:/WebGL 2/)
 }
 async function open(){
   await key('b')
   await page.locator('#pack').waitFor()
   await tabTo(page.locator('#bagLayout'))
   await key('Enter')
   await editor.waitFor()
 }
 async function openPosition(){
   assert.equal(await position.count(),1,'keyboard placement needs a Position button')
   await tabTo(position)
   await key('Space')
   assert.equal(await position.getAttribute('aria-expanded'),'true')
   assert.ok(await focus(control))
 }
 async function activate(name,buttonKey='Space'){
   await tabTo(editor.getByRole('button',{name,exact:true}))
   await key(buttonKey)
 }
 async function fit(width,height){
   const {targets,status}=await editor.evaluate(dialog=>{
     const targets=[...dialog.querySelectorAll('button, select')].map(el=>el.getBoundingClientRect().toJSON())
     const status=dialog.querySelector('[role="status"]').getBoundingClientRect().toJSON()
     return {targets,status}
   })
   assert.ok(targets.every(({top,left,right,bottom,width:w,height:h})=>top>=8&&left>=8&&right<=width-8&&bottom<=height-8&&w>=44&&h>=44),JSON.stringify(targets))
   assert.ok(status.width>0&&status.bottom<=height-8&&targets.every(({bottom})=>bottom<=status.top),JSON.stringify({status,targets}))
   return {targets:targets.length,width:Math.round(status.width),offsetTop:Math.round(status.top)}
 }
 await start()
 const fire=await box('trigger'),jump=await box('jump'),rounds=await page.innerText('#rounds')
 await open()
 await openPosition()
 assert.equal(await control.inputValue(),'stick')
 assert.equal(await control.locator('option').count(),6)
 await key('ArrowDown')
 await key('ArrowDown')
 assert.equal(await control.inputValue(),'trigger')
 assert.ok(await page.locator('#trigger.picked').count())
 assert.equal((await output.innerText()).trim(),'Default position')

 // The optic sits directly above Fire in this viewport. Stop at its edge
 // on the way up, then check a full eight-pixel step back into open space.
 await activate('Move left')
 const optic=await box('zoom')
 await activate('Move up','Enter')
 const stopped=await box('trigger')
 assert.ok(near(stopped.x,fire.x-8)&&near(stopped.y,optic.y+optic.height+1),JSON.stringify({stopped,optic}))
 await activate('Move down')
 const moved=await box('trigger')
 assert.ok(near(moved.x,stopped.x)&&near(moved.y,stopped.y+8))
 assert.deepEqual(await box('jump'),jump)
 assert.equal((await output.innerText()).trim(),`Left 8 pixels · Down ${Math.round(moved.y-fire.y)} pixels`)
 await activate('Larger')
 const larger=await box('trigger')
 assert.ok(near(larger.width,fire.width*1.1))
 assert.equal(await page.innerText('#rounds'),rounds)
 const record=await saved()
 assert.equal(record.trigger[2],1.1)
 assert.deepEqual(Object.keys(record),['trigger'])
 const landscape=await fit(844,390)
 if(process.env.REVIEW_DIR)await page.screenshot({path:process.env.REVIEW_DIR+'/'+(gpu?'gpu':'gl')+'-landscape.png'})

 // Rotate while editing and drive the stick into the left edge from the keyboard.
 await page.setViewportSize({width:320,height:568})
 await tabTo(control)
 await key('Home')
 assert.equal(await control.inputValue(),'stick')
 const stick=await box('stick')
 assert.ok(stick.x>0&&stick.x<=64,JSON.stringify(stick))
 const left=editor.getByRole('button',{name:'Move left',exact:true})
 await tabTo(left)
 for(let i=0;i<Math.ceil(stick.x/8)+1;i++)await key('Space')
 assert.ok(near((await box('stick')).x,0))
 assert.equal((await output.innerText()).trim(),`Left ${Math.round(stick.x)} pixels`)
 const portrait=await fit(320,568)
 if(process.env.REVIEW_DIR)await page.screenshot({path:process.env.REVIEW_DIR+'/'+(gpu?'gpu':'gl')+'-portrait.png'})
 await activate('Position')
 assert.equal(await position.getAttribute('aria-expanded'),'false')
 assert.ok(await focus(position))
 await activate('Done')
 await editor.waitFor({state:'detached'})
 assert.equal(await page.innerText('#rounds'),rounds)

 // Verify the committed layout applies at startup, including the previous Fire resize.
 const rotated=await saved(),visible=await box('trigger')
 await page.addInitScript(value=>localStorage.setItem('brl.touch-layout.1',JSON.stringify(value)),rotated)
 await start()
 const reloaded=await box('trigger')
 assert.ok(near(reloaded.x,visible.x)&&near(reloaded.y,visible.y)&&near(reloaded.width,visible.width))
 assert.ok(near((await box('stick')).x,0))
 await open()
 await openPosition()
 await activate('Reset')
 assert.equal(await saved(),null)
 assert.ok(near((await box('stick')).x,stick.x))
 await activate('Done')
 await editor.waitFor({state:'detached'})
 assert.deepEqual(errors,[])
 console.log(gpu?'WebGPU':'WebGL 2','keyboard placement, resize, rotation, clamp, startup and reset passed',browser.version(),{landscape,portrait})
}finally{await browser.close()}
