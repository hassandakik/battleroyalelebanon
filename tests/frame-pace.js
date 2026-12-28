// Real GPU frame pacing during live matches. Run with nothing else active:
//   URL=http://localhost:4173/ CHROME=... node tests/frame-pace.js
// SECONDS sets the sample per scene, HEADED=1 shows the window, BACKEND=webgl
// hides WebGPU, SCENES limits the list. Not a thermal or mobile measurement.
import {chromium} from 'playwright'
import {writeFileSync} from 'node:fs'
const base=process.env.URL||'http://localhost:4173/',seconds=+(process.env.SECONDS||12),webgl=process.env.BACKEND==='webgl'
const quality=process.env.QUALITY||'High',width=+(process.env.WIDTH||1440),height=+(process.env.HEIGHT||900),dpr=+(process.env.DPR||2)
const scenes={arena:-1,downtown:0,south:100,national:212}
const browser=await chromium.launch({executablePath:process.env.CHROME,headless:process.env.HEADED!=='1',args:['--enable-precise-memory-info','--js-flags=--expose-gc']})
const rows=[]
try{
 for(const name of (process.env.SCENES||Object.keys(scenes).join()).split(',')){
   const area=scenes[name],page=await browser.newPage({viewport:{width,height},deviceScaleFactor:dpr}),errors=[]
   page.on('pageerror',e=>errors.push(e.message))
   await page.addInitScript(({quality,webgl})=>{
     if(webgl)delete Navigator.prototype.gpu
     localStorage.setItem('brl.preferences.1',JSON.stringify({quality,period:'Noon',weather:'Clear'}))
   },{quality,webgl})
   const began=Date.now()
   await page.goto(base+'game.html'+(area<0?'':'?area='+area))
   await page.waitForSelector(area<0?'#battle:enabled':'#royale:enabled',{timeout:90000})
   const readyMs=Date.now()-began
   if(area<0){await page.click('#battle');await page.click('#solo');await page.waitForSelector('#combatHUD:visible')}
   else await page.click('#royale')
   const sample=()=>page.evaluate(ms=>new Promise(done=>{
     const gaps=[],heap=[];let last=performance.now(),until=last+ms
     requestAnimationFrame(function frame(now){
       gaps.push(now-last);last=now
       if(gaps.length%60===0)heap.push(performance.memory.usedJSHeapSize/1048576)
       if(now<until)return requestAnimationFrame(frame)
       const sorted=gaps.slice(1).sort((a,b)=>a-b),at=p=>+sorted[Math.ceil(sorted.length*p)-1].toFixed(1)
       done({fps:+(sorted.length*1000/sorted.reduce((a,b)=>a+b,0)).toFixed(1),p50:at(.5),p95:at(.95),p99:at(.99),max:at(1),over100:sorted.filter(v=>v>100).length,heapMB:Math.round(heap.at(-1)||0)})
     })
   }),seconds*1000)
   const drop=await sample()
   if(area>=0)await page.waitForFunction(()=>/Ring clos/.test(document.querySelector('#matchStatus').textContent),null,{timeout:90000})
   if(area>=0)await page.keyboard.down('w')
   const ground=await sample()
   const info=await page.textContent('#info')
   rows.push({name,backend:info.split('/')[0].trim(),quality,readyMs,drop,ground,errors})
   console.log(name,info,'ready',readyMs+' ms','\n  drop  ',JSON.stringify(drop),'\n  ground',JSON.stringify(ground),errors.length?errors:'')
   await page.close()
 }
 if(process.env.REPORT)writeFileSync(process.env.REPORT,JSON.stringify({browser:browser.version(),width,height,dpr,seconds,rows},null,1))
}finally{await browser.close()}
