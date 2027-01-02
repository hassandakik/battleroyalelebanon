import * as T from 'three/webgpu'
import {loadout,names,goods,services,buyBack} from './loadout.js'
import {guns,damage} from './arsenal.js'
import {reachable,posture,muzzles} from './drill.js'
import {sentries} from './sentries.js'
import {drawTrails,rifle,supply} from './models.js'
import {placeWeapon} from './weapon-pose.js'
export function nearest(origin,dir,targets,wall){
  const ray=new T.Ray(origin,dir)
  let result=null
  for(const t of targets){
    if(t.hp<=0)continue
    const point=ray.intersectSphere(t.sphere,new T.Vector3())
    if(!point)continue
    const distance=point.distanceTo(origin)
    if(distance<wall){result={t,point,distance};wall=distance}
  }
  return result
}
export function range(scene,sim,district,notify){
  // One model per weapon, built the first time it is drawn.
  const models={},targets=[],crates=[]
  const armed=id=>{
    if(!models[id]){models[id]=rifle(false,id);models[id].root.name='Held weapon '+id;scene.add(models[id].root)}
    for(const k in models)if(k!==id)models[k].root.visible=false
    return models[id]
  }
  armed('carbine')
  const start=district?[[10,1.66,0],[-11,1.66,3],[0,1.8,20]]:[[.3,1.66,-5],[-5,1.65,-7],[6,1.76,-2]]
  for(const xyz of start){
    const root=new T.Object3D(),halo=new T.Object3D()
    root.position.set(...xyz);root.add(halo)
    targets.push({root,halo,hp:100,sphere:new T.Sphere(root.position,.73),timer:0})
  }
  const drawSentries=sentries(scene,targets)
  // One short-lived batch for all incoming shots. Freeze the impact
  // point on the firing tick so a moving player cannot pull it past cover.
  const paths=new T.BufferGeometry()
  const points=new T.BufferAttribute(new Float32Array(targets.length*6),3).setUsage(T.StreamDrawUsage)
  paths.setAttribute('position',points)
  const incoming=new T.LineSegments(paths,new T.LineBasicMaterial({color:0xff4932}))
  incoming.name='Drone return fire';incoming.frustumCulled=false;scene.add(incoming)
  const crateTemplate=supply()
  const traceGeo=new T.BufferGeometry().setFromPoints([new T.Vector3(),new T.Vector3()])
  const shotPoints=traceGeo.attributes.position
  const beam=new T.Line(traceGeo,new T.LineBasicMaterial({color:0xffbe69}))
  beam.frustumCulled=false;scene.add(beam)
  let crateRevision=0,traceDirty=true
  const add=(x,y,z,stock)=>{
    const object=crateTemplate.clone()
    object.position.set(x,y,z);scene.add(object)
    const crate={object,stock,x,y,z}
    crates.push(crate);crateRevision++;return crate
  }
  let state,flash=0,blocked=0,hit=0,score=0,foe=null
  function reset(){
    foe=null
    for(const c of crates)scene.remove(c.object)
    crates.length=0;crateRevision++;state=loadout();flash=blocked=hit=score=0
    for(const t of targets){t.hp=100;t.timer=0;t.trace=t.wound=0;t.warning=false;t.root.visible=true}
    add(1.63,0,7.6,{ammo:48,med:2,plate:2,optic:1,grip:1,smg:1,bandage:2})
    add(-3,0,4.5,{ammo:96,med:2,plate:2,sniper:1,heavy:15,helmet:1,drink:1})
    beam.visible=incoming.visible=false;traceDirty=true
  }
  reset()
  function remove(c){
    const i=crates.indexOf(c)
    if(i>=0){crates.splice(i,1);crateRevision++}
    scene.remove(c.object)
  }
  // A match replaces the practice drones and starter cases.
  // Looking through telescopic glass: its own on a long rifle, or a scope of 3× and up.
  const glass=()=>state.zoom()>=3||!!state.gun()?.zoom
  function engage(target){
    foe=target
    for(const c of crates.slice(0,2))remove(c)
    for(const t of targets){t.timer=t.trace=t.wound=0;t.warning=false;t.hp=100}
    traceDirty=true
  }
  function nearby(){
    return reachable(sim,crates)
  }
  function pickup(){
    const c=nearby()
    if(!c)return notify('Move closer to a supply case')
    if(foe?.remote)return foe.remote('take')
    const before=state.held(),count=state.collect(c.stock)
    for(const k of Object.keys(c.stock))if(!c.stock[k])delete c.stock[k]
    if(!Object.keys(c.stock).length)remove(c)
    const offer=Object.keys(c.stock).find(k=>guns[k])
    notify(state.held()!==before?guns[state.held()].name+' equipped':count?'Supplies collected'+(offer?' · '+guns[offer].name+' left':''):'Pack full')
  }
  function drop(item){
    if(!state.bag[item]||state.eliminated||!sim.grounded())return
    if(foe?.remote)return foe.remote('drop:'+item)
    if(crates.length>=(foe?160:24)&&!nearby())return notify('Use an existing supply case')
    const p=sim.position(),c=nearby()||add(p.x,sim.support()?.height??p.y-.88,p.z,{})
    if(state.drop(c.stock,item,item==='ammo'?12:item==='cash'?100:1))notify('Dropped '+names[item])
  }
  // Leave a main weapon on the ground.
  function shed(n){
    if(!state['g'+n]||state.eliminated||!sim.grounded())return
    if(foe?.remote)return foe.remote('shed:'+n)
    if(crates.length>=(foe?160:24)&&!nearby())return notify('Use an existing supply case')
    const p=sim.position(),c=nearby()||add(p.x,sim.support()?.height??p.y-.88,p.z,{})
    if(state.shed(c.stock,n)){crateRevision++;notify('Dropped the weapon')}
  }
  // One purchase at a buy station. Exchanged gear is left at the feet.
  function buy(what){
    if(!foe?.shop?.()||!sim.grounded())return notify('Move to a buy station')
    if(foe.remote)return foe.remote('buy:'+what)
    if(what==='mate'){
      if(state.bag.cash<buyBack)return notify('Not enough cash')
      const back=foe.recall()
      if(!back)return notify('Nobody to bring back')
      state.bag.cash-=buyBack
      return notify(back.id+' is coming back')
    }
    if(services[what]){
      // A scan for the squad's radar, or a crate brought by air.
      if(state.bag.cash<services[what][0])return notify('Not enough cash')
      if(!foe.service?.(what))return notify(what==='scan'?'No scan now':'The sky is busy')
      state.bag.cash-=services[what][0]
      return notify(what==='scan'?'Scanning · rivals show on the radar':'Crate on its way · violet smoke')
    }
    if(!goods[what])return
    if(state.bag.cash<goods[what][2])return notify('Not enough cash')
    const spill={}
    if(!state.buy(what,spill))return notify('No room for that')
    notify('Bought '+(guns[goods[what][0]]?.name||names[goods[what][0]]))
    if(!Object.keys(spill).length)return
    const p=sim.position(),c=nearby()||add(p.x,sim.support()?.height??p.y-.88,p.z,{})
    for(const k of Object.keys(spill))c.stock[k]=(c.stock[k]||0)+spill[k]
    crateRevision++
  }
  function shot(camera){
    const gun=state.spec()
    if(!state.fire())return
    const dir=camera.getWorldDirection(new T.Vector3())
    const origin=camera.position.clone(),muzzle=new T.Vector3().copy(sim.position())
    muzzle.y+=muzzles[posture(sim)]
    const wall=Math.min(gun.far,sim.ray(origin,dir,gun.far))
    const selected=foe?foe.cast(origin,dir,wall,gun):nearest(origin,dir,targets,wall)
    let end=selected?.point||origin.addScaledVector(dir,wall)
    const aim=end.clone().sub(muzzle),distance=aim.length()
    const cover=sim.ray(muzzle,aim.normalize(),distance)
    foe?.fired?.(aim,end)
    // The camera can see over a ledge while the barrel is still behind it.
    blocked=0
    if(cover<distance-.01){
      end=muzzle.clone().addScaledVector(aim,cover)
      if(cover<3){blocked=24;hit=0}
    }
    else if(selected&&foe){
      if(selected.apply()){hit=7;score++}
    }else if(selected){
      const {t}=selected
      t.hp=Math.max(0,t.hp-damage(gun,selected.distance));hit=7
      if(!t.hp){score++;t.timer=360;t.root.visible=false;notify('Target down · '+score)}
      else if(!t.timer)t.timer=75
    }
    shotPoints.setXYZ(0,muzzle.x,muzzle.y,muzzle.z)
    shotPoints.setXYZ(1,end.x,end.y,end.z)
    shotPoints.needsUpdate=true;flash=3
  }
  // Use the same capsule sight line for the warning and the actual shot.
  // Keep the impact bearing fixed in the world while the player turns.
  const aim=new T.Vector3()
  function sight(t,p){
    aim.copy(p).sub(t.root.position)
    const distance=aim.length()
    if(distance>=32)return false
    const stop=distance?sim.ray(t.root.position,aim.normalize(),distance):Infinity
    if(stop<distance){
      aim.multiplyScalar(stop).add(t.root.position)
      return false
    }
    aim.copy(p)
    return true
  }
  function tick(camera,firing,driving){
    state.tick()
    if(blocked)blocked--
    if(hit)hit--
    if(flash)flash--
    if(state.eliminated)return
    if(firing&&!driving&&!sim.vaulting())shot(camera)
    if(!foe)for(const t of targets){
      if(t.trace&&!--t.trace)traceDirty=true
      if(t.wound)t.wound--
      if(!t.timer||--t.timer)continue
      if(!t.hp){t.root.visible=true;t.hp=100;continue}
      const p=sim.position(),source=t.root.position
      if(!driving&&source.distanceToSquared(p)<32*32){
        const exposed=sight(t,p)
        t.end??=new T.Vector3()
        t.end.copy(aim)
        t.trace=8;traceDirty=true
        if(exposed){
          t.wound=42
          t.heading=Math.atan2(source.x-p.x,p.z-source.z)
          const hp=state.hp,armor=state.armor
          state.hurt(16)
          notify('Return fire · −'+(hp-state.hp)+' HP'+(armor>state.armor?' · −'+(armor-state.armor)+' ARM':''))
        }
      }
      t.timer=100
    }
  }
  function render(camera,third,enabled,unarmed=false){
    beam.visible=flash>0&&enabled
    if(enabled&&traceDirty){
      let n=0
      for(const t of targets)if(t.trace){
        const a=t.root.position,b=t.end
        points.setXYZ(n++,a.x,a.y,a.z)
        points.setXYZ(n++,b.x,b.y,b.z)
      }
      drawTrails(incoming,n);traceDirty=false
    }else incoming.visible=enabled&&paths.drawRange.count>0
    const player=sim.position()
    for(const t of targets){
      t.warning=enabled&&t.hp>0&&t.timer>0&&t.timer<=30&&sight(t,player)
      if(t.warning||t.wound){
        const source=t.root.position
        const heading=t.wound?t.heading:Math.atan2(source.x-player.x,player.z-source.z)
        t.angle=heading+camera.rotation.y
        t.distance=Math.hypot(source.x-player.x,source.z-player.z)
      }
    }
    drawSentries(enabled&&!foe,player)
    // Far or disabled cases need not take part in scene matrix traversal.
    // Keep their stock, world coordinates and reusable mesh independently.
    for(const {object:o} of crates){
      const visible=enabled&&(!foe||o.position.distanceToSquared(camera.position)<130**2)
      o.visible=visible
      if(visible&&!o.parent)scene.add(o)
      else if(!visible&&o.parent)scene.remove(o)
    }
    const gun=armed(state.held())
    gun.root.visible=enabled&&!unarmed&&!state.eliminated&&!sim.vaulting()&&!(state.aim&&!third&&glass())
    // What is fitted shows on the weapon: the sight, the grip, the magazine, the stock and the muzzle.
    const glassed=state.fitted('sight'),hold=state.fitted('grip'),feed=state.fitted('mag'),butt=state.fitted('stock'),own=!!state.gun().zoom
    const tube=!own&&state.zoom()>=3
    gun.optic.visible=state.zoom()>1&&!own&&!tube&&glassed!=='holo';gun.holo.visible=!own&&glassed==='holo'
    gun.tube.visible=tube;gun.shade.visible=own&&glassed==='scope8'
    if(tube)gun.tube.scale.z=glassed==='scope3'?.8:1
    gun.grip.visible=hold==='grip';gun.angled.visible=hold==='angled';gun.stop.visible=hold==='stop'
    gun.quick.visible=feed==='quick'||feed==='quickext';gun.pad.visible=butt==='pad';gun.lite.visible=butt==='lite'
    const device=state.muzzle()
    gun.can.visible=device===1&&!state.gun().quiet;gun.hider.visible=device===2;gun.comp.visible=device===3;gun.choke.visible=device===4
    gun.root.quaternion.copy(camera.quaternion)
    if(third){
      placeWeapon(gun.root,third)
    }else{
      // Keep the aperture centered along the camera ray through recoil.
      const offset=gun.root.position
      if(state.aim)offset.set(0,-(gun.holo.visible?gun.eye:gun.optic.position.y),-.52+state.kick*.32)
      else offset.set(.2,-.205,-.47+state.kick*.32)
      offset.applyQuaternion(camera.quaternion).add(camera.position)
      if(!state.aim)gun.root.rotateY(.1)
    }
  }
  function shift(dx,dz){
    for(const c of crates){c.x-=dx;c.z-=dz;c.object.position.x-=dx;c.object.position.z-=dz}
    for(const t of targets){
      t.root.position.x-=dx;t.root.position.z-=dz
      if(t.trace){t.end.x-=dx;t.end.z-=dz;traceDirty=true}
    }
    if(flash){
      for(let i=0;i<2;i++)shotPoints.setXYZ(i,shotPoints.getX(i)-dx,shotPoints.getY(i),shotPoints.getZ(i)-dz)
      shotPoints.needsUpdate=true
    }
  }
  return {shift,glass,mark(){hit=7;blocked=0},get blocked(){return blocked},get state(){return state},get hit(){return hit},get score(){return score},targets,crates,get crateRevision(){return crateRevision},add,remove,engage,nearby,pickup,drop,shed,buy,tick,render,reset}
}
