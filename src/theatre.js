import {cameraDistance} from './camera.js'
// Connects a district match to physics, drawing and the HUD. Offline it runs
// the match here. Online it draws the server's match and sends commands.
import * as T from 'three/webgpu'
import {abs,dot,materialOpacity,normalView,positionViewDirection,smoothstep} from 'three/tsl'
import {squadStatus} from './squad-status.js'
import {operatorSkins} from './actor.js'
import {figures,allowance,faceOf,pacing} from './figure.js'
import {canopy} from './arena.js'
import {drawTrails,rifleBatch,slingBatch,supply,kiosk,forecourt} from './models.js'
import {cover,paved} from './cover.js'
import {field,withinField} from './field.js'
import {approach,drop,glide,canCut,landingHeight,posture,feet,chests} from './drill.js'
import {lineup} from './lineup.js'
import {atPump} from './fuel.js'
import {royale,strikeZone,flashRadius,burnRadius,scanned,callHeight} from './royale.js'
import {astride} from './motor.js'
import {shopReach} from './loadout.js'
import {chatter,speaker,wording} from './chatter.js'
import {bodyHits} from './spatter.js'
import {herald} from './announcer.js'
import {callNames} from './calls.js'
import {damage,order,guns,stowed} from './arsenal.js'
import {flight,flightAt,exitAt} from './insertion.js'
import {transport} from './transport.js'
import {mode as roundsMode,layout,setup,sabotage3d,refit,buying} from './sabotage3d.js'
import {sabotageView} from './sabotage3d-view.js'
import {known as timed,layout as arena,setup as seats,skirmish,kit} from './skirmish.js'
import {skirmishView} from './skirmish-view.js'
const $=id=>document.getElementById(id)
let grid
export function terrainGrid(level){
 const reach=(level.half||216)+24
 grid??=field(level.site.ground,(level.arena?.()||level.solids).filter(b=>withinField(b,reach)),level.site.base,{half:level.half||216,size:level.cell||3,inside:level.inside})
 return grid
}
// Synchronize only on membership changes; stock records are already shared
// offline. Keep references to live cases only, including across bot pickups.
export function syncSupplies(combat,state,offline){
 const crates=new Map(),known=new Set()
 let revision=-1,version=-2
 return ()=>{
   if(offline&&revision!==combat.crateRevision){
     const live=new Set(combat.crates)
     for(const [c,box] of crates)if(!live.has(box)){
       const i=state.loot.indexOf(c)
       if(i>=0){state.loot.splice(i,1);state.lootVersion++}
       crates.delete(c);known.delete(box)
     }
     for(const box of combat.crates)if(!known.has(box)){
       const c={id:-1-state.lootVersion,x:box.x,y:box.y,z:box.z,stock:box.stock}
       known.add(box);crates.set(c,box);state.loot.push(c);state.lootVersion++
     }
   }
   if(version!==state.lootVersion){
     version=state.lootVersion
     const live=new Set(state.loot)
     for(const c of state.loot)if(!crates.has(c)){
       const box=combat.add(c.x,c.y,c.z,c.stock)
       known.add(box);crates.set(c,box)
     }
     for(const [c,box] of crates)if(!live.has(c)){
       combat.remove(box);crates.delete(c);known.delete(box)
     }
   }
   revision=combat.crateRevision
 }
}
// Screen angle, clockwise from straight ahead, of the nearest of `shooters`.
export function bearing(at,yaw,shooters){
 let best=null,near=Infinity
 for(const p of shooters){const d=Math.hypot(p.x-at.x,p.z-at.z);if(d<near){near=d;best=p}}
 if(!best)return null
 const dx=best.x-at.x,dz=best.z-at.z
 return Math.atan2(dx*Math.cos(yaw)-dz*Math.sin(yaw),-dx*Math.sin(yaw)-dz*Math.cos(yaw))
}
export function theatre(level,sim,combat,cars,input,camera,notify,cfg,quality=()=>'Low'){
 const {site,scene}=level,link=cfg.link||null
 terrainGrid(level)
 const flags={chute:false},limit=grid.half-4,mine=link?link.id:'You'
 let boarded=!!link?.first.boarded,falling=link?link.falling:true,previous=null,run=0,phase=-1,lastHit=null
 const doors=level.doors
 // Sabotage 3D plays rounds on its own ground: no drop, no ring that closes, no vehicles.
 const rounds=!link&&cfg.mode===roundsMode?layout(grid,cfg.seed):null
 // Free for all and Team deathmatch play on the clock inside one circle: no drop, no vehicles either.
 const bout=!link&&timed(cfg.mode)?arena(grid,cfg.seed):null
 let using=false,referee=null
 function see(p){
   const a={x:p.x,y:p.y+1.5,z:p.z},q=sim.position(),d=new T.Vector3(q.x-a.x,q.y+chests[posture(sim)]-a.y,q.z-a.z),n=d.length()
   return sim.ray(a,d.normalize(),n)>=n-.5
 }
 function place(){
   if(link||rounds||bout)return
   if(state.plane){boarded=true;sim.teleport(flightAt(state.plane,0));return}
   // Start high over the edge of the first circle, facing its center.
   const {angle,x,z}=approach(level,match.random()*Math.PI*2)
   input.face(angle)
   sim.teleport({x,y:grid.ground(x,z)+drop.height,z})
 }
 let match=null,state
 if(link){
   state=link.state
   cars.scatter(state.vehicles.map(v=>({x:v.x,y:v.y,z:v.z,yaw:v.yaw,...(v.kind?{kind:v.kind}:{}),...(v.body?{body:v.body}:{})})))
   for(const [i,v] of cars.cars.entries())Object.assign(v,state.vehicles[i])
   flags.chute=link.first.chute;sim.teleport(link.start);input.face(Math.atan2(link.start.x,link.start.z))
 }else{
   let s=cfg.seed^0x5bd1e995;const random=()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296)
   // Sabotage 3D has no vehicles and no petrol stations.
   const lined=lineup(level,grid,cfg.seed,random),{spots,pumps}=rounds||bout?{spots:[],pumps:[]}:lined
   cars.scatter(spots)
   match=royale({field:grid,count:level.count||20,crates:level.crates||70,scale:level.scale||1,long:!!level.long,...cfg,plane:flight(level,grid,cfg.seed),...(rounds?setup:{}),...(bout?seats():{}),vehicles:cars.cars,pumps,doors,see:(p)=>see(p),
     knock(){combat.state.knock();sim.crouch(true);if(cars.current&&!cars.current.float&&!cars.current.fly)cars.release();notify(combat.state.bag.revive&&!rounds?'You are down · hold Use to get up':'You are down · stay near a squad mate')},
     rise(){combat.state.rise(30);notify('Back on your feet')},
     hurt(p,n,by,cause){
     const s=combat.state,hp=s.hp
     if(by)s.hurt(n)
     else{s.hp=Math.max(0,s.hp-n);if(!s.hp)s.eliminated=true}
     if(by)lastHit=by
     if(cause!=='bleed')notify((cause==='burn'?'Burning':by?by.id+' hit you':'Outside the ring')+' · −'+(hp-s.hp)+' HP')
     return s.hp
   }})
   state=match.state
   if(rounds)sabotage3d(match,rounds,{field:grid,seed:cfg.seed,hold(p,at){sim.teleport({x:at.x,y:sim.position().y,z:at.z})},
     muster(p,at,fresh,cash){refit(combat.state,fresh,cash);falling=boarded=false;sim.stance(0);sim.teleport({x:at.x,y:at.y+feet[0]+.05,z:at.z});input.face(at.yaw+Math.PI)}})
   if(bout)referee=skirmish(match,bout,{field:grid,seed:cfg.seed,mode:cfg.mode,minutes:cfg.minutes,
     muster(p,at){kit(combat.state);falling=boarded=false;sim.stance(0);sim.teleport({x:at.x,y:at.y+feet[0]+.05,z:at.z});input.face(at.yaw+Math.PI)}})
 }
 const me=()=>state.players.find(p=>p.id===mine)
 cars.identify(mine,id=>state.players.some(p=>p.id===id&&p.team===me().team))
 place()
 const root=new T.Group();scene.add(root)
 const view=state.plant?sabotageView({root,state,me,mine,input,notify,link,place:site.place.name}):state.bout?skirmishView({root,state,me,mine,input,link,place:site.place.name}):null
 const lush={ridge:.85,valley:.8,stone:.6,coast:.5,urban:.4,port:.3}[site.region?'':site.place?.style]??.65
 const greens=cover(root,{ground:grid.ground,walkable:grid.walkable,road:paved(site),origin:site.region?()=>site.where():undefined,lush})
 const aircraft=state.plane&&transport(state.plane)
 if(aircraft)root.add(aircraft.rig)
 const edge=new T.Mesh(new T.CylinderGeometry(1,1,1400,96,1,true),new T.MeshBasicMaterial({color:0x25bfee,transparent:true,opacity:.24,side:T.DoubleSide,depthWrite:false}))
 const sail=canopy(),own=sail.clone()
 root.add(edge,own)
 const most=Math.max(20,state.players.length),weapons=rifleBatch(most*2)
 root.add(weapons.mesh)
 // One batch per weapon type, built the first time somebody carries it.
 const arms={carbine:weapons},straps=slingBatch(most)
 root.add(straps.mesh)
 const armed=id=>arms[id]??=(b=>(root.add(b.mesh),b))(rifleBatch(most*2,id))
 const points=new T.BufferAttribute(new Float32Array(most*6),3).setUsage(T.StreamDrawUsage)
 const trails=new T.LineSegments(new T.BufferGeometry().setAttribute('position',points),new T.LineBasicMaterial({color:0xffd36e}))
 trails.frustumCulled=false;root.add(trails)
 // Squad markers draw over walls so mates can regroup.
 const badge=new T.Mesh(new T.ConeGeometry(.17,.34,4).rotateX(Math.PI),new T.MeshBasicMaterial({color:0x41ffe2,depthTest:false,transparent:true}))
 badge.renderOrder=5
 const badges=[]
 const pool=[],shown=new Map(),frustum=new T.Frustum(),clip=new T.Matrix4(),sphere=new T.Sphere(new T.Vector3(),2.4)
 // Grenades in flight and the flash where each one went off.
 const round=new T.SphereGeometry(1,12,8),shell=new T.MeshStandardMaterial({color:0x2c3b2a,roughness:.7})
 const flare=new T.MeshBasicMaterial({color:0xffb45e,transparent:true,depthWrite:false})
 const thrown=Array.from({length:8},()=>{const m=new T.Mesh(round,shell);m.scale.setScalar(.075);m.visible=false;root.add(m);return m})
 // Supply drops: a large case under a canopy, then a beacon where it rests.
 const parcels=Array.from({length:3},()=>{
   const box=supply();box.scale.setScalar(1.5)
   const silk=sail.clone();silk.scale.setScalar(1.6)
   const beam=new T.Mesh(new T.CylinderGeometry(.5,.5,90,10,1,true),new T.MeshBasicMaterial({color:0xff4b2e,transparent:true,opacity:.34,depthWrite:false,side:T.DoubleSide}))
   beam.position.y=45;box.add(beam)
   // A called crate: a column of violet smoke, and the aircraft that brings it.
   const plume=new T.Group()
   for(let j=0;j<5;j++){const m=new T.Mesh(round,new T.MeshBasicMaterial({color:0xa45cff,transparent:true,opacity:.6,depthWrite:false}));m.renderOrder=3;plume.add(m)}
   const courier=new T.Group()
   box.visible=silk.visible=plume.visible=courier.visible=false;root.add(box,silk,plume,courier)
   return {box,silk,beam,plume,courier}
 })
 // One small aircraft model, copied for each called crate.
 const hauler=transport({start:{x:0,z:0},end:{x:0,z:1},until:0})
 for(const {courier} of parcels){
   const rig=hauler.rig.clone();rig.rotation.y=0;rig.visible=true;rig.scale.setScalar(.8)
   courier.add(rig);courier.userData.rotors=rig.children.filter(c=>c.geometry.parameters?.width===3.5)
 }
 // Fire: tongues of flame over a scorched disc for each burning patch, the
 // flames of them all in one instanced draw.
 const tongue=new T.ConeGeometry(.42,1.5,6).translate(0,.75,0),flameMaterial=new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.82,depthWrite:false})
 const tongues=[[0,0,1.25],[1.5,.7,1],[-1.4,.9,1],[.6,-1.7,.95],[-.9,-1.5,.9],[2.3,-.8,.75],[-2.4,-.3,.8],[.2,2.3,.8],[1.6,2,.65],[-1.7,2.1,.7],[.9,.9,1.1],[-.5,-.3,1.15]]
 const flames=new T.InstancedMesh(tongue,flameMaterial,12*tongues.length),hot=new T.Color(),flameAt=new T.Matrix4(),lick=new T.Vector3(),sway=new T.Quaternion(),lean=new T.Euler(),girth=new T.Vector3()
 // The colours exist before the first draw, so the material is built to read them.
 flames.setColorAt(0,hot.set(0xff7a1a));flames.instanceMatrix.setUsage(T.DynamicDrawUsage);flames.instanceColor.setUsage(T.DynamicDrawUsage)
 flames.frustumCulled=false;flames.count=0;flames.renderOrder=4;root.add(flames)
 const charred=new T.CircleGeometry(burnRadius,20).rotateX(-Math.PI/2),scorch=Array.from({length:6},()=>{const m=new T.Mesh(charred,new T.MeshBasicMaterial({color:0x1a0d06,transparent:true,opacity:.6,depthWrite:false}));m.visible=false;m.renderOrder=2;root.add(m);return m})
 function drawFire(){
   let n=0
   for(const [i,m] of scorch.entries()){
     const f=state.burns?.[i]
     m.visible=!!f
     if(!f)continue
     // The fire grows in half a second and dies down over its last second.
     const k=Math.min(1,(flightClock-f.t)/10)*Math.min(1,Math.max(0,(f.until-flightClock)/20))
     m.position.set(f.x,f.y+.06,f.z);m.material.opacity=.6*Math.min(1,k*2)
     for(const [j,[u,w,h]] of tongues.entries()){
       // Each tongue sways and flickers on its own: a red-orange flame
       // round a shorter yellow core.
       const flick=.72+.28*Math.sin(clock*(9+j%5)+j*1.7+i),tall=Math.max(.01,h*k*flick)
       sway.setFromEuler(lean.set(Math.sin(clock*(4+j%3)+j)*.16,0,Math.cos(clock*(3+j%4)+j*2.3)*.16))
       lick.set(f.x+u,f.y,f.z+w)
       flames.setMatrixAt(n,flameAt.compose(lick,sway,girth.set(.85+.3*flick,tall,.85+.3*flick)))
       flames.setColorAt(n++,hot.setHSL(.015+.045*flick,1,.46+.06*flick))
       flames.setMatrixAt(n,flameAt.compose(lick,sway,girth.set(.45+.15*flick,tall*.62,.45+.15*flick)))
       flames.setColorAt(n++,hot.setHSL(.12+.03*flick,1,.58+.1*flick))
     }
   }
   flames.count=n
   if(n){flames.instanceMatrix.needsUpdate=true;flames.instanceColor.needsUpdate=true}
 }
 // Buy stations: a stall under a green beacon.
 const stalls=[]
 function openShops(){
   for(const s of (state.shops||[]).slice(stalls.length)){
     const stall=kiosk();stall.position.set(s.x,s.y,s.z)
     const beam=new T.Mesh(new T.CylinderGeometry(.4,.4,60,10,1,true),new T.MeshBasicMaterial({color:0x4dff88,transparent:true,opacity:.3,depthWrite:false,side:T.DoubleSide}))
     beam.position.y=30;stall.add(beam);root.add(stall);stalls.push(stall)
   }
 }
 // Petrol stations: a canopy over two pumps, beside a road.
 const courts=[]
 function openPumps(){
   for(const s of (state.pumps||[]).slice(courts.length)){
     const court=forecourt();court.position.set(s.x,s.y,s.z);court.rotation.y=s.yaw
     root.add(court);courts.push(court)
   }
 }
 let announced=0
 // Smoke: one instanced draw of soft grey puffs, five to a cloud.
 const smokeMaterial=new T.MeshLambertNodeMaterial({color:0xc6cbc7,transparent:true,opacity:.94,depthWrite:false,side:T.DoubleSide})
 // A ray crosses less smoke at the edge of a puff. Back faces also fade
 // at grazing angles so the cloud still obscures the view from inside.
 const facing=abs(dot(normalView,positionViewDirection))
 smokeMaterial.opacityNode=materialOpacity.mul(smoothstep(.05,.68,facing))
 const haze=new T.InstancedMesh(round,smokeMaterial,30)
 haze.frustumCulled=false;haze.count=0;haze.renderOrder=3;root.add(haze)
 const puffs=[[0,1.6,0,3.4],[2.2,1.3,.8,2.7],[-2,1.4,1.2,2.8],[.6,1.2,-2.3,2.6],[-.9,3,-.4,2.4]],puffAt=new T.Matrix4(),toward=new T.Vector3()
 const smokePoses=Array.from({length:haze.instanceMatrix.count/puffs.length},()=>({}))
 function drawSmoke(){
   let slot=0,changed=false
   for(const {x,y,z,t,until} of state.clouds){
     const k=Math.min(1,(flightClock-t)/24)*Math.min(1,Math.max(0,(until-flightClock)/40))
     if(k<=0)continue
     if(slot===smokePoses.length)break
     const pose=smokePoses[slot++]
     // A steady cloud can arrive as a fresh object in every room snapshot.
     if(pose.x===x&&pose.y===y&&pose.z===z&&pose.k===k)continue
     pose.x=x;pose.y=y;pose.z=z;pose.k=k
     let puff=(slot-1)*puffs.length
     for(const [u,v,w,r] of puffs)haze.setMatrixAt(puff++,puffAt.makeScale(r*k,r*k*.8,r*k).setPosition(x+u*k,y+v*k,z+w*k))
     changed=true
   }
   haze.count=slot*puffs.length
   if(changed)haze.instanceMatrix.needsUpdate=true
 }
 let dazzle=0,lastFlash=state.t
 // Seconds left of the opening shot. It is skipped by any key or touch, when
 // the match is joined late, and for people who ask for less motion.
 let opening=boarded&&state.t<40&&!matchMedia('(prefers-reduced-motion: reduce)').matches?4.2:0
 if(opening){
   const el=$('opening'),squads=state.players.some(p=>p.id!==mine&&p.team===me()?.team)
   el.textContent=site.place.name+'\n'+state.players.length+' players'+(squads?' · squads':'')+'\nLast one standing wins'
   el.classList.add('on')
   const skip=()=>{opening=Math.min(opening,.01);removeEventListener('keydown',skip,true);removeEventListener('pointerdown',skip,true)}
   addEventListener('keydown',skip,true);addEventListener('pointerdown',skip,true)
 }
 const bursts=Array.from({length:4},()=>{const m=new T.Mesh(round,flare.clone());m.visible=false;m.renderOrder=4;root.add(m);return m})
 // Hit puffs: a dark red wisp where a shot meets a body, when Blood is on.
 const wisps=Array.from({length:6},()=>{const m=new T.Mesh(round,new T.MeshBasicMaterial({color:0x7d1014,transparent:true,depthWrite:false}));m.visible=false;m.renderOrder=4;root.add(m);return {m,age:1}})
 const shotAt=new Map()
 let wisp=0
 function spurt(g){
   if($('blood').value!=='On')return
   const w=wisps[wisp++%wisps.length]
   // A shot is reported at the middle of the figure: show the puff on the near side.
   w.age=0;w.m.position.set(g.x,g.y,g.z).addScaledVector(back.copy(camera.position).sub(w.m.position).normalize(),.4)
 }
 function drawBlood(dt,self){
   for(const w of wisps){
     w.m.visible=w.age<.34
     if(!w.m.visible)continue
     w.age+=dt;w.m.position.y-=dt*.5
     w.m.scale.set(.07+w.age*.9,.05+w.age*.6,.07+w.age*.9);w.m.material.opacity=.78*Math.max(0,1-w.age/.34)
   }
 }
 const supplies=syncSupplies(combat,state,!!match)
 // The rival nearest the crosshair, within `far` metres and in plain view:
 // where it is from the camera and how far off the aim is, in radians.
 function mark(far){
   const list=match?match.rivals(me()):state.players.filter(p=>p.team!==me().team&&p.hp>0&&!p.air&&!p.hidden).map(p=>({...p,...(p.view||{})}))
   const o=camera.position,f=camera.getWorldDirection(toward)
   let best=null,least=.16
   for(const p of list){
     const x=p.x-o.x,y=p.y+(p.prone?.25:p.duck||p.down?.7:1.15)-o.y,z=p.z-o.z,d=Math.hypot(x,y,z)
     if(d<1.5||d>far)continue
     const off=Math.acos(Math.min(1,(x*f.x+y*f.y+z*f.z)/d))
     if(off<least&&sim.ray(o,{x:x/d,y:y/d,z:z/d},d)>=d-.5){least=off;best={x,y,z,d,off}}
   }
   return best
 }
 // Standing at a buy station.
 const shop=()=>{const p=sim.position();return !falling&&(state.plant?buying(state.plant,me(),p):!!(state.shops||[]).some(s=>Math.hypot(s.x-p.x,s.z-p.z)<shopReach))}
 combat.engage({
   remote:link?key=>link.act(key):null,
   mark,shop,
   recall:()=>match?.recall(me())||null,
   // A scan or a called crate, bought offline. Neither is sold in a mode with rounds.
   service:what=>!!match&&!view&&(what==='scan'?match.scan(me()):match.summon(me())),
   fired:(d)=>{link?.fire(d);referee?.fired(me())},
   cast(o,d,far,gun){
     const list=match?match.rivals(me()):state.players.filter(p=>p.team!==me().team&&p.hp>0&&!p.air&&!p.hidden).map(p=>({...p,...(p.view||{}),q:p}))
     const hit=strikeZone(list,o,d,far,gun.cone)
     return hit&&{distance:hit.distance,point:new T.Vector3(o.x+d.x*hit.distance,o.y+d.y*hit.distance,o.z+d.z*hit.distance),apply(){
       if(!match)return false
       const {q}=hit.p
       if(!match.hit(q,damage(gun,hit.distance,hit.head,q.helmet||q.bag?.helmet),me()))return false
       notify(q.hp<=0?'Eliminated '+q.id+' · '+me().kills:hit.head?'Headshot':'Hit')
       spurt(this.point)
       return true
     }}
   }
 })
 supplies()
 let aboardTick=-1
 function faceFlight(){
   const {start,end}=state.plane
   input.face(Math.atan2(start.x-end.x,start.z-end.z))
 }
 function fall(c){
   if(boarded){
     if(!link&&(c.jump||state.t>=state.plane.until)){
       boarded=false
       sim.teleport(exitAt(state.plane,state.t,grid))
       faceFlight()
     }else if(aboardTick!==state.t){aboardTick=state.t;sim.teleport(flightAt(state.plane,state.t))}
     return
   }
   if(!glide(sim,grid.ground,limit,level.inside,c,flags))return
   falling=false;notify('Find supplies · stay inside the ring')
 }
 function announce(){
   const {zone}=state,now=zone.moving?zone.phase+.5:zone.phase
   if(now!==phase){if(phase>=0)notify(zone.moving?'The ring is closing':'Next ring marked in white');phase=now}
   const falling=(state.drops||[]).filter(d=>!d.done).length
   if(falling>announced)notify(state.drops.at(-1).called?'A crate was called in · red marker on the map':'Supply drop incoming · red marker on the map')
   announced=falling
 }
 function tick(vehicle){
   if(link){
     // Other people's vehicles glide toward their latest reported position.
     for(const [i,v] of cars.cars.entries()){
       const t=state.vehicles[i],here=cars.current===v
       v.crew=t.crew.map(id=>id===mine?null:id)
       if(here)v.crew[cars.mine]=mine
       v.hp=here&&!cars.mine?v.hp:t.hp
       // The room owns every tank. The driver's own burn is only a forecast.
       if(t.fuel!==undefined)v.fuel=t.fuel
       if(here&&!cars.mine)continue
       const k=Math.hypot(t.x-v.x,t.z-v.z)>8?1:.22
       v.x+=(t.x-v.x)*k;v.y+=(t.y-v.y)*k;v.z+=(t.z-v.z)*k;v.speed=t.speed
       const turn=Math.atan2(Math.sin(t.yaw-v.yaw),Math.cos(t.yaw-v.yaw))*k
       v.yaw+=turn;v.wheel+=t.speed/60/.35
       // Somebody else's plane or helicopter leans the way it is seen to move.
       if(v.wing){v.slope+=((t.y>v.y+.01?.2:t.y<v.y-.01?-.2:0)-v.slope)*.08;v.bank+=(Math.max(-.8,Math.min(.8,turn*40))-v.bank)*.1}
       else if(v.fly){v.slope+=(-.26*t.speed/v.top-v.slope)*.08;v.bank+=(Math.max(-.34,Math.min(.34,turn*14))-v.bank)*.1}
     }
     cars.refresh();sim.doors();supplies();announce();return
   }
   // A helicopter left in the air comes down whether or not anybody watches.
   cars.drift()
   if(++run%3)return
   const p=sim.position(),speed=previous?Math.min(40,20*Math.hypot(p.x-previous.x,p.z-previous.z)):0,s=combat.state
   previous=p
   if(me().hp>0){
     match.sync(mine,{x:p.x,y:p.y-feet[posture(sim)],z:p.z,air:falling,boarded,speed,duck:sim.crouched(),prone:sim.prone(),ride:vehicle||null,armor:s.armor,bag:s.bag,guns:[order[s.g0],order[s.g1],...(order[s.sg]!=='pistol'?[order[s.sg]]:[])],gun:s.held(),muzzle:s.muzzle(),yaw:input.yaw()+Math.PI})
     // Use held: to plant or defuse in Sabotage 3D, and to get up with a self-revive kit.
     if(view||s.down||me().use)match.sync(mine,{use:using&&(!!view||!!s.down)})
     // A crash can also end the match for the driver.
     // Knocked down in a helicopter, the pilot stays in the seat.
     if(s.eliminated){const v=cars.current;match.down(mine);if(v&&cars.current===v&&(s.eliminated||!v.fly))cars.release()}
     else me().hp=s.hp
   }
   match.step()
   if(s.eliminated&&cars.current)cars.release()
   cars.refresh();sim.doors();supplies();announce()
 }
 const skins=operatorSkins()
 // face: which realistic figure the slot holds, or -1 for the built-in
 // soldier. The nearest few players get a realistic one, where the quality
 // tier allows and once the character pack has arrived.
 function make(face=-1){
   const body=face<0?skins.make():figures().make(face),chute=sail.clone()
   root.add(body.rig,chute)
   const slot={body,chute,face,hand:body.weapon,sling:body.sling}
   pool.push(slot);return slot
 }
 const nearest=[],faces=new Map(),ranges=new Map(),nearer=(a,b)=>ranges.get(a)-ranges.get(b),afford=pacing()
 const back=new T.Vector3(),arm=cameraDistance()
 let rider=null
 let watched=null,clock=0,flightClock=state.t,boardingHeading
 // After elimination follow a living squad mate until the squad is out.
 function spectate(){
   const p=me()
   if(!p||p.hp>0||state.places[p.team])return watched=null
   if(!watched||watched.hp<=0)watched=view?.watch?.(p)||state.players.find(q=>q.team===p.team&&q.hp>0)||view&&state.players.find(q=>q.hp>0&&!q.hidden)||null
   return watched
 }
 // Online visibility is computed by the server around the first survivor.
 function nextMate(){
   const current=spectate()
   if(!current||link)return
   const living=state.players.filter(p=>p.team===current.team&&p.hp>0)
   watched=living[(living.indexOf(current)+1)%living.length]
 }
 function draw(dt,show,avatar,ownSling){
   greens.update(camera.position)
   root.visible=show
   if(!show||!state.players.length)return
   clock+=dt
   const self=me(),{zone}=state
   for(const p of state.players){
     if(p.hidden)continue
     // 20 Hz poses ease toward the authoritative position between ticks.
     const q=p.view??={x:p.x,y:p.y,z:p.z,yaw:p.yaw},k=Math.hypot(p.x-q.x,p.z-q.z)>12?1:1-Math.exp(-dt*16)
     q.x+=(p.x-q.x)*k;q.y+=(p.y-q.y)*k;q.z+=(p.z-q.z)*k
     q.yaw+=Math.atan2(Math.sin(p.yaw-q.yaw),Math.cos(p.yaw-q.yaw))*k
   }
   flightClock=Math.min(state.t+1,Math.max(state.t,flightClock+dt*20))
   aircraft?.draw(flightClock,dt)
   if(boarded){
     avatar.visible=false
     boardingHeading??=input.yaw()
     aircraft?.camera(camera,boardingHeading-input.yaw())
     if(opening>0){
       // The opening shot: from high over the middle of the map, looking at
       // the aircraft, easing into the usual view from behind it.
       opening=Math.max(0,opening-dt)
       const k=Math.min(1,opening/1.2),s=k*k*(3-2*k)
       back.copy(camera.position)
       const high={x:state.zone.x+60*Math.cos(opening*.25),z:state.zone.z+60*Math.sin(opening*.25)}
       camera.position.set(back.x+(high.x-back.x)*s,back.y+70*s,back.z+(high.z-back.z)*s);camera.lookAt(back.x,back.y-10,back.z)
       if(!opening)$('opening').classList.remove('on')
     }
   }else if(opening){opening=0;$('opening').classList.remove('on')}
   const mate=spectate()
   const ride=mate?.ride&&cars.cars.find(v=>v.crew.includes(mate.id))
   let close=false
   if(ride){
     avatar.visible=false
     Object.assign(mate.view,{x:ride.x,y:ride.y,z:ride.z,yaw:ride.yaw+Math.PI})
     rider=mate
     input.face(ride.yaw)
     camera.rotation.set(-.16,ride.yaw,0,'YXZ')
     cars.camera(camera,ride,dt)
   }else if(mate){
     const q=mate.view
     // Exit directly at the seat's safe exit point. Interpolating from
     // the cabin would drag both the character and the lens through it.
     if(rider===mate)Object.assign(q,{x:mate.x,y:mate.y,z:mate.z})
     rider=null
     avatar.visible=false
     // The parachute sits above the shoulders. A steep chase angle
     // puts its cloth between the lens and the survivor. Ease back in
     // near touchdown and guard the whole lens against neighbouring walls.
     const air=mate.air?Math.min(1,Math.max(0,(q.y-grid.ground(q.x,q.z))/9)):0
     if(mate.chute)camera.rotation.x=Math.max(-.3,camera.rotation.x)
     camera.position.set(q.x,q.y+(mate.prone||mate.down?.6:mate.duck?1:1.7)+.5*air,q.z)
     back.set(.5,.7-.7*air,4+3.6*air).applyQuaternion(camera.quaternion)
     const n=back.length()
     back.normalize()
     const space=arm(mate,Math.min(n,sim.cameraSweep(camera.position,back,n+.02)-.02),dt)
     close=space<1.35
     camera.position.addScaledVector(back,space)
   }
   edge.visible=zone.r>.2
   edge.scale.set(Math.max(.01,zone.r),1,Math.max(.01,zone.r));edge.position.set(zone.x,0,zone.z)
   const at=mate?mate.view:sim.position()
   own.visible=falling&&flags.chute&&avatar.visible;own.position.copy(avatar.position);own.rotation.y=avatar.rotation.y
   camera.updateMatrixWorld()
   frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse),camera.coordinateSystem)
   let n=0,b=0
   // Through glass, people show as far as the weapon in hand reaches.
   const spare=[],glass=combat.state,sightRange=glass.aim&&glass.zoom()>=4?Math.max(220,(glass.gun()?.far||0)+20):220
   // Offline, whoever fell last stays in view for the slow-motion finish.
   const last=match&&!bout&&state.winner===self.team?state.players.find(p=>p.id===state.events[0]?.id):null
   for(const p of state.players){
     const q=p.view
     if(p===self||p.boarded||p.hidden||!q||p===mate&&close){p.shown=false;continue}
     // A rival's muzzle device leaves no line to follow back.
     if(p.shot&&state.t-p.shot.t<=3&&!(p.shot.m<3&&p.shot.m&&p.team!==self.team)){
       points.setXYZ(n++,q.x+Math.sin(q.yaw)*.6,q.y+1.35,q.z+Math.cos(q.yaw)*.6);points.setXYZ(n++,p.shot.x,p.shot.y,p.shot.z)
     }
     sphere.center.set(q.x,q.y+1.6,q.z)
     p.shown=(p.hp>0||p===last)&&Math.hypot(q.x-at.x,q.z-at.z)<sightRange&&frustum.intersectsSphere(sphere)&&(!p.ride||p===mate&&astride(ride))
     if(p.team===self.team&&p.hp>0&&p!==mate){
       const m=badges[b]??=(()=>{const c=badge.clone();root.add(c);return c})()
       b++;m.visible=true
       const d=Math.hypot(q.x-at.x,q.z-at.z)
       m.position.set(q.x,q.y+2.25+d*.012,q.z);m.scale.setScalar(1+d*.05);m.rotation.y=clock*2
     }
   }
   for(;b<badges.length;b++)badges[b].visible=false
   drawTrails(trails,n)
   // A player already drawn as a realistic figure keeps it a little
   // farther out, so nobody flickers between the two at the edge.
   const cast=figures(),allowed=cast?allowance[quality()]||allowance.Low:allowance.Low
   const near=allowed.near,most=afford(allowed.most,dt)
   nearest.length=0;faces.clear();ranges.clear()
   if(most)for(const p of state.players)if(p.shown){
     const range=Math.hypot(p.view.x-at.x,p.view.z-at.z)-(shown.get(p)?.face>=0?4:0)
     if(range<near){nearest.push(p);ranges.set(p,range)}
   }
   if(nearest.length>most){nearest.sort(nearer);nearest.length=most}
   for(const p of nearest)faces.set(p,faceOf(p.id,cast.count))
   for(const slot of pool)if(!slot.p?.shown||slot.face!==(faces.get(slot.p)??-1)){
     slot.body.rig.visible=slot.chute.visible=false
     shown.delete(slot.p);slot.p=null;spare.push(slot)
   }
   straps.begin()
   for(const id in arms)arms[id].begin()
   for(const p of state.players)if(p.shown){
     let slot=shown.get(p)
     if(!slot){
       const face=faces.get(p)??-1,free=spare.findIndex(s=>s.face===face)
       slot=free<0?make(face):spare.splice(free,1)[0]
       slot.p=p;shown.set(p,slot);slot.body.reset()
       slot.body.outfit(p.team===self.team?'Coast':'Dune')
     }
     const {body,chute,hand,sling}=slot,q=p.view
     body.hold?.(p.gun)
     body.rig.visible=true;body.rig.position.set(q.x,q.y,q.z);body.rig.rotation.set(0,q.yaw+Math.PI,0)
     if(p===mate&&ride){
       const ridePose=ride.model.rider(body.rig)
       body.pose(0,0,false,1,0,null,0,true,null,true,false,0,ridePose)
       chute.visible=false
       continue
     }
     // Somebody who is down lies where they fell.
     const lying=p.down||p.prone&&!p.air||p===last
     body.pose(dt,p.speed,p.air,1,0,null,1,!!p.heal||!!p.duck||lying,p.air||p.heal||lying?null:0,false,p.chute,p.down||p===last?2:lying?1:0)
     chute.visible=!!p.chute;chute.position.copy(body.rig.position)
     if(!p.air&&!p.down&&p!==last)armed(guns[p.gun]?p.gun:'carbine').add(hand)
     const other=stowed(p)
     if(other&&guns[other]&&!lying&&!p.ride)armed(other).stow(sling,straps)
   }
   // The local third-person operator carries the same visible spare as
   // other players. Use the local inventory while waiting for a snapshot;
   // never place a duplicate on the spectator, seat or first-person view.
   const other=stowed({guns:[order[glass.g0],order[glass.g1]],gun:glass.held()})
   if(ownSling&&avatar.visible&&!boarded&&!mate&&!self.down&&!glass.eliminated&&!sim.prone()&&!cars.current&&other&&guns[other])armed(other).stow(ownSling,straps)
   straps.end()
   for(const id in arms)arms[id].end()
   for(const [i,m] of thrown.entries()){
     const g=state.bombs?.[i]
     m.visible=!!g
     if(g)m.position.set(g.x,g.y,g.z)
   }
   for(const [i,{box,silk,beam,plume,courier}] of parcels.entries()){
     const d=state.drops?.[i]
     box.visible=!!d;silk.visible=!!d&&!d.done;beam.visible=!!d?.done
     plume.visible=!!d?.called;courier.visible=false
     if(!d)continue
     box.position.set(d.x,d.y,d.z);silk.position.set(d.x,d.y-1.2,d.z)
     if(!d.called)continue
     // Violet smoke stands where a called crate lands, and the aircraft that
     // let it go crosses overhead while the crate is still high.
     const land=grid.ground(d.x,d.z),fallen=land+callHeight-d.y,a=(Math.abs(d.x*7+d.z*13)%628)/100
     plume.position.set(d.x,land,d.z)
     for(const [j,puff] of plume.children.entries()){
       const k=(clock*.35+j/plume.children.length)%1
       puff.position.set(Math.sin(j*2.4+clock*.6)*.5*k,.4+k*7.5,Math.cos(j*2.4+clock*.6)*.5*k);puff.scale.setScalar(.55+k*1.5);puff.material.opacity=.7*(1-k)
     }
     if(!d.done&&fallen<54){
       const run=(fallen/6-2)*46
       courier.visible=true;courier.position.set(d.x+Math.sin(a)*run,land+callHeight+9,d.z+Math.cos(a)*run);courier.rotation.y=a
       for(const r of courier.userData.rotors)r.rotation.z+=dt*42
     }
   }
   drawFire()
   for(const [i,m] of bursts.entries()){
     const g=state.blasts?.[i],age=g?(flightClock-g.t)/20:1
     m.visible=!!g&&age>=0&&age<.55
     if(!m.visible)continue
     m.position.set(g.x,g.y+.6,g.z);m.scale.setScalar(g.kind==='burn'?.8+age*7:g.kind?.6+age*5:1.2+age*13);m.material.opacity=.85*(1-age/.55)**2
     m.material.color.setHex(g.kind==='burn'?0xff8a2e:g.kind?0xffffff:0xffb45e)
   }
   if(stalls.length<(state.shops?.length||0))openShops()
   if(courts.length<(state.pumps?.length||0))openPumps()
   drawSmoke();drawBlood(dt,self)
   // A flash grenade whites out the screen of anyone near who can see it,
   // most of all when they face it.
   for(const g of state.blasts||[]){
     if(g.kind!=='flash'||g.t<=lastFlash)continue
     const d=toward.set(g.x,g.y+.6,g.z).sub(camera.position).length()
     if(d<flashRadius&&(!grid||d<2||grid.sight({x:g.x,y:g.y+.4,z:g.z},camera.position,state.doors))){
       const facing=toward.normalize().dot(camera.getWorldDirection(back))
       dazzle=Math.max(dazzle,(1-d/flashRadius*.6)*(facing>.2?1:.4))
     }
   }
   lastFlash=Math.max(lastFlash,...(state.blasts||[]).map(g=>g.t))
   if(dazzle>0||$('dazzle').style.opacity!=='0'){
     dazzle=Math.max(0,dazzle-dt/3)
     $('dazzle').style.opacity=String(Math.min(1,dazzle*1.6).toFixed(2)).replace(/^0\.00$/,'0')
   }
   view?.draw(camera,self)
   hud(at,mate,self)
   return mate
 }
 // Squad news and the list of recent eliminations.
 let newsAt=0
 const fallen=new Set()
 function news(self){
   for(const p of state.players)if(p.team===self.team&&p.id!==mine){
     if(p.down&&p.hp>0){if(!fallen.has(p.id)){fallen.add(p.id);notify(p.id+' is down · stand beside them to revive')}}
     else fallen.delete(p.id)
   }
   const recent=state.events.filter(e=>state.t-e.t<140).slice(0,4)
   for(const e of recent)if(e.t>newsAt&&e.id!==mine){
     const q=state.players.find(p=>p.id===e.id)
     if(q?.team===self.team)notify(e.id+' was eliminated by '+e.by)
   }
   newsAt=Math.max(newsAt,state.events[0]?.t??0)
   const squad=id=>state.players.find(p=>p.id===id)?.team===self.team
   const text=recent.map(e=>(squad(e.by)||squad(e.id)?'▸ ':'')+e.by+' ✕ '+e.id).join('\n'),el=$('kills')
   if(el.textContent!==text)el.textContent=text
 }
 // A red arc on the side the shot came from.
 let lastHp=100,arcAt=0
 function struck(at,self,watching){
   const el=$('hurtFrom')
   if(!watching&&self.hp<lastHp&&self.hp>0){
     const from=bearing(at,camera.rotation.y,state.players.filter(p=>p.team!==self.team&&p.hp>0&&!p.hidden&&p.shot&&!(p.shot.m<3&&p.shot.m)&&state.t-p.shot.t<=6))
     if(from!==null){el.style.transform='rotate('+from.toFixed(3)+'rad)';el.classList.add('on');arcAt=state.t}
   }
   if(arcAt&&(state.t-arcAt>10||state.t<arcAt)){el.classList.remove('on');arcAt=0}
   lastHp=watching?lastHp:self.hp
 }
 // The scoreboard: squads in order of eliminations, then each member's count
 // and whether they stand, are down or are out.
 let scoresAt=-100
 function scores(self){
   const el=$('scores')
   if(el.hidden){scoresAt=-100;return}
   if(Math.abs(state.t-scoresAt)<10)return
   scoresAt=state.t
   if(view){el.textContent=view.scores(self);return}
   const teams=new Map()
   for(const p of state.players){
     const t=teams.get(p.team)||{team:p.team,kills:0,list:[]}
     t.kills+=p.kills;t.list.push(p);teams.set(p.team,t)
   }
   const squads=state.players.some(p=>p!==self&&p.team===self.team)
   // Eliminations, assists, damage, knockdowns and, for your own squad, cash.
   const num=(v,w)=>String(v||0).padStart(w),cash=p=>p===self?combat.state.bag.cash:p.bag?.cash??p.cash??0
   const line=(p,ours,lead)=>lead+(p.id+(p.hp<=0?' ✕':p.down?' ↓':'')).padEnd(16).slice(0,16)+num(p.kills,3)+num(p.assists,4)+num(p.dealt,7)+num(p.downs,6)+(ours?num(cash(p),7):'')
   const ranked=[...teams.values()].sort((a,b)=>(state.places[a.team]||0)-(state.places[b.team]||0)||b.kills-a.kills||a.team-b.team)
   // The leaders and your own squad; the rest are counted.
   // As many as fit on the screen, your own squad always among them.
   const mine=ranked.find(t=>t.team===self.team),lines=t=>squads?1+t.list.length:1
   let room=Math.max(4,Math.floor((innerHeight*.84-30)/19.5)-3)-(mine?lines(mine):0)
   const top=[]
   for(const t of ranked){
     if(t===mine){top.push(t);continue}
     if(room>=lines(t)){top.push(t);room-=lines(t)}else room=0
   }
   const rows=top.flatMap(t=>{
     const place=state.places[t.team],ours=t.team===self.team,mark=(ours?'▸ ':'  ')+(place?'#'+place:'').padEnd(4)
     if(!squads)return [line(t.list[0],ours,mark)]
     return [mark+('Squad '+(t.team+1)).padEnd(16)+num(t.kills,3),...t.list.map(p=>line(p,ours,'        '))]
   })
   if(ranked.length>top.length)rows.push('      … and '+(ranked.length-top.length)+' more')
   el.textContent='SCOREBOARD · '+state.alive+' alive\n'+'      '+(squads?'Squad / player':'Player').padEnd(16)+'  K   A    Dmg  Down   Cash\n'+rows.join('\n')
 }
 // Bot voice lines: a caption, and the device's own voice when asked.
 const voices=chatter(),mouth=speaker()
 let saidAt=-1e9
 // The announcer speaks with the game's sound, like the bots, and never louder.
 // A caption takes the notice line of the HUD; the line that ends the match
 // is shown over the result instead, and clears itself.
 let arabic='',toast=null
 const crier=herald((text,ar,final)=>{
   const el=$(final?'announce':'message')
   if(final){clearTimeout(toast);toast=setTimeout(()=>{$('announce').textContent=''},4200);el.textContent=text}
   else{notify(text,216);arabic=ar?text:''}
   el.lang=ar?'ar-LB':'en';el.dir=ar?'rtl':'ltr'
 },mouth)
 // The notice line goes back to English with the next notice.
 function plain(){
   const el=$('message')
   if(el.textContent!==arabic){arabic='';el.lang='en';el.dir='ltr'}
 }
 // The unseen rehearsal behind the menu is not a match to announce.
 const proclaim=self=>cfg.rehearsal?null:crier.update(state,self,$('announcer').value,$('announcerLang').value,+$('fieldVolume').value/100)
 // A new quick call is shown to everybody in the squad.
 let heardCall=''
 function bidden(self){
   const c=state.calls?.[self.team],key=c?c.by+c.kind+c.t:''
   if(key===heardCall)return
   heardCall=key
   if(c)notify((c.by===self.id?'You':c.by)+' · '+callNames[c.kind][0],108)
 }
 function talk(at,self){
   const el=$('say'),mode=$('chatter').value
   if(mode==='off'){if(el.textContent)el.textContent='';return}
   const line=voices.hear(state.players,self,at,state.t,{swear:$('botSwear').value==='On',zone:state.zone,bombs:state.bombs,won:state.places[self.team]===1,call:state.calls?.[self.team]})
   if(line){
     // "Name: line" in English, in Arabic (right to left), or "Arabic — English".
     const lang=$('chatterLang').value,name=document.createElement('bdi'),parts=[]
     name.textContent=line.id
     for(const {text,ar} of wording(line,lang)){
       const part=document.createElement('span')
       part.textContent=text;part.lang=ar?'ar-LB':'en';part.dir=ar?'rtl':'ltr'
       parts.push(...(parts.length?[' — ']:[]),part)
     }
     el.lang=lang==='ar'?'ar-LB':'en';el.dir=lang==='ar'?'rtl':'ltr'
     el.replaceChildren(name,': ',...parts);el.classList.toggle('foe',!line.mate);saidAt=state.t
     // Spoken only with the game's sound on, and never louder than it. Arabic
     // needs an Arabic voice on the device; without one it stays a caption.
     if(mode==='voice'){
       const ar=lang!=='en'&&mouth.ready('ar')
       if(ar||lang!=='ar')mouth.say(ar?{...line,text:line.ar,lang:'ar'}:line,+$('fieldVolume').value/100)
     }
   }else if(el.textContent&&state.t-saidAt>56)el.textContent=''
 }
 function hud(at,mate,self){
   news(self);struck(at,self,!!mate);scores(self);bidden(self);talk(at,self)
   if(arabic)plain()
   if(view){if(view.timed)proclaim(self);squadStatus(view.status(mate,self),state.players,self,mate);$('hud').classList.toggle('danger',!mate&&view.outside(at));return}
   proclaim(self)
   const {zone}=state,left=Math.max(0,Math.ceil((zone.until-state.t)/20)),d=Math.hypot(at.x-zone.x,at.z-zone.z)-zone.r
   const helped=!mate&&!self.down&&state.players.find(p=>p.team===self.team&&p.down&&p.hp>0&&p.rescue>0&&Math.hypot(p.x-at.x,p.z-at.z)<3)
   const line=mate?'Watching '+mate.id+' · '+Math.ceil(mate.hp)+' HP':self.down&&self.hp>0?'Down · '+(self.rescue?'reviving '+Math.min(99,Math.round(self.rescue/1.2))+'%':combat.state.bag.revive?'hold Use to get up':'stay near a squad mate'):helped?'Reviving '+helped.id+' · '+Math.min(99,Math.round(helped.rescue/1.2))+'%':boarded?'Transport · '+Math.max(0,Math.ceil((state.plane.until-state.t)/20))+'s · Jump to deploy':falling?(flags.chute?!mate&&canCut(sim,grid.ground,flags)?'Parachute · Space / Jump lets go':'Parachute':'Free fall · Space / Jump opens')+' · '+Math.max(0,Math.round(at.y-grid.ground(at.x,at.z)))+' m':
     d>0?'Outside · '+Math.ceil(d)+' m to the ring':zone.moving?'Ring closing · '+left+'s':!zone.r||!Number.isFinite(left)?'Final ring':'Ring closes in '+left+'s'
   const offline=link&&$('roomError').dataset.offline
   const summary=offline?'Reconnecting…':state.alive+' alive · '+self.kills+(self.kills===1?' kill':' kills')
   squadStatus(summary+'\n'+line,state.players,self,mate)
   $('hud').classList.toggle('danger',!mate&&!falling&&d>0)
 }
 $('matchStatus').hidden=false;$('hud').classList.add('fight');$('kills').textContent='';$('hurtFrom').classList.remove('on')
 return {
   clearance(p){
     const mate=spectate()
     if(mate)return mate.air?landingHeight(sim,mate,grid.ground):0
     return falling?landingHeight(sim,p,grid.ground):0
   },
   get boarded(){return boarded},set boarded(v){if(boarded&&!v)faceFlight();boarded=v},get falling(){return falling},set falling(v){falling=v},flags,state,me,fall,tick,draw,spectate,nextMate,link,
   mates:()=>state.players.filter(p=>p.team===me()?.team&&p.id!==mine&&p.hp>0),
   mark,shop,
   // Standing where a pump can fill this vehicle.
   pump:v=>atPump(state.pumps,v),
   // Sabotage 3D: whether Use is held, and what goes on the radar.
   hold:view?.hold&&(ok=>using=view.hold(ok,sim)),busy:()=>!!view?.busy?.(),
   // Outside Sabotage 3D, Use is held by somebody who is down to get up with a kit.
   raise(on){if(!view)using=on},
   // What goes on the radar besides the squad: the sites of Sabotage 3D, and
   // the rivals a scan shows. Offline the match says who they are; a room
   // sends them to the squad that bought the scan.
   marks(){
     if(view)return view.marks()
     const self=me(),scan=match?self&&scanned(state,self.team):state.scan&&state.t<state.scan.until?state.scan:null
     return scan?scan.seen.map(q=>({x:q.x,z:q.z,color:'#ff4d4d',r:5})):[]
   },
   toss(d,kind){const p=sim.position();match?.toss(me(),{x:p.x,y:p.y+.5,z:p.z},d,kind)},
   // A quick call to the squad; "attack" points where the camera looks.
   call(kind,d){
     const self=me(),p=sim.position(),o={x:p.x,y:p.y+.5,z:p.z}
     if(!match||!self)return false
     const reach=kind==='attack'&&!falling?Math.min(120,sim.ray(o,d,120)):0
     return match.call(self,kind,{x:o.x+d.x*reach,z:o.z+d.z*reach})
   },
   // The squad marker, offline: bot squad mates walk to it, or stop when it is
   // taken away. In a room it travels with the pings instead.
   spot(point){const self=me();return !!match&&!!self&&match.call(self,'go',point)},
   slash(d){if(match?.slash(me(),d))combat.mark()},
   result(){
     const self=me(),place=self&&state.places[self.team]
     if(view){if(view.timed&&state.winner!==null)proclaim(self);return view.result(self)}
     if(!place)return null
     // The last frame is never drawn: announce the end of the match from here.
     proclaim(self)
     const kills=self.kills+(self.kills===1?' kill':' kills'),squads=state.players.length!==new Set(state.players.map(p=>p.team)).size
     const field=new Set(state.players.map(p=>p.team)).size
     return place===1?{won:true,place,kills:self.kills,title:'Victory',text:(squads?'Last squad':'Winner')+' in '+site.place.name+' · '+kills}:
       {won:false,place,kills:self.kills,title:'Eliminated',text:'#'+place+' of '+field+(squads?' squads':'')+' in '+site.place.name+' · '+kills+(lastHit&&state.events.find(e=>e.id===mine)?.by===lastHit.id?' · by '+lastHit.id:'')}
   },
   close(){
     $('matchStatus').hidden=true;$('hud').classList.remove('fight','danger');$('hurtFrom').classList.remove('on');$('dazzle').style.opacity='0';$('opening').classList.remove('on');$('scores').hidden=true
     $('say').textContent=''
     // The line that ended the match is left to finish over the result.
     if(!crier.recent())mouth.stop()
     if(arabic){arabic=' ';plain()}
     view?.close()
     greens.dispose();scene.remove(root);aircraft?.dispose();cars.scatter(null);cars.identify()
     // Skeletons are individual; the match owns the shared palette geometry.
     for(const s of pool)s.body.model.skeleton.dispose()
     for(const w of wisps)w.m.material.dispose()
     hauler.dispose();flames.dispose();tongue.dispose();flameMaterial.dispose()
     for(const o of [...scorch,...parcels.flatMap(p=>p.plume.children)])o.material.dispose()
     charred.dispose()
     skins.dispose();straps.dispose();for(const id in arms)arms[id].dispose()
     for(const o of [edge,trails,badge,...thrown.slice(0,1),haze,...stalls,...courts,...bursts,...parcels.flatMap(p=>[p.box,p.silk]),...sail.children])o.traverse(m=>{m.geometry?.dispose();m.material?.dispose()})
   }
 }
}
