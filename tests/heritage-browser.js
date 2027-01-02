// The national map at Baalbek with its temples. On Medium the photo pack
// arrives after the first screen and the Temple of Jupiter is drawn in it; on
// Low, and when the pack cannot be had, the same stones keep their plain paint
// and nothing fails. The level is reached through the dev server, as in
// grade-ride.js: no fixture in the game build.
// TOUR=1 also photographs every monument near and far, and the snow line,
// into OUT (or the temp folder); ONLY=212,206 keeps it to those towns. GPU=1 runs on WebGPU and skips the pixels.
// COST=1 prints the frame time with the photos and with plain paint.
import {createServer} from 'vite'
import {chromium} from 'playwright'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import assert from 'node:assert/strict'
const gpu=process.env.GPU==='1',out=process.env.OUT||tmpdir()
const server=await createServer({server:{host:'127.0.0.1',port:0},logLevel:'error',plugins:[{
 name:'heritage-browser',
 transform(code,id){
   if(id.endsWith('/src/main.js'))return code.replace('game=actions(','window.heritageLevel=level;game=actions(')
     .replace('renderer.render(scene,camera)','renderer.render(scene,camera);window.onPaint?.()')+'\nwindow.driver=()=>({sim,input,scene,renderer,level:window.heritageLevel})'
 }
}]})
await server.listen()
const base=server.resolvedUrls.local[0]
const browser=await chromium.launch({executablePath:process.env.CHROME,args:[
 '--no-sandbox','--enable-unsafe-swiftshader',...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])
]})
// Opens an area in free play. `pack` is 'fetch', or 'refuse' to fail the request for it.
async function open(area,quality,pack='fetch'){
 const page=await browser.newPage({viewport:{width:1100,height:620}})
 const errors=[],asked=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(/invalid renderpipeline|invalid commandbuffer|arraystride|while validating|invalid shader|failed to compile|validation error|invalid_operation/i.test(m.text()))errors.push(m.text())})
 page.on('request',r=>{if(r.url().endsWith('/skins.bin'))asked.push(r.url())})
 if(pack==='refuse')await page.route('**/skins.bin',r=>r.abort())
 await page.addInitScript(quality=>localStorage.setItem('brl.preferences.1',JSON.stringify({period:'Noon',quality,fieldVolume:'0',weather:'Clear',viewMode:'First person'})),quality)
 await page.goto(base+'?area='+area)
 await page.waitForSelector('#start:enabled',{timeout:240000})
 assert.match(await page.textContent('#info'),gpu?/WebGPU/:/WebGL 2/)
 assert.match(await page.textContent('#info'),new RegExp(quality))
 await page.click('#start')
 await page.waitForSelector('#hud:not([hidden])')
 return {page,errors,asked}
}
// Stands at local (u,v) of a monument, h over the ground there, looking at
// its local (lu,lv), lh over the ground at its middle. Resolves once its
// textured mesh is in the scene, with that mesh's triangle count.
async function stand(page,id,[u,v,h],[lu,lv,lh]){
 const place=()=>page.evaluate(({id,u,v,h,lu,lv,lh})=>{
   const {sim,input,level,scene}=driver(),o=level.site.where(),s=level.site.region.sites.find(s=>s.id===id)
   const c=[1,0,-1,0][s.turn],q=[0,1,0,-1][s.turn],at=(a,b)=>[s.x+a*c+b*q-o.x,s.z-a*q+b*c-o.z]
   const [x,z]=at(u,v),[tx,tz]=at(lu,lv),[cx,cz]=at(0,0),y=level.bed(x,z)+h,ty=level.bed(cx,cz)+lh
   sim.teleport({x,y,z})
   input.clear(true);input.nudge(Math.atan2(x-tx,z-tz),Math.atan2(ty-y-1.6,Math.hypot(tx-x,tz-z)))
   let found=0
   scene.traverse(m=>{
     if(!m.userData.skinned||found)return
     m.geometry.boundingBox||m.geometry.computeBoundingBox()
     const b=m.geometry.boundingBox,p=m.parent.position
     if(cx>p.x+b.min.x-1&&cx<p.x+b.max.x+1&&cz>p.z+b.min.z-1&&cz<p.z+b.max.z+1)found=m.geometry.index.count/3
   })
   return found
 },{id,u,v,h,lu,lv,lh})
 let triangles=0
 for(let i=0;i<200&&!triangles;i++){triangles=await place();await page.waitForTimeout(250)}
 assert.ok(triangles>0,id+' was not drawn')
 for(let i=0;i<8;i++){await place();await page.waitForTimeout(250)}
 return triangles
}
// How busy the middle of the picture is: the mean step in brightness from
// one pixel to the next across a 240 pixel square. Block courses are busy.
const busy=page=>page.evaluate(()=>new Promise(done=>{
 window.onPaint=()=>{
   window.onPaint=null
   const from=driver().renderer.domElement,c=document.createElement('canvas');c.width=c.height=240
   const g=c.getContext('2d');g.drawImage(from,from.width/2-120,from.height/2-120,240,240,0,0,240,240)
   const d=g.getImageData(0,0,240,240).data,light=k=>d[k]*.3+d[k+1]*.6+d[k+2]*.1
   let sum=0,mean=0
   for(let y=0;y<240;y++)for(let x=0;x<239;x++){const k=(y*240+x)*4;sum+=Math.abs(light(k)-light(k+4));mean+=light(k)}
   done({step:sum/(240*239),mean:mean/(240*239)})
 }
}))
// Where, 115 m out, the ground hides least of a monument: the direction whose
// sight line to it clears the terrain by most. Local (u,v) and eye height.
const rise=(page,id,lh)=>page.evaluate(({id,lh})=>{
 const {level}=driver(),o=level.site.where(),s=level.site.region.sites.find(s=>s.id===id)
 const c=[1,0,-1,0][s.turn],q=[0,1,0,-1][s.turn],at=(a,b)=>[s.x+a*c+b*q-o.x,s.z-a*q+b*c-o.z]
 const [cx,cz]=at(0,0),ty=level.bed(cx,cz)+lh
 let best=null
 for(let k=0;k<24;k++){
   const a=k/24*2*Math.PI,u=115*Math.sin(a),v=115*Math.cos(a),[x,z]=at(u,v),y=level.bed(x,z)+13.6
   let room=Infinity
   for(let i=1;i<24;i++){const t=i/24;room=Math.min(room,y+(ty-y)*t-level.bed(x+(cx-x)*t,z+(cz-z)*t))}
   if(!best||room>best.room)best={u,v,room}
 }
 return [best.u,best.v,12]
},{id,lh})
const photos=page=>page.evaluate(()=>import('/src/skin.js').then(m=>m.skinned()))
// The west face of the podium, from nine metres.
const wall=[[-24.5,-1,1.4],[-15.5,-1,2.2]]
try{
 // Medium: the pack is asked for once, after the first screen, and the temple wears it.
 {
   const {page,errors,asked}=await open(212,'Medium')
   await page.waitForFunction(()=>import('/src/skin.js').then(m=>m.skinned()),null,{timeout:120000})
   assert.equal(asked.length,1,'the pack is fetched once')
   const triangles=await stand(page,'jupiter',[6,34,2],[0,-3,14])
   assert.ok(triangles>1000&&triangles<9000,'temple triangles: '+triangles)
   assert.match(await page.textContent('#address'),/^Temple of Jupiter · Baalbek · .*معبد جوبيتر · بعلبك.* · 34\.00\d\d \/ 36\.20\d\d$/)
   await page.screenshot({path:join(out,'heritage-jupiter-medium.png')})
   // Close to the podium wall, then the same wall with the photos switched off.
   await stand(page,'jupiter',...wall)
   if(!gpu){
     const worn=await busy(page)
     await page.evaluate(()=>import('/src/skin.js').then(m=>m.wear(false)))
     await page.waitForTimeout(600)
     const plain=await busy(page)
     await page.evaluate(()=>import('/src/skin.js').then(m=>m.wear(true)))
     console.log('podium wall on Medium',JSON.stringify({worn,plain}))
     assert.ok(worn.step>plain.step*1.6&&worn.step>1.2,'the wall shows its photo: '+JSON.stringify({worn,plain}))
     // The photo keeps the paint's brightness: it is divided by its own average.
     assert.ok(Math.abs(worn.mean-plain.mean)<plain.mean*.2,'the photo keeps the tone: '+JSON.stringify({worn,plain}))
   }
   if(process.env.COST==='1'){
     // The mean frame time with the photos and with plain paint, twice each, from two places.
     const pace=()=>page.evaluate(()=>new Promise(done=>{
       const gaps=[];let last=performance.now();const until=last+6000
       requestAnimationFrame(function frame(now){
         gaps.push(now-last);last=now
         if(now<until)return requestAnimationFrame(frame)
         gaps.shift();done(+(gaps.reduce((a,b)=>a+b,0)/gaps.length).toFixed(1))
       })
     }))
     const set=on=>page.evaluate(on=>import('/src/skin.js').then(m=>m.wear(on)),on)
     for(const [name,view] of [['podium wall',wall],['whole temple',[[6,34,2],[0,-3,14]]]]){
       await stand(page,'jupiter',...view)
       const row={}
       for(const [label,on] of [['photos',true],['paint',false],['photos again',true],['paint again',false]]){await set(on);await page.waitForTimeout(500);row[label]=await pace()}
       await set(true)
       console.log('frame ms, '+name,JSON.stringify(row))
     }
     await stand(page,'jupiter',...wall)
   }
   await page.screenshot({path:join(out,'heritage-wall-medium.png')})
   assert.deepEqual(errors,[])
   await page.close()
 }
 // Low: no pack is asked for, and the temple stands in plain paint.
 {
   const {page,errors,asked}=await open(212,'Low')
   await stand(page,'jupiter',...wall)
   assert.equal(await photos(page),false)
   assert.equal(asked.length,0,'Low does not ask for the pack')
   if(!gpu){
     const plain=await busy(page)
     console.log('podium wall on Low',JSON.stringify(plain))
     assert.ok(plain.step<1.2&&plain.mean>40,'plain paint on Low: '+JSON.stringify(plain))
   }
   await page.screenshot({path:join(out,'heritage-wall-low.png')})
   assert.deepEqual(errors,[])
   await page.close()
 }
 // Medium without the file: the request fails, the paint stays and nothing else does.
 {
   const {page,errors,asked}=await open(212,'Medium','refuse')
   const triangles=await stand(page,'jupiter',...wall)
   assert.ok(triangles>1000)
   assert.equal(asked.length,1);assert.equal(await photos(page),false)
   if(!gpu){
     const plain=await busy(page)
     assert.ok(plain.step<1.2&&plain.mean>40,'plain paint without the pack: '+JSON.stringify(plain))
   }
   assert.deepEqual(errors.filter(e=>!/ERR_FAILED|Failed to load resource/.test(e)),[])
   await page.close()
 }
 if(process.env.TOUR==='1'){
   const tour=[
     [212,['jupiter',[10,36,2],[0,-3,13],'near'],['jupiter',[50,-100,8],[0,-3,10],'far'],['bacchus',[13,46,2],[0,0,9],'near'],['bacchus',[60,100,10],[0,0,8],'far']],
     [201,['pigeon',[-2,62,5],[-8,0,14],'near'],['pigeon',[30,150,8],[-8,0,14],'far']],
     [214,['cedars',[8,44,3],[0,0,8],'near'],['cedars',[-50,120,25],[0,0,6],'far']],
     [207,['byblos',[-24,46,4],[0,0,6],'near'],['byblos',[70,110,16],[0,0,6],'far'],['mseilha',[6,40,3],[0,0,12],'near'],['mseilha',[-60,110,14],[0,0,10],'far']],
     [209,['sidon',[44,34,5],[0,4,6],'near'],['sidon',[100,100,14],[0,14,6],'far']],
     [219,['beaufort',[-26,48,5],[0,0,8],'near'],['beaufort',null,[0,0,6],'far']],
     [210,['tyre',[-5,52,2],[0,0,8],'near'],['tyre',[-60,100,12],[0,0,8],'far']],
     [222,['tibnin',[-30,58,5],[0,0,8],'near'],['tibnin',[80,120,22],[0,0,6],'far']],
     [206,['harissa',[-14,36,3],[0,0,13],'near'],['harissa',null,[0,0,12],'far']],
     [208,['tripoli',[-40,62,5],[0,0,8],'near'],['tripoli',null,[0,0,6],'far']]
   ]
   const only=process.env.ONLY?.split(',').map(Number)
   for(const [area,...views] of tour){
     if(only&&!only.includes(area))continue
     const {page,errors}=await open(area,'Medium')
     await page.waitForFunction(()=>import('/src/skin.js').then(m=>m.skinned()),null,{timeout:120000})
     for(const [id,from,to,name] of views){
       await stand(page,id,from||await rise(page,id,to[2]),to)
       await page.waitForTimeout(1500)
       const file=join(out,'tour-'+id+'-'+name+'.png')
       await page.screenshot({path:file})
       console.log(file,await page.textContent('#address'))
     }
     if(area===214){
       // The snow line above Bsharri: from the last bare slope up into the white.
       await page.evaluate(async()=>{
         const {sim,input,level}=driver(),{snowy}=await import('/src/land.js'),o=level.site.where(),r=level.site.region
         let best=null
         for(let x=-1400;x<=1400;x+=20)for(let z=-1400;z<=1400;z+=20){
           const u=x+o.x,v=z+o.z,h=r.height(u,v)
           if(snowy(u,v,h)||!r.inside(u,v))continue
           // Bare ground with snow sixty metres further up the slope.
           const gx=r.height(u+20,v)-r.height(u-20,v),gz=r.height(u,v+20)-r.height(u,v-20),g=Math.hypot(gx,gz)
           if(g<2)continue
           const ux=gx/g,uz=gz/g
           if(!snowy(u+60*ux,v+60*uz,r.height(u+60*ux,v+60*uz)))continue
           const d=Math.hypot(x,z)
           if(!best||d<best.d)best={d,x,z,ux,uz}
         }
         window.snowView=best
         const y=level.bed(best.x,best.z)+14
         sim.teleport({x:best.x,y,z:best.z});input.clear(true);input.nudge(Math.atan2(-best.ux,-best.uz),-.12)
       })
       for(let i=0;i<24;i++){
         await page.evaluate(()=>{const {sim,input,level}=driver(),b=window.snowView;sim.teleport({x:b.x,y:level.bed(b.x,b.z)+14,z:b.z});input.clear(true);input.nudge(Math.atan2(-b.ux,-b.uz),-.12)})
         await page.waitForTimeout(300)
       }
       const file=join(out,'tour-snowline.png')
       await page.screenshot({path:file})
       console.log(file,await page.textContent('#address'))
     }
     assert.deepEqual(errors,[])
     await page.close()
   }
 }
 console.log('heritage browser test passed')
}finally{
 await browser.close()
 await server.close()
}
