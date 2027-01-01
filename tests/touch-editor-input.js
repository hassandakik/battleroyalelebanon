// Mixed input through the packaged Sidon touch editor.
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright'

const gpu=process.env.GPU==='1'
const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--enable-unsafe-swiftshader',
 ...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])]})
try{
 const page=await browser.newPage({viewport:{width:680,height:430},hasTouch:true,offline:true,reducedMotion:'reduce'})
 const errors=[]
 page.on('pageerror',error=>errors.push(error.message))
 await page.addInitScript(()=>{
   localStorage.setItem('brl.preferences.1',JSON.stringify({quality:'Low',mode:'Touch',shadows:'Off'}))
   const pad={index:0,id:'Editor controller fixture',connected:true,mapping:'standard',axes:[0,0,0,0],buttons:[]}
   window.setEditorPad=(axes,buttons=[])=>{
     pad.axes=axes
     pad.buttons=Array.from({length:17},(_,i)=>({pressed:buttons.includes(i)}))
   }
   window.setEditorPad(pad.axes)
   window.editorPadReads=0
   Navigator.prototype.getGamepads=()=>{window.editorPadReads++;return [pad]}
   // Sidon's radar translates the background by half the player's exact position.
   const drawImage=CanvasRenderingContext2D.prototype.drawImage
   CanvasRenderingContext2D.prototype.drawImage=function(...args){
     if(this.canvas.id==='radar'&&args.length===3)window.editorMapOffset=args.slice(1)
     return drawImage.apply(this,args)
   }
   window.editorFrames=0
   requestAnimationFrame(function count(){window.editorFrames++;requestAnimationFrame(count)})
 })
 await page.goto(pathToFileURL('dist/Lebanon-Training.html').href+'?area=9')
 await page.waitForSelector('#start:enabled',{timeout:90000})
 await page.tap('#start')
 await page.locator('#rounds').waitFor()
 assert.match(await page.innerText('#info'),gpu?/WebGPU/:/WebGL 2/)
 const bag=page.locator('#footActions [data-do="pack"]')
 const editor=page.locator('#arrange')
 const open=async()=>{
   await bag.tap()
   await page.tap('#bagLayout')
   await editor.waitFor()
 }
 const settle=async()=>{
   const before=await page.evaluate(()=>window.editorFrames)
   await page.waitForFunction(before=>window.editorFrames>=before+12,before)
 }
 const sample=()=>page.evaluate(()=>({
   position:window.editorMapOffset,reads:window.editorPadReads,rounds:document.querySelector('#rounds').textContent,
 }))
 const focused=()=>page.evaluate(()=>document.activeElement.dataset.a||document.activeElement.textContent)
 const setPad=(axes,buttons=[])=>page.evaluate(([axes,buttons])=>window.setEditorPad(axes,buttons),[axes,buttons])
 const still=async(before,when)=>{
   const after=await sample()
   assert.deepEqual(after.position,before.position,'movement must stay isolated '+when)
   assert.equal(after.rounds,before.rounds,'firing and reloading must stay isolated '+when)
 }
 await settle()
 const beforePack=await sample()
 await page.evaluate(()=>{
   window.setEditorPad([1,0,0,0],[7,8])
   window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyD'}))
 })
 await page.locator('#pack').waitFor()
 await settle()
 await still(beforePack,'when opening the pack')
 await setPad([0,0,0,0])
 await page.tap('#packDone')
 await open()
 const idle=await sample()
 assert.ok(idle.position?.every(Number.isFinite))
 await page.keyboard.down('KeyD')
 await page.keyboard.press('j')
 await setPad([1,0,1,0],[0,7,8])
 await settle()
 await still(idle,'while editing')
 assert.equal((await sample()).reads,idle.reads,'the controller is suspended during editing')
 assert.equal(await editor.evaluate(el=>el.matches(':modal')),true)
 assert.equal(await editor.getAttribute('aria-label'),'Touch layout editor')
 assert.equal(await focused(),'done')
 await page.keyboard.press('Tab')
 assert.equal(await focused(),'smaller')
 await page.keyboard.press('Shift+Tab')
 assert.equal(await focused(),'done')
 if(process.env.REVIEW_DIR)await page.screenshot({path:process.env.REVIEW_DIR+'/'+(gpu?'gpu':'gl')+'-editor-focus.png'})

 // A held key and a held controller must remain quiet when the editor closes.
 await page.keyboard.press('Space')
 await editor.waitFor({state:'detached'})
 assert.equal(await bag.evaluate(button=>document.activeElement===button),true)
 await page.keyboard.down('KeyD')
 await settle()
 await still(idle,'after Done with controls held')
 await page.keyboard.up('KeyD')
 await setPad([0,0,0,0])
 await settle()
 await setPad([1,0,0,0],[7])
 await page.waitForFunction(before=>document.querySelector('#rounds').textContent!==before.rounds&&
   window.editorMapOffset.some((value,i)=>value!==before.position[i]),idle)
 await setPad([0,0,0,0])
 const moved=await sample()
 await page.keyboard.down('KeyA')
 await page.waitForFunction(position=>window.editorMapOffset[0]>position[0]+.02,moved.position)
 await page.keyboard.up('KeyA')
 await open()
 await page.keyboard.press('Escape')
 await editor.waitFor({state:'detached'})
 await page.getByRole('button',{name:'Resume',exact:true}).waitFor()
 assert.deepEqual(errors,[])
 console.log(gpu?'WebGPU':'WebGL 2','editor focus, keyboard and simulated controller isolation passed',browser.version())
}finally{await browser.close()}
