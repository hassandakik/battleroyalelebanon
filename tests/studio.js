import * as T from 'three/webgpu'
import {country,fetchRegion} from '../src/region.js'
import {fleet} from '../src/fleet.js'
import {drive,overlaps,vehicle} from '../src/motor.js'
import {district} from '../src/district.js'
import {prepare,streamer} from '../src/stream.js'
import {ready,simulation} from '../src/physics.js'
import {dropView} from '../src/drill.js'
import {city} from '../src/world.js'
import {environment} from '../src/lighting.js'
import {facadeRain,scenery} from '../src/scenery.js'
import {actor} from '../src/actor.js'
import {bc4,compressHeight} from '../src/compress.js'
import {streetSurface} from '../src/surfaces.js'

export async function inspect(gpu,area=-1,antialias=true,all=false){
 const renderer=new T.WebGPURenderer({forceWebGL:!gpu,antialias})
 renderer.shadowMap.enabled=true
 await renderer.init()
 renderer.setSize(480,300)
 document.body.style.margin=0
 document.body.append(renderer.domElement)
 const camera=new T.PerspectiveCamera(60,1.6,.05,650)
 const level=area<=-3?country(await fetchRegion(null,all),-3-area):area===-2?prepare(district(0),0):area<0?city():district(area)
 const {scene,roof,solids,site}=level
 let update
 if(area<=-3){
   await ready
   const sim=simulation(solids,level.bounds,level)
   let cars
   const stream=level.viewer(sim,(dx,dz)=>cars?.shift(dx,dz))
   window.fleetView=async ({town,tier='Low',period='Noon',weather='Clear'})=>{
     cars??=fleet(level,sim,()=>{})
     const t=site.region.spots[town],o=site.where()
     const y=t.site.base-site.base
     sim.teleport({x:t.x-o.x,y:y+1,z:t.z-o.z+9})
     for(let n=0;n<60;n++)stream(sim.position(),tier)
     const {x,z}=sim.position(),eye=[x+8,y+4,z+13]
     cars.view?.({x:eye[0],z:eye[2]},camera)
     renderer.info.reset()
     const frame=window.inspectFrame({eye,target:[x-1,y+.5,z+4],tier,period,weather,contact:false})
     if(gpu)await renderer.backend.device.queue.onSubmittedWorkDone()
     const meshes=cars.cars.flatMap(v=>v.model.root.children)
     const geometries=new Set(meshes.map(m=>m.geometry)),materials=new Set(meshes.map(m=>m.material))
     const bytes=[...geometries].reduce((n,g)=>n+g.index.array.byteLength+Object.values(g.attributes).reduce((s,a)=>s+a.array.byteLength,0),0)
     return {roots:cars.cars.filter(v=>v.model.root.parent===scene).length,meshes:meshes.length,uniqueGeometries:geometries.size,uniqueMaterials:materials.size,bytes,
       calls:renderer.info.render.drawCalls,triangles:renderer.info.render.triangles,
       ...sim.counts(),...frame}
   }
   window.nationalShadow=async ({town,dx=0,dz=12,height=3,tier='High',period='Noon',shadow=true,weather='Clear'})=>{
     const t=site.region.spots[town],o=site.where()
     const tx=t.x-o.x+dx,tz=t.z-o.z+dz
     sim.teleport({x:tx,y:level.ground(tx,tz)+height,z:tz})
     for(let n=0;n<60;n++)stream(sim.position(),tier)
     const {x,y,z}=sim.position()
     return window.shadowView({eye:[x,y,z],target:[x-4,y-2,z-25],tier,period,shadow,weather,contact:false})
   }
   window.shadowRecenter=async ({period,restore=false,shadow=true,hold=false,dt=0,weather='Clear'})=>{
     const t=site.region.spots[8]
     if(restore)level.recenter()
     else if(!hold){
       const o=site.where(),x=t.x-o.x,z=t.z-o.z+13
       sim.teleport({x,y:level.ground(x,z)+4,z})
       for(let n=0;n<60;n++)stream(sim.position(),'High')
     }
     const {x,y,z}=sim.position()
     const frame=window.inspectFrame({eye:[x,y,z],target:[x-3,y-2,z-19],
       tier:'High',period,shadow,contact:false,shadowProbe:[x,y-2,z-12],dt,weather})
     if(gpu)await renderer.backend.device.queue.onSubmittedWorkDone()
     return {...frame,origin:[site.where().x,site.where().z],
       sunZ:(sun.position.z-sun.target.position.z)/70}
   }
   let farmhouse,exposure,previousTerrain
   window.streamedExposure=async ({period,ao=true,reload=false})=>{
     const travel=(wx,wz)=>{
       const o=site.where(),x=wx-o.x,z=wz-o.z
       sim.teleport({x,y:level.ground(x,z)+1,z})
       for(let n=0;n<60;n++)stream(sim.position(),'High')
     }
     if(!farmhouse){
       const home=site.where(),wx=home.x+700,wz=home.z+220
       travel(wx,wz)
       const o=site.where()
       const house=level.solids.filter(([x,y,z,w,h,d,,roof])=>!roof&&w>=10&&w<=13&&h>=11.25&&d===10&&
         site.region.spots.every(t=>Math.max(Math.abs(x+o.x-t.x),Math.abs(z+o.z-t.z))>268))
         .sort((a,b)=>Math.hypot(a[0]+o.x-wx,a[2]+o.z-wz)-Math.hypot(b[0]+o.x-wx,b[2]+o.z-wz))[0]
       if(!house)throw Error('Streamed farmhouse unavailable')
       farmhouse=[house[0]+o.x,house[2]+o.z]
     }
     const [wx,wz]=farmhouse
     let reloaded=false
     if(reload){
       const away=site.region.spots[8]
       travel(away.x,away.z+12)
       reloaded=previousTerrain?.parent===null&&Math.hypot(wx-site.where().x,wz-site.where().z)>6000
     }
     travel(wx,wz)
     const o=site.where(),x=wx-o.x,z=wz-o.z
     const terrain=scene.children.find(c=>c.isGroup&&x>=c.position.x&&x<c.position.x+256&&z>=c.position.z&&z<c.position.z+256&&
       c.children.some(m=>m.isMesh&&roof.grounds.has(m.material)))
     previousTerrain=terrain
     const map=terrain?.children.find(m=>roof.grounds.has(m.material))?.material.aoMap
     const mask=map?.image.data
     if(mask)exposure??=mask.slice()
     const sameExposure=mask?.every((value,i)=>value===exposure[i])??false
     renderer.info.reset()
     const frame=window.inspectFrame({eye:[x+4,level.ground(x+4,z+11)+2.3,z+11],
       target:[x,level.ground(x,z+5)+.6,z+5],tier:'High',period,ao,shadow:false,contact:false})
     const {drawCalls:calls,triangles}=renderer.info.render
     if(gpu)await renderer.backend.device.queue.onSubmittedWorkDone()
     return {...frame,farmhouse,reloaded,sameExposure,maskBytes:mask?.byteLength??0,calls,triangles}
   }
   window.roadJoin=async ({ticks=0,weather='Rain',sample=false,start=-15,tier='High',jitter=0,probes=false})=>{
     const {region}=site,t=region.spots[all?9:0],o=site.where(),id=all?610018:13783
     const {a,b}=region.segment(id)
     const along=new T.Vector2(b.x-a.x,b.z-a.z),length=along.length()
     along.normalize()
     const cross=(t.z-256-a.z)/along.y
     const x=a.x+cross*along.x-o.x,z=t.z-256-o.z
     const point=(d,lane=0)=>[x+along.x*d+along.y*lane,z+along.y*d-along.x*lane]
     const [startX,startZ]=point(start,1.65)
     const v=vehicle('Car',startX,level.ground(startX,startZ),startZ,Math.atan2(-along.x,-along.y))
     v.seat=0;v.speed=18
     for(let n=0;n<70;n++)stream(v,tier)
     for(let n=0;n<ticks;n++){
       drive(v,1,0,false,level.ground,p=>!level.canExit(p.x,p.z)||solids.some(b=>overlaps(p,b)))
       stream(v,tier)
     }
     const signed=(v.x-x)*along.x+(v.z-z)*along.y
     const eye=[v.x+along.y*jitter,v.y+2.6,v.z-along.x*jitter],look=point(signed+17,1.2+jitter)
     renderer.info.reset()
     const frame=window.inspectFrame({eye,target:[look[0],level.ground(...look)+.5,look[1]],
       period:'Sunset',tier,weather,contact:false})
     const {drawCalls:calls,triangles}=renderer.info.render
     let errors
     if(sample){
       const surfaces=[]
       scene.traverse(obj=>{if(obj.isMesh&&roof.grounds.has(obj.material))surfaces.push(obj)})
       const ray=new T.Raycaster(),down=new T.Vector3(0,-1,0),origin=new T.Vector3()
       errors={before:0,after:0,checked:0}
       for(let d=-14;d<=14;d+=.25){
         // Exclude anti-aliased stripe endpoints and the geometric seam.
         const phase=(cross+d+region.dashOffset(id))%7
         if(cross+d<0||cross+d>length||Math.abs(d)<.4||Math.min(phase,Math.abs(phase-3),7-phase)<.7)continue
         const [px,pz]=point(d,0)
         ray.set(origin.set(px,level.ground(px,pz)+5,pz),down)
         const hit=ray.intersectObjects(surfaces,false)[0]
         if(!hit)throw Error('Missing ground under the road')
         const canvas=hit.object.material.map.image
         const cx=Math.floor(hit.uv.x*canvas.width),cz=Math.floor((1-hit.uv.y)*canvas.height)
         const rgba=canvas.getContext('2d').getImageData(cx,cz,1,1).data
         const stripe=rgba[0]>=103&&rgba[0]-rgba[2]>27
         if(stripe!==(phase<3))errors[d<0?'before':'after']++
         errors.checked++
       }
     }
     const projected=[]
     if(probes){
       // Follow the real paint, not pixels at a fixed screen coordinate:
       // the same stripe and surrounding asphalt are compared as the camera moves.
       const screen=(d,lane)=>{
         const [px,pz]=point(d,lane)
         const p=new T.Vector3(px,level.ground(px,pz)+.002,pz).project(camera)
         return [(p.x+1)*240-.5,(1-p.y)*150-.5]
       }
       for(let d=1.5-cross-region.dashOffset(id);d<length-cross;d+=7){
         const distance=d-signed
         if(distance<6||distance>42)continue
         for(const offset of [-.65,0,.65]){
           const center=screen(d+offset,0),left=screen(d+offset,-1),right=screen(d+offset,1)
           if([center,left,right].every(([u,v])=>u>=2&&u<477&&v>=2&&v<297))
             projected.push({d:d+offset,distance:distance+offset,center,left,right})
         }
       }
     }
     if(gpu)await renderer.backend.device.queue.onSubmittedWorkDone()
     return {...frame,errors,calls,triangles,speed:v.speed,hp:v.hp,signed,projected}
   }
   // Follow the next national segment after Sidon's boundary instead of
   // extrapolating a straight road through the city. Keep the real motor
   // and collision checks; gather independent checkpoints in one drive.
   window.roadDuskTravel=async ({weather='Rain'}={})=>{
     if(!all)throw Error('National route only')
     const {region}=site,t=region.spots[9],o=site.where()
     const segments=[610018,610019].map(id=>{
       const {a,b}=region.segment(id),x=a.x-o.x,z=a.z-o.z,dx=b.x-a.x,dz=b.z-a.z,length=Math.hypot(dx,dz)
       return {x,z,dx:dx/length,dz:dz/length,length}
     })
     const [first,next]=segments
     const cross=(t.z-256-o.z-first.z)/first.dz
     const lane=1.65
     const point=d=>{
       const s=d<first.length?first:next
       const u=d<first.length?d:d-first.length
       return [s.x+s.dx*u+s.dz*lane,s.z+s.dz*u-s.dx*lane]
     }
     const progress=v=>{
       const u=(v.x-first.x)*first.dx+(v.z-first.z)*first.dz
       return u<first.length?u:first.length+(v.x-next.x)*next.dx+(v.z-next.z)*next.dz
     }
     const [x,z]=point(cross-55)
     const v=vehicle('Car',x,level.ground(x,z),z,Math.atan2(-first.dx,-first.dz))
     v.seat=0;v.speed=18
     for(let n=0;n<70;n++)stream(v,'Low')
     const checkpoints=[0,120,240,360,480,600,720],states=[]
     // Let the test capture every checkpoint without restarting the drive.
     let ticks=0
     window.roadDuskNext=async ()=>{
       const end=checkpoints[states.length]
       if(end===undefined)throw Error('Route already complete')
       for(;ticks<end;ticks++){
         const target=point(progress(v)+15)
         const wanted=Math.atan2(v.x-target[0],v.z-target[1])
         const error=Math.atan2(Math.sin(wanted-v.yaw),Math.cos(wanted-v.yaw))
         drive(v,1,Math.max(-1,Math.min(1,-2*error)),false,level.ground,p=>!level.canExit(p.x,p.z)||solids.some(b=>overlaps(p,b)))
         stream(v,'Low')
       }
       const d=progress(v),look=point(d+17),onRoad=point(d)
       renderer.info.reset()
       const frame=window.inspectFrame({eye:[v.x,v.y+2.6,v.z],target:[look[0],level.ground(...look)+.5,look[1]],tier:'Low',period:'Sunset',weather,contact:false})
       const {drawCalls:calls,triangles}=renderer.info.render
       if(gpu)await renderer.backend.device.queue.onSubmittedWorkDone()
       const state={...frame,ticks,speed:v.speed,hp:v.hp,signed:d-cross,offset:Math.hypot(v.x-onRoad[0],v.z-onRoad[1]),calls,triangles}
       states.push(state)
       return state
     }
     return window.roadDuskNext()
   }
   window.wetSeam=async ({edge,offset=0,weather='Rain',shadow=true})=>{
     const x=edge,z=edge===128?178:184
     for(let n=0;n<70;n++)stream({x,z},'High')
     const eyeX=x+offset,eyeZ=z+8
     renderer.info.reset()
     const frame=window.inspectFrame({eye:[eyeX,level.ground(eyeX,eyeZ)+1.7,eyeZ],
       target:[x,level.ground(x,z)+.25,z],tier:'High',period:'Sunset',weather,shadow,contact:false})
     const {drawCalls:calls,triangles}=renderer.info.render
     if(gpu)await renderer.backend.device.queue.onSubmittedWorkDone()
     return {...frame,calls,triangles}
   }
   window.townView=async ({town,interact=false,reset=false})=>{
     if(reset)sim.reset()
     const t=site.region.spots[town],o=site.where()
     const y=t.site.base-site.base
     sim.teleport({x:t.x-o.x,y:y+1.27,z:t.z-o.z+4.3})
     for(let n=0;n<60;n++)stream(sim.position(),'Low')
     const d=sim.nearby()
     if(!d||interact&&!sim.interact())throw Error('Door unavailable')
     const [x,cy,z]=d.shape
     const hit=sim.ray({x,y:cy,z:z+.4},{x:0,y:0,z:-1},.8)
     const frame=window.inspectFrame({eye:[x,y+2,z+8],target:[x,y+1.7,z-2],period:'Noon',tier:'Low',contact:false})
     if(gpu)await renderer.backend.device.queue.onSubmittedWorkDone()
     return {open:!!d.open,visible:d.mesh.visible,blocked:hit<.8,doors:level.doors.length,
       grounds:roof.grounds.size,...sim.counts(),...frame}
   }
   // Aim down at a shared 256 m edge outside the town. Return after
   // unloading the first set of tiles and reusing its maps.
   window.border=async ({east,south,period,altitude,shore=false,tier='Low',dt=0,streamTier=tier,heading=null})=>{
     const origin=site.where(),x=altitude?east:Math.round((origin.x+east)/256)*256-origin.x,z=south
     const y=level.ground(x,z)
     let count
     for(let n=0;n<100;n++)count=stream({x,z},streamTier)
     const eye=altitude?[x,y+altitude,z]:[x,y+68,z+45]
     const target=heading?[x+heading[0],y,z+heading[1]]:shore?[x-65,y+altitude-13,z]:altitude?[x-altitude*.9,y,z]:[x,y,z]
     renderer.info.reset()
     const frame=window.inspectFrame({eye,target,period,tier,dt,contact:false,descent:altitude?dropView(altitude):0})
     const {drawCalls:calls,triangles}=renderer.info.render
     let reliefFaces=0
     scene.traverse(o=>{if(o.isMesh&&o.geometry.attributes.position.count===4225&&roof.grounds.has(o.material))reliefFaces+=o.geometry.index.count/3})
     // Both fixtures point inland and the sea must be fully occluded.
     window.withoutSea=async ()=>{
       const water=scene.getObjectByName('Sea')
       water.visible=false
       try{
         renderer.render(scene,camera)
         if(gpu)await renderer.backend.device.queue.onSubmittedWorkDone()
       }finally{water.visible=true}
     }
     if(gpu)await renderer.backend.device.queue.onSubmittedWorkDone()
     return {x,y,z,inside:level.inside(x,z),count,tiles:sim.counts().tiles,calls,triangles,reliefFaces,...frame}
   }
 }
 if(area===-2){
   await ready
   const sim=simulation(solids,level.bounds,level)
   update=streamer(level,sim)
   window.street=async ({f,period,shop=false,tier='Low'})=>{
     const [dx,,dz]=site.route.offset
     const x=dx*f,z=dz*f+(shop?13:36),y=site.route.ground(x,z)
     const count=update({x,z},tier)
     const eye=[x,y+(shop?2:6),z]
     const target=shop?[x,3,z-13]:[x+(f===1?24:-24),y+3,z-5]
     const frame=window.inspectFrame({eye,target,tier,period})
     const {drawCalls,triangles}=renderer.info.render
     if(gpu)await renderer.backend.device.queue.onSubmittedWorkDone()
     await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())))
     let bytes=0,expanded=0,faces=0,chunks=0
     for(const obj of scene.children)if(obj.userData.chunk){
       chunks++
       const g=obj.geometry
       faces+=g.index.count/3
       // WebGPU widens 16-bit indices lazily, as chunks enter the frustum.
       bytes+=g.index.array.byteLength
       expanded+=4*g.index.count
       for(const a of Object.values(g.attributes)){
         bytes+=a.array.byteLength
         expanded+=a.array.byteLength
       }
     }
     return {bytes,expanded,faces,chunks,drawCalls,triangles,count,tiles:sim.counts().tiles,textures:frame.textures}
   }
   window.drive=({metres,period='Noon',dt=0,tier='Low',weather='Clear'})=>{
     const [dx,,dz]=site.route.offset
     const center=d=>36+dz*T.MathUtils.clamp((d-256)/(-dx-512),0,1)
     const z=center(metres),h=site.route.ground(-metres,z)
     const count=update({x:-metres,z},tier)
     const eye=[-metres,h+2,z],target=[-metres-20,h+.25,center(metres+20)]
     const frame=window.inspectFrame({eye,target,period,weather,tier,dt})
     return {...frame,count,tiles:sim.counts().tiles,dusk:roof.dusk.value,
       calls:renderer.info.render.drawCalls,triangles:renderer.info.render.triangles}
   }
   window.visit=f=>{
     const [x,,z]=site.route.offset
     const h=site.route.ground(x*f,z*f+36)
     const count=update({x:x*f,z:z*f+36},'Low')
     const data=window.inspectFrame({eye:[x*f,h+5,z*f+36],target:[x*f-18,h+2,z*f+36],period:'Noon',tier:'Low'})
     return {...data,count,...sim.counts()}
   }
 }
 if(site)window.sights=site.landmarks.map(m=>{
   const x=m.x-site.origin.x,z=m.z-site.origin.z
   return [x,site.ground(x,z),z]
 })
 // A point strictly inside one terrain triangle, with the same winding
 // and heights used by rendering and Rapier. Keep the camera clear.
 if(area>=0){
   outer:for(const {vertices,indices} of level.tiles){
     for(let i=0;i<indices.length;i+=3){
       const [a,b,c]=[0,1,2].map(k=>new T.Vector3().fromArray(vertices,3*indices[i+k]))
       const normal=new T.Triangle(a,b,c).getNormal(new T.Vector3())
       if(normal.y<.93||normal.y>.98)continue
       const p=a.add(b).add(c).multiplyScalar(1/3)
       if(Math.hypot(p.x,p.z)>170||solids.some(([x,,z,w,,d])=>Math.abs(p.x-x)<w/2+4&&Math.abs(p.z-z)<d/2+4))continue
       window.slope={point:p.toArray(),normal:normal.toArray()}
       break outer
     }
   }
 }
 const light=environment(scene,roof,renderer.coordinateSystem)
 const avatar=actor(solids)
 scene.add(avatar.rig)
 const bc=gpu&&renderer.hasFeature('texture-compression-bc')
 const animate=(dt,period,weather,tier,ao,shadow,contact,descent,stormLift)=>{
   const result=light(dt,camera,tier,period,weather,ao,shadow,descent,contact?avatar:null,stormLift)
   renderer.render(scene,camera)
   return result
 }
 let sampleWalls
 window.plasterWeather=async ({distance=10,weather='Clear',dry=false,dt=0})=>{
   if(!sampleWalls){
     sampleWalls=new T.Group()
     const kit=scenery(sampleWalls,roof.dusk)
     for(const [x,mask] of [[-3,-2],[0,-1],[3,0]])kit.box(x,100,0,2.9,4,.2,0xe0ccae,false,mask)
     kit.finish()
     scene.add(sampleWalls)
   }
   camera.position.set(0,100,distance)
   camera.lookAt(0,100,0)
   const {rain}=light(dt,camera,'High','Noon',weather,true,false)
   const wet=facadeRain(roof.dusk)
   if(dry)wet.value=0
   renderer.render(scene,camera)
   if(gpu)await renderer.backend.device.queue.onSubmittedWorkDone()
   return {rain,wet:wet.value,textures:renderer.info.memory.textures}
 }
 window.plasterShader=async()=> (await renderer.debug.getShaderAsync(scene,camera,sampleWalls.children[0])).fragmentShader
 const sun=scene.children.find(o=>o.isDirectionalLight)
 const shot=({eye=[0,4,10],target=[0,0,-4],dt=0,period='Sunset',weather='Clear',tier='High',ao=true,shadow=true,outfit,speed=0,air=false,side=0,forward=1,root=[0,0,0],frameTime=.12,contact=true,descent=0,stormLift=descent,support=null,shadowProbe=[0,1,4]})=>{
   camera.position.fromArray(eye)
   camera.lookAt(...target)
   avatar.rig.visible=!!outfit
   if(outfit){
     avatar.rig.position.fromArray(root)
     avatar.outfit(outfit)
     avatar.pose(frameTime,speed,air,forward,side,support?new T.Vector3(...support):null,root[1]||1)
   }
   const {rain,mist,hour}=animate(dt,period,weather,tier,ao,shadow,contact,descent,stormLift)
   const {textures,geometries}=renderer.info.memory
   const probe=new T.Vector3().fromArray(shadowProbe).applyMatrix4(sun.shadow.matrix)
   return {rain,mist,hour,textures,geometries,...(site?{uv:[probe.x*sun.shadow.mapSize.x,probe.y*sun.shadow.mapSize.y]}:{})}
 }
 window.inspectFrame=shot
 let pavementSample
 window.grazingPavement=async ({distance,control=false,weather='Clear'})=>{
   if(!pavementSample){
     const stage=new T.Scene()
     stage.background=new T.Color(0x829ab2)
     const lamp=new T.DirectionalLight(0xfffaf3,3.9)
     lamp.position.set(0,20,-2)
     stage.add(lamp,new T.HemisphereLight(0xffe9d6,0x9084ac,1.63))
     const map=new T.DataTexture(new Uint8Array([166,156,137,255]),1,1)
     map.colorSpace=T.SRGBColorSpace
     map.needsUpdate=true
     const variants=[false,true].map(control=>{
       const mat=new T.MeshStandardNodeMaterial({map,fog:false})
       const sample={mat}
       const grain=streetSurface(sample)
       if(control)grain.anisotropy=1
       return {mat,grain,wet:sample.wet}
     })
     const plate=new T.Mesh(new T.PlaneGeometry(128,256).rotateX(-Math.PI/2),variants[0].mat)
     plate.position.set(0,100,-24)
     stage.add(plate)
     pavementSample={plate,variants,stage}
   }
   const {plate,variants,stage}=pavementSample
   const {mat,grain,wet}=variants[Number(control)]
   camera.position.set(0,101.45,8)
   camera.lookAt(0,100,8-distance)
   plate.material=mat
   wet.value=Number(weather==='Rain')
   renderer.render(stage,camera)
   if(gpu)await renderer.backend.device.queue.onSubmittedWorkDone()
   return {anisotropy:grain.anisotropy,size:[grain.image.width,grain.image.height],bytes:grain.image.data.byteLength}
 }
 window.shopFloor=async ({period,z,dry=false,boots=false,contact=true})=>{
   const frame=shot({eye:[.9,1.75,z+1.25],target:[0,0,z],root:[0,0,z],
     outfit:boots?'Cedar':null,frameTime:0,period,contact,tier:'Low',weather:'Rain',shadow:false})
   if(dry){
     // Compare only wet ground shading under the same sky and rain.
     roof.wet.value=0
     renderer.render(scene,camera)
   }
   if(gpu)await renderer.backend.device.queue.onSubmittedWorkDone()
   return frame
 }
 let edgeReceiver
 window.streetShadowEdge=async ({offset,shadow=true})=>{
   // Keep the screen crop on the same world point as the light's tracked
   // position advances. Put the isolated receiver above the skyline.
   const point=new T.Vector3(0,90,0)
   camera.position.set(0,96,10)
   camera.lookAt(point)
   if(!edgeReceiver){
     light(0,camera,'High','Dawn','Clear',true,true)
     const towards=sun.position.clone().sub(sun.target.position).normalize()
     const matte=new T.MeshLambertMaterial({color:0x909090,fog:false})
     const slab=new T.Mesh(new T.PlaneGeometry(36,28).rotateX(-Math.PI/2),matte)
     slab.position.copy(point)
     slab.receiveShadow=true
     const block=new T.Mesh(new T.BoxGeometry(4,4,4),matte)
     block.position.copy(point).addScaledVector(towards,8)
     block.castShadow=true
     scene.add(slab,block)
     edgeReceiver=new T.Vector3().crossVectors(T.Object3D.DEFAULT_UP,towards).normalize()
   }
   light(0,{position:point.clone().addScaledVector(edgeReceiver,offset)},'High','Dawn','Clear',true,shadow)
   renderer.render(scene,camera)
   if(gpu)await renderer.backend.device.queue.onSubmittedWorkDone()
   const projected=point.applyMatrix4(sun.shadow.matrix)
   return {uv:projected.x,size:sun.shadow.mapSize.toArray()}
 }
 window.shadowView=async options=>{
   let calls=0,triangles=0,chunkCalls=0,chunkTriangles=0
   const original=new Map()
   scene.traverse(o=>{
     if(!o.isMesh)return
     original.set(o,o.onBeforeShadow)
     o.onBeforeShadow=(...args)=>{
       const g=args[4],group=args[6]
       const n=(group?.count??g.index?.count??g.attributes.position.count)/3
       calls++;triangles+=n
       if(o.userData.chunk){chunkCalls++;chunkTriangles+=n}
       original.get(o).apply(o,args)
     }
   })
   try{
     const frame=shot(options)
     if(gpu)await renderer.backend.device.queue.onSubmittedWorkDone()
     return {calls,triangles,chunkCalls,chunkTriangles,...frame}
   }finally{for(const [o,fn] of original)o.onBeforeShadow=fn}
 }
 // Count the actual scene-tree and box-transform work in environment()
 // with forty articulated operators present. No renderer is invoked in this
 // microbenchmark: timings are CPU diagnostics, not frame measurements.
 window.shadowWork=(step=.015)=>{
   const bodies=Array.from({length:39},()=>actor([],true))
   const eye=camera.position.clone(),visible=avatar.rig.visible
   avatar.rig.visible=true
   bodies.forEach((body,i)=>{
     body.rig.position.set(eye.x+i%8,eye.y-2,eye.z-4-Math.floor(i/8)*2)
     scene.add(body.rig)
   })
   const frames=120
   function run(){
     for(let i=0;i<frames;i++){
       camera.position.x=eye.x+i*step
       light(0,camera,'High','Noon','Clear',true,true)
     }
   }
   try{
     run();run()
     let visits=0,transforms=0,queries=0
     const walk=T.Object3D.prototype.traverseVisible,box=T.Box3.prototype.applyMatrix4,intersect=T.Frustum.prototype.intersectsBox
     T.Object3D.prototype.traverseVisible=function(fn){visits++;return walk.call(this,fn)}
     T.Box3.prototype.applyMatrix4=function(matrix){transforms++;return box.call(this,matrix)}
     T.Frustum.prototype.intersectsBox=function(bounds){queries++;return intersect.call(this,bounds)}
     try{run()}finally{
       T.Object3D.prototype.traverseVisible=walk;T.Box3.prototype.applyMatrix4=box
       T.Frustum.prototype.intersectsBox=intersect
     }
     const ms=[]
     for(let i=0;i<7;i++){
       const t=performance.now();run();ms.push((performance.now()-t)/frames)
     }
     ms.sort((a,b)=>a-b)
     let sceneNodes=0,chunks=0
     scene.traverse(o=>{sceneNodes++;if(o.userData.chunk)chunks++})
     return {frames,sceneNodes,chunks,visits,transforms,queries,medianMs:ms[3],ms}
   }finally{
     camera.position.copy(eye);avatar.rig.visible=visible
     for(const body of bodies){scene.remove(body.rig);body.model.geometry.dispose();body.model.material.dispose();body.model.skeleton.dispose()}
   }
 }
 // Decode BC4 blocks on the CPU to compare visible error on WebGL systems
 // without a compressed texture backend. This does not measure GPU memory.
 window.reviewBC=()=>{
   const tex=roof.bump,{data,width}=tex.image
   const levels=bc4(data,width)
   let bytes=0,peak=0,total=0
   for(const {data:blocks,width:n} of levels){
     bytes+=blocks.length
     const decoded=new Uint8Array(n*n)
     let pos=0
     for(let y=0;y<n;y+=4)for(let x=0;x<n;x+=4){
       const a=blocks[pos++],b=blocks[pos++]
       const palette=[a,b]
       for(let i=1;i<=6;i++)palette.push(a>b?Math.round(((7-i)*a+i*b)/7):i<=4?Math.round(((5-i)*a+i*b)/5):i===5?0:255)
       for(let part=0;part<2;part++){
         const bits=blocks[pos++]|blocks[pos++]<<8|blocks[pos++]<<16
         for(let j=0;j<8;j++){
           const u=x+j%4,v=y+2*part+(j>>2)
           if(u<n&&v<n)decoded[v*n+u]=palette[(bits>>3*j)&7]
         }
       }
     }
     if(pos!==blocks.length)throw Error('Incorrect BC4 length')
     if(n===width){
       for(let i=0;i<data.length;i++){
         const delta=Math.abs(data[i]-decoded[i])
         peak=Math.max(peak,delta);total+=delta
       }
       data.set(decoded)
     }
   }
   tex.needsUpdate=true
   return {levels:levels.length,bytes,peak,mean:total/data.length}
 }
 window.enableBC=()=>{if(bc){compressHeight(roof);roof.mat.needsUpdate=true}}
 return {gpu:!!renderer.backend.isWebGPUBackend,bc}
}

