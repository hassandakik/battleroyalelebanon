// Replay objective holds in the real Rooftops UI under a manually stepped match.
import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {chromium} from 'playwright'

const gpu=process.env.GPU==='1'
const server=await createServer({server:{host:'127.0.0.1',port:0},plugins:[{
 name:'sabotage-hold-fixture',
 transform(code,id){
   if(id.endsWith('/src/battle.js'))return code.replace(' return {active:()=>!!(raf',`
     window.objectiveTest={
       stage(){
         cancelAnimationFrame(raf);
         Object.assign(me(),{x:-10,z:-5});
         for(const p of state.players)p.bot=false;
         showRound(me(),false);
         view.draw(state,me(),0);render(0);
       },
       step(ticks){
         for(let i=0;i<ticks;i++)session.step({[id]:command()});
         showRound(me(),false);
         return {progress:state.sabotage.progress,planted:state.sabotage.charge.planted,how:state.sabotage.last?.how};
       },
       defend(){me().team=1;showRound(me(),false)}
     };
     return {active:()=>!!(raf`)
 }
}]})
let browser
try{
 await server.listen()
 browser=await chromium.launch({executablePath:process.env.CHROME,args:['--enable-unsafe-swiftshader',
   ...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])]})
 const page=await browser.newPage({viewport:{width:568,height:320},hasTouch:true,reducedMotion:'reduce'})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(()=>localStorage.setItem('brl.preferences.1',JSON.stringify({quality:'Low',mode:'Touch',period:'Noon',shadows:'Off'})))
 await page.goto(server.resolvedUrls.local[0]+'index.html')
 await page.waitForSelector('#start:enabled',{timeout:120000})
 assert.match(await page.innerText('#info'),gpu?/WebGPU/:/WebGL 2/)
 await page.click('#battle')
 await page.selectOption('#format','Sabotage')
 await page.click('#solo')
 await page.evaluate(()=>window.objectiveTest.stage())
 const use=page.locator('#arenaUse'),session=await page.context().newCDPSession(page)
 await use.waitFor()
 const point=async()=>{
   const {x,y,width,height}=await use.boundingBox()
   return {x:Math.round(x+width/2),y:Math.round(y+height/2)}
 }
 const step=ticks=>page.evaluate(ticks=>window.objectiveTest.step(ticks),ticks)
 const progress=async(ticks,value,reason)=>assert.equal((await step(ticks)).progress,value,reason)
 for(const pointerType of ['mouse','pen']){
   const here=await point()
   const event=(type,button,buttons)=>session.send('Input.dispatchMouseEvent',{type,button,buttons,pointerType,...here})
   await event('mousePressed','left',1)
   await progress(5,5,pointerType+' starts planting')
   await event('mousePressed','right',3)
   await event('mouseReleased','left',2)
   await progress(2,0,pointerType+' primary release interrupts the plant even while secondary is held')
   await event('mousePressed','left',3)
   await progress(5,5,pointerType+' can re-contact while secondary is held')
   await event('mouseReleased','left',2)
   await event('mouseReleased','right',0)
   await progress(2,0,pointerType+' can release independently again')
 }
 for(const key of ['Space','Enter']){
   await use.focus()
   await page.keyboard.down(key)
   await progress(5,5,key+' holds focused Plant')
   await page.keyboard.up(key)
   await progress(2,0,key+' release resets progress')
 }
 await use.focus();await page.keyboard.down('Enter')
 await progress(5,5,'Plant begins before focus leaves')
 await page.locator('#roundPause').focus()
 await progress(2,0,'Blur ends the focused hold')
 await page.keyboard.up('Enter')
 const touch=(type,touchPoints=[])=>session.send('Input.dispatchTouchEvent',{type,touchPoints})
 await touch('touchStart',[{...await point(),id:1}])
 await progress(5,5,'Touch still plants')
 await touch('touchCancel')
 await progress(2,0,'Touch cancellation ends planting')
 await use.focus();await page.keyboard.down('Space')
 assert.equal((await step(60)).planted,true,'60 held ticks plant the charge')
 assert.equal(await page.evaluate(()=>document.activeElement.id),'roundStatus','Plant completion moves focus to round status')
 await page.keyboard.up('Space')
 await page.evaluate(()=>window.objectiveTest.defend())
 assert.equal(await use.textContent(),'Defuse')
 await use.focus();await page.keyboard.down('Enter')
 await progress(20,20,'Focused Defuse shows progress')
 if(process.env.OUT)await page.screenshot({path:process.env.OUT+'/sabotage-defuse-'+Number(gpu)+'.png'})
 assert.equal((await step(80)).how,'defused','100 held ticks finish defusing')
 assert.equal(await page.evaluate(()=>document.activeElement.id),'roundStatus','Defuse completion moves focus to round status')
 await page.keyboard.up('Enter')
 assert.deepEqual(errors,[])
 console.log('Rooftops Plant and Defuse holds, chords, blur and touch cancellation passed',browser.version(),{gpu})
}finally{await browser?.close();await server.close()}
