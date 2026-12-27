// Observe the camera just before and after Three's vehicle lookAt.
// Only the loopback test server installs this observer.
import {createServer} from 'vite'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'

const server=await createServer({server:{host:'127.0.0.1',port:0},plugins:[{
 name:'observe-camera',
 transform(code,id){
   if(!id.endsWith('/src/main.js'))return
   return `
     import {PerspectiveCamera as Lens} from 'three/webgpu'
     const original=Lens.prototype.lookAt
     Lens.prototype.lookAt=function(...args){
       const input=this.rotation.y
       const value=original.apply(this,args)
       window.turn=[input,this.rotation.y]
       return value
     }
   `+code
 }
}]})
await server.listen()
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
 args:['--disable-webgpu','--enable-unsafe-swiftshader']})
try{
 const page=await browser.newPage({viewport:{width:640,height:400},hasTouch:true})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(()=>{
   localStorage.setItem('brl.preferences.1',JSON.stringify({mode:'Touch',quality:'Low',speed:'5'}))
   const proto=CanvasRenderingContext2D.prototype,rotate=proto.rotate
   proto.rotate=function(angle){
     if(this.canvas.id==='radar')window.arrow=angle
     return rotate.call(this,angle)
   }
 })
 await page.goto(server.resolvedUrls.local[0]+'?area=0')
 await page.waitForSelector('#start:enabled')
 await page.click('#start')
 await page.waitForSelector('#vitals')
 await page.evaluate(()=>document.activeElement.blur())
 await page.keyboard.down('s')
 await page.waitForSelector('#quickRide')
 await page.keyboard.up('s')
 await page.tap('#quickRide')
 await page.waitForFunction(()=>document.querySelector('#health').textContent.includes('Driver'))
 console.log(await page.evaluate(()=>[window.turn,window.arrow]))
 await page.evaluate(()=>{
   window.observed=[]
   const read=()=>{
     const [input,view]=window.turn
     if(Math.abs(input-view)>.01)window.observed.push({input,view,arrow:window.arrow})
     requestAnimationFrame(read)
   }
   requestAnimationFrame(read)
 })
 await page.keyboard.down('w')
 await page.keyboard.down('d')
 await page.waitForFunction(()=>window.observed.length>=3)
 await page.keyboard.up('d')
 await page.keyboard.up('w')
 const frames=await page.evaluate(()=>window.observed)
 console.log(frames[0],frames.length)
 for(const {view,arrow} of frames)assert.ok(Math.abs(view+arrow)<1e-6)
 assert.deepEqual(errors,[])
}finally{await browser.close();await server.close()}
