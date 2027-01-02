// A bare stage for the realistic figures: the character pack, a floor, the
// game's sun and one weapon per figure placed the way the match places it.
import * as T from 'three/webgpu'
import {summon} from '../src/figure.js'
import {actor,operatorSkins} from '../src/actor.js'
import {rifle,rifleBatch,motorModel} from '../src/models.js'
import * as modelTools from '../src/models.js'
import {vehicle} from '../src/motor.js'
import {placeWeapon,weaponHands} from '../src/weapon-pose.js'

export async function stage(gpu){
 const renderer=new T.WebGPURenderer({forceWebGL:!gpu,antialias:true})
 renderer.shadowMap.enabled=true
 await renderer.init()
 renderer.backend.device?.lost.then(info=>console.error('Figure stage GPU device lost: '+info.message))
 renderer.setSize(innerWidth,innerHeight)
 document.body.style.margin=0;document.body.append(renderer.domElement)
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(40,innerWidth/innerHeight,.05,200)
 scene.background=new T.Color(0x8fa7b8)
 const floor=new T.Mesh(new T.PlaneGeometry(60,60).rotateX(-Math.PI/2),new T.MeshStandardMaterial({color:0x6f7468,roughness:1}))
 floor.receiveShadow=true;scene.add(floor)
 const grid=new T.GridHelper(60,60,0x444444,0x5c6156);grid.position.y=.002;scene.add(grid)
 scene.add(new T.HemisphereLight(0xdfe9ff,0x50483c,1.5))
 const sun=new T.DirectionalLight(0xfff1dc,2.6)
 sun.position.set(4,9,5);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048)
 Object.assign(sun.shadow.camera,{left:-9,right:9,top:9,bottom:-9,near:.5,far:30})
 scene.add(sun)
 // The game's own loader: null when the pack is missing or damaged, and
 // then every cell is the built-in soldier, as in the game.
 const all=await summon()
 const cleared=[],crowd=operatorSkins()
 function setWeapon(body){
   const {cell,heldMesh:weapon}=body
   if(!weapon)return
   if(body.weapon)placeWeapon(weapon,body.weapon)
   else{
     const pitch=cell.own?cell.args[8]||0:0
     body.model.skeleton.getBoneByName('glove1').getWorldPosition(weapon.position)
     weapon.rotation.set(pitch,cell.yaw||0,0,'YXZ')
     if(cell.own){weapon.translateY(.056);weapon.translateZ(-.055)}else weapon.position.y+=.05
   }
   weapon.updateMatrixWorld(true)
 }
 let bodies=[],slings=new Map(),strap=null
 // cells: [{kind,outfit,args,steps,x,z,yaw,gun,plain}]; plain draws the
 // built-in soldier for comparison.
 window.shoot=async(cells,eye,look)=>{
   for(const o of cleared.splice(0))scene.remove(o)
   for(const b of bodies){
     b.model.skeleton.dispose()
     b.heldMesh?.traverse(o=>{o.geometry?.dispose();o.material?.dispose()})
   }
   bodies=[]
   for(const batch of slings.values())batch.dispose()
   slings.clear();strap?.dispose();strap=null
   for(const cell of cells){
     // pooled: the lighter soldier the match draws for other players.
     const body=cell.pooled?crowd.make():cell.plain||!all?actor():all.make(cell.kind||0)
     bodies.push(body);body.cell=cell
     if(cell.shadow===false)body.model.castShadow=false
     body.outfit(cell.outfit||'Cedar');body.hold?.(cell.gun===true?'carbine':cell.gun,!!cell.own&&!!cell.grip);body.reset()
     body.rig.position.set(cell.x||0,cell.y||0,cell.z||0);body.rig.rotation.y=cell.yaw||0
     scene.add(body.rig);cleared.push(body.rig)
     let ridePose
     // ride: seated on a vehicle the way the game seats its rider.
     if(cell.ride){
       const v=vehicle(cell.ride,cell.x||0,cell.ride==='Boat'?.35:.42,cell.z||0,cell.yaw||0)
       v.bank=cell.bank||0;v.slope=cell.slope||0
       const model=motorModel(v,null)
       model.draw();model.root.updateMatrixWorld(true)
       ridePose=model.rider(body.rig)
       body.vehicle=model
       body.rig.updateMatrixWorld(true)
       scene.add(model.root);cleared.push(model.root)
     }
     for(let i=0;i<(cell.steps||1);i++)body.pose(...cell.args)
     if(cell.ride)body.pose(0,0,false,1,0,null,0,true,null,true,false,0,ridePose)
     if(cell.stowed){
       if(body.sling&&!strap){strap=modelTools.slingBatch(cells.length);scene.add(strap.mesh);cleared.push(strap.mesh)}
       let batch=slings.get(cell.stowed)
       if(!batch){
         batch=rifleBatch(cells.length,cell.stowed)
         slings.set(cell.stowed,batch);scene.add(batch.mesh);cleared.push(batch.mesh)
       }
       if(body.sling)batch.stow(body.sling,strap)
       else batch.stow(body.model.skeleton.getBoneByName('spine'),cell.yaw||0)
     }
     if(cell.gun){
       const id=cell.gun===true?'carbine':cell.gun,parts=rifle(!cell.own,id),weapon=parts.root
       if(cell.own){parts.optic.visible=!!cell.optic;parts.grip.visible=!!cell.grip}
       body.heldMesh=weapon
       setWeapon(body)
       scene.add(weapon);cleared.push(weapon)
     }
   }
   for(const batch of slings.values())batch.end()
   strap?.end()
   camera.position.set(...eye);camera.lookAt(...look)
   renderer.render(scene,camera)
   // Give the compositor a fresh frame after pipeline creation on WebGPU.
   if(gpu)await new Promise(resolve=>requestAnimationFrame(()=>{renderer.render(scene,camera);resolve()}))
   const {triangles,drawCalls:calls}=renderer.info.render
   const palms=[],soles=[]
   for(const body of bodies)if(body.vehicle){
     const support={Bike:[.32,.49,.06],Quad:[.39,.575,.1],Boat:[.42,.46,.76]}[body.cell.ride]
     const target={Bike:[.31,1.11,-.5],Quad:[.4,1.2,-.46],Boat:[.12,1.05,.6]}[body.cell.ride]
     for(const [s,side] of [[-1,'L'],[1,'R']]){
       const hand=body.model.skeleton.getBoneByName(body.figure?'hand'+side:'glove'+s)
       const palm=hand.localToWorld(body.figure?new T.Vector3(-s*.028,-.08,0):new T.Vector3(0,-.045,0))
       const p=body.vehicle.root.localToWorld(new T.Vector3(s*target[0],target[1],target[2]))
       palms.push(palm.distanceTo(p))
       const boot=body.model.skeleton.getBoneByName(body.figure?'foot'+side:'boot'+s)
       const sole=boot.localToWorld(body.figure?new T.Vector3(0,-.105,-.065):new T.Vector3(0,-.093,-.055))
       soles.push(sole.distanceTo(body.vehicle.root.localToWorld(new T.Vector3(s*support[0],support[1],support[2]))))
     }
   }
   const weaponPalms=[]
   for(const body of bodies)if(body.heldMesh){
     const id=body.cell.gun===true?'carbine':body.cell.gun
     const gaps=[1,-1].map((s,j)=>{
       const joint=body.model.skeleton.getBoneByName(body.figure?(s>0?'handR':'handL'):'glove'+s)
       const palm=joint.localToWorld(body.figure?new T.Vector3(-s*.028,-.08,0):new T.Vector3(0,-.045,0))
       return palm.distanceTo(body.heldMesh.localToWorld(new T.Vector3(...weaponHands(id,!!body.cell.own&&!!body.cell.grip)[j])))
     })
     weaponPalms.push(gaps)
   }
   return {palms,soles,weaponPalms,stowed:[...slings.values()].reduce((n,b)=>n+b.mesh.count,0),stowBatches:slings.size,strapCount:strap?.mesh.count||0,figures:all?.count||0,realistic:bodies.filter(b=>b.figure).length,triangles,calls}
 }
 // Milliseconds a frame for the cells last shot, posed afresh each frame.
 window.pace=async frames=>{
   // Reading a pixel back makes the browser finish drawing the frame.
   const gl=renderer.backend.gl,pixel=new Uint8Array(4),start=performance.now()
   for(let i=0;i<frames;i++){
     for(const b of bodies){b.pose(...b.cell.args);setWeapon(b)}
     await renderer.renderAsync(scene,camera)
     if(gl)gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel)
     else await renderer.backend.device.queue.onSubmittedWorkDone()
   }
   return (performance.now()-start)/frames
 }
 return {gpu:!!renderer.backend.isWebGPUBackend,figures:all?.count||0,names:all?all.kinds.map(k=>k.name):[]}
}
