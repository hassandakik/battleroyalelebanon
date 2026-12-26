import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'

const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
  args:['--no-sandbox','--enable-unsafe-swiftshader','--disable-webgpu']})
try{
  const page=await browser.newPage({hasTouch:true,viewport:{width:375,height:667}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.addInitScript(()=>{
    localStorage.setItem('brl.preferences.1',JSON.stringify({quality:'unknown',mode:null,period:'other',stats:'no'}))
    HTMLCanvasElement.prototype.requestPointerLock=()=>{throw Error('Forbidden')}
  })
  await page.goto(pathToFileURL('dist/Lebanon-Training.html').href+'#webgl')
  await page.waitForSelector('#start:enabled')
  assert.match(await page.innerText('#info'),/WebGL 2/)
  await page.click('#open')
  assert.equal(await page.inputValue('#quality'),'Auto')
  assert.equal(await page.inputValue('#period'),'Sunset')
  assert.equal(await page.isChecked('#stats'),false)
  for(const [width,height] of [[320,568],[844,390],[390,844]]){
    await page.setViewportSize({width,height})
    assert.ok(await page.evaluate(()=>document.querySelector('#panel').scrollWidth<=innerWidth))
  }
  await page.selectOption('#mode','Keyboard')
  await page.click('#defaults')
  assert.equal(await page.inputValue('#mode'),'Auto')
  await page.selectOption('#mode','Keyboard')
  await page.keyboard.press('Escape')
  await page.click('#start')
  await page.waitForSelector('#hud')
  await page.waitForFunction(()=>document.querySelector('#metrics').textContent.includes('FPS'))
  await page.keyboard.press('Escape')
  const download=page.waitForEvent('download')
  await page.click('#export')
  const data=JSON.parse(await readFile(await (await download).path(),'utf8'))
  assert.ok(data.frames>0&&data.p95Ms>=data.medianMs&&data.seconds>=1.49)
  assert.match(data.build,/^[0-9a-f]{16}$/)
  assert.equal(data.backend,'WebGL 2')
  console.log('Export verified',data)
  await page.click('#exit')
  await page.click('#start')
  await page.evaluate(()=>document.querySelector('canvas').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext())
  await page.locator('#start').filter({hasText:/^Reload$/}).waitFor({timeout:8000})
  assert.deepEqual(errors,[])
  console.log('WebGL context loss reached recovery screen')
}finally{await browser.close()}
