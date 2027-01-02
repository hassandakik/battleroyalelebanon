// The squad marker's rules, the big map's arithmetic at each map size, the
// room's ping path and what the bots make of a marker offline.
import {canvasStub} from './canvas-stub.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {extent,deepest,fit,clampView,toScreen,toWorld,zoomAt,pan,clampPoint,toggle,tapReach,lookReach,sight,compass,order,ordered,heard} from '../src/marker.js'
import {hub} from '../server/hub.js'
import {district} from '../src/district.js'
import {field} from '../src/field.js'
import {royale} from '../src/royale.js'
import {calls,callTicks,callKey} from '../src/calls.js'
import {valid} from '../src/orders.js'
import {snapshot,blankState,restore} from '../src/duty.js'
globalThis.document={createElement:canvasStub}
const near=(a,b,e=1e-6)=>Math.abs(a-b)<e
// A desktop, the two phones held sideways and a phone held upright.
const screens=[[1100,620],[844,390],[568,320],[390,760]]
const sizes=[[false,256,512],[true,1024,2048]]

test('a district is charted 512 m across and a battle on the connected maps 2 km',()=>{
 for(const [region,half,across] of sizes){
   assert.equal(extent(region),half);assert.equal(2*extent(region),across)
 }
 assert.equal(deepest(256),6);assert.equal(deepest(1024),16)
})
test('the whole play area fits every screen, north up, and the screen maps back to the ground',()=>{
 for(const [,half] of sizes)for(const [w,h] of screens){
   const view=clampView({x:0,z:0,zoom:1},half),k=fit(w,h,half)
   assert.ok(near(k,Math.min(w,h)/(2*half)))
   // The four corners of the play area are on the screen.
   for(const [x,z] of [[-half,-half],[half,-half],[-half,half],[half,half]]){
     const [px,py]=toScreen(view,w,h,half,{x,z})
     assert.ok(px>=-1e-9&&px<=w+1e-9&&py>=-1e-9&&py<=h+1e-9,[w,h,half,x,z,px,py].join())
   }
   // North is up and east is right.
   assert.ok(toScreen(view,w,h,half,{x:0,z:-50})[1]<toScreen(view,w,h,half,{x:0,z:50})[1])
   assert.ok(toScreen(view,w,h,half,{x:50,z:0})[0]>toScreen(view,w,h,half,{x:-50,z:0})[0])
   assert.deepEqual(toScreen(view,w,h,half,{x:0,z:0}),[w/2,h/2])
   // There and back, whole and enlarged, anywhere.
   for(const zoom of [1,2.5,deepest(half)])for(const [x,z] of [[0,0],[half*.4,-half*.7],[-half,half]]){
     const v=clampView({x:half*.2,z:-half*.1,zoom},half),[px,py]=toScreen(v,w,h,half,{x,z}),back=toWorld(v,w,h,half,px,py)
     assert.ok(near(back.x,x,1e-6)&&near(back.z,z,1e-6))
   }
   // A metre on the ground is the same length both ways on the screen.
   const [ax,ay]=toScreen(view,w,h,half,{x:0,z:0}),[bx]=toScreen(view,w,h,half,{x:100,z:0}),[,cy]=toScreen(view,w,h,half,{x:0,z:100})
   assert.ok(near(bx-ax,cy-ay))
 }
})
test('enlarging keeps the ground under the pointer, sliding follows the finger, and neither leaves the play area',()=>{
 for(const [,half] of sizes)for(const [w,h] of screens){
   let view=clampView({x:0,z:0,zoom:1},half)
   const px=w*.7,py=h*.3,under=toWorld(view,w,h,half,px,py)
   view=zoomAt(view,w,h,half,px,py,2)
   assert.equal(view.zoom,2)
   const after=toWorld(view,w,h,half,px,py)
   assert.ok(near(after.x,under.x,1e-6)&&near(after.z,under.z,1e-6),'the spot under the pointer stays')
   // Sliding 40 pixels right moves the ground 40 pixels right.
   const [sx,sy]=toScreen(view,w,h,half,under),slid=pan(view,w,h,half,40,-25),[tx,ty]=toScreen(slid,w,h,half,under)
   assert.ok(near(tx-sx,40,1e-6)&&near(ty-sy,-25,1e-6))
   // No amount of sliding or zooming shows anything but the play area's surroundings.
   let far=view
   for(let i=0;i<200;i++)far=pan(far,w,h,half,-500,-500)
   assert.ok(far.x<=half&&far.z<=half&&near(far.x,half)&&near(far.z,half))
   for(let i=0;i<40;i++)far=zoomAt(far,w,h,half,0,0,3)
   assert.equal(far.zoom,deepest(half))
   for(let i=0;i<40;i++)far=zoomAt(far,w,h,half,w,h,.2)
   assert.equal(far.zoom,1)
   assert.ok(Math.abs(far.x)<=half&&Math.abs(far.z)<=half)
 }
 // Free travel on a connected map is charted around the player, not the start.
 const mid={x:5000,z:-3000},v=clampView({x:0,z:0,zoom:99},1024,mid)
 assert.deepEqual(v,{x:3976,z:-1976,zoom:16})
 assert.deepEqual(clampView({x:NaN,z:undefined,zoom:NaN},256),{x:0,z:0,zoom:1})
})
test('marking sets the marker, marking on it again removes it, and it never leaves the play area',()=>{
 for(const [,half] of sizes){
   assert.equal(toggle(null,null,10,half),null)
   assert.equal(toggle(null,{x:NaN,z:3},10,half),null)
   const first=toggle(null,{x:12.4,z:-80.6},10,half)
   assert.deepEqual(first,{x:12,z:-81},'a whole metre')
   assert.equal(toggle(first,{x:15,z:-78},10,half),null,'again on the marker takes it away')
   assert.deepEqual(toggle(first,{x:40,z:-81},10,half),{x:40,z:-81},'elsewhere moves it')
   assert.deepEqual(toggle(first,{x:NaN,z:0},10,half),first,'a bad spot changes nothing')
   assert.deepEqual(toggle(null,{x:9e9,z:-9e9},10,half),{x:half,z:-half})
   assert.equal(toggle({x:half,z:-half},{x:half+300,z:-half-300},10,half),null,'beyond the edge it is still the marker on the edge')
   assert.deepEqual(clampPoint({x:6100,z:-2900},half,{x:5000,z:-3000}),{x:Math.min(6100,5000+half),z:-2900})
 }
 // A fingertip is the same size on the screen however far the map is enlarged.
 for(const [,half] of sizes)for(const [w,h] of screens)for(const zoom of [1,4]){
   const k=fit(w,h,half)*zoom
   assert.ok(near(tapReach(k)*k,22))
 }
 assert.equal(lookReach(10),6);assert.equal(lookReach(400),24)
})
test('the spot in view is the first wall on the line, else where the line meets the ground',()=>{
 const o={x:0,y:10,z:0},down={x:.6,y:-.8,z:0},level={x:1,y:0,z:0}
 assert.deepEqual(sight(o,level,600,()=>37.5,()=>0),{x:37.5,z:0,d:37.5})
 // No wall: walk the line down to the terrain.
 const at=sight(o,down,600,()=>Infinity,()=>0)
 assert.ok(at&&near(at.d,14)&&near(at.x,8.4)&&at.z===0,JSON.stringify(at))
 // A hillside is met sooner than flat ground.
 const hill=sight(o,down,600,()=>Infinity,x=>x>3?8:0)
 assert.ok(hill.d<at.d)
 assert.equal(sight(o,level,600,()=>Infinity,()=>0),null,'the sky is not a spot')
 assert.equal(sight(o,{x:0,y:-.02,z:1},100,()=>Infinity,()=>0),null,'too far to reach the ground')
 assert.deepEqual(['north','east','south','west'].map((_,i)=>compass([0,1,0,-1][i],[-1,0,1,0][i])),['north','east','south','west'])
 assert.equal(compass(5,-5),'north-east');assert.equal(compass(-5,5),'south-west')
})
test('a marker rides the ping a room already passes on, and a plain ping reads as before',()=>{
 assert.deepEqual(order({x:12.34,z:-7.06}),{at:[12.3,-7.1]})
 assert.deepEqual(order(null),{off:true})
 assert.equal(ordered({}),null);assert.equal(ordered(undefined),null)
 assert.deepEqual(ordered({at:[12.3,-7.1]}),{mark:1,x:12.3,z:-7.1})
 assert.deepEqual(ordered({off:true}),{off:1})
 for(const bad of [{at:[1]},{at:[1,2,3]},{at:[NaN,2]},{at:['1',2]},{at:[5000,0]},{at:'1,2'},{at:null},{at:[Infinity,0]}])assert.equal(ordered(bad),false,JSON.stringify(bad))
 assert.deepEqual(heard({type:'pings',from:'P1',x:10,z:12}),{ping:true})
 assert.deepEqual(heard({type:'pings',from:'P1',x:10,z:12,mark:1}),{marker:{x:10,z:12}})
 assert.deepEqual(heard({type:'pings',from:'P1',x:10,z:12,off:1}),{marker:null})
 assert.deepEqual(heard({type:'pings',from:'P1',mark:1}),{ping:true},'a marker without a place is only a ping')
})
test('the room server sends a marker to the squad only, bounds it and keeps the old ping',()=>{
 const h=hub(),people=Array.from({length:4},()=>h.request({op:'hello'}))
 const act=(i,op,data={})=>h.request({key:people[i].key,op,...data}),step=n=>{for(let i=0;i<n;i++)h.advance()}
 const {code}=act(0,'create',{mode:'Royale',size:2,cap:10})
 for(const i of [1,2,3])act(i,'join',{code})
 for(const i of [0,1,2,3])act(i,'prefs',{pings:true})
 act(0,'start')
 const state=h.rooms.get(code).game.state,team=id=>state.players.find(p=>p.id===id).team
 const mate=[1,2,3].find(i=>team(people[i].id)===team(people[0].id)),rival=[1,2,3].find(i=>team(people[i].id)!==team(people[0].id))
 const me=state.players.find(p=>p.id===people[0].id)
 for(const i of [0,1,2,3])act(i,'poll')
 // A plain ping is the sender's own position, as it always was.
 act(0,'pings')
 assert.deepEqual(act(mate,'poll').messages,[{type:'pings',from:people[0].id,x:me.x,z:me.z}])
 assert.equal(act(rival,'poll').messages.length,0)
 assert.throws(()=>act(0,'pings',{at:[3,4]}),/Slow down/,'no faster than a ping')
 step(17)
 act(0,'pings',{at:[12.34,-56.78]})
 assert.deepEqual(act(mate,'poll').messages,[{type:'pings',from:people[0].id,x:12.3,z:-56.8,mark:1}])
 assert.equal(act(0,'poll').messages.length,0,'the sender is not told what it sent')
 assert.equal(act(rival,'poll').messages.length,0,'rivals never learn of it')
 step(17)
 act(0,'pings',{off:true})
 const gone=act(mate,'poll').messages
 assert.equal(gone.length,1);assert.equal(gone[0].off,1);assert.equal(gone[0].mark,undefined)
 step(17)
 for(const bad of [{at:[9999,0]},{at:[NaN,0]},{at:'here'},{at:[1,2,3]}]){
   assert.throws(()=>act(0,'pings',bad),/Invalid marker/)
   step(17)
 }
 assert.equal(act(mate,'poll').messages.length,0,'nothing invalid is passed on')
 // Somebody with pings switched off neither sends nor hears.
 act(mate,'prefs',{pings:false})
 assert.throws(()=>act(mate,'pings',{at:[1,1]}))
 act(0,'pings',{at:[1,1]})
 assert.equal(act(mate,'poll').messages.length,0)
})
// One person and bot squad mates standing together, the rivals far off and idle.
const level=district(0),grid=field(level.site.ground,level.solids,level.site.base)
const doors=()=>level.doors.map(d=>({...d,open:false}))
const flat=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const home=grid.center(grid.open[Math.floor(grid.open.length/2)])
function squad(size=3){
 const m=royale({field:grid,count:size*2,size,seed:5,doors:doors(),humans:[{id:'You'}]})
 const me=m.get('You'),mates=m.state.players.filter(p=>p.team===me.team&&p!==me),rivals=m.state.players.filter(p=>p.team!==me.team)
 const put=(p,x,z)=>Object.assign(p,{air:false,boarded:false,chute:false,x,y:grid.ground(x,z),z,speed:0,route:[],target:null})
 put(me,home.x,home.z)
 for(const [i,p] of mates.entries())put(p,home.x+6+i*3,home.z+5)
 for(const [i,p] of rivals.entries()){put(p,home.x+230+i*4,home.z+230);p.wait=1e9}
 m.state.zone.until=1e9;m.state.loot.length=0
 return {m,me,mates,rivals,run:n=>{for(let i=0;i<n;i++)m.step()},spot:(dx,dz)=>grid.center(grid.closest(home.x+dx,home.z+dz))}
}
test('offline the marker is a destination: bot squad mates walk to it and stay free to fight',()=>{
 const {m,me,mates,run,spot}=squad()
 const at=spot(-60,-45)
 assert.ok(mates.every(p=>flat(p,at)>50))
 assert.equal(m.call(me,'go',null),false,'nothing to take back yet')
 assert.equal(m.call(mates[0],'go',at),false,'a bot sets no marker')
 assert.equal(m.call(me,'go',at),true)
 assert.deepEqual(m.state.calls[me.team],{by:'You',kind:'go',t:m.state.t,until:m.state.t+callTicks.go,x:at.x,z:at.z})
 // Moving the marker does not wait a second, unlike a repeated call.
 const moved=spot(-64,-45)
 assert.equal(m.call(me,'go',moved),true);assert.equal(m.state.calls[me.team].x,moved.x)
 run(700)
 assert.ok(mates.every(p=>flat(p,moved)<=9),'they arrived: '+mates.map(p=>Math.round(flat(p,moved))))
 assert.ok(flat(me,moved)>50,'without the person who set it')
})
test('taking the marker away ends the order, and leaves any other call alone',()=>{
 const {m,me,mates,run,spot}=squad()
 const at=spot(-70,-50)
 m.call(me,'go',at);run(60)
 const walking=mates.filter(p=>p.route.length&&p.goal===m.state.calls[me.team]).length
 assert.ok(walking>0,'on their way')
 assert.equal(m.call(me,'go',null),true)
 assert.equal(m.state.calls[me.team],undefined)
 run(600)
 assert.ok(mates.some(p=>flat(p,at)>9),'nobody is held to a marker that is gone')
 // A quick call is not a marker: taking the marker away does not cancel it.
 run(20);assert.equal(m.call(me,'hold'),true)
 assert.equal(m.call(me,'go',null),false)
 assert.equal(m.state.calls[me.team].kind,'hold')
 // The dead set none, and a solo match has nobody to send.
 me.hp=0;assert.equal(m.call(me,'go',at),false)
 const solo=royale({field:grid,count:4,size:1,seed:5,doors:doors(),humans:[{id:'You'}]})
 assert.equal(solo.call(solo.get('You'),'go',at),false)
})
test('the marker order is appended to the wire: older builds ignore it, and it needs no new command',()=>{
 assert.deepEqual(calls.slice(0,4),['follow','hold','attack','regroup'],'the earlier calls keep their numbers')
 assert.equal(calls.indexOf('go'),4)
 const {m,me,mates,rivals,run,spot}=squad()
 const at=spot(-30,-20)
 m.call(me,'go',at);run(2)
 const mine=snapshot(m.state,mates[0].id,{},-1)
 assert.deepEqual(mine.call,['You',4,m.state.t-2,Math.round(at.x*100),Math.round(at.z*100)])
 assert.equal('call' in snapshot(m.state,rivals[0].id,{},-1),false)
 const seen=blankState();restore(seen,structuredClone(mine),mates[0].id)
 assert.equal(seen.calls[me.team].kind,'go')
 // A command may carry the key; in a room it can only take a marker back.
 assert.equal(valid({n:1,a:0,b:0,y:0,f:0,k:[callKey('go')]}),true)
})
