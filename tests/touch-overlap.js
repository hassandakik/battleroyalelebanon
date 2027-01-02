import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright'

const gpu=process.env.GPU==='1'
const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--enable-unsafe-swiftshader',
 ...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])]})
try{
 const page=await browser.newPage({viewport:{width:320,height:568},isMobile:true,hasTouch:true,offline:true,reducedMotion:'reduce'})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 const cdp=await page.context().newCDPSession(page)
 const stored=JSON.stringify({jump:[-1,1,1.2],actions:[0,0,1.5]})
 await page.addInitScript(stored=>{
   localStorage.setItem('brl.preferences.1',JSON.stringify({quality:'Low',mode:'Touch',shadows:'Off'}))
   localStorage.setItem('brl.touch-layout.1',stored)
 },stored)
 const safe={left:14,right:12,top:44,bottom:24}
 const setInsets=()=>cdp.send('Emulation.setSafeAreaInsetsOverride',{insets:safe})
 await setInsets()
 await page.goto(pathToFileURL('dist/Lebanon-Training.html').href+'?area=9')
 await page.waitForSelector('#start:enabled',{timeout:90000})
 await page.tap('#start')
 await page.locator('#jump').waitFor()
 assert.match(await page.innerText('#info'),gpu?/WebGPU/:/WebGL 2/)
 const saved=()=>page.evaluate(()=>localStorage.getItem('brl.touch-layout.1'))
 const rects=()=>page.evaluate(()=>Object.fromEntries(['jump','actions','stick','trigger','zoom','quickRide','pause','use']
   .map(id=>[id,document.getElementById(id).getBoundingClientRect().toJSON()]).filter(([,r])=>r.width&&r.height)))
 const conflicts=(a,b)=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>.05&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>.05
 const inside=(r,w,h)=>r.left>=safe.left-.05&&r.right<=w-safe.right+.05&&r.top>=safe.top-.05&&r.bottom<=h-safe.bottom+.05
 function clear(id,r,width,height){
   assert.ok(inside(r[id],width,height),JSON.stringify(r[id]))
   for(const [other,box] of Object.entries(r))if(id!==other)assert.ok(!conflicts(r[id],box),`${id} overlaps ${other}: ${JSON.stringify([r[id],box])}`)
 }
 const initial=await rects()
 clear('jump',initial,320,568)
 clear('actions',initial,320,568)
 assert.equal(await saved(),stored)
 assert.equal(await page.evaluate(()=>{
   const r=document.querySelector('#jump').getBoundingClientRect()
   return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.id
 }),'jump')
 if(process.env.REVIEW_DIR)await page.screenshot({path:process.env.REVIEW_DIR+'/'+(gpu?'gpu':'gl')+'-touch-clear.png'})

 await page.tap('#footActions [data-do="pack"]')
 await page.tap('#bagLayout')
 const editor=page.getByRole('dialog',{name:'Touch layout editor'})
 await editor.waitFor()
 const before=await rects()
 const center=r=>({x:r.x+r.width/2,y:r.y+r.height/2,id:1})
 const touch=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
 await touch('touchStart',center(before.trigger))
 await touch('touchMove',center(before.jump))
 const preview=await rects()
 clear('trigger',preview,320,568)
 assert.deepEqual(preview.jump,before.jump,'dragging Fire leaves Jump in place')
 assert.equal(await saved(),stored)
 await touch('touchEnd')
 await editor.getByRole('button',{name:'Larger',exact:true}).tap()
 const resized=await rects()
 clear('trigger',resized,320,568)
 assert.deepEqual(resized.jump,before.jump,'resizing Fire leaves Jump in place')
 const moved=JSON.parse(await saved())
 assert.ok(moved.trigger,'the separated drag placement was saved')
 assert.equal(moved.trigger[2],1.1)
 assert.deepEqual(moved.jump,[-1,1,1.2])
 await editor.getByRole('button',{name:'Done',exact:true}).tap()
 for(const [width,height] of [[844,390],[320,568]]){
   await page.setViewportSize({width,height})
   await setInsets()
   await page.waitForFunction(({width,height,safe})=>['jump','trigger'].every(id=>{
     const el=document.getElementById(id),r=el.getBoundingClientRect()
     return Boolean(el.style.scale)&&r.left>=safe.left-.05&&r.top>=safe.top-.05&&
       r.right<=width-safe.right+.05&&r.bottom<=height-safe.bottom+.05
   }),{width,height,safe})
   const rotated=await rects()
   clear('jump',rotated,width,height)
   clear('trigger',rotated,width,height)
 }
 assert.deepEqual(JSON.parse(await saved()),moved)
 assert.deepEqual(errors,[])
 console.log(gpu?'WebGPU':'WebGL 2','overlap recovery, drag placement and rotation passed',browser.version(),{jump:initial.jump,actions:initial.actions})
}finally{await browser.close()}
