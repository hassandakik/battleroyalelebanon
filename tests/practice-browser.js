// Exercise the actual journal and audio graph without a microphone, speakers
// or network access. Playwright serves the modules in an isolated origin.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox']})
try{
 const context=await browser.newContext()
 await context.route('**/*',route=>{
   const path=new URL(route.request().url()).pathname
   if(path==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Practice</title>'})
   if(['/effects.js','/callouts.js','/practice.js','/round.js'].includes(path))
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
 const field=await pages[0].evaluate(async()=>{
   const {effects}=await import('/effects.js')
   async function render(type){
     let ctx
     window.AudioContext=class extends OfflineAudioContext{
       constructor(){super(2,24000,48000);ctx=this}
     }
     const volume={value:'80'},mixer=effects(volume,{})
     mixer.start(-1)
     const s={state:{shots:0,hp:100,reload:0}}
     const car=type==='car'?{kind:'Car',speed:10}:null
     const rain=type==='rain'||type==='mute'?1:0
     mixer.explore(.01,0,true,s,car,rain)
     if(type==='combat'){s.state.shots=1;s.state.hp=80}
     mixer.explore(.1,0,true,s,car,rain)
     if(type==='mute'){volume.value='0';volume.oninput()}
     const b=await ctx.startRendering(),left=b.getChannelData(0)
     return Math.sqrt(left.reduce((sum,n)=>sum+n*n,0)/left.length)
   }
   const values={}
   for(const type of ['calm','rain','car','combat','mute'])values[type]=await render(type)
   return values
 })
 console.log('Field RMS',field)
 assert.ok(field.calm>0&&field.rain>field.calm&&field.car>field.calm&&field.combat>field.calm)
 assert.equal(field.mute,0)
 const charge=await pages[0].evaluate(async()=>{
   const {effects}=await import('/effects.js')
   async function listen(yaw,paused=false,kind='warning'){
     let ctx,warnings=0
     window.AudioContext=class extends OfflineAudioContext{
       constructor(){super(2,24000,48000);ctx=this}
       createBufferSource(){
         const node=super.createBufferSource(),start=node.start.bind(node)
         node.start=()=>{if(node.buffer.duration===.38)warnings++;start()}
         return node
       }
     }
     const mixer=effects({value:'100'},{}),camera={position:{x:0,z:0},rotation:{y:yaw}}
     const target={timer:31,hp:66,distance:6,angle:Math.PI/2+yaw,warning:kind==='warning'}
     const combat={state:{shots:0,hp:100,reload:0},targets:[target]}
     mixer.start(-1)
     for(;target.timer>0;target.timer--)mixer.explore(1/60,0,true,combat,null,0,camera)
     if(kind==='impact'){
       combat.state.hp-=16;target.wound=42
       mixer.explore(1/60,0,true,combat,null,0,camera)
     }
     if(paused)mixer.pause()
     const b=await ctx.startRendering()
     return {warnings,rms:[0,1].map(i=>Math.sqrt(b.getChannelData(i).reduce((n,x)=>n+x*x,0)/b.length))}
   }
   return [await listen(0),await listen(Math.PI),await listen(0,true),
     await listen(0,false,'covered'),await listen(0,false,'impact'),await listen(Math.PI,false,'impact')]
 })
 console.log('Drone warning',charge)
 assert.deepEqual(charge.map(x=>x.warnings),[1,1,1,0,0,0])
 assert.ok(charge[4].rms[1]>3*charge[4].rms[0]&&charge[5].rms[0]>3*charge[5].rms[1])
 assert.ok(charge[0].rms[1]>3*charge[0].rms[0]&&charge[1].rms[0]>3*charge[1].rms[1])
 assert.deepEqual(charge[2].rms,[0,0])
 const speech=await pages[0].evaluate(async()=>{
   const {callouts}=await import('/callouts.js')
   const clips=[],level={value:'40'},caption={}
   let stops=0
   // Supply a fake backend. This verifies language selection and controls,
   // never the availability, pronunciation or quality of an actual voice.
   window.SpeechSynthesisUtterance=class {constructor(text){this.text=text}}
   const fake={getVoices:()=>[{lang:'ar-LB',localService:false},{lang:'ar-LB',localService:true}],
     addEventListener(){},cancel(){stops++},speak(msg){clips.push(msg)}}
   const cues=callouts({value:'voice'},caption,{},fake,level)
   cues.update({mode:'Royale',t:2},{hp:100,chute:true,y:12})
   level.value='0';level.oninput()
   cues.update({mode:'Royale',t:60,radius:1},{hp:95,y:0,x:2,z:0})
   return {clips,stops,caption:caption.textContent}
 })
 assert.equal(speech.clips.length,1)
 assert.equal(speech.clips[0].volume,.4)
 assert.equal(speech.clips[0].voice.localService,true)
 assert.equal(speech.stops,1)
 assert.match(speech.caption,/الدائرة/)
}finally{await browser.close()}
