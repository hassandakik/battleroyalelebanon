import * as T from 'three/webgpu'
import {district} from '../src/district.js'
import {city} from '../src/world.js'
import {environment} from '../src/lighting.js'
import {actor} from '../src/actor.js'
import {compressHeight} from '../src/compress.js'

export async function inspect(gpu,area=-1){
 const renderer=new T.WebGPURenderer({forceWebGL:!gpu,antialias:true})
 renderer.shadowMap.enabled=true
 await renderer.init()
 renderer.setSize(480,300)
 document.body.style.margin=0
 document.body.append(renderer.domElement)
 const camera=new T.PerspectiveCamera(60,1.6,.05,650)
 const {scene,roof,solids,site}=area<0?city():district(area)
 if(site)window.sights=site.landmarks.map(m=>{
   const x=m.x-site.origin.x,z=m.z-site.origin.z
   return [x,site.ground(x,z),z]
 })
 const light=environment(scene,roof)
 const avatar=actor(solids)
 scene.add(avatar.rig)
 const bc=gpu&&renderer.hasFeature('texture-compression-bc')
 const animate=(dt,period,weather,tier,ao,shadow)=>{
   const result=light(dt,camera,tier,period,weather,ao,shadow)
   renderer.render(scene,camera)
   return result
 }
 const shot=({eye=[0,4,10],target=[0,0,-4],dt=0,period='Sunset',weather='Clear',tier='High',ao=true,shadow=true,outfit,speed=0,air=false,side=0,forward=1,root=[0,0,0],frameTime=.12})=>{
   camera.position.fromArray(eye)
   camera.lookAt(...target)
   avatar.rig.visible=!!outfit
   if(outfit){
     avatar.rig.position.fromArray(root)
     avatar.outfit(outfit)
     avatar.pose(frameTime,speed,air,forward,side,null,root[1]||1)
   }
   const {rain,mist,hour}=animate(dt,period,weather,tier,ao,shadow)
   const {textures,geometries}=renderer.info.memory
   return {rain,mist,hour,textures,geometries}
 }
 window.inspectFrame=shot
 window.enableBC=()=>{if(bc){compressHeight(roof);roof.mat.needsUpdate=true}}
 return {gpu:!!renderer.backend.isWebGPUBackend,bc}
}
