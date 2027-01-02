import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright'

const gpu=process.env.GPU==='1'
const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--enable-unsafe-swiftshader',
 ...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])]})
try{
 const page=await browser.newPage({viewport:{width:844,height:390},isMobile:true,hasTouch:true,offline:true,reducedMotion:'reduce'})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 const cdp=await page.context().newCDPSession(page)
 const legacy=JSON.stringify({jump:[1,1,1.2],actions:[0,0,1.5]})
 await page.addInitScript(legacy=>{
   localStorage.setItem('brl.preferences.1',JSON.stringify({quality:'Low',mode:'Touch',shadows:'Off'}))
   localStorage.setItem('brl.touch-layout.1',legacy)
 },legacy)
 const setInsets=insets=>cdp.send('Emulation.setSafeAreaInsetsOverride',{insets})
 const saved=()=>page.evaluate(()=>localStorage.getItem('brl.touch-layout.1'))
 const geometry=()=>page.locator('#jump').evaluate(el=>el.getBoundingClientRect().toJSON())
 const actionScale=()=>page.locator('#actions').evaluate(el=>Number(el.style.scale))
 const waitAt=async(edge,inset)=>{
   await page.waitForFunction(({edge,inset})=>{
     const rect=document.querySelector('#jump').getBoundingClientRect()
     const root=document.documentElement
     const edges={left:rect.left,right:root.clientWidth-rect.right,bottom:root.clientHeight-rect.bottom}
     return Math.abs(edges[edge]-inset)<.05
   },{edge,inset})
 }
 const landscape={left:36,right:38,top:18,bottom:21}
 await setInsets(landscape)
 await page.goto(pathToFileURL('dist/Lebanon-Training.html').href+'?area=9')
 await page.waitForSelector('#start:enabled',{timeout:90000})
 await page.tap('#start')
 await page.locator('#jump').waitFor()
 assert.match(await page.innerText('#info'),gpu?/WebGPU/:/WebGL 2/)
 const detected=await page.evaluate(()=>{
   const el=document.createElement('div')
   el.style.paddingRight='env(safe-area-inset-right, 0px)'
   document.body.append(el)
   const value=getComputedStyle(el).paddingRight
   el.remove()
   return value
 })
 assert.equal(detected,'38px','Chromium must expose the emulated inset to CSS')
 assert.deepEqual(await page.evaluate(()=>[document.documentElement.clientWidth,document.documentElement.clientHeight]),[844,390])
 const initial=await geometry()
 assert.ok(Math.abs(initial.right-(844-38))<.05&&Math.abs(initial.bottom-(390-21))<.05,
   'saved control crosses an emulated unsafe edge: '+JSON.stringify(initial))
 assert.equal(await actionScale(),1.5)
 const changed={left:30,right:44,top:24,bottom:15}
 await setInsets(changed)
 await waitAt('right',44)
 await waitAt('bottom',15)
 assert.equal(await saved(),legacy,'inset-only changes leave the stored layout intact')
 if(process.env.REVIEW_DIR)await page.screenshot({path:process.env.REVIEW_DIR+'/'+(gpu?'gpu':'gl')+'-insets-landscape.png'})

 await page.tap('#footActions [data-do="pack"]')
 await page.tap('#bagLayout')
 const editor=page.getByRole('dialog',{name:'Touch layout editor'})
 await editor.waitFor()
 const position=editor.getByRole('button',{name:'Position',exact:true})
 await position.tap()
 await editor.getByRole('combobox',{name:'Touch control'}).selectOption('jump')
 await editor.getByRole('button',{name:'Move right',exact:true}).press('Space')
 await waitAt('right',44)
 assert.equal(await saved(),legacy,'a nudge against the cutout stops at the current edge')
 await position.tap()
 const current=await geometry()
 const center={x:current.x+current.width/2,y:current.y+current.height/2,id:1}
 const touch=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
 await touch('touchStart',center)
 await touch('touchMove',{...center,x:0})
 await waitAt('left',30)
 assert.equal(await saved(),legacy,'a drag preview never becomes the saved placement')
 await setInsets(landscape)
 await waitAt('right',38)
 await touch('touchEnd')
 assert.equal(await saved(),legacy,'an inset change cancels the live drag')

 // A fresh drag now saves at the inset edge. The key and offset format stay the same.
 const next=await geometry()
 const start={x:next.x+next.width/2,y:next.y+next.height/2,id:2}
 await touch('touchStart',start)
 await touch('touchMove',{...start,x:0})
 await touch('touchEnd')
 await waitAt('left',36)
 const committed=await saved()
 assert.ok(JSON.parse(committed).jump[0]<0)
 assert.equal(JSON.parse(committed).jump[2],1.2)
 await page.getByRole('button',{name:'Done',exact:true}).tap()
 await page.setViewportSize({width:320,height:568})
 await setInsets({left:14,right:12,top:44,bottom:24})
 // The action row occupies the bottom edge on this narrow screen.
 await page.waitForFunction(()=>{
   const jump=document.querySelector('#jump').getBoundingClientRect()
   const actions=document.querySelector('#actions')
   const row=actions.getBoundingClientRect()
   const overlap=Math.min(jump.right,row.right)-Math.max(jump.left,row.left)>.05&&
     Math.min(jump.bottom,row.bottom)-Math.max(jump.top,row.top)>.05
   return Number(actions.style.scale)>0&&Number(actions.style.scale)<1.5&&!overlap
 })
 const portrait=await geometry()
 assert.ok(portrait.left>=13.95&&portrait.right<=308.05&&portrait.top>=43.95&&portrait.bottom<=544.05)
 const actions=await page.locator('#actions').evaluate(el=>el.getBoundingClientRect().toJSON())
 assert.ok(actions.left>=13.95&&actions.right<=308.05,JSON.stringify(actions))
 assert.ok(await actionScale()<1.5,'the oversized action row fits the current safe width')
 assert.equal(await saved(),committed,'rotating does not rewrite the chosen layout')
 if(process.env.REVIEW_DIR)await page.screenshot({path:process.env.REVIEW_DIR+'/'+(gpu?'gpu':'gl')+'-insets-portrait.png'})
 await page.setViewportSize({width:844,height:390})
 await setInsets(landscape)
 await waitAt('left',36)
 await waitAt('bottom',21)
 await page.waitForFunction(()=>Number(document.querySelector('#actions').style.scale)===1.5)
 assert.equal(await saved(),committed)
 assert.deepEqual(errors,[])
 console.log(gpu?'WebGPU':'WebGL 2','emulated inset startup, reflow, drag cancellation and rotation passed',browser.version(),{initial,portrait})
}finally{await browser.close()}
