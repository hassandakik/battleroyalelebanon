import test from 'node:test'
import assert from 'node:assert/strict'
import {flight,flightAt,exitAt} from '../src/insertion.js'
import {field} from '../src/field.js'
import {districtGame,terrain} from '../server/district-game.js'
import {blankState,restore} from '../src/duty.js'
import {royale} from '../src/royale.js'
import {transport as model} from '../src/transport.js'

test('seeded flight routes stay on the selected match and exits use safe land',()=>{
 const inside=(x,z)=>x> -30&&Math.abs(z)<185
 const grid=field((x,z)=>100+z*.1,[],100,{inside})
 const route=flight({inside},grid,961)
 assert.deepEqual(route,flight({inside},grid,961))
 assert.notDeepEqual(route,flight({inside},grid,962))
 assert.ok(route.until===240&&route.y>165)
 for(let t=0;t<=route.until;t++){
   const p=flightAt(route,t),q=exitAt(route,t,grid)
   assert.ok(inside(p.x,p.z)&&grid.walkable(q.x,q.z))
   assert.ok(q.y-grid.ground(q.x,q.z)>160)
 }
 assert.deepEqual(flightAt(route,-3),flightAt(route,0))
 assert.deepEqual(flightAt(route,999),flightAt(route,240))
})
test('authority controls early/forced departure, squad bot following and separate chute input',()=>{
 const game=districtGame({ids:['P1','P2'],teams:[0,1],size:2,area:0,seed:961,count:8,transport:true})
 try{
   const a=game.report('P1'),b=game.report('P2'),route=a.plane
   assert.deepEqual(route,b.plane)
   assert.equal(a.me.boarded,true);assert.equal(b.me.boarded,true)
   for(let t=0;t<20;t++)game.step()
   const cmd=(n,f)=>({n,a:0,b:0,y:0,f})
   game.receive('P1',{commands:[{...cmd(1,4),d:[0,0,1],k:['take','reload']}],view:game.state.t})
   game.step()
   assert.equal(game.report('P1').me.mag,24);assert.equal(game.report('P1').me.boarded,true)
   game.receive('P1',{commands:[cmd(2,2)],view:game.state.t})
   game.step()
   let s=game.report('P1')
   assert.equal(s.me.boarded,false);assert.equal(s.me.falling,true);assert.equal(s.me.chute,false)
   assert.equal(game.report('P2').me.boarded,true)
   assert.ok(game.state.players.filter(p=>p.team===0).every(p=>!p.boarded))
   const restored=blankState();restore(restored,s,'P1')
   assert.deepEqual(restored.plane,route);assert.equal(restored.players.find(p=>p.id==='P2').boarded,true)
   game.receive('P1',{commands:[cmd(3,2)],view:game.state.t});game.step()
   assert.equal(game.report('P1').me.chute,true)
   while(game.state.t<route.until)game.step()
   s=game.report('P2')
   assert.equal(s.me.boarded,false);assert.equal(s.me.falling,true);assert.equal(s.me.chute,false)
   assert.equal(game.state.players.some(p=>p.boarded),false)
   assert.equal(s.me.hp,100)
 }finally{game.close()}
})
test('all district, South and national starts have a bounded, valid aircraft route',()=>{
 for(const area of [...Array.from({length:27},(_,i)=>i),...Array.from({length:12},(_,i)=>100+i),...Array.from({length:27},(_,i)=>200+i)]){
   const {level,grid}=terrain(area),route=flight(level,grid,area)
   assert.ok(route,'Missing flight for '+area)
   for(let t=0;t<=route.until;t+=8){
     const q=exitAt(route,t,grid)
     assert.ok(grid.walkable(q.x,q.z),area+' unsafe exit')
     assert.ok(q.y-grid.ground(q.x,q.z)>140,area+' insufficient clearance')
   }
 }
})

test('a complete seeded bot match can start from the aircraft and finish',()=>{
 const {level,grid}=terrain(0),plane=flight(level,grid,961)
 const match=royale({field:grid,humans:[],count:20,size:2,seed:961,plane})
 assert.ok(match.state.players.every(p=>p.boarded))
 for(let i=0;i<8000&&match.state.winner===null;i++)match.step()
 assert.ok(match.state.winner!==null)
 assert.equal(match.state.players.some(p=>p.boarded),false)
 assert.equal(match.state.places[match.state.winner],1)
})
test('transport asset is bounded, animated and fully disposable',async()=>{
 const {level,grid}=terrain(0),route=flight(level,grid,13),aircraft=model(route)
 let triangles=0,disposed=0,geometries=0
 aircraft.rig.traverse(p=>{if(p.geometry){geometries++;triangles+=(p.geometry.index?.count??p.geometry.attributes.position.count)/3;p.geometry.addEventListener('dispose',()=>disposed++)}})
 assert.ok(geometries<=12&&triangles<3000)
 aircraft.draw(0,0);const first=aircraft.rig.position.clone()
 aircraft.draw(route.until/2,.05)
 assert.ok(aircraft.rig.position.distanceTo(first)>10)
 const {PerspectiveCamera,Vector3}=await import('three/webgpu')
 const camera=new PerspectiveCamera()
 aircraft.camera(camera);const initial=camera.position.clone()
 aircraft.camera(camera,Math.PI)
 assert.ok(initial.distanceTo(camera.position)>40)
 assert.ok(Math.abs(initial.distanceTo(aircraft.rig.position)-camera.position.distanceTo(aircraft.rig.position))<1e-8)
 assert.ok(camera.getWorldDirection(new Vector3()).dot(aircraft.rig.position.clone().sub(camera.position).normalize())>.99999)
 aircraft.draw(route.until,.05);assert.equal(aircraft.rig.visible,false)
 aircraft.dispose();assert.equal(disposed,geometries)
})

test('client waits for authoritative departure and reconciles across an unacknowledged jump',async()=>{
 const {link,load}=await import('../src/link.js'),{loadout}=await import('../src/loadout.js')
 const game=districtGame({ids:['P1','P2'],teams:[0,1],size:1,area:0,seed:132,count:6,transport:true})
 try{
   const first=game.report('P1'),client=link('P1',first),state=loadout()
   const fight={boarded:true,falling:true,flags:{chute:false}}
   let position={x:first.me.at[0],y:first.me.at[1],z:first.me.at[2]}
   const context={fight,sim:{teleport(p){position=p}},combat:{state},notify:()=>{}}
   client.record({a:0,b:0,yaw:0,jump:true},false,false,{...position,falling:true,duck:false,ride:null,load:load(state)})
   // Merely sending the action must not move the local prediction out of the aircraft.
   assert.equal(fight.boarded,true)
   game.receive('P1',client.outgoing());game.step()
   const report=game.report('P1')
   client.receive(report);client.reconcile(context)
   assert.equal(fight.boarded,false);assert.equal(fight.falling,true);assert.equal(fight.flags.chute,false)
   assert.deepEqual(Object.values(position),report.me.at)
   assert.equal(client.outgoing().commands.length,0)
 }finally{game.close()}
})
