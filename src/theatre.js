// Connects the district match to physics, rendering and the HUD.
import * as T from 'three/webgpu'
import {actor} from './actor.js'
import {canopy} from './arena.js'
import {rifle} from './models.js'
import {field} from './field.js'
import {royale,rings,strikeZone} from './royale.js'
const $=id=>document.getElementById(id)
export const drop={height:165,open:45,limit:212}
// Road positions with room for a vehicle, spread across the district.
export function parking(site,grid,random,count){
 const list=[],roads=site.segments.filter(s=>!s.grade&&s.width>=5&&Math.hypot(s.a.x-s.b.x,s.a.z-s.b.z)>7)
 for(let i=0;i<900&&list.length<count&&roads.length;i++){
   const {a,b}=roads[Math.floor(random()*roads.length)]
   const x=(a.x+b.x)/2-site.origin.x,z=(a.z+b.z)/2-site.origin.z,yaw=Math.atan2(a.x-b.x,a.z-b.z)
   if(Math.max(Math.abs(x),Math.abs(z))>190||list.some(p=>Math.hypot(p.x-x,p.z-z)<(i<600?55:16)))continue
   const ends=[-4.5,4.5].map(d=>({x:x+Math.sin(yaw)*d,z:z+Math.cos(yaw)*d}))
   if(!grid.walkable(x,z)||!grid.direct(...ends)||Math.abs(site.ground(ends[0].x,ends[0].z)-site.ground(ends[1].x,ends[1].z))>2)continue
   list.push({x,z,y:site.ground(x,z),yaw})
 }
 return list
}
let grid
export function theatre(level,sim,combat,cars,input,camera,notify,cfg){
 const {site,scene}=level
 grid??=field(site.ground,level.solids.filter(b=>Math.abs(b[0])<240&&Math.abs(b[2])<240),site.base)
 let last=null,falling=true,opened=false,view=0
 const eye=p=>({x:p.x,y:p.y+1.5,z:p.z})
 function see(p){
   const a=eye(p),q=sim.position(),d=new T.Vector3(q.x-a.x,q.y+(sim.crouched()?.2:.45)-a.y,q.z-a.z),n=d.length()
   return sim.ray(a,d.normalize(),n)>=n-.5
 }
 const match=royale({field:grid,...cfg,see,hurt(n,by){
   const hp=combat.state.hp
   combat.state.hurt(n)
   last=by?{by,t:match.state.t}:last
   notify((by?by.id+' hit you':'Outside the ring')+' · −'+(hp-combat.state.hp)+' HP')
   return combat.state.hp
 }})
 const {state}=match,{zone,you}=state
 cars.scatter(parking(site,grid,match.random,6))
 // Start high over a random part of the first circle, facing its center.
 const angle=match.random()*Math.PI*2,x=130*Math.sin(angle),z=130*Math.cos(angle)
 input.face(angle)
 sim.teleport({x,y:grid.ground(x,z)+drop.height,z})
 const root=new T.Group();scene.add(root)
 const wall=(color,opacity)=>{
   const m=new T.Mesh(new T.CylinderGeometry(1,1,700,96,1,true),new T.MeshBasicMaterial({color,transparent:true,opacity,side:T.DoubleSide,depthWrite:false}))
   root.add(m);return m
 }
 const edge=wall(0x25bfee,.24),sail=canopy(),weapon=rifle(true).root
 const mine=sail.clone();root.add(mine)
 const points=new T.BufferAttribute(new Float32Array(state.players.length*6),3).setUsage(T.DynamicDrawUsage)
 const paths=new T.BufferGeometry().setAttribute('position',points)
 const trails=new T.LineSegments(paths,new T.LineBasicMaterial({color:0xffd36e}))
 trails.frustumCulled=false;root.add(trails)
 const pool=[],shown=new Map(),frustum=new T.Frustum(),clip=new T.Matrix4(),sphere=new T.Sphere(new T.Vector3(),2.4)
 const crates=new Map()
 function supplies(){
   const live=new Set(state.loot)
   for(const c of state.loot)if(!crates.has(c))crates.set(c,combat.add(c.x,c.y,c.z,c.stock))
   for(const [c,box] of crates)if(!live.has(c)||!combat.crates.includes(box)){
     combat.remove(box);crates.delete(c)
     const i=state.loot.indexOf(c)
     if(i>=0)state.loot.splice(i,1)
   }
 }
 supplies()
 combat.engage({
   cast(o,d,limit){
     const hit=strikeZone(state.players,o,d,limit)
     return hit&&{distance:hit.distance,point:new T.Vector3(o.x+d.x*hit.distance,o.y+d.y*hit.distance,o.z+d.z*hit.distance),apply(){
       const kills=you.kills
       if(!match.hit(hit.p,hit.head?68:34))return false
       notify(you.kills>kills?'Eliminated '+hit.p.id+' · '+you.kills:hit.head?'Headshot':'Hit')
       return true
     }}
   }
 })
 function land(floor,p){
   falling=false
   sim.teleport({x:p.x,y:floor+.9,z:p.z})
   notify('Find supplies · stay inside the ring')
 }
 function fall(){
   const {a,b}=input.axes(),yaw=input.yaw(),p=sim.position(),chute=opened
   const speed=(chute?9:15)/60/Math.max(1,Math.hypot(a,b)),c=Math.cos(yaw),s=Math.sin(yaw)
   const bound=v=>Math.max(-drop.limit,Math.min(drop.limit,v))
   const next={x:bound(p.x+(a*c+b*s)*speed),y:p.y-(chute?7:25)/60,z:bound(p.z+(b*c-a*s)*speed)}
   if(!sim.free({...next,y:p.y})){next.x=p.x;next.z=p.z}
   const reach=sim.ray({x:next.x,y:p.y,z:next.z},{x:0,y:-1,z:0},400)
   const floor=Number.isFinite(reach)?p.y-reach:grid.ground(next.x,next.z)
   if(input.takeJump()||p.y-floor<drop.open)opened=true
   // A ledge can catch the capsule where the center ray misses it.
   if(next.y-.9<=floor)return land(floor,next)
   if(!sim.free(next)){falling=false;notify('Landed');return}
   sim.teleport(next)
 }
 let ticks=0,run=0,phase=-1,previous=null
 function tick(vehicle){
   run++
   if(run%3)return
   const p=sim.position(),speed=previous?Math.min(40,20*Math.hypot(p.x-previous.x,p.z-previous.z)):0
   previous=p
   match.sync({x:p.x,y:p.y,z:p.z,air:falling,speed,hp:combat.state.hp,duck:sim.crouched(),ride:!!vehicle})
   if(state.place)return
   if(vehicle&&Math.abs(vehicle.speed)>5){
     const c=Math.cos(vehicle.yaw),s=Math.sin(vehicle.yaw)
     for(const q of state.players){
       const dx=q.x-vehicle.x,dz=q.z-vehicle.z
       if(q.hp>0&&!q.air&&Math.abs(q.y-vehicle.y)<2&&Math.abs(dx*c-dz*s)<vehicle.w/2+.35&&Math.abs(dx*s+dz*c)<vehicle.l/2+.35){
         match.hit(q,999);if(q.hp<=0)notify('Ran over '+q.id+' · '+you.kills)
       }
     }
   }
   match.step();supplies()
   const now=zone.moving?zone.phase+.5:zone.phase
   if(now!==phase){if(phase>=0)notify(zone.moving?'The ring is closing':'Next ring marked in white');phase=now}
 }
 function make(){
   const body=actor([],true),gun=weapon.clone(),chute=sail.clone()
   root.add(body.rig,gun,chute)
   const slot={body,gun,chute,hand:body.model.skeleton.getBoneByName('glove1')}
   pool.push(slot);return slot
 }
 function draw(dt,show,avatar){
   root.visible=show
   if(!show)return
   view+=dt
   edge.scale.set(Math.max(.01,zone.r),1,Math.max(.01,zone.r));edge.position.set(zone.x,0,zone.z)
   const me=sim.position()
   mine.visible=falling&&opened&&avatar.visible;mine.position.copy(avatar.position);mine.rotation.y=avatar.rotation.y
   camera.updateMatrixWorld()
   frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse),camera.coordinateSystem)
   let n=0
   const spare=[]
   for(const p of state.players){
     // 20 Hz poses ease toward the authoritative position between ticks.
     const q=p.view??={x:p.x,y:p.y,z:p.z,yaw:p.yaw},k=1-Math.exp(-dt*16)
     q.x+=(p.x-q.x)*k;q.y+=(p.y-q.y)*k;q.z+=(p.z-q.z)*k
     q.yaw+=Math.atan2(Math.sin(p.yaw-q.yaw),Math.cos(p.yaw-q.yaw))*k
     if(p.shot&&state.t-p.shot.t<=3){
       points.setXYZ(n++,q.x+Math.sin(q.yaw)*.6,q.y+1.35,q.z+Math.cos(q.yaw)*.6);points.setXYZ(n++,p.shot.x,p.shot.y,p.shot.z)
     }
     sphere.center.set(q.x,q.y+1.6,q.z)
     p.shown=p.hp>0&&Math.hypot(q.x-me.x,q.z-me.z)<220&&frustum.intersectsSphere(sphere)
   }
   paths.setDrawRange(0,n);trails.visible=n>0
   if(n)points.needsUpdate=true
   for(const slot of pool)if(!slot.p?.shown){
     slot.body.rig.visible=slot.gun.visible=slot.chute.visible=false
     shown.delete(slot.p);slot.p=null;spare.push(slot)
   }
   for(const p of state.players)if(p.shown){
     let slot=shown.get(p)
     if(!slot){
       slot=spare.pop()||make()
       slot.p=p;shown.set(p,slot);slot.body.reset()
       slot.body.outfit(p.n%3===0?'Coast':'Dune')
     }
     const {body,gun,chute,hand}=slot,q=p.view
     body.rig.visible=true;body.rig.position.set(q.x,q.y,q.z);body.rig.rotation.y=q.yaw+Math.PI
     body.pose(dt,p.speed,p.air,1,0,null,1,!!p.heal,p.air||p.heal?null:0)
     chute.visible=p.chute;chute.position.copy(body.rig.position)
     gun.visible=!p.air
     if(gun.visible){hand.getWorldPosition(gun.position);gun.position.y+=.05;gun.rotation.y=q.yaw+Math.PI}
   }
   const left=Math.max(0,Math.ceil((zone.until-state.t)/20)),d=Math.hypot(me.x-zone.x,me.z-zone.z)-zone.r
   const line=falling?(opened?'Parachute':'Free fall · Space / Jump opens')+' · '+Math.max(0,Math.round(me.y-grid.ground(me.x,me.z)))+' m':
     d>0?'Outside · '+Math.ceil(d)+' m to the ring':zone.moving?'Ring closing · '+left+'s':zone.phase===rings.length-1&&!zone.r?'Final ring':'Ring closes in '+left+'s'
   const text=state.alive+' alive · '+you.kills+(you.kills===1?' kill':' kills')+'\n'+line
   if($('matchStatus').textContent!==text)$('matchStatus').textContent=text
   $('hud').classList.toggle('danger',match.outside())
 }
 $('matchStatus').hidden=false;$('hud').classList.add('fight')
 return {
   get falling(){return falling},state,match,fall,tick,draw,
   result(){
     if(!state.place)return null
     const kills=you.kills+(you.kills===1?' kill':' kills')
     return state.place===1?{title:'Victory',text:'Winner in '+site.place.name+' · '+kills}:
       {title:'Eliminated',text:'#'+state.place+' of '+(state.players.length+1)+' in '+site.place.name+' · '+kills+(last?.by&&state.events.find(e=>e.id==='You')?.by===last.by.id?' · by '+last.by.id:'')}
   },
   close(){
     $('matchStatus').hidden=true;$('hud').classList.remove('fight','danger')
     scene.remove(root);cars.scatter(null)
     // Actor geometry is built per body. Shared rifle and canopy meshes follow.
     for(const s of pool){s.body.model.geometry.dispose();s.body.model.material.dispose();s.body.model.skeleton.dispose()}
     for(const o of [edge,trails,weapon,...sail.children])o.traverse(m=>{m.geometry?.dispose();m.material?.dispose()})
   }
 }
}
