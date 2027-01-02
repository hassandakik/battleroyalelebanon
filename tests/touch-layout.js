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
   // Every size as it ships, then with faded buttons and the largest free
   // space at both screen edges.
   for(const [width,height] of [[w,h],[h,w]])for(const size of ["Standard","Compact","Large"])for(const edges of [0,60]){
     await page.setViewportSize({width,height})
     const issues=await page.evaluate(({size,edges})=>{
       document.getElementById("touchSize").value=size
       document.getElementById("touchContrast").value="Strong"
       for(const side of ['left','right'])document.documentElement.style.setProperty('--free-'+side,edges+'px')
       document.documentElement.style.setProperty('--touch-alpha',edges?'.3':'1')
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
       if(edges){
         const strip=Math.max(0,Math.min(edges,innerHeight<=540?Math.min((innerWidth-536)/4,innerWidth*.07):innerWidth*(innerWidth>480?.07:.04)))
         for(const id of ['stick','jump','trigger']){
           const a=rect(document.getElementById(id))
           if(a.left<strip-.5||a.right>innerWidth-strip+.5)errors.push(id+' in the free edge space')
           if(getComputedStyle(document.getElementById(id)).opacity!=='0.3')errors.push(id+' is not faded')
         }
       }
       return errors
     },{size,edges})
     console.log(width,height,size,edges?'edges':'',issues)
     if(issues.length)process.exitCode=1
   }
 }
}finally{await browser.close()}
