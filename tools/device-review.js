import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {stages,duration,warmup} from '../src/device-test.js'

const limits={mobile:[30,40],capable:[58,20]}
const finite=n=>Number.isFinite(n)&&n>=0
// The device class must come from the test plan. Never infer hardware from
// a browser string or automatically attest a result based on a JSON export.
export function review(build,hardware,weather,endurance){
 const failures=[],results=[]
 const check=(ok,message)=>{if(!ok)failures.push(message)}
 if(!Object.hasOwn(limits,hardware)||!/^[a-f0-9]{16}$/.test(build))throw Error('Expected build ID and mobile or capable class')
 const [fps,p95]=limits[hardware]
 for(const [label,run,expected,length] of [['weather',weather,stages,duration],['endurance',endurance,['Changing'],1200]]){
   check(run?.build===build&&run?.complete===true,label+' incomplete or wrong build')
   check(['WebGPU','WebGL 2'].includes(run?.backend)&&typeof run?.browser==='string'&&run.browser.length>0,label+' missing browser')
   check(Array.isArray(run?.screen)&&run.screen.length===2&&run.screen.every(n=>Number.isInteger(n)&&n>0)&&finite(run.devicePixelRatio)&&run.devicePixelRatio>0,label+' missing display')
   check(Array.isArray(run?.results)&&run.results.length===expected.length,label+' missing stages')
   const resources=Array.isArray(run?.resources)?run.resources:[]
   for(const [i,name] of expected.entries()){
     const r=run?.results?.[i]
     if(!r||r.weather!==name){failures.push(name+' missing');continue}
     check([r.fps,r.seconds,r.p95Ms,r.p99Ms,r.medianMs,r.maxMs,r.stallsOver100ms].every(finite)&&
       Number.isSafeInteger(r.frames)&&r.frames>0&&r.seconds>=length&&r.seconds<=length+r.maxMs/1000+.01&&
       Math.abs(r.frames/r.seconds-r.fps)<.05&&r.medianMs<=r.p95Ms&&r.p95Ms<=r.p99Ms&&r.p99Ms<=r.maxMs&&
       Number.isInteger(r.stallsOver100ms)&&r.stallsOver100ms<=r.frames&&(r.maxMs>100)===(r.stallsOver100ms>0),name+' invalid timing')
     check(r.fps>=fps&&r.p95Ms<=p95,name+' frame budget missed')
     check(r.stallsOver100ms<=1,name+' repeated stalls over 100 ms')
     const points=resources.filter(x=>x?.weather===name)
     const counts=['geometries','textures','triangles','draws','width','height']
     check(points.length===(length+warmup)/5+1&&points.every((p,j)=>p.at===j*5&&counts.every(k=>Number.isInteger(p[k])&&p[k]>0)),name+' resource gaps')
     const delta=k=>points.length?points.at(-1)[k]-points[0][k]:null
     results.push({name,fps:r.fps,p95:r.p95Ms,max:r.maxMs,stalls:r.stallsOver100ms,textureChange:delta('textures'),geometryChange:delta('geometries')})
   }
 }
 for(const key of ['browser','backend','screen','devicePixelRatio','preset','ao','shadows','compression']){
   check(weather?.[key]!=null&&JSON.stringify(weather[key])===JSON.stringify(endurance?.[key]),key+' missing or changed')
 }
 return {build,hardware,results,failures,qualification:'Pending physical device, visual, thermal and memory review'}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [build,kind,a,b]=process.argv.slice(2)
 const load=path=>JSON.parse(readFileSync(path,'utf8'))
 const report=review(build,kind,load(a),load(b))
 console.log(JSON.stringify(report,null,2))
 if(report.failures.length)process.exitCode=1
}
