import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const gpu=process.env.GPU==='1'
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:[
  '--no-sandbox','--enable-unsafe-swiftshader',...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])
]})
try{
  const page=await browser.newPage({viewport:{width:800,height:480}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error'||/validation error|invalid shader|failed to compile/i.test(m.text()))errors.push(m.text())})
  await page.goto(process.env.URL||'http://localhost:5173/index.html')
  await page.waitForSelector('#start:enabled')
  const info=await page.innerText('#info')
  console.log(info)
  assert.ok(info.includes(gpu?'WebGPU':'WebGL 2'))
  let previous
  for(const [tier,time,weather,ao,view] of [
    ['High','Sunset','Clear','On','Third person'],
    ['Medium','Noon','Rain','On','Third person'],
    ['Low','Night','Fog','Off','First person'],
    ['Low','Sunset','Clear','Off','Third person']
  ]){
    await page.click('#open')
    for(const [id,value] of Object.entries({quality:tier,outfit:weather==="Rain"?"Coast":tier==="Low"?"Dune":"Cedar",period:time,weather,ao,viewMode:view}))
      await page.selectOption('#'+id,value)
    await page.click('#back')
    await page.focus('#start');await page.keyboard.press('Enter')
    await page.waitForSelector('#hud')
    const ms=await page.evaluate(()=>new Promise(resolve=>{
      let start,count=0
      function sample(t){
        if(count===3)start=t
        if(count++===11)resolve((t-start)/8)
        else requestAnimationFrame(sample)
      }
      requestAnimationFrame(sample)
    }))
    console.log(tier,time,weather,ms.toFixed(1),'ms/frame')
    const shot=await page.screenshot({path:(process.env.OUT||'/tmp')+'/scene-'+gpu+tier+time+'.jpg'})
    assert.ok(shot.length>3500&&(!previous||!shot.equals(previous)))
    previous=shot
    await page.keyboard.press('Escape')
    await page.click('#exit')
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
