import {chromium} from 'playwright'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox']})
try{
 const p=await browser.newPage()
 await p.setContent(readFileSync('index.html','utf8').replace(/<script type="module".*?<\/script>/,'').replace(/<link rel="stylesheet".*?>/,''))
 await p.addStyleTag({path:'style.css'})
 const issues=[]
 let cases=0
 for(const [width,height] of [[320,568],[390,760],[480,300],[568,320],[760,390],[844,390],[1024,768],[1280,720]]){
   await p.setViewportSize({width,height})
   for(const touch of [false,true]){
     const hits=await p.evaluate(touch=>{
       const el=id=>document.getElementById(id)
       el('panel').hidden=true
       el('hud').classList.add('fight')
       const ids=['matchStatus','radar','pause','mark','vitals','credit','message']
       for(const id of [...ids,'hud','playUI'])el(id).hidden=false
       el('actions').hidden=el('mobile').hidden=el('trigger').hidden=!touch
       el('matchStatus').textContent='40 alive · 0 kills\nFree fall · Space / Jump opens · 150 m\nRami 100 · Nour 100 · Karim 100'
       el('message').textContent='P1 marked a spot'
       el('rounds').textContent='24 / 48'
       el('health').textContent='HP 100   /   ARM 0   ·   0 down'
       const hits=[]
       for(const [i,id] of ids.entries()){
         const a=el(id).getBoundingClientRect()
         if(id==='mark'&&(a.height!==46||el(id).scrollWidth>el(id).clientWidth))hits.push('Ping label')
         if(a.left<0||a.right>innerWidth||a.top<0||a.bottom>innerHeight||!a.width)hits.push(id+' bounds')
         for(const other of ids.slice(i+1)){
           const b=el(other).getBoundingClientRect()
           if(a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top)hits.push(id+' / '+other)
         }
       }
       return hits
     },touch)
     if(hits.length)issues.push({width,height,touch,hits})
     cases++
   }
 }
 console.log(JSON.stringify({cases,issues}))
 assert.equal(issues.length,0)
}finally{await browser.close()}