// Isolate the draw cost of three active sentries, excluding weapon, supplies and scenery.
export async function sentries(gpu){
 const {range}=await import('../src/range.js')
 const renderer=new T.WebGPURenderer({forceWebGL:!gpu,antialias:true})
 await renderer.init()
 renderer.setSize(480,300)
 document.body.style.margin=0
 document.body.append(renderer.domElement)
 const camera=new T.PerspectiveCamera(60,1.6,.05,100)
 const scene=new T.Scene(),key=new T.DirectionalLight(0xffe1bf,3)
 scene.background=new T.Color(0x506376)
 key.position.set(4,7,3)
 scene.add(key,new T.HemisphereLight(0xfff6ed,0x8698de,1.6))
 const player=new T.Vector3()
 const combat=range(scene,{position:()=>player,ray:()=>Infinity},false,()=>{})
 combat.state.eliminated=true
 const hull=scene.getObjectByName('Sentry housings'),signals=scene.getObjectByName('Sentry signals')
 let turns=0
 for(const {root} of combat.targets){
   const lookAt=root.lookAt.bind(root)
   root.lookAt=eye=>{turns++;return lookAt(eye)}
 }
 const versions=()=>[hull.instanceMatrix.version,signals.instanceMatrix.version,signals.instanceColor?.version||0]
 window.inspectFrame=({eye,target,timer=0,down=false,playerX=0})=>{
   player.set(playerX,.885,8)
   camera.position.fromArray(eye);camera.lookAt(...target)
   combat.targets[0].timer=timer
   for(const t of combat.targets)t.hp=down?0:100
   const before=versions()
   turns=0
   combat.render(camera,null,true)
   for(const c of combat.crates)c.object.visible=false
   renderer.render(scene,camera)
   const {drawCalls,triangles}=renderer.info.render
   return {drawCalls,triangles,turns,updates:versions().map((v,i)=>v-before[i]),...renderer.info.memory}
 }
 return {gpu:!!renderer.backend.isWebGPUBackend}
}

