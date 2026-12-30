import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'

const gpu=process.env.GPU==='1'
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:[
  '--no-sandbox','--enable-unsafe-swiftshader',...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader',
    '--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])
]})
try{
  const page=await browser.newPage({viewport:{width:480,height:300},hasTouch:true,offline:true,reducedMotion:'reduce'})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error'||/validation error|invalid shader|failed to compile/i.test(m.text()))errors.push(m.text())})
  await page.addInitScript(()=>localStorage.setItem('brl.preferences.1',JSON.stringify({
    quality:'Medium',mode:'Touch',period:'Night',weather:'Rain'
  })))
  await page.goto(pathToFileURL('dist/Lebanon-Training.html').href+'?area=0')
  await page.waitForSelector('#start:enabled',{timeout:120000})
  assert.match(await page.innerText('#info'),gpu?/WebGPU/:/WebGL 2/)
  assert.equal(await page.inputValue('#period'),'Night')
  assert.equal(await page.inputValue('#weather'),'Rain')
  await page.tap('#start')
  await page.waitForSelector('#hud:visible')
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
  const shot=await page.screenshot(process.env.OUT?{path:process.env.OUT+'/wet-downtown-'+(gpu?'gpu':'gl')+'.png'}:{})
  assert.ok(shot.length>8000,'rainy street should render')
  await page.tap('#pause')
  await page.waitForSelector('#exit:visible')
  await page.tap('#exit')
  await page.waitForSelector('#start:enabled')
  assert.deepEqual(errors,[])
  console.log('Downtown night rain: started, rendered, paused and returned',browser.version())
}finally{await browser.close()}
