import assert from 'node:assert/strict'
import {writeFile} from 'node:fs/promises'
import {chromium} from 'playwright'

const browser=await chromium.launch({executablePath:process.env.CHROME})
try{
 const page=await browser.newPage({viewport:{width:280,height:328}})
 await page.route('**/*',route=>{
   const path=new URL(route.request().url()).pathname
   if(path==='/district-radar.js')return route.fulfill({path:process.env.DISTRICT_RADAR||'src'+path,contentType:'text/javascript'})
   if(['/round.js','/radar.js'].includes(path))return route.fulfill({path:'src'+path,contentType:'text/javascript'})
   return route.fulfill({body:'<body style="margin:0;background:#071421"><canvas width="280" height="328"></canvas>',contentType:'text/html'})
 })
 await page.goto('http://localhost/')
 const result=await page.evaluate(async()=>{
   const {mapPainter}=await import('/radar.js')
   const canvas=document.querySelector('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true})
   const draw=mapPainter(canvas)
   const pixel=(x,z)=>Array.from(ctx.getImageData(Math.round(140+x*7.2),Math.round(164+z*7.2),1,1).data).slice(0,3)
   const me={team:1,x:12,z:0,yaw:0,hp:100}
   const state={mode:'Royale',t:0,radius:8,players:[me,{team:1,x:-4,z:4,hp:100},{team:2,x:4,z:4,hp:100}]}
   draw(state,me,null)
   const before=pixel(13,0),south=pixel(12,1),ally=pixel(-4,4),enemy=pixel(4,4),hazard=pixel(-14,-14),safe=pixel(-2,-2)
   me.yaw=Math.PI/2
   draw(state,me,null)
   const cached=pixel(12,1)
   state.t++
   draw(state,me,null)
   const east=pixel(13,0)
   const plain=canvas.toDataURL()
   draw(state,me,{x:-4,z:4})
   const ping=canvas.toDataURL()
   draw(state,me,null)
   const restored=canvas.toDataURL()
   draw({...state,mode:'TDM'},me,null)
   const arena=pixel(-14,-14)
   draw(state,me,{x:-4,z:4})
   return {before,south,ally,enemy,hazard,safe,cached,east,arena,marked:plain!==ping,cleared:plain===restored}
 })
 assert.deepEqual(result.south,[255,255,255])
 assert.deepEqual(result.south,result.cached)
 assert.deepEqual(result.south,result.east)
 assert.notDeepEqual(result.before,result.east)
 assert.deepEqual(result.ally,[67,255,218])
 assert.deepEqual(result.enemy,[255,128,93])
 assert.ok(result.hazard[0]>result.safe[0])
 assert.deepEqual(result.arena,result.safe)
 assert.ok(result.marked&&result.cleared)
 await page.screenshot({path:(process.env.OUT||'/tmp')+'/radar.png'})
 console.log('Radar heading, teams, hazard, ping expiry, tick cache and mode changes passed')
 const compass=await page.evaluate(async()=>{
   const {districtRadar}=await import('/district-radar.js')
   const canvas=document.querySelector('canvas')
   canvas.width=canvas.height=256
   const g=canvas.getContext('2d')
   const stroke=g.stroke.bind(g)
   let paths=0
   g.stroke=(path)=>{
     if(path instanceof Path2D)paths++
     if(path===undefined)stroke()
     else stroke(path)
   }
   const frames=[]
   for(const [yaw,halfView] of [[0,Math.PI/6],[1.21,.35],[-2.17,1.15]]){
     g.clearRect(0,0,256,256)
     g.fillStyle='#31474a';g.fillRect(0,0,256,256)
     paths=0
     districtRadar(g,{x:0,z:0},yaw,{x:40,z:0,r:120,to:{x:120,z:40,r:55}},
       [{x:70,z:-80,color:'#41ffe2'},{x:-260,z:200,color:'#ffe14d'}],2,halfView,
       {start:{x:-100,z:-80},end:{x:200,z:110}})
     frames.push({paths,png:canvas.toDataURL().split(',')[1]})
   }
   return frames
 })
 for(const [i,{png}] of compass.entries())await writeFile((process.env.OUT||'/tmp')+'/district-compass-'+i+'.png',Buffer.from(png,'base64'))
 const paths=compass.map(frame=>frame.paths)
 console.log('District compass Path2D strokes per redraw',paths)
 assert.deepEqual(paths,[4,4,4],'each redraw should stroke the rim and three tick styles')
}finally{await browser.close()}
