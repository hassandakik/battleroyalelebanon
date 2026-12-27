import {data as original,strip} from '../src/district-data.js'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const gpu=process.env.GPU==='1'
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:[
  '--no-sandbox','--enable-unsafe-swiftshader',...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])
]})
import {pathToFileURL} from 'node:url'
import {readFile} from 'node:fs/promises'
try{
 const page=await browser.newPage({viewport:gpu?{width:900,height:530}:{width:390,height:760},hasTouch:!gpu})
 const errors=[]
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
 page.on('console',m=>{if(m.type()==='error'||/invalid shader|validation error/i.test(m.text())){errors.push(m.text());console.error(m.text())}})
 await page.addInitScript(()=>localStorage.setItem('brl.preferences.1',JSON.stringify({mode:window.innerWidth<500?'Touch':'Keyboard',period:'Noon',quality:'Medium'})))
 await page.goto(pathToFileURL('dist/Lebanon-Training.html').href)
 await page.click('#explore')
 await page.screenshot({path:(process.env.OUT||'/tmp')+'/atlas'+gpu+'.jpg'})
 const download=page.waitForEvent('download')
 await page.click('#source')
 const data=JSON.parse(await readFile(await (await download).path(),'utf8'))
 assert.equal(data.places.length,27)
 for(const [key,value] of Object.entries({...original,corridor:strip}))
   assert.ok(JSON.stringify(data[key])===JSON.stringify(value),'archive mismatch at '+key)
 await page.click('#travel')
 await page.waitForURL(/area=0/)
 await page.waitForSelector('#start:enabled')
 assert.match(await page.innerText('#info'),gpu?/WebGPU/:/WebGL 2/)
 await page.screenshot({path:(process.env.OUT||'/tmp')+'/city'+gpu+'.jpg'})
 await page.click('#start')
 await page.waitForSelector('#radar')
 await page.screenshot({path:(process.env.OUT||'/tmp')+'/walk'+gpu+'.jpg'})
 await page.keyboard.down('w')
 await page.waitForSelector('#use')
 await page.keyboard.up('w')
 if(gpu)await page.keyboard.press('e')
 else await page.tap('#use')
 await page.waitForFunction(()=>document.querySelector('#use').textContent.includes('Close'))
 await page.screenshot({path:(process.env.OUT||'/tmp')+'/door'+gpu+'.jpg'})
 await page.keyboard.down('w')
 await page.waitForSelector('#use',{state:'hidden',timeout:60000})
 await page.keyboard.up('w')
 await page.screenshot({path:(process.env.OUT||'/tmp')+'/inside'+gpu+'.jpg'})
 await page.keyboard.press('Escape');await page.click('#exit')
 await page.click('#course')
 await page.waitForURL(pathToFileURL('dist/Lebanon-Training.html').href)
 await page.waitForSelector('#destination')
 assert.match(await page.textContent('#destination'),/rooftops/)
 await page.waitForSelector('#start:enabled')
 assert.deepEqual(errors,[])
 console.log('Atlas, ODbL download, street, door, shop and return passed',gpu)
}finally{await browser.close()}