// A fixed-camera weather rig exercises range uploads and draw-count changes on
// the real renderer. Covers are represented only by their collision extents.
export async function rainStudio(gpu){
 const {rainfall}=await import('../src/climate.js')
 const renderer=new T.WebGPURenderer({forceWebGL:!gpu,antialias:true})
 await renderer.init()
 renderer.setSize(480,300)
 document.body.style.margin=0
 document.body.append(renderer.domElement)
 const scene=new T.Scene()
 scene.background=new T.Color(0x101a28)
 const camera=new T.PerspectiveCamera(65,1.6,.05,80)
 camera.position.set(0,0,0);camera.lookAt(0,0,-20)
 const solids=[],update=rainfall(scene,solids,true)
 const rain=scene.getObjectByName('Rain'),g=rain.geometry,p=g.attributes.position
 let transferred=0
 if(gpu){
   const q=renderer.backend.device.queue,write=q.writeBuffer.bind(q)
   q.writeBuffer=(buffer,offset,data,start=0,size)=>{
     if(data===p.array)transferred+=(size??data.length-start)*data.BYTES_PER_ELEMENT
     return size===undefined?write(buffer,offset,data,start):write(buffer,offset,data,start,size)
   }
 }else{
   const gl=renderer.backend.gl,write=gl.bufferSubData.bind(gl)
   gl.bufferSubData=(target,offset,data,start=0,length)=>{
     if(data===p.array)transferred+=(length??data.length-start)*data.BYTES_PER_ELEMENT
     return length===undefined?write(target,offset,data,start):write(target,offset,data,start,length)
   }
 }
 window.rainFrame=async(tier,seconds,roof,revision,intensity=1)=>{
   solids.length=0
   if(roof)solids.push([0,0,0,32,40,32])
   update(camera,{seconds,rain:intensity},tier,revision)
   const bytes=p.updateRanges.reduce((sum,r)=>sum+4*r.count,0)
   transferred=0
   renderer.render(scene,camera)
   if(gpu)await renderer.backend.device.queue.onSubmittedWorkDone()
   return {bytes,transferred,count:g.drawRange.count,version:p.version,visible:rain.visible}
 }
 return !!renderer.backend.isWebGPUBackend
}
