import {chromium} from 'playwright'
import assert from 'node:assert/strict'

const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox']})
try{
 const page=await browser.newPage({viewport:{width:512,height:512}})
 await page.route('**/*',route=>route.request().url().endsWith('/district-radar.js')
   ?route.fulfill({path:'src/district-radar.js',contentType:'text/javascript'})
   :route.fulfill({body:'<body style="margin:0;background:#162a30">',contentType:'text/html'}))
 await page.goto('http://localhost/')
 const rows=await page.evaluate(async()=>{
   const {districtRadar}=await import('/district-radar.js')
   const rows=[]
   for(const s of [2,4])for(const unsafe of [true,false]){
     const canvas=document.createElement('canvas')
     canvas.width=canvas.height=256;canvas.style.borderRadius='50%'
     document.body.append(canvas)
     const g=canvas.getContext('2d'),p={x:215,z:-213}
     const point=(x,z,r)=>({x:p.x+x*s,z:p.z+z*s,r:r*s})
     const zone=unsafe?{...point(-200,0,20),to:point(-200,0,12)}:{...point(0,0,120),to:point(0,-85,20)}
     const marks=[{...point(230,0,1),color:'#41ffe2'},{...point(0,50,1),r:7,color:'#ffda32'}]
     function draw(yaw){
       g.fillStyle='#183944';g.fillRect(0,0,256,256)
       districtRadar(g,p,yaw,zone,marks,s)
       return canvas.toDataURL()
     }
     const snapshot=draw(0),rotated=draw(Math.PI/2)
     const restored=draw(0)===snapshot
     const pixel=(x,y)=>[...g.getImageData(x,y,1,1).data].slice(0,3)
     rows.push({unsafe,restored,rotates:snapshot!==rotated,identity:g.getTransform().isIdentity,
       player:pixel(128,128),arrow:unsafe?pixel(78,128):pixel(128,78),hint:pixel(238,128),
       ping:pixel(128,178),floor:pixel(160,160)})
   }
   return rows
 })
 for(const row of rows){
   assert.ok(row.restored&&row.rotates&&row.identity)
   assert.deepEqual(row.player,[255,120,53])
   assert.deepEqual(row.arrow,row.unsafe?[53,211,255]:[255,255,255])
   assert.deepEqual(row.hint,[65,255,226])
   assert.deepEqual(row.ping,[255,218,50])
   assert.equal(row.floor[0]>24,row.unsafe)
 }
 await page.screenshot({path:(process.env.OUT||'/tmp')+'/district-radar.png'})
 console.log('Both district scales passed edge, ring priority, heading and squad checks')
}finally{await browser.close()}
