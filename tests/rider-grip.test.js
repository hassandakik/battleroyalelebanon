// Character palms should follow the visible grips, even while the vehicle
// banks and changes heading. The fixture uses the real model and cast pack.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Vector3} from 'three/webgpu'
import {decodeCast} from '../src/cast.js'
import {troupe} from '../src/figure.js'
import {vehicle} from '../src/motor.js'
import {motorModel} from '../src/models.js'

const cast=troupe(await decodeCast(readFileSync('public/cast.bin')))
const grips={Bike:[.31,1.11,-.5],Quad:[.4,1.2,-.46],Boat:[.12,1.05,.6]}
test('realistic riders keep both palms on the actual vehicle grips',()=>{
 let worst=0,lowest=0
 for(const [kind,[x,y,z]] of Object.entries(grips)){
   const v=vehicle(kind,3,1,8,.7),model=motorModel(v,null)
   for(let k=0;k<cast.count;k++){
     const body=cast.make(k)
     for(const [yaw,slope,bank] of [[0,0,0],[.7,-.1,.2],[2.6,.2,-.3]]){
       // Enter the seat from a running, aiming pose, as render() does.
       body.pose(1/60,5,false,1,0,null,1,false,.2)
       Object.assign(v,{yaw,slope,bank});model.draw()
       const ridePose=model.rider(body.rig)
       body.pose(0,0,false,1,0,null,0,true,null,true,false,0,ridePose)
       body.rig.updateMatrixWorld(true);model.root.updateMatrixWorld(true)
       for(const [s,side] of [[-1,'L'],[1,'R']]){
         const bone=name=>body.model.skeleton.getBoneByName(name+side)
         const palm=bone('hand').localToWorld(new Vector3(-s*.028,-.08,0))
         const target=model.root.localToWorld(new Vector3(s*x,y,z))
         const error=palm.distanceTo(target)
         worst=Math.max(worst,error)
         const at=name=>body.rig.worldToLocal(bone(name).getWorldPosition(new Vector3()))
         const elbow=at('fore').sub(at('arm')).y
         lowest=Math.min(lowest,elbow)
         // Six centimetres of total tolerance would still leave a visible
         // air gap at the narrower grips. The target is within one cm.
         assert.ok(error<.01,kind+' '+k+' '+side+' palm error '+error)
         assert.ok(elbow<-.08,kind+' '+k+' '+side+' elbow is not bent down: '+elbow)
       }
     }
     body.model.skeleton.dispose()
   }
   model.root.traverse(o=>{o.geometry?.dispose();o.material?.dispose()})
 }
 cast.dispose()
 console.log('108 palm samples, worst error',worst,'deepest elbow offset',lowest)
})
