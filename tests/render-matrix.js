import {createServer} from 'vite'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {dropMist,dropView} from '../src/drill.js'
const gpu=process.env.GPU==='1',out=(process.env.OUT||'/tmp')+'/BRL-'+(gpu?'gpu':'gl')
mkdirSync(out,{recursive:true})
const server=await createServer({server:{host:'127.0.0.1',port:0},optimizeDeps:{include:['three/webgpu','three/tsl']}})
await server.listen()
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:[
 '--no-sandbox','--enable-unsafe-swiftshader',...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])
]})
try{
 const page=await browser.newPage({viewport:{width:480,height:300}})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(m.type()==='error'||/validation error|invalid shader|failed to compile|destroyed texture|invalid_operation|deleted object/i.test(m.text()))errors.push(m.text())})
 if(process.env.CONTACT_TRACE==='1')await page.addInitScript(()=>{
   window.contactShaders=[]
   const record=source=>{
     if(/2\.7,\s*4\.0,\s*2\.7/.test(source))window.contactShaders.push(source)
   }
   const gl=WebGL2RenderingContext.prototype,shader=gl.shaderSource
   gl.shaderSource=function(target,source){record(source);return shader.call(this,target,source)}
   if(window.GPUDevice){
     const gpu=GPUDevice.prototype,module=gpu.createShaderModule
     gpu.createShaderModule=function(options){record(options.code);return module.call(this,options)}
   }
 })
 await page.route('**/inspect.html',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'}))
 await page.goto(server.resolvedUrls.local[0]+'inspect.html')
 const road=process.argv.includes('--road')
 const coast=process.argv.includes('--descent'),south=coast||process.argv.includes('--south')
 const headland=process.argv.includes('--headland')
 const rebase=process.argv.includes('--shadow-recenter')
 const lightingCycle=process.argv.includes('--streamed-light-cycle')
 const streamedExposure=process.argv.includes('--streamed-ground-ao')
 const roadDusk=process.argv.includes('--road-dusk')
 const roadJoin=process.argv.includes('--road-join')||roadDusk,nationalRoad=roadJoin&&process.argv.includes('--national')
 const wetSeam=process.argv.includes('--wet-seam')
 const shadowEdge=process.argv.includes('--shadow-edge')
 const stairContact=process.argv.includes('--stair-contact')
 const dryShop=process.argv.includes('--shop-floor')
 const grazing=process.argv.includes('--grazing-pavement')
 const pavement=process.argv.includes('--wet-pavement')
 const plaster=process.argv.includes('--plaster-weather')
 const chute=process.argv.includes('--chute-approach')
 const storm=process.argv.includes('--storm-descent')
 const area=roadJoin?(nationalRoad?-12:-3):headland?-3-Number(process.env.TOWN):south||rebase||lightingCycle||streamedExposure||wetSeam?-3:road||process.argv.includes('--stream')||process.argv.includes('--streets')?-2:Number(process.env.AREA??(plaster||pavement||shadowEdge||stairContact||dryShop||grazing?0:storm||chute?12:process.argv.includes('--incline')?14:-1))
 const drones=process.argv.includes('--drones')
 const backend=await page.evaluate(async ([mode,...opts])=>(await import('/tests/studio.js'))[mode](...opts),[drones?'sentries':'inspect',gpu,area,!process.argv.includes('--deck')&&!roadDusk,nationalRoad])
 console.log(backend);assert.equal(backend.gpu,gpu)
 async function capture(label,options){
   const state=await page.evaluate(o=>window.inspectFrame(o),options)
   const shot=await page.screenshot({path:out+'/'+label+'.png'})
   assert.ok(shot.length>1700,label)
   return {shot,state}
 }
 async function difference(shot,land){
   return await page.evaluate(async images=>{
       const buffers=await Promise.all(images.map(async b=>{
         const img=new Image()
         img.src='data:image/png;base64,'+b
         await img.decode()
         const c=document.createElement('canvas')
         c.width=480;c.height=300
         const g=c.getContext('2d')
         g.drawImage(img,0,0)
         return g.getImageData(120,80,240,120).data
       }))
       const [a,b]=buffers
       let count=0
       for(let k=0;k<a.length;k+=4)if(Math.abs(a[k]-b[k])+Math.abs(a[k+1]-b[k+1])+Math.abs(a[k+2]-b[k+2])>12)count++
       return count
     },[shot,land].map(b=>b.toString('base64')))
 }
 async function weatherCycles(){
 const cycle=await page.evaluate(async()=>{
    const frame=window.inspectFrame,out=[]
    frame({period:'Noon',weather:'Clear'})
    for(let k=0;k<2;k++){
      for(let i=1;i<=120;i++){
        const r=frame({period:'Cycle',weather:'Changing',dt:2})
        if(i===16||i===32){
          const pause=frame({period:'Cycle',weather:'Changing',dt:0})
          if(JSON.stringify(pause)!==JSON.stringify(r))throw Error('pause changed state')
        }
        if(i%12===0)await new Promise(requestAnimationFrame)
        out.push(r)
      }
    }
    return out
 })
 assert.equal(cycle.length,240)
 for(const key of ['textures','geometries'])assert.equal(cycle.at(-1)[key],cycle[119][key])
 assert.ok(cycle.some(x=>x.rain>.98)&&cycle.some(x=>x.mist>.98))
 assert.ok(Math.abs(cycle.at(-1).hour-12)<.001)
 assert.deepEqual(errors,[])
 console.log('Two full weather cycles passed',cycle.at(-1))
 }
 if(grazing){
   const sample=async(name,options)=>{
     const state=await page.evaluate(o=>window.grazingPavement(o),options)
     assert.deepEqual(state.size,[256,256])
     assert.equal(state.bytes,65536)
     const shot=await page.screenshot({path:out+'/grazing-'+name+'.png'})
     const contrast=await page.evaluate(async bytes=>{
       const img=new Image();img.src='data:image/png;base64,'+bytes;await img.decode()
       const c=document.createElement('canvas');c.width=480;c.height=300
       const g=c.getContext('2d');g.drawImage(img,0,0)
       const data=g.getImageData(150,148,180,8).data
       let total=0
       for(let y=0;y<8;y++)for(let x=1;x<180;x++){
         const k=(y*180+x)*4+1
         total+=Math.abs(data[k]-data[k-4])
       }
       return total/(8*179)
     },shot.toString('base64'))
     return {shot,contrast,...state}
   }
   for(const weather of ['Clear','Rain'])for(const distance of [20,36]){
     const name=weather+'-'+distance
     const baseline=await sample(name+'-base',{distance,weather,control:true})
     const final=await sample(name,{distance,weather})
     console.log(name,{baseline:baseline.contrast,filtered:final.contrast,anisotropy:final.anisotropy})
     assert.ok(final.contrast>baseline.contrast+.08,'grazing detail should survive mip filtering')
     const repeat=await sample(name+'-repeat',{distance,weather})
     assert.ok(final.shot.equals(repeat.shot),'fixed camera texture must be stable')
   }
   assert.deepEqual(errors,[])
 }else if(dryShop){
   const sample=async(name,options)=>{
     const state=await page.evaluate(opts=>window.shopFloor(opts),options)
     assert.equal(state.rain,1)
     return page.screenshot({path:out+'/shop-'+name+'.png'})
   }
   for(const period of ['Noon','Night']){
     for(const [name,z] of [['inside',.3],['outside',5]]){
       const opts={period,z}
       const rain=await sample(period+'-'+name,opts)
       const dry=await sample(period+'-'+name+'-dry',{...opts,dry:true})
       const changed=await difference(rain,dry)
       console.log({period,name,changed})
       if(name==='inside')assert.ok(rain.equals(dry),'sheltered shop floor shows wet shading')
       else assert.ok(changed>200,'the exposed pavement must still get wet')
       const boots=await sample(period+'-'+name+'-boots',{...opts,boots:true})
       const noContact=await sample(period+'-'+name+'-no-contact',{...opts,boots:true,contact:false})
       assert.ok(await difference(boots,noContact)>30,'the doorway route must retain boot contacts')
     }
   }
   assert.deepEqual(errors,[])
 }else if(stairContact){
   // Actual fifth tread in the district shop, with two views of the
   // same planted pose. Isolate ambient contact from sun shadows.
   const pose={root:[3.8,.8,-.44],outfit:'Cedar',frameTime:0,period:'Dawn',tier:'Low',shadow:false}
   for(const [name,height] of [['low',1.47],['high',2.17]]){
     const view={...pose,eye:[4.53,height,.73],target:[3.8,.86,-.44]}
     const on=await capture('stair-'+name,view)
     const off=await capture('stair-'+name+'-off',{...view,contact:false})
     const changed=await difference(on.shot,off.shot)
     console.log(name,{changed})
     assert.ok(changed>30,'stair tread must receive the boot shadow')
     assert.deepEqual(on.state,off.state)
     const airborne={...view,root:[3.8,1.8,-.44],air:true}
     const jump=await capture('stair-'+name+'-jump',airborne)
     const jumpOff=await capture('stair-'+name+'-jump-off',{...airborne,contact:false})
     assert.ok(jump.shot.equals(jumpOff.shot),'airborne feet should not shade the steps in this view')
     const restored=await capture('stair-'+name+'-restored',view)
     assert.ok(restored.shot.equals(on.shot),'step contact must restore')
   }
   assert.deepEqual(errors,[])
 }else if(shadowEdge){
   const sample=async(offset,shadow=true)=>{
     const frame=await page.evaluate(opts=>window.streetShadowEdge(opts),{offset,shadow})
     assert.deepEqual(frame.size,[1024,1024])
     const shot=await page.screenshot({path:out+'/edge-'+offset+(shadow?'':'-off')+'.png'})
     const luma=await page.evaluate(async bytes=>{
       const img=new Image();img.src='data:image/png;base64,'+bytes;await img.decode()
       const ctx=document.createElement('canvas').getContext('2d')
       ctx.canvas.width=480;ctx.canvas.height=300
       ctx.drawImage(img,0,0)
       const data=ctx.getImageData(236,146,8,8).data
       return data.reduce((sum,n,i)=>sum+(i%4===1?n:0),0)/64
     },shot.toString('base64'))
     return {...frame,luma}
   }
   const unshadowed=(await sample(0,false)).luma
   const offsets=[0,24,26,28,30,32]
   const contrast=[]
   for(const offset of offsets){
     const {uv,luma}=await sample(offset)
     assert.ok(Math.abs(uv-(.5-offset/60))<.001)
     contrast.push(unshadowed-luma)
   }
   console.log({offsets,unshadowed,contrast})
   const [center,inner,outer,nearEdge,boundary,outside]=contrast
   assert.ok(center>4&&Math.abs(center-inner)<1,'interior shadow lost contrast')
   assert.ok(outer<center*.9&&outer>center*.5&&nearEdge<outer&&nearEdge>center*.1,'outer band must fade gradually')
   assert.ok(Math.abs(boundary)<1&&Math.abs(outside)<1,'edge must blend into the unshadowed street')
   assert.deepEqual(errors,[])
 }else if(roadDusk){
   const results=[]
   for(const weather of ['Clear','Rain'])for(const ticks of [0,80,145,205]){
     const frames=[]
     let state,ids
     for(const [index,jitter] of [-.045,-.03,-.015,0,.015,.03,.045].entries()){
       state=await page.evaluate(o=>window.roadJoin(o),{start:-55,ticks,tier:'Low',weather,jitter,probes:true})
       assert.ok(state.hp===100&&state.speed>=18&&state.calls>0&&state.projected.length>=9)
       assert.equal(state.rain,weather==='Clear'?0:1)
       const next=state.projected.map(p=>p.d)
       ids??=next
       assert.deepEqual(next,ids,'subpixel sweep must compare the same world-space samples')
       const shot=await page.screenshot({path:out+'/road-dusk-'+weather+'-'+ticks+'-'+index+'.png'})
       assert.ok(shot.length>5000)
       frames.push(await page.evaluate(async ({bytes,points})=>{
         const img=new Image();img.src='data:image/png;base64,'+bytes;await img.decode()
         const ctx=document.createElement('canvas').getContext('2d')
         ctx.canvas.width=480;ctx.canvas.height=300;ctx.drawImage(img,0,0)
         const {data}=ctx.getImageData(0,0,480,300)
         const sample=([x,y])=>{
           const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j
           const at=(a,b)=>{const k=4*(b*480+a);return .2126*data[k]+.7152*data[k+1]+.0722*data[k+2]}
           return (at(i,j)*(1-u)+at(i+1,j)*u)*(1-v)+(at(i,j+1)*(1-u)+at(i+1,j+1)*u)*v
         }
         return points.map(({center,left,right})=>sample(center)-(sample(left)+sample(right))/2)
       },{bytes:shot.toString('base64'),points:state.projected}))
     }
     const values=state.projected.map(({distance},i)=>{
       const samples=frames.map(f=>f[i])
       assert.ok(samples.every(Number.isFinite))
       const mean=samples.reduce((a,b)=>a+b)/samples.length
       return {distance,mean,range:Math.max(...samples)-Math.min(...samples)}
     })
     const summarize=values=>({count:values.length,contrast:values.reduce((n,p)=>n+p.mean,0)/values.length,
       variation:values.reduce((n,p)=>n+p.range,0)/values.length})
     const result={weather,ticks,signed:state.signed,speed:state.speed,calls:state.calls,triangles:state.triangles,
       textures:state.textures,near:summarize(values.filter(p=>p.distance<20)),far:summarize(values.filter(p=>p.distance>=20))}
     assert.ok(result.near.count>=3&&result.far.count>=3)
     results.push(result);console.log(result)
   }
   assert.ok(results[0].signed< -54&&results[3].signed>25,'drive should cross the town boundary')
   assert.deepEqual(errors,[])
   writeFileSync(out+'/road-dusk.json',JSON.stringify(results,null,2))
   // A contrast floor keeps the test from rewarding invisible paint.
   // Normalized variation measures shimmer relative to useful contrast.
   for(const r of results){
     const clear=r.weather==='Clear'
     assert.ok(r.near.contrast>=(clear?60:30),JSON.stringify(r))
     assert.ok(r.far.contrast>=(clear?40:11),JSON.stringify(r))
     for(const band of [r.near,r.far])assert.ok(band.variation<=6&&band.variation/band.contrast<=.13,JSON.stringify(r))
   }
   if(nationalRoad){
     const route=[]
     for(let i=0;i<7;i++){
       const state=await page.evaluate(i=>i?window.roadDuskNext():window.roadDuskTravel(),i)
       console.log('dusk route',state)
       assert.ok(state.hp===100&&state.speed>=18&&state.offset<1.5&&state.calls>0)
       assert.equal(state.rain,1)
       assert.ok(!i||state.signed>route.at(-1).signed+35)
       const shot=await page.screenshot({path:out+'/road-dusk-travel-'+i+'.png'})
       assert.ok(shot.length>5000)
       route.push(state)
     }
     assert.ok(route.at(-1).signed-route[0].signed>300)
     writeFileSync(out+'/road-dusk-travel.json',JSON.stringify(route,null,2))
     assert.deepEqual(errors,[])
   }
 }else if(roadJoin){
   const draw=async (name,options)=>{
     const state=await page.evaluate(o=>window.roadJoin(o),options)
     assert.ok(state.calls>0&&state.hp===100&&state.speed>=18)
     assert.equal(state.rain,options.weather==='Clear'?0:1)
     const shot=await page.screenshot({path:out+'/road-join-'+name+'.png'})
     assert.ok(shot.length>5000)
     return {state,shot}
   }
   const entry=await draw('wet-entry',{sample:true})
   const clear=await draw('clear',{ticks:42,weather:'Clear'})
   const join=await draw('wet-join',{ticks:42})
   const exit=await draw('wet-exit',{ticks:84})
   const repeat=await draw('wet-repeat',{ticks:42})
   assert.ok(entry.state.signed<-14&&Math.abs(join.state.signed)<3&&exit.state.signed>14)
   assert.ok(join.shot.equals(repeat.shot),'the wet road changed between identical drives')
   assert.ok(await difference(clear.shot,join.shot)>800)
   assert.deepEqual(errors,[])
   console.log({entry:entry.state,join:join.state,exit:exit.state})
   assert.ok(entry.state.errors.checked>50)
   const {before,after}=entry.state.errors
   assert.ok(before<=3&&after<=3,'the lane paint should follow the same phase on both sides')
 }else if(wetSeam){
   const draw=async (label,options)=>{
     const state=await page.evaluate(o=>window.wetSeam(o),options)
     const shot=await page.screenshot({path:out+'/wet-seam-'+label+'.png'})
     assert.equal(state.rain,options.weather==='Clear'?0:1)
     assert.ok(state.calls>0&&shot.length>5000)
     return {state,shot}
   }
   const seamContrast=shot=>page.evaluate(async bytes=>{
     const img=new Image();img.src='data:image/png;base64,'+bytes;await img.decode()
     const canvas=document.createElement('canvas');canvas.width=480;canvas.height=300
     const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0)
     const data=ctx.getImageData(239,177,2,106).data,jumps=[]
     for(let i=0;i<data.length;i+=8)
       jumps.push(Math.abs(data[i]-data[i+4])+Math.abs(data[i+1]-data[i+5])+Math.abs(data[i+2]-data[i+6]))
     return jumps.sort((a,b)=>a-b)[jumps.length/2]
   },shot.toString('base64'))
   for(const edge of [128,256]){
     const clear=await draw(edge+'-clear',{edge,weather:'Clear'})
     const rain=await draw(edge+'-rain',{edge})
     const wetPixels=await difference(clear.shot,rain.shot)
     assert.ok(wetPixels>800)
     const unshadowed=await draw(edge+'-rain-no-shadow',{edge,shadow:false})
     assert.ok(unshadowed.state.calls<rain.state.calls)
     for(const offset of [-1.5,1.5])await draw(edge+'-rain-'+offset,{edge,offset})
     const restored=await draw(edge+'-returned',{edge})
     assert.ok(rain.shot.equals(restored.shot),'returning to a fixed wet view changed the frame')
     assert.equal(restored.state.textures,rain.state.textures)
     const seam=edge===256?await Promise.all([clear,rain].map(({shot})=>seamContrast(shot))):null
     console.log({edge,wetPixels,seam,calls:rain.state.calls,triangles:rain.state.triangles,textures:rain.state.textures})
     if(seam)assert.ok(seam.every(v=>v<=14),'countryside must meet the town without a sharp colour edge')
   }
   assert.deepEqual(errors,[])
 }else if(streamedExposure){
   const draw=async (name,options)=>{
     const state=await page.evaluate(o=>window.streamedExposure(o),options)
     const shot=await page.screenshot({path:out+'/streamed-ground-'+name+'.png'})
     return {state,shot}
   }
   for(const period of ['Dawn','Night']){
     const off=await draw(period+'-off',{period,ao:false})
     const on=await draw(period+'-on',{period})
     const pixels=await difference(on.shot,off.shot)
     console.log(period,{pixels,maskBytes:on.state.maskBytes,farmhouse:on.state.farmhouse,
       calls:on.state.calls,triangles:on.state.triangles,textures:on.state.textures})
     assert.equal(on.state.maskBytes,16384)
     assert.ok(pixels>150,period+' streamed ground should show anchored contact shading')
     assert.ok(on.state.calls>0&&on.state.triangles>0)
     assert.deepEqual([on.state.calls,on.state.triangles],[off.state.calls,off.state.triangles])
     const repeat=await draw(period+'-returned',{period,reload:true})
     assert.equal(repeat.state.reloaded,true)
     assert.equal(repeat.state.maskBytes,on.state.maskBytes)
     assert.equal(repeat.state.sameExposure,true)
     const drift=await difference(repeat.shot,on.shot)
     console.log(period+' return',{drift,textures:repeat.state.textures})
     assert.ok(drift<=12,period+' contact shading moved after streaming back')
   }
   assert.deepEqual(errors,[])
 }else if(lightingCycle){
   const draw=(period,dt=0,opts={})=>page.evaluate(o=>window.shadowRecenter(o),{
     period,dt,weather:'Rain',hold:true,...opts
   })
   await draw('Dawn',0,{hold:false})
   const before=await draw('Cycle',53.5),noon=await draw('Cycle',.5),after=await draw('Cycle',.5)
   const turn=Math.abs(before.sunZ+after.sunZ-2*noon.sunZ)
   console.log('Noon turn',turn)
   assert.ok(Math.abs(noon.hour-12)<1e-8&&turn<.006,'abrupt turn in the noon shadow direction')
   const start=await draw('Noon')
   let end
   for(let n=1;n<=24;n++){
     end=await draw('Cycle',10)
     assert.equal(end.hour,(12+n)%24)
     assert.equal(end.rain,1)
     if([6,12,18,23].includes(end.hour)){
       const filename=out+'/streamed-hour-'+end.hour+'.png'
       const shot=await page.screenshot({path:filename})
       assert.ok(shot.length>5000)
       if(end.hour===23){
         assert.deepEqual(await draw('Cycle'),end)
         assert.ok(shot.equals(await page.screenshot()),'paused wet street changed')
         const shifted=await draw('Cycle',0,{restore:true})
         assert.notDeepEqual(shifted.origin,end.origin)
         const slip=Math.max(...end.uv.map((u,i)=>Math.abs(u-shifted.uv[i])))
         assert.ok(slip<1e-6,'wet night recenter shifted the shadow grid')
         console.log('Wet night shadow recenter slip',slip)
       }
     }
   }
   assert.ok(Math.abs(end.sunZ-start.sunZ)<1e-12)
   assert.ok(end.uv.every((u,i)=>Math.abs(u-start.uv[i])<1e-6))
   // New angles can make Three upload previously culled geometry. Compare
   // two cycle endpoints after the first pass has exercised all views.
   const warmed=end
   for(let n=1;n<=24;n++)end=await draw('Cycle',10)
   assert.deepEqual([end.textures,end.geometries],[warmed.textures,warmed.geometries])
   assert.equal(end.hour,warmed.hour)
   assert.deepEqual(end.uv,warmed.uv)
   assert.deepEqual(errors,[])
   console.log('Two streamed rain lighting cycles passed',{
     start:[start.textures,start.geometries],warmed:[warmed.textures,warmed.geometries],...end
   })
 }else if(pavement){
   const view={eye:[.15,1.72,12.6],target:[0,1,0],tier:'Medium'}
   const frames=new Map()
   for(const period of ['Dawn','Noon','Sunset','Night'])for(const weather of ['Clear','Rain']){
     const name=period+weather
     const frame=await capture(name,{...view,period,weather})
     assert.equal(frame.state.rain,weather==='Rain'?1:0)
     frames.set(name,frame)
   }
   const paused=await capture('NightPaused',{...view,period:'Night',weather:'Rain'})
   assert.ok(paused.shot.equals(frames.get('NightRain').shot),'wet night frame moved during pause')
   const restored=await capture('NoonRestored',{...view,period:'Noon',weather:'Rain'})
   assert.ok(restored.shot.equals(frames.get('NoonRain').shot),'daytime rain did not restore')
   assert.deepEqual(errors,[])
   const reference=process.env.REFERENCE
   if(reference){
     for(const [name,frame] of frames){
       const before=readFileSync(reference+'/BRL-'+(gpu?'gpu':'gl')+'/'+name+'.png')
       if(name==='NightRain'){
         const changed=await difference(before,frame.shot)
         console.log({name,changed,centralPixels:28800})
         assert.ok(changed>300,'rain sheen must recede under the night sky')
       }else assert.ok(frame.shot.equals(before),name+' changed from reference')
     }
   }
 }else if(plaster){
   async function sample(name,options){
     const state=await page.evaluate(o=>window.plasterWeather(o),options)
     const shot=await page.screenshot({path:out+'/plaster-'+name+'.png'})
     return {state,shot}
   }
   async function compare(a,b){
     return page.evaluate(async ([a,b])=>{
       async function pixels(value){
         const img=new Image()
         img.src='data:image/png;base64,'+value
         await img.decode()
         const c=document.createElement('canvas')
         c.width=480;c.height=300
         const g=c.getContext('2d')
         g.drawImage(img,0,0)
         return [162,240,318].map(x=>g.getImageData(x-10,140,20,20).data)
       }
       const [wet,dry]=await Promise.all([a,b].map(pixels))
       return wet.map((crop,i)=>{
         let changed=0,darker=0
         for(let j=0;j<crop.length;j+=4){
           if(crop.slice(j,j+3).some((v,k)=>v!==dry[i][j+k]))changed++
           if(crop[j+1]<dry[i][j+1])darker++
         }
         return {changed,darker}
       })
     },[a,b].map(x=>x.toString('base64')))
   }
   const clear=await sample('clear',{})
   const rain=await sample('rain',{weather:'Rain'})
   const control=await sample('rain-dry-control',{weather:'Rain',dry:true})
   const stats=await compare(rain.shot,control.shot)
   assert.equal(rain.state.wet,1)
   assert.ok(stats[0].changed>300&&stats[0].darker>300,JSON.stringify(stats))
   assert.equal(stats[1].changed,0,'sheltered wall must stay dry')
   assert.equal(stats[2].changed,0,'unpainted prop must stay dry')
   assert.equal(rain.state.textures,control.state.textures)
   const dry=await sample('restored',{})
   assert.equal(dry.state.wet,0)
   assert.ok(clear.shot.equals(dry.shot),'clear frame did not restore')
   const near=await sample('near',{})
   const far=await sample('far',{distance:135})
   // In clear weather the sheltered and unpainted swatches differ only
   // by grain. Measure green-channel range at each swatch's inner centre.
   const grain=await page.evaluate(async ([a,b])=>{
     const result=[]
     for(const [i,value] of [a,b].entries()){
       const img=new Image();img.src='data:image/png;base64,'+value;await img.decode()
       const c=document.createElement('canvas');c.width=480;c.height=300
       const g=c.getContext('2d');g.drawImage(img,0,0)
       const ranges=[240,i?246:318].map(x=>{
         const d=g.getImageData(x-(i?1:8),i?149:142,i?2:16,i?2:16).data
         const greens=d.filter((_,k)=>k%4===1)
         return Math.max(...greens)-Math.min(...greens)
       })
       result.push(ranges)
     }
     return result
   },[near.shot,far.shot].map(x=>x.toString('base64')))
   assert.ok(grain[0][0]>2&&grain[0][1]===0,JSON.stringify(grain))
   assert.deepEqual(grain[1],[0,0],'subpixel grain should fade')
   const damp=await sample('ramp',{weather:'Rain',dt:1})
   const drying=await sample('drying',{dt:1})
   assert.ok(damp.state.wet>0&&damp.state.wet<1&&drying.state.wet>0&&drying.state.wet<damp.state.wet)
   assert.deepEqual(errors,[])
   const source=await page.evaluate(()=>window.plasterShader())
   const branch=source.match(/if\s*\([^\n]*>\s*0\.0[^\n]*\)\s*\{\s*[^{}\n]*\bmx_perlin_noise_float_\d+\([^{}\n]*\n\s*\}/)
   const footprint=source.indexOf('fwidth(')
   assert.ok(branch&&footprint>=0&&footprint<branch.index,'plaster noise must be guarded after derivative evaluation')
   assert.equal([...source.matchAll(/\bmx_perlin_noise_float_\d+\(/g)].length,1,'unexpected unguarded noise call')
   writeFileSync(out+'/plaster-fragment.txt',source)
   console.log({stats,grain,ramp:damp.state.wet,drying:drying.state.wet,textures:rain.state.textures})
 }else if(rebase){
   async function sample(label,options){
     const state=await page.evaluate(o=>window.shadowRecenter(o),options)
     const shot=await page.screenshot({path:out+'/'+label+'.png'})
     assert.ok(shot.length>5000)
     return {state,shot}
   }
   for(const period of ['Dawn','Noon','Sunset','Night']){
     const a=await sample(period+'-streamed',{period})
     const b=await sample(period+'-recentered',{period,restore:true})
     assert.notDeepEqual(a.state.origin,b.state.origin,'must exercise the real streaming shift')
     const drift=Math.max(...a.state.uv.map((value,i)=>Math.abs(value-b.state.uv[i])))
     const off=await sample(period+'-no-shadow',{period,restore:true,shadow:false})
     assert.ok(!off.shot.equals(b.shot),period+' has no visible shadow contribution')
     const changed=await difference(a.shot,b.shot)
     const shadowPixels=await difference(b.shot,off.shot)
     console.log({period,origins:[a.state.origin,b.state.origin],drift,changed,shadowPixels})
     assert.ok(drift<1e-6,period+' shadow projection changed by '+drift+' texels')
     assert.ok(changed<120,period+' recenter changed too many pixels in the central crop')
   }
   assert.deepEqual(errors,[])
 }else if(chute){
   for(const weather of ['Rain','Fog']){
     const low={eye:[0,27,15],target:[0,11,-50],period:'Noon',tier:'Low',weather,descent:dropView(25)}
     const old=await capture(weather+'-old',low)
     const approach=await capture(weather+'-chute',{...low,stormLift:dropMist(25)})
     const changed=await difference(old.shot,approach.shot)
     console.log('Chute contrast pixels',weather,changed,'of 28800')
     assert.ok(changed>4000,'near approach still masked')
     const ground={...low,eye:[0,2,8],target:[0,1,-15]}
     const before=await capture(weather+'-street',ground)
     await capture(weather+'-chute-again',{...low,stormLift:dropMist(25)})
     const restored=await capture(weather+'-street-return',ground)
     assert.ok(before.shot.equals(restored.shot),'ground weather must restore exactly')
   }
   assert.deepEqual(errors,[])
 }else if(storm){
   for(const weather of ['Rain','Fog']){
     const drop={eye:[0,165,150],target:[0,0,0],period:'Noon',tier:'Low',weather}
     // Compare the same camera and weather with the original ground haze.
     // Only the landing visibility changes, not the terrain or lighting.
     await page.evaluate(o=>window.inspectFrame(o),drop)
     const old=await page.screenshot({path:out+'/'+weather+'-ground-haze.png'})
     const air=await capture(weather+'-air',{...drop,descent:1})
     const visible=await difference(old,air.shot)
     console.log(weather,'landing contrast pixels',visible,'of 28800')
     assert.ok(visible>5000,weather+' landing area still masked')
     const mid=await capture(weather+'-mid',{...drop,eye:[0,80,75],descent:.5})
     assert.ok(mid.shot.length>1700)
     const ground={...drop,eye:[0,2,8],target:[0,1,-15]}
     const before=await capture(weather+'-street',ground)
     await capture(weather+'-air-again',{...drop,descent:1})
     const restored=await capture(weather+'-street-return',ground)
     assert.ok(before.shot.equals(restored.shot),'ground weather must restore exactly')
   }
   assert.deepEqual(errors,[])
 }else if(process.argv.includes('--weather')){
   for(const period of ['Noon','Night'])for(const weather of ['Clear','Rain','Fog']){
     const opts={period,weather,eye:[0,1.6,8],target:[0,1,-8]}
     await capture(period+weather,opts)
   }
   await weatherCycles()
 }else if(headland){
   const [town,east,south]=({1:['Tyre',-760,56],8:['Naqoura',-828,32]})[process.env.TOWN]
   const counts=[]
   for(const tier of ['Low','High'])for(const altitude of [1.6,42]){
     const state=await page.evaluate(o=>window.border(o),{tier,altitude,east,south,shore:true,period:'Noon'})
     assert.ok(state.inside&&state.tiles&&state.calls)
     const shot=await page.screenshot({path:out+'/'+town+tier+altitude+'.png'})
     await page.evaluate(()=>window.withoutSea())
     const land=await page.screenshot()
     const pixels=await difference(shot,land)
     console.log({town,tier,altitude,pixels,calls:state.calls})
     counts.push(pixels)
   }
   // Same sea patch on either side of a 24-tile floating origin shift.
   // The dry geometry stays out of view. Hold time and pose fixed.
   for(const tier of ['High','Low']){
     const sample=async x=>(await capture('shift'+tier+x,{tier,period:'Noon',eye:[x,4,0],target:[x-40,-12,0],contact:false})).shot
     const before=await sample(-1024),after=await sample(-7168)
     const delta=await difference(before,after)
     console.log({tier,delta})
     assert.ok(delta<288,'wave phase changed across the floating origin')
   }
   assert.deepEqual(errors,[])
   assert.ok(counts.every(n=>n>3000),'visible water at eye level and above')
 }else if(coast){
   for(const tier of ['Low','High'])for(const altitude of [152,68,12]){
     const options={tier,altitude,east:-1050,south:730,period:'Noon',dt:.2}
     const stats=await page.evaluate(o=>window.border(o),options)
     const shot=await page.screenshot({path:out+'/coast'+tier+altitude+'.png'})
     await page.evaluate(()=>window.withoutSea())
     const land=await page.screenshot()
     const changed=await difference(shot,land)
     console.log({tier,altitude,changed,calls:stats.calls})
     assert.ok(changed>14400,'the sea must cover most of the offshore sample')
     if(altitude===68){
       await page.evaluate(o=>window.border(o),options)
       assert.ok(!shot.equals(await page.screenshot()),'sea must move over time')
       await page.evaluate(o=>window.border(o),{...options,east:-990})
       await page.screenshot({path:out+'/beach'+tier+'.png'})
     }
   }
   assert.deepEqual(errors,[])
 }else if(south){
   const frames=[]
   for(const [east,south,period] of [[1100,730,'Noon'],[2210,960,'Sunset'],[1100,730,'Noon']]){
     const state=await page.evaluate(o=>window.border(o),{east,south,period})
     console.log(state)
     assert.ok(state.count>0&&state.tiles>0&&state.calls>0)
     const image=await page.screenshot({path:out+'/border'+frames.length+'.png'})
     assert.ok(image.length>5000)
     await page.evaluate(()=>window.withoutSea())
     const land=await page.screenshot()
     assert.ok(image.equals(land),'sea occluded inland terrain at '+state.x+','+state.z)
     frames.push(image)
   }
   assert.ok(!frames[0].equals(frames[1]))
   assert.ok(frames[0].equals(frames[2]),'return trip should restore the original view')
   assert.deepEqual(errors,[])
 }else if(road){
   async function drive(o,label){
     const frame=await page.evaluate(o=>window.drive(o),o)
     assert.ok(frame.tiles===frame.count&&frame.tiles<=24)
     const shot=await page.screenshot({path:out+'/road'+label+'.png'})
     return {frame,shot}
   }
   async function profile(shot){
     return page.evaluate(async png=>{
       const image=new Image()
       image.src='data:image/png;base64,'+png
       await image.decode()
       const cv=document.createElement('canvas')
       cv.width=480;cv.height=300
       const ctx=cv.getContext('2d')
       ctx.drawImage(image,0,0)
       const {data}=ctx.getImageData(180,160,120,120)
       let peak=0,width=0,rows=0,mean=0
       for(let y=0;y<120;y++){
         let n=0,prev
         for(let x=0;x<120;x++){
           const at=(y*120+x)*4,amber=data[at]-data[at+2]
           if(x)peak=Math.max(peak,Math.abs(amber-prev))
           prev=amber
           if(amber>90)n++
           if(x===60&&amber>90)rows++
           if(x>=35&&x<85&&y>=20&&y<110)mean+=(data[at]+data[at+1]+data[at+2])/(90*50*3)
         }
         width=Math.max(n,width)
       }
       return {peak,width,rows,mean}
     },shot.toString('base64'))
   }
   const profiles=[]
   for(const metres of [236,1050,1917]){
     const {frame,shot}=await drive({metres},metres)
     const {peak,width,rows}=await profile(shot)
     console.log(metres,{peak,width,rows,calls:frame.calls,triangles:frame.triangles})
     assert.ok(frame.calls<=50&&frame.triangles<38000)
     profiles.push({peak,width,rows})
   }
   for(const {peak,width,rows} of profiles)assert.ok(peak>=120&&width<=18&&rows>=40&&rows<=90,'blurred or missing center line')
   let prior=null,maxStep=0
   for(let i=0;i<9;i++){
     const {shot}=await drive({metres:1050+i*.1},'Motion'+i)
     const {mean}=await profile(shot)
     if(prior!==null)maxStep=Math.max(maxStep,Math.abs(mean-prior))
     prior=mean
   }
   console.log({maxStep})
   assert.ok(maxStep>0&&maxStep<2)
   // Move across the first join as the sun sets. Check uniform continuity
   // and a paused frame on a shadow-casting preset.
   let dusk=0,peak=0
   for(let i=0;i<=32;i++){
     const o={metres:240+i,tier:'High',period:i?'Cycle':'Sunset',dt:i ? .5 : 0}
     const {frame,shot}=await drive(o,'Dusk'+i)
     assert.ok(frame.dusk>=dusk)
     peak=Math.max(peak,frame.dusk-dusk)
     dusk=frame.dusk
     if(i===16){
       const paused=await drive({...o,dt:0},'Paused')
       assert.ok(shot.equals(paused.shot))
     }
   }
   console.log({dusk,peak})
   assert.ok(dusk===1&&peak<.065)
   assert.deepEqual(errors,[])
 }else if(process.argv.includes('--streets')){
   const mismatches=[],samples=[]
   for(const [label,f,shop] of [['shop',0,true],['east',0,false],['link',.5,false],['west',1,false]]){
     const shot=async(period,tier='Low',suffix='')=>{
       const state=await page.evaluate(o=>window.street(o),{f,period,shop,tier})
       assert.ok(state.count===state.tiles&&state.tiles<=24&&state.chunks>0)
       const png=await page.screenshot({path:out+'/'+label+period+tier+suffix+'.png'})
       return {state,png}
     }
     const low=await shot('Noon')
     const night=await shot('Night')
     const high=await shot('Noon','High')
     const restored=await shot('Noon','Low','Restored')
     await shot('Noon','High','Repeat')
     const repeat=await shot('Noon','Low','Repeat')
     assert.deepEqual(restored.state,repeat.state)
     assert.ok(repeat.png.equals(restored.png))
     samples.push([low.state,high.state,restored.state])
     if(shop){
       const [left,right,center,glass]=await page.evaluate(async png=>{
         const image=new Image()
         image.src='data:image/png;base64,'+png
         await image.decode()
         const canvas=document.createElement('canvas')
         canvas.width=image.width;canvas.height=image.height
         const ctx=canvas.getContext('2d')
         ctx.drawImage(image,0,0)
         return [[42,265],[445,265],[235,265],[152,182]].map(([x,y])=>{
           const [r,,b]=ctx.getImageData(x,y,1,1).data
           return r-b
         })
       },night.png.toString('base64'))
       assert.ok(left>20&&right>20&&center<0&&glass>40,'warm pavement and glazing')
     }
     console.log(label,JSON.stringify(low.state),'high',JSON.stringify(high.state))
     assert.ok(!low.png.equals(night.png))
     if(!low.png.equals(restored.png))mismatches.push(label)
   }
   assert.deepEqual(mismatches,[],'tier restoration')
   for(const [low,high,restored] of samples){
     assert.ok(low.bytes<3500000&&low.faces<40000&&low.faces<=high.faces)
     assert.ok(low.triangles>0&&low.drawCalls>0)
     for(const frame of [low,restored]){
       assert.ok(frame.bytes<=frame.expanded&&frame.expanded<3500000)
     }
     assert.equal(restored.expanded,low.expanded)
     if(!gpu)assert.equal(restored.bytes,low.bytes)
     assert.equal(restored.faces,low.faces)
   }
   assert.deepEqual(errors,[])
 }else if(drones){
   const wide={eye:[0,1.56,8],target:[0,1.66,-5]}
   const front={eye:[.3,1.66,-2.9],target:[.3,1.66,-5]}
   const {state}=await capture('squad',wide)
   const empty=await page.evaluate(opts=>window.inspectFrame(opts),{...wide,down:true})
   const draws=state.drawCalls-empty.drawCalls,triangles=state.triangles-empty.triangles
   console.log('Sentries',{draws,triangles,state,empty})
   const idle=await capture('sentry',front)
   const frame=opts=>page.evaluate(o=>window.inspectFrame(o),opts)
   const steady=await frame(front)
   const alert=await capture('alert',{...front,timer:23})
   const charging=await frame({...front,timer:22})
   const turning=await frame({...front,timer:22,playerX:1})
   const samples=[steady,alert.state,charging,turning].map(({turns,updates})=>[turns,...updates])
   console.log('Sentry turns and buffer version changes (steady, alert, charging, turning)',samples)
   assert.deepEqual(samples,process.env.SENTRY_BASELINE==='1'?
     Array.from({length:4},()=>[3,1,1,1]):[[0,0,0,0],[0,0,1,1],[0,0,1,0],[3,1,1,0]])
   const flank=await capture('flank',{...front,eye:[1.85,2.58,-3.7]})
   const colors=shot=>page.evaluate(async png=>{
     const img=new Image()
     img.src='data:image/png;base64,'+png
     await img.decode()
     const canvas=document.createElement('canvas')
     canvas.width=img.width;canvas.height=img.height
     const context=canvas.getContext('2d')
     context.drawImage(img,0,0)
     const {data}=context.getImageData(0,0,img.width,img.height)
     let red=0,orange=0
     for(let i=0;i<data.length;i+=4)if(data[i]===255){
       if(data[i+1]===57&&data[i+2]===37)red++
       if(data[i+1]===145&&data[i+2]===70)orange++
     }
     return {red,orange}
   },shot.toString('base64'))
   const warning=await colors(alert.shot),clear=await colors(flank.shot)
   console.log('Sentry signal pixels', {warning,clear})
   assert.ok(warning.red>100,'charging sentry should render red')
   if(process.env.SENTRY_BASELINE!=='1'){
     assert.equal(clear.red,0,'red warning color survived the first clear frame')
     assert.ok(clear.orange>100,'idle sentry should render orange')
   }
   assert.ok(!idle.shot.equals(alert.shot))
   const restored=await capture('restored',front)
   assert.ok(idle.shot.equals(restored.shot))
   assert.ok(draws>0&&draws<=2)
   assert.ok(triangles>0&&triangles<=2556)
   assert.deepEqual(errors,[])
 }else if(area===-2){
   const ends=[]
   for(let trip=0;trip<3;trip++){
     for(let i=0;i<=36;i++){
       const f=1-Math.abs(18-i)/18
       const state=await page.evaluate(f=>window.visit(f),f)
       assert.ok(state.count<=24&&state.count===state.tiles)
       if(!trip&&i%6===0)await page.screenshot({path:out+'/stream'+i+'.png'})
       if(i===36)ends.push(state)
     }
     console.log('Round trip',trip,ends.at(-1))
   }
   assert.deepEqual(ends[0],ends[1])
   assert.ok(ends[0].geometries>ends[0].tiles)
   assert.deepEqual(ends[1],ends[2])
   assert.deepEqual(errors,[])
 }else if(process.argv.includes('--incline')){
   const {point:[x,y,z],normal}=await page.evaluate(()=>window.slope)
   const [a,b,c]=normal
   console.log('Terrain',x,y,z,'degrees',Math.acos(b)*180/Math.PI)
   for(const [name,offset,air,outfit] of [
     ['standing',0,false,'Cedar'],['moving',.21,false,'Cedar'],
     ['jump',.21,true,'Cedar'],['hidden',0,false,null]
   ]){
     const opts={eye:[x+.65,y+.64,z+1.42],target:[x,y+.12,z],support:normal,
       root:[x+offset,y-offset*(a+c)/b+Number(air),z+offset],air,outfit,period:'Sunset',
       tier:'Low',shadow:false,frameTime:0,speed:offset?3:0}
     if(offset)await page.evaluate(o=>window.inspectFrame({...o,frameTime:.08}),opts)
     const on=await capture(name,opts)
     const off=await capture(name+'Off',{...opts,contact:false})
     assert.equal(!on.shot.equals(off.shot),!!outfit&&!air,name)
     assert.deepEqual(on.state,off.state)
     const restored=await capture(name+'Restored',opts)
     assert.ok(on.shot.equals(restored.shot))
     if(name==='standing'){
       const rain=await capture('streetRain',{...opts,weather:'Rain'})
       assert.ok(!rain.shot.equals(on.shot))
       assert.ok((await capture('streetDry',opts)).shot.equals(on.shot))
     }
   }
   assert.deepEqual(errors,[])
 }else if(area>=0&&!process.argv.includes('--contact')){
   if(process.argv.includes('--cedar')){
     assert.equal(area,14)
     const view={eye:[5,2,13],target:[7.6,3.6,5.6],tier:'Low'}
     const noon=await capture('cedarNoon',{...view,period:'Noon'})
     const dusk=await capture('cedarSunset',{...view,period:'Sunset'})
     assert.ok(!noon.shot.equals(dusk.shot))
     const back=await capture('cedarBack',{...view,period:'Noon'})
     assert.ok(noon.shot.equals(back.shot),'tree moved after lighting change')
   }
   if(process.argv.includes('--shadow-pan')){
     for(const period of ['Dawn','Noon','Sunset','Night']){
       let previous,peak=0,slip=0
       // Cross the old world-space snap boundary with a fixed heading.
       for(let i=0;i<=6;i++){
         const x=.44+.02*i
         const {state:{uv}}=await capture('pan'+period+i,{eye:[x,2,13],target:[x,3,0],period})
         if(previous)for(const delta of [uv[0]-previous[0],uv[1]-previous[1]]){
           peak=Math.max(peak,Math.abs(delta))
           slip=Math.max(slip,Math.abs(delta-Math.round(delta)))
         }
         previous=uv
       }
       console.log(period,{peak,slip})
       assert.ok(peak>.99&&peak<1.001&&slip<1e-5,'unstable district shadow projection')
     }
   }
   const sights=await page.evaluate(()=>window.sights)
   for(const [i,[x,y,z]] of sights.entries()){
     const k=i?2.6:1
     await capture('sight'+i,{eye:[x+10*k,y+12*k,z+17*k],target:[x,y+7*k,z],period:'Noon'})
   }
   for(const [i,[eye,target]] of [
      [[-1,7.95,0],[0,5,-42]],[[0,1.65,.1],[-4,1,-4]],[[0,5,-7],[-4,4.3,-4]],
      [[0,100,50],[0,0,0]],[[0,2,13],[0,3,0]]
   ].entries())await capture('region'+area+'-'+i,{eye,target,period:'Noon'})
   assert.deepEqual(errors,[])
   console.log('District review',area,browser.version())
 }else if(process.argv.includes('--operator')){
   for(const [i,outfit] of ['Cedar','Coast','Dune'].entries()){
     for(const [j,eye] of [[.34,1.56,-.51],[-.26,1.51,.66],[1.1,1.31,-1.5]].entries()){
       await capture('detail'+i+j,{eye,target:[0,[1.52,1.31,.95][j],0],outfit,period:'Noon'})
     }
   }
   const options={outfit:'Cedar',period:'Noon',frameTime:1/60}
   for(let i=0;i<24;i++){
     const x=i<8?0:i<16?(i-8)*.15:1.2
     const z=i<8?6-i*.3:i<16?3.6:3.6+(i-16)*.3
     const air=i>=3&&i<=7
     const y=air?.65*Math.sin(Math.PI*(i-2)/6):0
     const state={...options,air,root:[x,y,z],speed:i<8?8:4.5,side:i>=8&&i<16?1:0,forward:i<8?1:i>=16?-1:0,
       eye:[x+1.6,1.3+y,z+1.04],target:[x,y+.93,z],outfit:['Dune','Coast','Cedar'][Math.floor(i/8)]}
     await page.evaluate(o=>window.inspectFrame({...o,frameTime:1/60}),state)
     await capture('route'+String(i).padStart(2,'0'),state)
   }
   assert.deepEqual(errors,[])
   console.log('Operator review captured',browser.version())
 }else if(process.argv.includes('--motion')){
   for(const [index,[speed,forward,side,air]] of [[8,1,0,false],[4.5,0,1,false],[4.5,-1,0,false],[6,1,0,true],[4.5,1,0,false],[0,1,0,false]].entries()){
     const outfit=['Cedar','Coast','Dune'][index%3]
     for(let i=0;i<6;i++){
       const options={speed,forward,side,air,outfit,frameTime:1/60,eye:[1.3,1.15,-1.65],target:[0,.93,0],period:'Noon'}
       await page.evaluate(o=>{for(let j=0;j<2;j++)window.inspectFrame(o)},options)
       await capture('motion'+index+i,options)
     }
   }
   assert.deepEqual(errors,[])
   console.log('Motion sequence captured')
 }else if(process.argv.includes('--deck')){
   // Pan by 10 cm in 1 cm increments across an uncovered slab joint.
   // The central strip excludes lane paint, props and lamp lenses.
   const frames=[]
   for(let i=0;i<=10;i++){
     const x=8+i*.01
     const {shot}=await capture('deck'+i,{eye:[x,16,-10],target:[x,0,-10.01],period:'Noon',tier:'Low'})
     frames.push(await page.evaluate(async png=>{
       const image=new Image()
       image.src='data:image/png;base64,'+png
       await image.decode()
       const ctx=document.createElement('canvas').getContext('2d')
       ctx.canvas.width=480;ctx.canvas.height=300;ctx.drawImage(image,0,0)
       const values=ctx.getImageData(232,128,16,44).data
       return Array.from(values).filter((_,j)=>j%4===1)
     },shot.toString('base64')))
   }
   const pixels=frames[0].length
   const changes=frames.slice(1).flatMap((frame,i)=>frame.map((v,j)=>Math.abs(v-frames[i][j])))
   const peak=Math.max(...changes)
   const column=x=>frames[0].reduce((sum,v,i)=>sum+(i%16===x?v:0),0)/44
   const contrast=(column(6)+column(9)-column(7)-column(8))/2
   assert.ok(contrast>4,'central seam should remain visible')
   assert.ok(peak<20,'subpixel seam flicker')
   console.log({pixels,peak,contrast,mean:changes.reduce((n,v)=>n+v,0)/changes.length})
   assert.deepEqual(errors,[])
 }else if(process.argv.includes('--contact')){
   const setup=area<0?{eye:[.69,.56,1.44],target:[0,.16,0],outfit:'Cedar'}:{eye:[0,1.66,10],target:[0,.7,3]}
   const key=area<0?'boots':'facade'
   for(const period of ['Dawn','Noon','Sunset','Night']){
     const opts={...setup,tier:'Low',period,shadow:false,frameTime:0}
     const on=await capture(key+period,opts)
     const off=await capture(key+period+'Off',{...opts,ao:false})
     const back=await capture(key+period+'Restored',opts)
     assert.ok(back.shot.equals(on.shot),'contact did not restore')
     const stats=await page.evaluate(async pair=>{
       const cv=document.createElement('canvas')
       cv.width=480;cv.height=300
       const ctx=cv.getContext('2d')
       async function pixels(png){
         const image=new Image()
         image.src='data:image/png;base64,'+png
         await image.decode();ctx.drawImage(image,0,0)
         return ctx.getImageData(0,0,480,300).data
       }
       const [a,b]=await Promise.all(pair.map(pixels))
       let darker=0,lighter=0,peak=0
       for(let k=0;k<a.length;k+=4){
         const diff=b[k+1]-a[k+1]
         if(diff>2)darker++
         if(diff< -2)lighter++
         peak=Math.max(peak,diff)
       }
       return {darker,lighter,peak}
     },[on.shot,off.shot].map(b=>b.toString('base64')))
     console.log(key,period,stats,on.state.textures)
     assert.ok(stats.darker>100&&stats.peak>=5&&stats.lighter===0)
   }
   if(area<0){
     // Isolate the moving effect from deck AO. When the player jumps
     // or hides, no part of the previous footprint should survive.
     for(const [name,pose,grounded] of [
       ['stand',{},true],['step',{root:[.27,0,0],speed:3,frameTime:.08},true],
       ['jump',{root:[.27,1,0],air:true},false],['hidden',{outfit:null},false]
     ]){
       const opts={...setup,period:'Sunset',shadow:false,tier:'Low',frameTime:0,...pose}
       const on=await capture('sole'+name,opts)
       const off=await capture('sole'+name+'Off',{...opts,frameTime:0,contact:false})
       assert.equal(on.shot.equals(off.shot),!grounded,name)
       assert.equal(on.state.textures,off.state.textures)
       assert.equal(on.state.geometries,off.state.geometries)
     }
   }
   assert.deepEqual(errors,[])
 }else if(process.argv.includes('--lights')){
   for(const period of ['Dawn','Noon','Sunset','Night']){
     const on=await capture(period,{period})
     for(const option of ['ao','shadow']){
       const off=await capture(period+option,{period,[option]:false})
       assert.ok(!on.shot.equals(off.shot),period+option)
     }
     const restored=await capture(period+'restored',{period})
     assert.ok(on.shot.equals(restored.shot),period+' changed after restoring lights')
     console.log(period,restored.state)
   }
   const tile={eye:[2,1.25,1],target:[5,0,-4],period:'Noon'}
   const overhead={eye:[0,16,-10],target:[0,0,-10.01],period:'Noon',tier:'Low'}
   const clear=await capture('slabs',overhead)
   const rain=await capture('pools',{...overhead,weather:'Rain'})
   assert.ok(!clear.shot.equals(rain.shot))
   // Two unobstructed patches, each paired with its neighbour one slab
   // (4 m, projected to 65 px) to the right. Measure large-scale variation
   // on dry concrete and wet ground separately.
   async function pixels(...shots){
     return page.evaluate(async images=>{
       const canvas=document.createElement('canvas')
       canvas.width=480;canvas.height=300
       const ctx=canvas.getContext('2d',{willReadFrequently:true})
       const frames=[]
       for(const png of images){
         const image=new Image()
         image.src='data:image/png;base64,'+png
         await image.decode()
         ctx.drawImage(image,0,0)
         frames.push(ctx.getImageData(0,0,480,300).data)
       }
       if(frames.length===2){
         let sum=0,peak=0
         for(let i=0;i<frames[0].length;i++){
           if(i%4===3)continue
           const diff=Math.abs(frames[0][i]-frames[1][i])
           sum+=diff;peak=Math.max(peak,diff)
         }
         return {mean:sum/(480*300*3),peak}
       }
       const data=frames[0]
       return [[54,190],[345,60]].map(([x,y])=>{
         let sum=0
         for(let j=y;j<y+49;j++)for(let i=x;i<x+50;i++){
           const index=4*(480*j+i)+1
           sum+=Math.abs(data[index]-data[index+65*4])
         }
         return sum/(49*50)
       })
     },shots.map(s=>s.shot.toString('base64')))
   }
   const dryDelta=await pixels(clear),wetDelta=await pixels(rain)
   console.log({dryDelta,wetDelta})
   assert.ok(dryDelta.every(v=>v>1.5)&&wetDelta.every(v=>v>3),'repeating slab pattern')
   const dry=await capture('tile',tile)
   if(process.argv.includes('--bc-review')){
     const detail=await page.evaluate(()=>window.reviewBC())
     const comparison=await capture('decoded-bc4',tile)
     const error=await pixels(dry,comparison)
     console.log('CPU decoded BC4 base with regenerated WebGL mips vs R8',detail,error)
     assert.equal(detail.levels,11)
     assert.ok(detail.mean>0&&detail.peak<=19)
     assert.ok(error.mean<1&&error.peak<32,'BC4 visual detail loss')
   }else if(backend.bc){
     await page.evaluate(()=>window.enableBC())
     const compressed=await capture('compressed',tile)
     const error=await pixels(dry,compressed)
     console.log('BC4 vs R8',error)
     assert.ok(error.mean<1&&error.peak<32,'BC4 detail loss')
   }
   const wet=await capture('wet',{...tile,weather:'Rain'})
   assert.ok(!dry.shot.equals(wet.shot))
   await capture('lane',{period:'Night',eye:[0,1.6,10],target:[0,.1,0],weather:'Fog',tier:'Low'})
   assert.deepEqual(errors,[])
   console.log('Lighting restoration, tiles and night visibility passed')
 }else if(process.argv.includes('--shore')){
   const edges=[
     [[0,1.6,-21],[0,-10,-64]],[[16,1.6,-21],[32,-7,-37]],
     [[-17,1.6,0],[-45,-6,-25]],[[17,1.6,0],[45,-6,-25]],
     [[0,1.6,21],[0,-7,57]],[[0,2.5,-21],[32,-7,-37]]
   ]
   for(const [i,[eye,target]] of edges.entries()){
     for(const tier of ['High','Low'])await capture('shore'+i+tier,{eye,target,tier})
   }
   let previous
   for(let i=0;i<8;i++){
     const {shot}=await capture('wave'+i,{eye:[15,2.5,-21],target:[32,-6,-37],dt:.083})
     if(previous)assert.ok(!shot.equals(previous))
     previous=shot
   }
   for(const period of ['Noon','Night'])for(const weather of ['Fog','Rain']){
     await capture(period+weather,{period,weather,eye:[0,1.6,8],target:[0,1,-8]})
   }
   assert.deepEqual(errors,[])
   console.log('Perimeter, moving water and visibility passed')
 }else{
 const tile={eye:[2,1.25,1],target:[5,0,-4],period:'Noon'}
 await capture('tile',tile)
 if(backend.bc){await page.evaluate(()=>window.enableBC());await capture('compressed',tile)}
 await capture('wet',{...tile,weather:'Rain'})
 for(const period of ['Dawn','Noon','Sunset','Night']){
   const lit=await capture(period,{period})
   for(const option of ['ao','shadow']){
     const off=await capture(period+option,{period,[option]:false})
     assert.ok(!lit.shot.equals(off.shot),period+option)
   }
 }
 console.log('Lighting matrix passed')
 for(const [i,eye] of [[-16,2,-20],[0,2,-20],[16,2,-20],[16,2,20],[-16,2,20]].entries()){
   const target=[eye[0]+10,-5,-54]
   await capture('edge'+i,{eye,target})
   await capture('simple'+i,{eye,target,tier:'Low'})
 }
 for(const [i,outfit] of ['Cedar','Coast','Dune'].entries()){
   for(const [j,eye] of [[0,1.4,1.25],[1.3,1.15,-1.48],[1,1.15,1.6]].entries()){
     await capture('actor'+i+j,{eye,target:[0,j?.95:1.2,0],period:'Noon',outfit,speed:j*4,air:j===2})
   }
 }
 console.log('Coast and character views captured')
 await weatherCycles()
 }
 if(process.env.CONTACT_TRACE==='1'){
   const shaders=await page.evaluate(()=>[...new Set(window.contactShaders)])
   assert.ok(shaders.length,'expected compiled contact shaders')
   const terms=source=>[...source.matchAll(/2\.7,\s*4\.0,\s*2\.7/g)].length
   let ground=0
   for(const [i,source] of shaders.entries()){
     writeFileSync(out+'/contact-'+i+'.txt',source)
     let guarded=0
     for(const [,condition,body] of source.matchAll(/if\s*\(([^\n]+)\)\s*\{([^{}]*)\}/g)){
       const count=terms(body)
       if(!count||!/nodeUniform\d+\s*>\s*0\.0/.test(condition))continue
       if(!condition.includes('normalWorld'))ground++
       guarded+=count
     }
     assert.equal(guarded,terms(source),'both sole calculations must be guarded')
   }
   assert.ok(ground>0,'expected a ground shader with a uniform contact branch')
   console.log({compiledContactShaders:shaders.length,groundContactBranches:ground})
 }
}finally{await browser.close();await server.close()}
