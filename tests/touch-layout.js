// Exercise actual packaged CSS independently of shader startup. Gameplay
// checks in play.js verify that picking up an optic exposes this control.
import {chromium} from 'playwright'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const browser=await chromium.launch({executablePath:process.env.CHROME})
try{
 const page=await browser.newPage({hasTouch:true,javaScriptEnabled:false})
 const html=readFileSync('dist/Lebanon-Training.html','utf8')
 await page.setContent(html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,''))
 assert.equal(await page.locator('#brandIntro').isHidden(),true,'The intro must only appear when its dismissal code is running')
 await page.evaluate(()=>{
   for(const id of ['hud','playUI','mobile','stick','trigger','jump','zoom','footActions','actions','quickRide','use'])
     document.getElementById(id).hidden=false
   document.querySelector('#panel').hidden=document.querySelector('#brandIntro').hidden=true
 })
 for(const [w,h] of [[320,568],[360,640],[390,760],[430,932],[768,1024],[412,915]]){
   for(const [width,height] of [[w,h],[h,w]])for(const size of ["Standard","Compact","Large"]){
     await page.setViewportSize({width,height})
     const issues=await page.evaluate(size=>{
       document.getElementById("touchSize").value=size
       document.getElementById("touchContrast").value="Strong"
       const errors=[]
       const list=Array.from(document.querySelectorAll('#zoom,#stick,#jump,#trigger,#footActions button,#pause,#quickRide,#use'))
       const rect=e=>e.getBoundingClientRect()
       for(const [i,el] of list.entries()){
         const a=rect(el),name=el.id||el.textContent
         if(a.width<40||a.height<40||a.top<0||a.left<0||a.right>innerWidth||a.bottom>innerHeight||
            document.elementFromPoint(a.x+a.width/2,a.y+a.height/2)?.closest('#stick,button')!==el)
           errors.push('unreachable '+name)
         for(const other of list.slice(i+1)){
           const b=rect(other)
           if(a.left<b.right&&b.left<a.right&&a.top<b.bottom&&b.top<a.bottom)
             errors.push(name+' overlaps '+(other.id||other.textContent))
         }
       }
       return errors
     },size)
     console.log(width,height,size,issues)
     if(issues.length)process.exitCode=1
   }
 }
}finally{await browser.close()}
