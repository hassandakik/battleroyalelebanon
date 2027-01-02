import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {troupe} from '../src/figure.js'
import {decodeCast} from '../src/cast.js'
import {actor,operatorSkins} from '../src/actor.js'
import {Vector3,Matrix4,Box3,Plane} from 'three/webgpu'
import {rifleBatch} from '../src/models.js'
import {guns} from '../src/arsenal.js'

// The original rifle builder concatenates convex box and chamfer-box
// parts. Recover their exact component faces from the merged indices;
// fail explicitly if a future mesh uses a different geometry layout.
export function partsOf(g){
 const index=g.index,p=g.attributes.position,parts=[]
 let base=0
 for(let i=0;i<index.count;){
   const chamfer=index.getX(i+1)===base+1,verts=chamfer?48:24,count=chamfer?84:36
   const box=new Box3(),centre=new Vector3(),a=new Vector3(),b=new Vector3(),c=new Vector3()
   for(let j=base;j<base+verts;j++){a.fromBufferAttribute(p,j);box.expandByPoint(a);centre.add(a)}
   centre.divideScalar(verts)
   const planes=[]
   for(let j=i;j<i+count;j+=3){
     const ids=[index.getX(j),index.getX(j+1),index.getX(j+2)]
     if(ids.some(v=>v<base||v>=base+verts))throw Error('Unrecognized weapon part layout')
     const plane=new Plane().setFromCoplanarPoints(a.fromBufferAttribute(p,ids[0]),b.fromBufferAttribute(p,ids[1]),c.fromBufferAttribute(p,ids[2]))
     if(plane.distanceToPoint(centre)>0)plane.negate()
     if(!planes.some(r=>r.normal.distanceTo(plane.normal)<1e-6&&Math.abs(r.constant-plane.constant)<1e-6))planes.push(plane)
   }
   parts.push({box,planes});base+=verts;i+=count
 }
 if(base!==p.count)throw Error('Incomplete weapon geometry')
 return parts
}

// Compare the same local mesh samples with the previous yaw-only stow pose.
// Count vertices conservatively inside the whole weapon bounding box, then
// specifically inside each convex weapon component (2 mm interior).
export async function inspectSlung({baseline=false,verbose=false}={}){
 const cast=troupe(await decodeCast(readFileSync('public/cast.bin'))),pool=operatorSkins(),bodies=[]
 const random=Math.random
 try{
   let seed=961;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
   for(let i=0;i<cast.count;i++)bodies.push(cast.make(i))
   bodies.push(actor(),pool.make())
 }finally{Math.random=random}
 const batches=Object.keys(guns).filter(id=>!guns[id].side).map(id=>{const batch=rifleBatch(1,id);return [id,batch,partsOf(batch.mesh.geometry)]})
 const point=new Vector3(),q=new Vector3(),inv=new Matrix4(),matrix=new Matrix4(),old=new Matrix4().makeRotationZ(.5).multiply(new Matrix4().makeRotationX(1.25))
 const world=new Vector3(),vertices=[]
 let samples=0,hitPoses=0,receiverHits=0,boundPoses=0,boundHits=0,partPoses=0,partHits=0,minGround=Infinity,worst=0
 const states=[[0,false,1,0,false,false],[6,false,1,0,false,false],[2,true,1,0,false,false],
   [3,false,0,1,false,false],[3,false,0,-1,false,false],[3,false,-1,0,false,false],
   [2,false,1,0,true,false],[0,false,1,0,true,true],
   [3,false,1,0,false,false,[.25,.95,.18]],[2,true,-1,0,false,false,[-.22,.96,.16]],
   [0,false,1,0,false,false,null,true]]
 const eps=.002
 try{
   for(const [n,b] of bodies.entries()){
     b.rig.position.set(4,0,-7);b.rig.rotation.y=.61+n*.37
     const g=b.model.geometry,position=g.attributes.position
     const spine=b.model.skeleton.bones.find(bone=>bone.name==='spine')
     for(const [v,duck,f,l,air,canopy,grade,transition] of states){
       b.hold('carbine');b.reset()
       const normal=grade?new Vector3(...grade).normalize():null
       for(let t=0;t<60;t++){
         const speed=transition?t<15?6:t<30?2:t<45?0:3:v, crouch=transition?t>=15&&t<30:duck,
           jump=transition?t>=30&&t<45:air,chute=transition?t>=37&&t<45:canopy,
           forward=transition?t<45?1:0:f,side=transition?t>=45?1:0:l
         b.pose(1/60,speed,jump,forward,side,normal,jump?2:1,crouch,jump?null:0,false,chute)
         if(t%5!==4)continue
         b.rig.updateMatrixWorld(true);b.model.skeleton.update()
         vertices.length=0
         for(let i=0;i<position.count;i++){
           const p=b.model.applyBoneTransform(i,point.fromBufferAttribute(position,i)).applyMatrix4(b.model.matrixWorld)
           vertices.push(p.x,p.y,p.z)
         }
         for(const [id,batch,parts] of batches){
           batch.begin()
           if(baseline){
             spine.getWorldPosition(world)
             const yaw=b.rig.rotation.y
             world.x+=Math.sin(yaw)*.21;world.z+=Math.cos(yaw)*.21;world.y+=.16
             matrix.makeRotationY(yaw).multiply(old).setPosition(world)
           }else{
             batch.stow(b.sling);batch.end()
             batch.mesh.getMatrixAt(0,matrix)
           }
           samples++
           const box=batch.mesh.geometry.boundingBox
           inv.copy(matrix).invert()
           let hits=0,bounds=0,exact=0,depth=0
           for(let i=0;i<vertices.length;i+=3){
             q.fromArray(vertices,i).applyMatrix4(inv)
             if(q.x<=box.min.x+eps||q.x>=box.max.x-eps||q.y<=box.min.y+eps||q.y>=box.max.y-eps||q.z<=box.min.z+eps||q.z>=box.max.z-eps)continue
             bounds++
             if(parts.some(({box,planes})=>box.containsPoint(q)&&planes.every(p=>p.distanceToPoint(q)<-eps)))exact++
             const x=Math.abs(q.x),y=Math.abs(q.y),z=Math.abs(q.z)
             const p=Math.min(.0445-x,.0575-y,.195-z,(.0445+.0575-.089*.18-x-y)/Math.SQRT2)
             if(p>eps){hits++;depth=Math.max(depth,p)}
           }
           if(hits){hitPoses++;receiverHits+=hits;worst=Math.max(worst,depth)}
           if(bounds){boundPoses++;boundHits+=bounds}
           if(exact){partPoses++;partHits+=exact}
           if(verbose&&exact)console.log({n,speed,crouch,forward,side,jump,chute,t,id,hits,bounds,exact,depth})
           if(!jump&&!grade){
             const attr=batch.mesh.geometry.attributes.position
             for(let i=0;i<attr.count;i++)minGround=Math.min(minGround,point.fromBufferAttribute(attr,i).applyMatrix4(matrix).y)
           }
         }
       }
     }
   }
 }finally{
   for(const b of bodies)b.model.skeleton.dispose()
   bodies[cast.count].model.geometry.dispose();bodies[cast.count].model.material.dispose()
   cast.dispose();pool.dispose();for(const [,b] of batches)b.dispose()
 }
 return {samples,hitPoses,receiverHits,boundPoses,boundHits,partPoses,partHits,minGround,worst}
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)
 console.log(await inspectSlung({baseline:process.env.BASELINE==='1',verbose:process.env.VERBOSE==='1'}))
