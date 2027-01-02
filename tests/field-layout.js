// Exercise the combined district UI with and without simulated display cutouts.
// The CSS is taken from the packaged game. No actual device is implied.
import {squadStatus} from '../src/squad-status.js'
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
   await p.evaluate('window.paintRoster='+squadStatus.toString())
   await p.evaluate(()=>{
     for(const id of ['hud','playUI','actions','trigger','mobile','radar','credit'])document.getElementById(id).hidden=false
     document.getElementById('panel').hidden=document.getElementById('brandIntro').hidden=true
     window.standard='40 alive · 0 kills\nFree fall · Space / Jump opens · 150 m\nRami 100 · Nour 100 · Karim 100 · Layla 100'
     document.getElementById('rounds').textContent='24 / 96   2×   GRIP'
     document.getElementById('health').textContent='HP 100   /   ARM 100   ·   0 down · Crouched'
     document.getElementById('use').textContent='Close · E'
     document.getElementById('quickRide').textContent='Ride · T'
   })
   for(const [width,height] of [[360,410],[410,360],[375,667],[360,540],[320,480],[390,844],[375,812],[812,375],[740,360],[540,960],[540,720],[720,540],[1024,540],[1280,720],[667,375],[800,600],[600,800],[640,480],[480,320],[568,300],[1024,600],[320,568],[360,640],[390,760],[430,932],[480,700],[768,1024],[480,300],[568,320],[640,360],[760,390],[844,390],[896,414],[1024,768],[600,480],[667,500]]){
     await p.setViewportSize({width,height})
     // Each layout as it ships, then again with faded buttons and the largest
     // free space at both screen edges (see the Touch settings).
     const cases=[]
     for(const size of (process.env.ALL_SIZES?["Standard","Compact","Large"]:["Standard"])){
       for(const fight of [false,true])for(const stats of [false,true])for(const badges of fight?[false,true]:[false])for(const rounds of ['24 / 96   2×   GRIP','23 / 144 · Reload…','24 / 144 · Heal…'])cases.push({fight,stats,badges,rounds,size,edges:0})
       for(const fight of [false,true])for(const stats of [false,true])cases.push({fight,stats,badges:fight,rounds:'23 / 144 · Reload…',size,edges:60})
     }
     for(const {fight,stats,badges,rounds,size,edges} of cases){
       count++
       const issues=await p.evaluate(({inset,fight,stats,badges,rounds,size,edges})=>{
         const el=id=>document.getElementById(id)
         el('touchSize').value=size
         for(const side of ['left','right'])document.documentElement.style.setProperty('--free-'+side,edges+'px')
         document.documentElement.style.setProperty('--touch-alpha',edges?'.3':'1')
         const x=inset&&innerWidth>innerHeight?36:0,y=inset&&!x?44:0,bottom=inset?21:0
         for(const [k,v] of Object.entries({left:x,right:x,top:y,bottom}))
           document.documentElement.style.setProperty('--test-'+k,v+'px')
         el('hud').classList.toggle('fight',fight)
         el('mark').hidden=el('matchStatus').hidden=!fight
         el('address').hidden=fight
         el('address').textContent='Bint Jbeil 10.2 km SW · 33.1900 / 35.4200'
         el('metrics').hidden=!stats
         el('metrics').textContent='144 FPS'
         el('rounds').textContent=rounds
         el('matchStatus').textContent=stats?'40 alive · 12 kills\nFree fall · Space / Jump opens · 165 m\nGhassan 100 · Joelle 100 · Marwan 100 · Tarek 100':window.standard
         el('message').textContent=stats?'Find supplies · stay inside the ring':'P1 marked a spot'
         el('use').hidden=el('quickRide').hidden=el('zoom').hidden=false
         const list=[...document.querySelectorAll('#metrics,#address,#message,#mark,#matchStatus,#radar,#pause,#zoom,#stick,#jump,#trigger,#footActions button,#use,#quickRide,#reticle,#credit,#vitals')].filter(e=>e.offsetWidth)
         const bad=[]
         const jump=el('jump'),title=document.createRange()
         title.selectNodeContents(jump)
         const button=jump.getBoundingClientRect(),text=title.getBoundingClientRect()
         if(Math.abs(button.width-button.height)>1)bad.push('Jump target is not round')
         if(Math.abs((text.left+text.right-button.left-button.right)/2)>1)bad.push('Jump label off center')
         if(badges){
           const panel=el('matchStatus')
           const [alive,action,members]=panel.textContent.split('\n')
           panel.replaceChildren()
           const self={team:7}
           const mates=members.split(' · ').map((entry,i)=>({team:7,id:entry.split(' ')[0],hp:stats?100:[100,31,0,93][i]}))
           window.paintRoster('Before',[self,...mates.map(p=>({...p,hp:1}))],self)
           const first=panel.querySelector('b')
           window.paintRoster(alive+'\n'+action,[self,...mates,{team:5,id:'AI',hp:100}],self)
           const badges=[...panel.querySelectorAll('b')]
           if(first!==badges[0]||badges.length!==mates.length)bad.push('team')
           for(const [i,b] of badges.entries()){
             const p=mates[i]
             if(b.style.getPropertyValue('--hp')!==p.hp+'%'||b.className!==(p.hp>35?'':p.hp?'hurt':'out'))bad.push('health')
             if(b.textContent!==p.id+' '+(p.hp||'out')||b.offsetHeight>parseFloat(getComputedStyle(b).lineHeight)+3||b.getBoundingClientRect().right>panel.getBoundingClientRect().right)bad.push('split '+b.textContent)
           }
         }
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
         // The thumbs' controls leave the asked strip free. A cutout counts toward it.
         if(edges){
           const strip=Math.max(0,Math.min(edges,innerHeight<=540?Math.min((innerWidth-536)/4,innerWidth*.07):innerWidth*(innerWidth>480?.07:.04)))
           for(const id of ['stick','jump','trigger']){
             const a=el(id).getBoundingClientRect()
             if(a.left<Math.max(x,strip)-.5||a.right>innerWidth-Math.max(x,strip)+.5)bad.push('edge '+id)
             if(getComputedStyle(el(id)).opacity!=='0.3')bad.push('opacity '+id)
           }
         }
         if(badges){
           const self={team:7}
           window.paintRoster('Solo',[self],self)
           if(el('matchStatus').textContent!=='Solo'||el('matchStatus').querySelector('b'))bad.push('stale roster')
         }
         return bad
       },{inset,fight,stats,badges,rounds,size,edges})
       if(issues.length)errors.push([width,height,inset,size,fight,stats,badges,rounds,edges?'edges':'',...issues])
     }
   }
 }
 console.log(count,'layouts,',errors.length,'failed')
 for(const row of errors)console.log(row.join(' '))
 assert.equal(errors.length,0)
}finally{await browser.close()}
