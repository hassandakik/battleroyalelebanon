// Compare both HUD map painters with the corresponding files from the parent.
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {chromium} from 'playwright'

const parent=process.env.BASE_RADAR
assert.ok(parent,'Set BASE_RADAR to the parent source directory')
const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox']})
try{
  const page=await browser.newPage()
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  const files=new Set(['radar.js','district-radar.js','round.js'])
  await page.route('**/*',route=>{
    const [,build,file]=new URL(route.request().url()).pathname.split('/')
    if(files.has(file)&&['parent','candidate'].includes(build)){
      return route.fulfill({path:resolve(build==='parent'?parent:'src',file),contentType:'text/javascript'})
    }
    return route.fulfill({contentType:'text/html',body:'<!doctype html>'})
  })
  await page.goto('http://localhost/')
  const rows=await page.evaluate(async()=>{
    function surface(width,height){
      const canvas=document.createElement('canvas')
      canvas.width=width;canvas.height=height
      return {canvas,g:canvas.getContext('2d',{willReadFrequently:true})}
    }
    const builds=await Promise.all(['parent','candidate'].map(async name=>{
      const {mapPainter}=await import('/'+name+'/radar.js')
      const {districtRadar}=await import('/'+name+'/district-radar.js')
      const roof=surface(280,328),field=surface(256,256)
      return {roof:{...roof,draw:mapPainter(roof.canvas)},
        field:{...field,draw:(...args)=>districtRadar(field.g,...args)}}
    }))
    const fields=[2,4],modes=['Royale','Relay','TDM','FFA']
    const calls=['stroke','fillRect','drawImage','moveTo','lineTo']
    function count(g){
      const counts=Object.fromEntries(calls.map(name=>[name,0]))
      for(const name of calls)g[name]=new Proxy(g[name],{
        apply(method,self,args){counts[name]++;return Reflect.apply(method,self,args)}
      })
      return counts
    }
    function roofs(roof,t){
      const me={x:12*Math.cos(t),z:8*Math.sin(t),team:0,hp:t%5?100:0,yaw:t*.27}
      const crowd=Array.from({length:t%4===3?99:8},(_,i)=>({
        x:i%15-7,z:Math.floor(i/15)*3-12,team:i%3,hp:i%7?100:0
      }))
      const mode=modes[t%4],state={t,mode,radius:8+t/2,
        objective:mode==='Relay'?{x:-4,z:7,radius:3}:null,players:[me,...crowd]}
      roof.draw(state,me,t%3?{x:0,z:-8}:null)
    }
    function districts(field,t){
      const {g}=field,p={x:200+t,z:-181-t*2}
      const scale=fields[t%2]
      const zone=t%4?{x:t%3?20:250,z:-175,r:42,to:{x:24,z:-180,r:35}}:null
      const marks=[{x:425,z:-90,color:'#41ffe2'},{x:170,z:-200,color:'#ffda32',r:5}]
      const plane=t%3?{start:{x:0,z:-175},end:{x:550,z:-63}}:null
      g.fillStyle='#264051';g.fillRect(0,0,256,256)
      field.draw(p,t*.4,zone,marks,scale,Math.PI/(4+t%6),plane)
    }
    function replay(draw,view,start,frames){
      const before=performance.now()
      for(let i=0;i<frames;i++)draw(view,start+i)
      // Read one pixel to submit the queued 2D work for the sample.
      view.g.getImageData(128,128,1,1)
      return (performance.now()-before)*1000/frames
    }
    const rows=[]
    for(const [key,draw] of [['roof',roofs],['field',districts]]){
      const surfaces=builds.map(build=>build[key])
      const samples=[[],[]]
      for(let i=0;i<4;i++)for(const view of surfaces)replay(draw,view,i*48,48)
      for(let i=0;i<16;i++)for(const index of [i%2,1-i%2]){
        samples[index].push(replay(draw,surfaces[index],i*48,48))
      }
      const medianUs=samples.map(values=>{
        values.sort((a,b)=>a-b)
        return (values[7]+values[8])/2
      })
      // Warm the static paths/layers before measuring the calls on the live map.
      for(const view of surfaces)draw(view,0)
      const counts=surfaces.map(view=>count(view.g))
      let mismatches=0,largestDifference=0
      for(let t=1;t<=24;t++){
        const [a,b]=surfaces.map(view=>{
          draw(view,t)
          return view.g.getImageData(0,0,view.canvas.width,view.canvas.height).data
        })
        for(let i=0;i<a.length;i++)if(a[i]!==b[i]){
          mismatches++
          largestDifference=Math.max(largestDifference,Math.abs(a[i]-b[i]))
        }
      }
      rows.push({key,counts,mismatches,largestDifference,medianUs})
    }
    return rows
  })
  console.log(browser.version(),JSON.stringify(rows,null,2))
  assert.deepEqual(errors,[])
  const [roof,field]=rows
  for(const row of rows)assert.equal(row.mismatches,0,row.key+' raster output changed')
  assert.equal(roof.counts[1].fillRect,0,'cached roof should skip repeated grid and walls')
  assert.equal(roof.counts[1].drawImage,24)
  assert.equal(field.counts[0].stroke,field.counts[1].stroke)
  for(const name of ['moveTo','lineTo'])assert.equal(field.counts[0][name]-field.counts[1][name],16*24)
}finally{await browser.close()}
