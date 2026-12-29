import {createServer} from 'vite'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
const server=await createServer({server:{host:'127.0.0.1',port:0},optimizeDeps:{include:['three/webgpu','three/tsl']}})
await server.listen()
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox']})
try{
 const page=await browser.newPage({viewport:{width:768,height:768}})
 await page.route('**/inspect.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><body style="margin:0"></body>'}))
 await page.goto(server.resolvedUrls.local[0]+'inspect.html')
 const stats=await page.evaluate(async()=>{
   const {country,fetchRegion}=await import('/src/region.js')
   const data=await fetchRegion(),level=country(data,0),home=data.spots[0]
   const i=Math.round((home.x+1280)/256),j=Math.round(home.z/256)
   const pos={x:i*256-home.x,z:j*256-home.z}
   pos.y=level.ground(pos.x,pos.z)
   const proto=CanvasRenderingContext2D.prototype,rect=proto.fillRect,put=proto.putImageData
   let fills=0,tintFills=0,tintUploads=0
   proto.fillRect=function(...args){
     if(this.canvas.width===512)fills++
     if(this.canvas.width===33)tintFills++
     return rect.apply(this,args)
   }
   proto.putImageData=function(...args){
     if(this.canvas.width===33)tintUploads++
     return put.apply(this,args)
   }
   const show=level.viewer({stream(){}}),start=performance.now()
   let chunks
   for(let tick=0;tick<90;tick++)chunks=show(pos,'Low')
   const ms=performance.now()-start
   proto.fillRect=rect;proto.putImageData=put
   const canvas=document.createElement('canvas')
   canvas.width=canvas.height=1024
   canvas.style.width='768px'
   document.body.append(canvas)
   const g=canvas.getContext('2d')
   let painted=0
   level.scene.traverse(o=>{
     if(o.geometry?.attributes.position.count!==65*65||o.material.map?.image.width!==512)return
     const x=o.parent.position.x-pos.x,z=o.parent.position.z-pos.z
     if(![-256,0].includes(x)||![-256,0].includes(z))return
     painted++
     g.drawImage(o.material.map.image,512+x*2,512+z*2)
   })
   // Compare actual joins with internal 16 m block boundaries and their neighbours.
   const pixels=g.getImageData(0,0,1024,1024).data
   let join=0,blocks=0,interior=0
   for(let y=0;y<1024;y++)for(let x=32;x<1024;x+=32){
     for(const [k,d] of [[4*(y*1024+x),4],[4*(x*1024+y),4096]]){
       const delta=k=>Math.abs(pixels[k]-pixels[k-d])
       if(x===512)join+=delta(k)
       blocks+=delta(k)
       interior+=delta(k+8*d)
     }
   }
   return {chunks,ms,painted,fills,tintFills,tintUploads,join:join/2048,blocks:blocks/(31*2048),interior:interior/(31*2048)}
 })
 console.log(stats)
 await page.screenshot({path:(process.env.OUT||'/tmp')+'/terrain-paint.png'})
 assert.equal(stats.painted,4)
 assert.ok(stats.fills<=stats.chunks*2)
 assert.ok(stats.join<3&&stats.blocks<stats.interior+1)
 if(process.env.BASELINE!=='1'){
   assert.equal(stats.tintFills,0,'terrain tint must avoid per-texel canvas draws')
   assert.equal(stats.tintUploads,stats.fills,'upload tint once per painted terrain tile')
 }
}finally{await browser.close();await server.close()}
