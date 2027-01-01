// Actual browser flow, including room pause and private waypoint. Touch-sized
// contexts are emulation, not physical mobile validation.
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {chromium} from 'playwright'
import {local} from '../server/local.js'
const host=local()
await once(host,'listening')
let browser
try{
 browser=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox','--disable-webgpu','--enable-unsafe-swiftshader']})
 const base='http://127.0.0.1:'+host.address().port
 for(const [area,online] of [[0,false],[100,false],[200,true]]){
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,reducedMotion:'reduce'})
  const errors=[];page.on('pageerror',e=>errors.push(e.message))
  await page.addInitScript(()=>{
   localStorage.setItem('brl.preferences.1',JSON.stringify({quality:'Low',mode:'Touch'}))
   // Waypoints can appear as either a dot or an arrow at the radar edge.
   const original=CanvasRenderingContext2D.prototype.fill
   CanvasRenderingContext2D.prototype.fill=function(...args){
    if(this.canvas.id==='radar'&&this.fillStyle==='#ffdf73')window.pinDrawn=true
    return original.apply(this,args)
   }
  })
  await page.goto(base+(area===100?'/Lebanon-South.html':'/Lebanon-Training.html')+'?area='+area)
  await page.waitForSelector('#royale:enabled',{timeout:90000})
  if(online){await page.click('#online');await page.click('#private');await page.waitForSelector('#launch:visible');await page.click('#launch')}
  else await page.click('#royale')
  await page.waitForSelector('#bail:visible',{timeout:90000})
  await page.click('#pause')
  await page.click(online?'#roomDropPlanner':'#dropPlanner')
  await page.waitForSelector('#tacticalPlanner[open]')
  const b=await page.locator('#planCanvas').boundingBox()
  await page.touchscreen.tap(b.x+b.width*.53,b.y+b.height*.54)
  assert.match(await page.textContent('#planDistance'),/\d+ m to waypoint/)
  await page.keyboard.press('ArrowLeft')
  await page.click('#closePlan')
  await page.click(online?'#continue':'#start')
  await page.waitForFunction(()=>window.pinDrawn===true,null,{timeout:30000})
  await page.click('#pause')
  await page.keyboard.press('Alt+m')
  assert.equal(await page.isVisible('#tacticalPlanner'),false,'browser modifier opened the tactical map')
  await page.keyboard.press('m')
  await page.waitForSelector('#tacticalPlanner[open]')
  await page.click('#clearPlan');assert.equal(await page.textContent('#planDistance'),'Choose a waypoint')
  await page.click('#closePlan')
  assert.deepEqual(errors,[]);await page.close()
  console.log('Planner area',area,online?'online':'offline bots','passed')
 }
}finally{await browser?.close();host.close();host.closeAllConnections()}
