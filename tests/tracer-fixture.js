import * as T from 'three/webgpu'
import {arena} from '../src/arena.js'

export async function prepareTracers(gpu){
 const renderer=new T.WebGPURenderer({forceWebGL:!gpu,antialias:true})
 await renderer.init()
 renderer.setSize(480,300)
 document.body.style.margin=0
 document.body.append(renderer.domElement)
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(70,1.6,.05,650)
 scene.background=new T.Color(0x102738)
 scene.add(new T.HemisphereLight(0xffeddf,0x9084ac,2))
 const view=arena(scene,camera)
 const players=Array.from({length:6},(_,id)=>({id,team:id%2,hp:100,y:0,x:id===5?60:id*1.25,z:-id,yaw:id*.25,speed:0}))
 const me=players[0],state={mode:'FFA',players,radius:30,t:1}
 const trail=scene.children.flatMap(o=>o.children).find(o=>o.isLineSegments&&o.geometry.attributes.color)
 const {position,color}=trail.geometry.attributes
 let transferred=0
 const note=(data,offset,count)=>{
   if(data===position.array||data===color.array)transferred+=(count??data.length-offset)*data.BYTES_PER_ELEMENT
 }
 if(gpu){
   const q=renderer.backend.device.queue,write=q.writeBuffer.bind(q)
   q.writeBuffer=(buffer,offset,data,start=0,count)=>{
     note(data,start,count)
     return count===undefined?write(buffer,offset,data,start):write(buffer,offset,data,start,count)
   }
 }else{
   const gl=renderer.backend.gl,write=gl.bufferSubData.bind(gl)
   gl.bufferSubData=(target,offset,data,start=0,count)=>{
     note(data,start,count)
     return count===undefined?write(target,offset,data,start):write(target,offset,data,start,count)
   }
 }
 window.tracerFrame=async active=>{
   state.t++
   for(const p of players)p.shot=active.includes(p.id)?{x:-3+p.id*.7,z:4-p.id,t:state.t,hit:p.id%2===1}:null
   view.draw(state,me,0)
   transferred=0
   renderer.render(scene,camera)
   if(gpu)await renderer.backend.device.queue.onSubmittedWorkDone()
   return {count:trail.geometry.drawRange.count,transferred}
 }
 return !!renderer.backend.isWebGPUBackend
}
