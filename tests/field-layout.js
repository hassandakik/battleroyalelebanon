// Exercise the combined district UI with and without simulated display cutouts.
// The CSS is taken from the packaged game. No actual device is implied.
import {chromium} from 'playwright'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium'})
try{
 const p=await browser.newPage({hasTouch:true,javaScriptEnabled:false})
 const html=readFileSync('dist/Lebanon-Training.html','utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'')
 const errors=[]
 let count=0
 for(const inset of [false,true]){
   await p.setContent(html.replace(/env\(safe-area-inset-(\w+)\)/g,'var(--test-$1)'))
   await p.evaluate(()=>{
     for(const id of ['hud','playUI','actions','trigger','mobile','radar','credit'])document.getElementById(id).hidden=false
     document.getElementById('panel').hidden=true
     window.standard='40 alive · 0 kills\nFree fall · Space / Jump opens · 150 m\nRami 100 · Nour 100 · Karim 100 · Layla 100'
     document.getElementById('rounds').textContent='24 / 96   2×   GRIP'
     document.getElementById('health').textContent='HP 100   /   ARM 100   ·   0 down · Crouched'
     document.getElementById('use').textContent='Close · E'
     document.getElementById('quickRide').textContent='Ride · T'
   })
   for(const [width,height] of [[360,410],[410,360],[375,667],[360,540],[320,480],[390,844],[375,812],[812,375],[740,360],[540,960],[540,720],[720,540],[1024,540],[1280,720],[667,375],[800,600],[600,800],[640,480],[480,320],[568,300],[1024,600],[320,568],[360,640],[390,760],[430,932],[480,700],[768,1024],[480,300],[568,320],[640,360],[760,390],[844,390],[896,414],[1024,768],[600,480],[667,500]]){
     await p.setViewportSize({width,height})
     for(const fight of [false,true])for(const stats of [false,true]){
       count++
       const issues=await p.evaluate(({inset,fight,stats})=>{
         const el=id=>document.getElementById(id)
         const x=inset&&innerWidth>innerHeight?36:0,y=inset&&!x?44:0,bottom=inset?21:0
         for(const [k,v] of Object.entries({left:x,right:x,top:y,bottom}))
           document.documentElement.style.setProperty('--test-'+k,v+'px')
         el('hud').classList.toggle('fight',fight)
         el('mark').hidden=el('matchStatus').hidden=!fight
         el('address').hidden=fight
         el('address').textContent='Bint Jbeil 10.2 km SW · 33.1900 / 35.4200'
         el('metrics').hidden=!stats
         el('metrics').textContent='144 FPS'
         el('matchStatus').textContent=stats?'40 alive · 12 kills\nFree fall · Space / Jump opens · 165 m\nGhassan 100 · Joelle 100 · Marwan 100 · Tarek 100':window.standard
         el('message').textContent=stats?'Find supplies · stay inside the ring':'P1 marked a spot'
         el('use').hidden=el('quickRide').hidden=el('zoom').hidden=false
         const list=[...document.querySelectorAll('#metrics,#address,#message,#mark,#matchStatus,#radar,#pause,#zoom,#stick,#jump,#trigger,#footActions button,#use,#quickRide,#reticle,#credit,#vitals')].filter(e=>e.offsetWidth)
         const bad=[]
         const label=a=>a.id||a.textContent
         for(const [i,node] of list.entries()){
           const a=node.getBoundingClientRect()
           if(a.left<x||a.top<y||a.right>innerWidth-x||a.bottom>innerHeight-bottom)bad.push('bounds '+label(node))
           if(node.matches('button,#stick')&&(a.width<40||a.height<40||
             document.elementFromPoint(a.left+a.width/2,a.top+a.height/2)?.closest('button,#stick')!==node))bad.push('hit '+label(node))
           for(const other of list.slice(i+1)){
             const b=other.getBoundingClientRect()
             if(a.left<b.right&&b.left<a.right&&a.top<b.bottom&&b.top<a.bottom)bad.push(label(node)+'/'+label(other))
           }
         }
         return bad
       },{inset,fight,stats})
       if(issues.length)errors.push([width,height,inset,fight,stats,...issues])
     }
   }
 }
 console.log(count,'layouts,',errors.length,'failed')
 for(const row of errors)console.log(row.join(' '))
 assert.equal(errors.length,0)
}finally{await browser.close()}
