// A bare stage for the realistic figures: the character pack, a floor, the
// game's sun and one weapon per figure placed the way the match places it.
import * as T from 'three/webgpu'
import {summon} from '../src/figure.js'
import {actor,operatorSkins} from '../src/actor.js'
import {rifle,motorModel} from '../src/models.js'
import {vehicle} from '../src/motor.js'

export async function stage(gpu){
 const renderer=new T.WebGPURenderer({forceWebGL:!gpu,antialias:true})
 await renderer.init()
 renderer.shadowMap.enabled=true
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
 let bodies=[]
 // cells: [{kind,outfit,args,steps,x,z,yaw,gun,plain}]; plain draws the
 // built-in soldier for comparison.
 window.shoot=async(cells,eye,look)=>{
   for(const o of cleared.splice(0))scene.remove(o)
   for(const b of bodies)b.model.skeleton.dispose()
   bodies=[]
   for(const cell of cells){
     // pooled: the lighter soldier the match draws for other players.
     const body=cell.pooled?crowd.make():cell.plain||!all?actor():all.make(cell.kind||0)
     bodies.push(body);body.cell=cell
     if(cell.shadow===false)body.model.castShadow=false
     body.outfit(cell.outfit||'Cedar');body.hold?.(cell.gun==='pistol'?'pistol':'rifle');body.reset()
     body.rig.position.set(cell.x||0,cell.y||0,cell.z||0);body.rig.rotation.y=cell.yaw||0
     for(let i=0;i<(cell.steps||1);i++)body.pose(...cell.args)
     scene.add(body.rig);cleared.push(body.rig)
     // ride: seated on a vehicle the way the game seats its rider.
     if(cell.ride){
       const v=vehicle(cell.ride,cell.x||0,cell.ride==='Boat'?.35:.42,cell.z||0,cell.yaw||0)
       const model=motorModel(v,null)
       model.draw();model.root.updateMatrixWorld(true)
       model.rider(body.rig)
       scene.add(model.root);cleared.push(model.root)
     }
     if(cell.gun){
       const weapon=rifle(true,cell.gun===true?'carbine':cell.gun).root
       const pitch=cell.own?cell.args[8]||0:0
       body.model.skeleton.getBoneByName('glove1').getWorldPosition(weapon.position)
       weapon.rotation.set(pitch,cell.yaw||0,0,'YXZ')
       if(cell.own){weapon.translateY(.056);weapon.translateZ(-.055)}else weapon.position.y+=.05
       scene.add(weapon);cleared.push(weapon)
     }
   }
   camera.position.set(...eye);camera.lookAt(...look)
   await renderer.renderAsync(scene,camera)
   await renderer.backend.device?.queue.onSubmittedWorkDone()
   return {figures:all?.count||0,realistic:bodies.filter(b=>b.figure).length,triangles:renderer.info.render.triangles,calls:renderer.info.render.drawCalls}
 }
 // Milliseconds a frame for the cells last shot, posed afresh each frame.
 window.pace=async frames=>{
   // Reading a pixel back makes the browser finish drawing the frame.
   const gl=renderer.backend.gl,pixel=new Uint8Array(4),start=performance.now()
   for(let i=0;i<frames;i++){
     for(const b of bodies)b.pose(...b.cell.args)
     await renderer.renderAsync(scene,camera)
     if(gl)gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel)
     else await renderer.backend.device.queue.onSubmittedWorkDone()
   }
   return (performance.now()-start)/frames
 }
 return {gpu:!!renderer.backend.isWebGPUBackend,figures:all?.count||0,names:all?all.kinds.map(k=>k.name):[]}
}
