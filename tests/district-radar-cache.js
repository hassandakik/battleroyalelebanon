// Exercise production navigation on a real canvas with a controlled map.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {createServer} from 'vite'

const server=await createServer({server:{host:'127.0.0.1',port:0}})
await server.listen()
let browser
try{
 browser=await chromium.launch({executablePath:process.env.CHROME})
 const page=await browser.newPage()
 await page.route('**/radar-cache.html',route=>route.fulfill({
   contentType:'text/html',body:'<canvas id="radar" width="256" height="256"></canvas><b id="address"></b><button id="use"></button><div id="mobile"></div>'
 }))
 await page.goto(server.resolvedUrls.local[0]+'radar-cache.html')
 const result=await page.evaluate(async()=>{
   const {navigation}=await import('/src/atlas.js')
   const canvas=document.getElementById('radar'),g=canvas.getContext('2d'),clear=g.clearRect.bind(g)
   let draws=0,planner=0
   g.clearRect=(...args)=>{draws++;clear(...args)}
   const origin={x:0,z:0},p={x:0,z:0},door={open:false}
   const site={region:{height:()=>2,inside:()=>true,roadIds:()=>[],head:{mx:10000,mz:10000,north:34,west:35}},where:()=>origin,
     nearest:()=>({place:{name:'Sidon'},d:0,dx:0,dz:0})}
   const view=navigation(site,{nearby:()=>door},()=>true)
   const camera={rotation:{y:0},projectionMatrix:{elements:[2]}}
   let zone={x:0,z:0,r:100,to:{x:30,z:0,r:50}}
   let plane={start:{x:-100,z:-40},end:{x:200,z:100}}
   let pin={x:-10,z:60,color:'#ffdf73',r:9},ally={x:20,z:10,color:'#41ffe2',r:7}
   window.brlPlan=()=>{planner++;return pin&&{...pin}}
   const frame=()=>view(p,camera,zone,ally?[{...ally}]:[],false,plane)
   frame()
   const initial=canvas.toDataURL()
   door.open=true
   for(let i=0;i<120;i++)frame()
   const steady={draws,planner,hint:document.getElementById('use').textContent,unchanged:initial===canvas.toDataURL()}
   const cases=[]
   for(const change of [
     ()=>zone.r-=10,()=>zone.to.x+=40,()=>ally.r+=3,()=>ally.color='#ffe14d',
     ()=>pin.z+=40,()=>plane.end.z-=100,()=>{plane=null},()=>{zone=null},
     ()=>{pin=null},()=>{ally=null},()=>{origin.x+=100},()=>{p.x+=4},
     ()=>{camera.rotation.y+=.5},()=>{camera.projectionMatrix.elements[0]=3}
   ]){
     const before=draws,pixels=canvas.toDataURL()
     change();frame()
     cases.push({draws:draws-before,changed:pixels!==canvas.toDataURL()})
   }
   const before=draws
   p.x+=.005;frame()
   return {steady,cases,jitter:draws-before,address:document.getElementById('address').textContent}
 })
 console.log(JSON.stringify(result))
 assert.deepEqual(result.steady,{draws:1,planner:121,hint:'Close',unchanged:true})
 assert.ok(result.cases.every(row=>row.draws===1))
 // These two frames change map coordinates on uniformly colored terrain.
 assert.ok(result.cases.every((row,i)=>i===10||i===11||row.changed))
 assert.equal(result.jitter,0)
 assert.match(result.address,/35\.0104/)
 if(process.env.OUT)await page.locator('#radar').screenshot({path:process.env.OUT+'/district-radar-cache.png'})
}finally{await browser?.close();await server.close()}
