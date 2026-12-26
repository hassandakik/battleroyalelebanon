// Exercise the actual journal and audio graph without a microphone, speakers
// or network access. Playwright serves the three modules in an isolated origin.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox']})
try{
 const context=await browser.newContext()
 await context.route('**/*',route=>{
   const path=new URL(route.request().url()).pathname
   if(path==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Practice</title>'})
   if(['/effects.js','/practice.js','/round.js'].includes(path))
     return route.fulfill({path:'src'+path,contentType:'text/javascript'})
   return route.abort()
 })
 const pages=await Promise.all([context.newPage(),context.newPage()])
 await Promise.all(pages.map(async page=>{
   await page.goto('http://localhost/')
   await page.evaluate(async()=>{
     window.book=(await import('/practice.js')).journal()
     await book.read()
   })
 }))
 await Promise.all(pages.map(page=>page.evaluate(async()=>{
   for(let i=0;i<10;i++){
     const game={players:[{id:'You',kills:i,team:2}],mode:'TDM',winner:i%2?2:1}
     await Promise.all([book.finish(game),book.finish(game)])
   }
 })))
 const data=await pages[0].evaluate(()=>book.read())
 assert.deepEqual(data.modes.TDM,{rounds:20,wins:10,kills:90,best:9})
 assert.equal(data.xp,1700)
 assert.equal(data.history.length,5)
 await pages[0].evaluate(()=>book.reset())
 assert.equal(await pages[1].evaluate(async()=>(await book.read()).xp),0)
 console.log('Two tabs, 20 unique awards, 1700 XP, cross-tab reset passed')
 const transient=await pages[1].evaluate(async()=>{
   const put=IDBObjectStore.prototype.put
   IDBObjectStore.prototype.put=function(){this.transaction.abort()}
   try{
     const data=await book.finish({players:[{id:'You',kills:2,team:1}],mode:'FFA',winner:1})
     return [book.temporary,data.xp]
   }finally{IDBObjectStore.prototype.put=put}
 })
 assert.deepEqual(transient,[true,80])
 assert.equal(await pages[0].evaluate(async()=>(await book.read()).xp),0)
 console.log('Aborted transaction retained the session result and left the database unchanged')
 const samples=await pages[0].evaluate(async()=>{
   const {effects}=await import('/effects.js')
   async function render(x,stop=false){
     let audio
     window.AudioContext=class extends OfflineAudioContext{
       constructor(){super(2,16000,48000);audio=this}
     }
     const slider={value:'100'},notice={}
     const mixer=effects(slider,notice)
     mixer.start(0)
     const me={id:'You',x:0,z:0,hp:100,y:0}
     mixer.update({players:[me,{id:'q',x,z:0,hp:100,y:0,shot:{t:1}}],t:1},me)
     if(stop)mixer.pause()
     const buffer=await audio.startRendering()
     return [0,1].map(channel=>{
       const pcm=buffer.getChannelData(channel)
       return Math.sqrt(pcm.reduce((sum,n)=>sum+n*n,0)/pcm.length)
     })
   }
   return {left:await render(-3),right:await render(3),wall:await render(-8),open:await render(8),paused:await render(3,true)}
 })
 console.log('Channel RMS',samples)
 assert.ok(samples.left[0]>5*samples.left[1]&&samples.right[1]>5*samples.right[0])
 assert.ok(samples.open[1]>2*samples.wall[0])
 assert.deepEqual(samples.paused,[0,0])
}finally{await browser.close()}
