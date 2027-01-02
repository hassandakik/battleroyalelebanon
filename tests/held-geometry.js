import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {troupe} from '../src/figure.js'
import {decodeCast} from '../src/cast.js'
import {actor,operatorSkins} from '../src/actor.js'
import {Vector3,Matrix4,Box3} from 'three/webgpu'
import {rifle} from '../src/models.js'
import {guns} from '../src/arsenal.js'
import {weaponHands} from '../src/weapon-pose.js'
import {partsOf} from './slung-weapon.js'

// Probe actual component interiors, not a proxy encompassing open space.
// Hand and forearm overlap is reported separately: contact is intentional
// at the grip, but head, chest, pack, waist and legs are not hand contacts.
function components(gun,equipped){
 const result=[]
 gun.root.updateMatrixWorld(true)
 gun.root.traverse(mesh=>{
   if(!mesh.isMesh||mesh===gun.grip&&!equipped)return
   for(const item of partsOf(mesh.geometry)){
     result.push({box:item.box.clone().applyMatrix4(mesh.matrixWorld),
       planes:item.planes.map(p=>p.clone().applyMatrix4(mesh.matrixWorld)),
       attachment:mesh!==gun.root})
   }
 })
 return result
}
export async function inspectHeld({quick=false,verbose=false,prone=false}={}){
 const cast=troupe(await decodeCast(readFileSync('public/cast.bin'))),pool=operatorSkins(),bodies=[]
 const random=Math.random
 try{
   let seed=961;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
   for(let i=0;i<cast.count;i++)bodies.push(cast.make(i))
   bodies.push(actor(),pool.make())
 }finally{Math.random=random}
 const groups=[[false,false],[true,false],[false,true]].map(([side,equipped])=>Object.keys(guns).filter(id=>!!guns[id].side===side).flatMap(id=>(equipped?[false]:[false,true]).map(remote=>{
   const gun=rifle(remote,id),parts=components(gun,equipped),box=new Box3()
   for(const part of parts)box.union(part.box)
   gun.root.traverse(o=>{o.geometry?.dispose();o.material?.dispose()})
   return {id,remote,equipped,parts,box}
 })))
 const bounds=groups.map(group=>group.reduce((b,item)=>b.union(item.box),new Box3()))
 const point=new Vector3(),q=new Vector3(),inv=new Matrix4()
 const pitches=quick?[-1.59,-.8,0,.8,1.59]:[-1.59,-1.45,-1.2,-.8,-.4,0,.4,.8,1.2,1.45,1.59]
 const states=prone?[[0,true,1,0,false],[1.1,true,1,0,false],[1.1,true,-1,0,false],[1.1,true,0,1,false]]:[[0,false,1,0,false],[6,false,1,0,false],[2,true,1,0,false],[3,false,0,1,false],[3,false,0,-1,false],[3,false,-1,0,false],[2,false,1,0,true]]
 const sections=['body','head','upper','fore','hand'],totals=Object.fromEntries(sections.map(s=>[s,{poses:0,hits:0,worst:0,attachmentHits:0}]))
 const cases={},byWeapon={}
 let samples=0
 const floor={body:0,head:0,upper:0,fore:0,hand:0,weapon:0},floorWorst={},palms={right:0,left:0}
 try{
   for(const [n,b] of bodies.entries()){
     const g=b.model.geometry,{position,skinIndex,skinWeight}=g.attributes,skel=b.model.skeleton
     const indices=Array.from({length:position.count},(_,i)=>{
       const weights=Array(5).fill(0)
       for(let j=0;j<4;j++){
         const name=skel.bones[skinIndex.getComponent(i,j)].name
         const c=/^(neck|head)/.test(name)?1:/^(arm|shoulder|collar)/.test(name)?2:/^(fore|elbow)/.test(name)?3:/^(hand|glove)/.test(name)?4:0
         weights[c]+=skinWeight.getComponent(i,j)
       }
       return weights.indexOf(Math.max(...weights))
     })
     for(const group of groups)for(const pitch of pitches)for(const [speed,crouch,forward,side,jump] of states){
       b.hold(group[0].id,group[0].equipped);b.reset()
       for(let t=0;t<60;t++){
         b.pose(1/60,speed,jump,forward,side,null,jump?1.5:1,crouch,pitch,false,false,prone?1:0)
         if(t%(quick?15:5)!==(quick?14:4))continue
         b.rig.updateMatrixWorld(true);skel.update();inv.copy(b.weapon.matrixWorld).invert()
         if(prone){
           const hands=weaponHands(group[0].id,group[0].equipped)
           for(const [j,s] of [1,-1].entries()){
             const palm=skel.getBoneByName(b.figure?(s>0?'handR':'handL'):'glove'+s).localToWorld(b.figure?point.set(-s*.028,-.08,0):point.set(0,-.045,0))
             const gap=palm.distanceTo(b.weapon.localToWorld(q.fromArray(hands[j])))
             const key=j?'left':'right';palms[key]=Math.max(palms[key],gap)
           }
         }
         const positions=Array.from({length:5},()=>[])
         for(let i=0;i<position.count;i++){
           b.model.applyBoneTransform(i,point.fromBufferAttribute(position,i)).applyMatrix4(b.model.matrixWorld)
           if(prone&&point.y<0){
             const section=sections[indices[i]],depth=-point.y
             if(depth>floor[section]){
               floor[section]=depth
               floorWorst[section]=[n,pitch,speed,forward,side,t,skel.bones[skinIndex.getX(i)].name]
             }
           }
           point.applyMatrix4(inv)
           if(bounds[groups.indexOf(group)].containsPoint(point))positions[indices[i]].push(point.x,point.y,point.z)
         }
         for(const {id,remote,equipped,parts,box} of group){
           samples++
           if(prone){
             // Exact minimum projection of all component AABB corners is
             // conservative for bevels and boxes. The root has no scale.
             for(const part of parts){
               for(const x of [part.box.min.x,part.box.max.x])for(const y of [part.box.min.y,part.box.max.y])for(const z of [part.box.min.z,part.box.max.z]){
                 const depth=-q.set(x,y,z).applyMatrix4(b.weapon.matrixWorld).y
                 if(depth>floor.weapon){floor.weapon=depth;floorWorst.weapon=[n,id,remote,equipped,pitch,speed,forward,side,t]}
               }
             }
           }
           for(let s=0;s<sections.length;s++){
             const vertices=positions[s];let hits=0,worst=0,attachmentHits=0
             for(let i=0;i<vertices.length;i+=3){
               q.fromArray(vertices,i)
               if(!box.containsPoint(q))continue
               let depth=0,attachment=false
               for(const p of parts){
                 if(!p.box.containsPoint(q))continue
                 let d=Infinity
                 for(const plane of p.planes){d=Math.min(d,-plane.distanceToPoint(q));if(d<=.002)break}
                 if(d>.002){depth=Math.max(depth,d);attachment||=p.attachment}
               }
               if(depth>.002){hits++;worst=Math.max(worst,depth);if(attachment)attachmentHits++}
             }
             if(!hits)continue
             const stat=totals[sections[s]];stat.poses++;stat.hits+=hits;stat.worst=Math.max(stat.worst,worst);stat.attachmentHits+=attachmentHits
             if(s<3){
               const groupKey=[id,sections[s]].join("/")
               const w=byWeapon[groupKey]??={poses:0,hits:0,worst:0};w.poses++;w.hits+=hits;w.worst=Math.max(w.worst,worst)
             }
             if(s<3){
               const key=[n,sections[s],id,remote?'remote':equipped?'grip':'own',pitch,speed,crouch,side,jump].join('/')
               const c=cases[key]??=[0,0];c[0]+=hits;c[1]=Math.max(c[1],worst)
               if(verbose&&worst>.015)console.log({key,t,hits,worst})
             }
           }
         }
       }
     }
   }
 }finally{
   for(const b of bodies)b.model.skeleton.dispose()
   bodies[cast.count].model.geometry.dispose();bodies[cast.count].model.material.dispose()
   cast.dispose();pool.dispose()
 }
 return {samples,totals,byWeapon,...prone?{floor,floorWorst,palms}:{},worstCases:Object.fromEntries(sections.slice(0,3).map(section=>[section,Object.entries(cases).filter(([key])=>key.split("/")[1]===section).sort((a,b)=>b[1][1]-a[1][1]).slice(0,10)]))}
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)
 console.log(JSON.stringify(await inspectHeld({quick:process.env.QUICK==='1',verbose:process.env.VERBOSE==='1',prone:process.env.PRONE==='1'}),null,2))
