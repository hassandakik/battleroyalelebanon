import {chromium} from 'playwright'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const browser=await chromium.launch({executablePath:process.env.CHROME})
try{
 const page=await browser.newPage({hasTouch:true,javaScriptEnabled:false})
 await page.setContent(readFileSync('dist/Lebanon-Training.html','utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,''))
 await page.evaluate(()=>{
   const $=id=>document.getElementById(id)
   $('panel').hidden=$('brandIntro').hidden=true
   for(const id of ['combatHUD','signal','micLive','arenaReload','arenaUse'])$(id).hidden=false
   $('roundStatus').textContent='100 alive · 10 kills\nOutside · move in'
   $('feed').textContent='Reconnecting…'
   $('caption').textContent='دير بالك ع حالك!'
   $('ammo').textContent='100 HP  /  Reloading'
 })
 const errors=[]
 let cases=0
 for(const [w,h] of [[320,568],[360,640],[390,760],[430,932],[768,1024],[412,915],[480,320]]){
   // The second status is the widest pair of lines Sabotage can show.
   for(const [width,height] of [[w,h],[h,w]])for(const notch of [false,true])for(const size of ["Standard","Compact","Large"])for(const status of ['100 alive · 10 kills\nOutside · move in','Attack 3 – 3 · Round 7\nHold E to defuse · Fuse 25s']){
     await page.setViewportSize({width,height})
     const issues=await page.evaluate(({notch,size,status})=>{
       document.getElementById("touchSize").value=size
       document.getElementById('roundStatus').textContent=status
       const errors=[],hud=document.querySelector('#combatHUD')
       const short=innerHeight<=460
       const x=notch&&short?36:0,y=notch&&!short?40:0,bottom=notch?21:0
       for(const [edge,value] of Object.entries({left:x,right:x,top:y,bottom}))hud.style.setProperty('--safe-'+edge,value+'px')
       const items=Array.from(hud.children).filter(el=>el.getBoundingClientRect().width)
       for(const [i,el] of items.entries()){
         const a=el.getBoundingClientRect()
         if(a.left<x||a.top<y||a.right>innerWidth-x||a.bottom>innerHeight-bottom)errors.push('bounds '+el.id)
         if(el.matches('button,#movePad')&&(a.width<40||a.height<40||
          document.elementFromPoint(a.x+a.width/2,a.y+a.height/2)?.closest('button,#movePad')!==el))errors.push('unreachable '+el.id)
         for(const other of items.slice(i+1)){
           const b=other.getBoundingClientRect()
           if(a.left<b.right&&b.left<a.right&&a.top<b.bottom&&b.top<a.bottom)errors.push(el.id+' overlaps '+other.id)
         }
       }
       return errors
     },{notch,size,status})
     cases++
     if(issues.length)errors.push({width,height,notch,size,issues})
   }
 }
 console.log({cases,failed:errors.length,issues:[...new Set(errors.flatMap(t=>t.issues))]})
 assert.deepEqual(errors,[])
}finally{await browser.close()}
