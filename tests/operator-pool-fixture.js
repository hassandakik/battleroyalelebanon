import * as T from 'three/webgpu'
import {arena} from '../src/arena.js'
import {city} from '../src/world.js'
import {environment} from '../src/lighting.js'

export async function crowd(gpu){
 const renderer=new T.WebGPURenderer({forceWebGL:!gpu,antialias:true})
 await renderer.init()
 renderer.shadowMap.enabled=true
 renderer.setSize(768,480)
 document.body.style.margin=0;document.body.append(renderer.domElement)
 const {scene,roof}=city(),camera=new T.PerspectiveCamera(70,1.6,.05,650)
 const light=environment(scene,roof,renderer.coordinateSystem)
 const view=arena(scene,camera)
 const players=Array.from({length:40},(_,id)=>({id,team:id%2,hp:100,x:id?1.5*(id%8-4):0,y:0,z:id?1.5*(Math.floor(id/8)-2):0,yaw:id*.1,speed:id%2?5:0}))
 const me=players[0],state={players,radius:20,t:1,mode:'Royale'}
 window.crowdFrame=async phase=>{
   if(phase==='air')for(const p of players){p.y=3;p.chute=p.id%3!==0}
   if(phase==='reassign')for(const p of players){
     p.y=0;p.chute=false
     if(p.id%3===0&&p!==me)p.x+=80
     else if(p!==me)p.team=1-p.team
   }
   if(phase==='return')for(const p of players)if(p.x>50)p.x-=80
   const start=performance.now()
   view.draw(state,me,.1)
   const setupMs=performance.now()-start
   light(0,camera,'High','Noon','Clear',true,true)
   const rigs=[],rifles=[]
   scene.traverse(o=>{
     if(o.isSkinnedMesh)rigs.push(o)
     if(o.isInstancedMesh&&o.name==='Match rifles'||o.isMesh&&o.geometry.index?.count===324&&o.geometry.attributes.position.count===216&&o.material.metalness===.21)rifles.push(o)
   })
   let calls=0,triangles=0,shadowCalls=0,shadowTriangles=0
   const hooks=rigs.map(o=>[o,o.onBeforeRender,o.onBeforeShadow])
   for(const [o,render,shadow] of hooks){
     o.onBeforeRender=(...args)=>{
       calls++;triangles+=args[3].index.count/3
       return render.apply(o,args)
     }
     o.onBeforeShadow=(...args)=>{
       shadowCalls++;shadowTriangles+=args[4].index.count/3
       return shadow.apply(o,args)
     }
   }
   let rifleCalls=0,rifleTriangles=0,rifleShadowCalls=0,rifleShadowTriangles=0
   const weaponHooks=rifles.map(o=>[o,o.onBeforeRender,o.onBeforeShadow])
   for(const [o,render,shadow] of weaponHooks){
     o.onBeforeRender=(...args)=>{
       rifleCalls++;rifleTriangles+=args[3].index.count/3*(o.isInstancedMesh?o.count:1)
       return render.apply(o,args)
     }
     o.onBeforeShadow=(...args)=>{
       rifleShadowCalls++;rifleShadowTriangles+=args[4].index.count/3*(o.isInstancedMesh?o.count:1)
       return shadow.apply(o,args)
     }
   }
   try{
     renderer.render(scene,camera)
     if(gpu)await renderer.backend.device.queue.onSubmittedWorkDone()
   }finally{for(const [o,render,shadow] of [...hooks,...weaponHooks]){o.onBeforeRender=render;o.onBeforeShadow=shadow}}
   const geometries=new Set(rigs.map(o=>o.geometry)),materials=new Set(rigs.map(o=>o.material))
   const bytes=[...geometries].reduce((n,g)=>n+g.index.array.byteLength+Object.values(g.attributes).reduce((s,a)=>s+a.array.byteLength,0),0)
   return {rigs:rigs.length,visible:rigs.filter(o=>o.parent.visible).length,skeletons:new Set(rigs.map(o=>o.skeleton)).size,
     geometries:geometries.size,materials:materials.size,bytes,setupMs,
     calls,triangles,shadowCalls,shadowTriangles,rifleCalls,rifleTriangles,rifleShadowCalls,rifleShadowTriangles}
 }
 return {gpu:!!renderer.backend.isWebGPUBackend}
}
