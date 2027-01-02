import test from 'node:test'
import assert from 'node:assert/strict'
import {districtGame,terrain} from '../server/district-game.js'
import {districts,known} from '../server/district-host.js'
import {hub} from '../server/hub.js'
import {simulation} from '../src/physics.js'
import {walk,glide,residency} from '../src/drill.js'
import {fleet,crewed} from '../src/fleet.js'
import {kinds} from '../src/motor.js'
import {loadout} from '../src/loadout.js'
import {link,load} from '../src/link.js'
import {valid} from '../src/orders.js'
import {unpack,pace} from '../src/lift.js'
const district={known,count:a=>a>=100?40:20,start:districtGame}
const flat=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
// A browser without drawing: the same prediction and correction as actions.js.
function browser(area,id,first){
 const {level:base}=terrain(area),level={...base,...(base.guard?{limit:base.guard()}:{}),doors:base.doors.map(d=>({...d,open:false,...(d.lift?{lift:{...d.lift,at:0}}:{})}))}
 const net=link(id,JSON.parse(JSON.stringify(first))),sim=simulation(level.solids,level.bounds,level)
 const parked=net.state.vehicles.map((v,i)=>crewed(v.kind||kinds[i%kinds.length],v.x,v.y,v.z,v.yaw,v.body))
 const cars=fleet(level,sim,()=>{},{shared:parked,me:id}),combat={state:loadout(),mark(){this.marks=(this.marks||0)+1}}
 const fight={falling:net.falling,flags:{chute:false}},stream=residency(level,sim),notes=[]
 let snaps=0
 const teleport=sim.teleport
 sim.teleport(net.start);stream(net.start)
 return {net,sim,cars,combat,fight,notes,level,errors:[],
   tick(c={},keys=[],fire=null){
     const before=sim.position()
     net.reconcile({sim,cars,combat,fight,notify:t=>notes.push(t)})
     const after=sim.position();this.errors.push(Math.hypot(after.x-before.x,after.y-before.y,after.z-before.z))
     for(const [i,v] of parked.entries())if(v!==cars.current)Object.assign(v,net.state.vehicles[i])
       // As theatre.js: the room owns every tank, the driver's included.
       else if(net.state.vehicles[i].fuel!==undefined)v.fuel=net.state.vehicles[i].fuel
     for(const [i,v] of net.state.doors.entries())if(net.doorsSettled())unpack(level.doors[i],v,net.state.t)
     cars.refresh();sim.doors()
     if(combat.state.eliminated)return
     for(const k of keys){
       // The Use key is only sent when a door or lift answered it here.
       if(k==='door'){if(sim.interact())net.act(k);continue}
       net.act(k)
       if(k==='ride'){
         // As actions.js: out of a helicopter in the air the rider falls.
         if(!cars.current)cars.enter()
         else if(cars.exit(true)==='jump'){fight.falling=true;fight.flags.chute=false;fight.flags.wait=0}
       }
       else if(k==='seat')cars.change()
       else if(k==='crouch')sim.prone()?sim.stance(1):sim.crouch(!sim.crouched(),true)
       else if(k==='prone')sim.lie(!sim.prone())
       else if(k==='vault')sim.vault(c.yaw||0)
       else combat.state.action(k)
     }
     // `brake` is Space or the Brake button. In a seat, `run` carries a helicopter's Down.
     const m={a:0,b:0,run:false,jump:false,yaw:0,brake:false,...c}
     if(fight.falling)fight.falling=!glide(sim,level.site.ground,level.half-4,level.inside,m,fight.flags)
     else if(cars.current)cars.tick(-m.b,m.a,m.brake,combat.state,m.run)
     else walk(sim,m)
     stream(sim.position());combat.state.tick()
     if(fire&&combat.state.fire())net.fire(fire)
     const p=sim.position(),v=cars.current
     net.record(m,!!fire,m.brake,{x:p.x,y:p.y,z:p.z,lift:sim.aboard(),falling:fight.falling,duck:sim.crouched(),prone:sim.prone(),ride:v?[parked.indexOf(v),cars.mine]:null,car:v&&{x:v.x,y:v.y,z:v.z,yaw:v.yaw,speed:v.speed},load:load(combat.state)})
   },close(){sim.dispose()}}
}
// Runs both sides with a fixed delay in each direction, in 50 ms steps.
function wire(game,id,client,delay=2,loss=()=>false){
 const up=[],down=[]
 let t=0
 return (script)=>{
   t++
   for(let i=0;i<3;i++)script(client,t*3+i)
   if(!loss())up.push([t+delay,JSON.stringify(client.net.outgoing())])
   while(up[0]?.[0]<=t)game.receive(id,JSON.parse(up.shift()[1]))
   game.step()
   if(!loss())down.push([t+delay,JSON.stringify(game.report(id,client.net.state.lootVersion))])
   while(down[0]?.[0]<=t)client.net.receive(JSON.parse(down.shift()[1]))
 }
}
test('prediction matches the server through the drop, walking, jumping and firing at 200 ms',()=>{
 const game=districtGame({ids:['P1'],teams:[0],size:1,area:9,seed:4}),c=browser(9,'P1',game.report('P1')),step=wire(game,'P1',c)
 let landed=0
 for(let i=0;i<1100;i++)step((b,n)=>{
   if(!b.fight.falling)landed||=n
   if(b.fight.falling)return b.tick({b:-1,yaw:.7})
   const k=n-landed
   b.tick({a:k%400<200?1:-.4,b:-1,run:k%300<150,yaw:k/200,jump:k%90===0},k===120||k===200?['crouch']:[],k%50<8?{x:Math.sin(k),y:0,z:Math.cos(k)}:null)
 })
 assert.ok(landed>0,'landed')
 const at=game.report('P1').me
 const jumps=c.errors.filter(e=>e>.05).length
 assert.ok(jumps<=3,'visible corrections '+jumps)
 assert.ok(c.combat.state.mag<24||c.combat.state.reload||at.hp<=0)
 c.close();game.close()
})
test('letting go of the canopy and opening a new one is played by the room exactly as the browser predicts it',()=>{
 const game=districtGame({ids:['P1'],teams:[0],size:1,area:9,seed:4}),c=browser(9,'P1',game.report('P1')),step=wire(game,'P1',c)
 // Jump opens at tick 40, lets go at 100, opens again at 160 and lets go at
 // 220; low down the canopy then opens by itself.
 const presses=[40,100,160,220],mine=[],rooms=[]
 let n=0,landed=0,worst=0
 for(let i=0;i<700&&!landed;i++){
   step(b=>{
     if(!b.fight.falling){landed||=n;return b.tick()}
     n++
     b.tick({b:-1,yaw:.4,jump:presses.includes(n)})
     if(mine.at(-1)!==b.fight.flags.chute)mine.push(b.fight.flags.chute)
   })
   const me=game.report('P1').me
   if(me.falling&&rooms.at(-1)!==me.chute)rooms.push(me.chute)
   // Never far from where the room has the person, at 200 ms each way.
   if(i>8&&me.falling){const p=c.sim.position();worst=Math.max(worst,Math.hypot(p.x-me.at[0],p.z-me.at[2]))}
 }
 assert.ok(landed>240,'landed after the last press: '+landed)
 assert.deepEqual(mine,[false,true,false,true,false,true],'open, let go, open, let go, opened low down')
 assert.deepEqual(rooms,mine,'the room saw the same canopy at every turn')
 for(let i=0;i<20;i++)step(b=>b.tick())
 const at=game.report('P1').me,p=c.sim.position()
 assert.ok(!at.falling&&at.chute&&c.fight.flags.chute,'both have the person down under the last canopy')
 assert.ok(Math.hypot(p.x-at.at[0],p.y-at.at[1],p.z-at.at[2])<.05,'in the same place')
 assert.ok(worst<4,'and the glide agreed all the way down: '+worst)
 const jumps=c.errors.filter(e=>e>.05).length
 assert.ok(jumps<=2,'visible corrections '+jumps)
 c.close();game.close()
})
test('packet loss and a long stall recover to the server position',()=>{
 let n=0,down=false
 const game=districtGame({ids:['P1'],teams:[0],size:1,area:4,seed:9}),c=browser(4,'P1',game.report('P1'))
 const step=wire(game,'P1',c,1,()=>down||++n%7===0)
 const go=(b,k)=>b.tick({b:-1,yaw:k/400})
 for(let i=0;i<500;i++)step(go)
 down=true;for(let i=0;i<60;i++)step(go);down=false
 for(let i=0;i<80;i++)step(b=>b.tick())
 const p=c.sim.position(),[x,y,z]=game.report('P1').me.at
 assert.ok(Math.hypot(p.x-x,p.y-y,p.z-z)<.05,JSON.stringify([p,x,y,z]))
 c.close();game.close()
})
test('vehicle reconnect restores speed and steering even when the pose already agrees',()=>{
 const game=districtGame({ids:['P1'],teams:[0],size:1,area:9,seed:21})
 const c=browser(9,'P1',game.report('P1')),step=wire(game,'P1',c,1)
 try{
   for(let i=0;i<450&&c.fight.falling;i++)step(b=>b.tick())
   const v=game.state.vehicles[0]
   game.people.get('P1').sim.teleport({x:v.x+Math.cos(v.yaw)*1.9,y:v.y+.95,z:v.z-Math.sin(v.yaw)*1.9})
   for(let i=0;i<8;i++)step(b=>b.tick())
   const enter=b=>b.tick({},['ride'])
   enter(c)
   for(let i=0;i<10;i++)step(b=>b.tick())
   assert.deepEqual(game.report('P1').me.ride,[0,0])
   const local=c.cars.current
   assert.ok(local)
   // A final local prediction changed dynamics while the authority stayed
   // parked at the same pose. Matching coordinates cannot confirm speed.
   Object.assign(local,{x:v.x,y:v.y,z:v.z,yaw:v.yaw,speed:6,steer:.35,hp:75})
   c.net.connection(true)
   assert.deepEqual(c.net.outgoing().commands,[])
   const authoritative=game.report('P1')
   c.net.receive(authoritative)
   c.net.connection(false)
   c.net.reconcile({sim:c.sim,cars:c.cars,combat:c.combat,fight:c.fight,notify:()=>{}})
   assert.equal(c.cars.mine,0)
   assert.deepEqual([local.speed,local.steer],authoritative.me.car.slice(4))
   assert.equal(local.hp,authoritative.vehicles[0][5])
 }finally{c.close();game.close()}
})
test('a client cannot exceed walking speed, forge positions or send malformed commands',()=>{
 const game=districtGame({ids:['P1'],teams:[0],size:1,area:9,seed:4})
 let n=0
 const send=count=>game.receive('P1',{commands:Array.from({length:count},()=>({n:++n,a:0,b:-1,y:0,f:1,x:500,hp:999})),view:1e9})
 while(game.report('P1').me.falling){send(3);game.step()}
 const a=game.report('P1').me.at
 for(let i=0;i<100;i++){send(60);game.step()}
 const b=game.report('P1').me.at
 assert.ok(Math.hypot(a[0]-b[0],a[2]-b[2])<8*(5+1)+1)
 const good={n:1,a:0,b:0,y:0,f:0}
 assert.ok(valid(good))
 for(const bad of [{a:2},{b:NaN},{y:Infinity},{f:99},{n:-1},{k:['win']},{k:Array(9).fill('reload')},{d:[5,5,5]},{d:[1,0]}])assert.ok(!valid({...good,...bad}),JSON.stringify(bad))
 for(const bad of [null,{},{commands:'x'},{commands:Array(200).fill(good)},{commands:[null]}])assert.throws(()=>game.receive('P1',bad))
 game.close()
})
test('server owns loot, vehicles and hits between two people',()=>{
 const game=districtGame({ids:['P1','P2'],teams:[0,1],size:1,area:9,seed:21,count:2})
 const c=browser(9,'P1',game.report('P1')),step=wire(game,'P1',c,1),two=game.state.players[1]
 const idle=b=>b.tick()
 for(let i=0;i<450&&(c.fight.falling||two.air);i++)step(idle)
 for(let i=0;i<10;i++)step(idle)
 assert.ok(!c.fight.falling&&!two.air)
 const move=game.people.get('P1').sim.teleport,put=p=>{game.people.get('P1').sim.teleport(p);for(let i=0;i<8;i++)step(idle)}
 // Loot
 const box=game.state.loot.find(l=>!l.node&&l.stock.ammo),y=box.y+.95
 put({x:box.x+1,y,z:box.z})
 const ammo=c.combat.state.bag.ammo
 step(b=>b.tick({},b.sent?[]:(b.sent=true,['take'])));for(let i=0;i<8;i++)step(idle)
 assert.ok(c.combat.state.bag.ammo>ammo);assert.equal(c.combat.state.bag.ammo,game.report('P1').me.bag.ammo)
 // Vehicle
 const v=game.state.vehicles[0]
 put({x:v.x+Math.cos(v.yaw)*1.9,y:v.y+.95,z:v.z-Math.sin(v.yaw)*1.9})
 let first=true;step(b=>{b.tick({},first?['ride']:[]);first=false});for(let i=0;i<8;i++)step(idle)
 assert.equal(v.crew[0],'P1');assert.equal(c.cars.mine,0)
 const from={x:v.x,z:v.z}
 for(let i=0;i<30;i++)step(b=>b.tick({b:-1}))
 assert.ok(flat(from,v)>3,'the vehicle moved on the server')
 for(let i=0;i<100;i++)step(idle)
 assert.ok(flat(c.cars.current,v)<.5)
 first=true;step(b=>{b.tick({},first?['ride']:[]);first=false});for(let i=0;i<8;i++)step(idle)
 assert.equal(v.crew[0],null)
 // Hits come from the server's own ray and positions.
 const p=game.people.get('P1').sim.position(),grid=terrain(9).grid
 let spot
 for(let a=0;a<64&&!spot;a++){
   const q={x:p.x+Math.sin(a/10)*6,z:p.z+Math.cos(a/10)*6}
   if(grid.walkable(q.x,q.z)&&grid.direct(p,q)&&Math.abs(grid.ground(q.x,q.z)-p.y+.885)<.4)spot=q
 }
 game.people.get('P2').sim.teleport({x:spot.x,y:grid.ground(spot.x,spot.z)+.95,z:spot.z})
 for(let i=0;i<8;i++)step(idle)
 const o=c.sim.position(),target={x:two.x-o.x,y:two.y+1.15-(o.y+.52),z:two.z-o.z},n=Math.hypot(target.x,target.y,target.z)
 const d={x:target.x/n,y:target.y/n,z:target.z/n}
 for(let i=0;i<40&&two.hp;i++)step(b=>b.tick({},[],d))
 assert.equal(two.hp,0);assert.ok(c.combat.marks>=2)
 assert.equal(game.state.winner,0);assert.equal(game.report('P1').place,1);assert.equal(game.report('P2').place,2)
 c.close();game.close()
})
test('snapshots hide distant rivals and never expose rival health',()=>{
 const game=districtGame({ids:['P1','P2'],teams:[0,0],size:2,area:0,seed:3})
 for(let i=0;i<200;i++)game.step()
 const s=game.report('P1'),me=game.state.players[0]
 for(const [i,row] of s.players.entries()){
   const p=game.state.players[i]
   if(p.team===me.team){assert.equal(row[9],p.hp);continue}
   if(row[2]>=0)assert.equal(row[9],0)
   if(flat(p,me)>240&&p.hp)assert.equal(row.length,4)
 }
 assert.equal(game.report('P1',s.lootVersion).loot,undefined)
 assert.ok(s.loot.every(l=>l.length===4))
 assert.ok(JSON.stringify(game.report('P1',s.lootVersion)).length<4500)
 game.close()
})
test('hub runs district rooms: validation, squads, rematch, leaving and expiry',()=>{
 const h=hub(null,district),people=Array.from({length:6},()=>h.request({op:'hello'}))
 const act=(i,op,data={})=>h.request({key:people[i].key,op,...data}),cfg={mode:'District',size:2,cap:16,area:10,skill:1}
 for(const bad of [{area:99},{area:-1},{area:undefined},{area:1.5},{size:5},{cap:50},{skill:9}])assert.throws(()=>act(0,'create',{...cfg,...bad}))
 assert.throws(()=>hub().request({key:'x',op:'create',...cfg}))
 const {code,area}=act(0,'create',cfg);assert.equal(area,10)
 act(1,'join',{code});act(2,'join',{code})
 const {round,duty}=act(0,'start')
 assert.equal(duty.players.length,20);assert.equal(duty.players[0][1],duty.players[1][1]);assert.notEqual(duty.players[0][1],duty.players[2][1])
 const r=act(0,'poll',{round,duty:{commands:[{n:1,a:0,b:0,y:0,f:0}],loot:duty.lootVersion}})
 assert.equal(r.game,undefined);assert.equal(r.duty.loot,undefined)
 h.advance();assert.equal(act(0,'poll').duty.me.ack,1)
 assert.throws(()=>act(0,'poll',{round,duty:{commands:[{n:2,a:9}]}}))
 // Commands for another round are ignored.
 act(1,'poll',{round:'old',duty:{commands:[{n:50,a:0,b:0,y:0,f:0}]}});h.advance()
 assert.equal(act(1,'poll').duty.me.ack,0)
 act(1,'leave')
 const room=h.rooms.get(code)
 assert.ok(room.game.state.players[1].bot)
 for(let i=0;i<8000&&room.game.state.winner===null;i++){h.advance();if(i%20===0){act(0,'poll');act(2,'poll')}}
 assert.notEqual(room.game.state.winner,null)
 const again=act(0,'start');assert.equal(again.duty.t,0);assert.notEqual(again.round,round)
 act(0,'leave');act(2,'leave');assert.equal(h.rooms.size,0)
})
// Tripoli's match area now holds its citadel, which moves where this walker comes
// down: seed 3 runs clear there with the citadel and without it, as seed 8 still does without.
for(const area of [102,208,212])test('prediction matches on connected terrain '+area,()=>{
 const game=districtGame({ids:['P1'],teams:[0],size:1,area,seed:area===208?3:8,count:40}),c=browser(area,'P1',game.report('P1')),step=wire(game,'P1',c)
 let landed=0
 for(let i=0;i<900;i++)step((b,n)=>{
   if(b.fight.falling)return b.tick({b:-1,yaw:.7})
   landed||=n;b.tick({b:-1,run:true,yaw:(n-landed)/300,jump:n%120===0})
 })
 assert.ok(landed>0);assert.ok(c.errors.filter(e=>e>.05).length<=3,c.errors.filter(e=>e>.05).length)
 assert.equal(game.state.players.length,40);assert.equal(game.state.vehicles.filter(v=>!v.fly&&v.kind!=='Quad').length,24)
 c.close();game.close()
})
test('both sides agree at the edge of the map',()=>{
 const game=districtGame({ids:['P1'],teams:[0],size:1,area:108,seed:3,count:40}),c=browser(108,'P1',game.report('P1')),step=wire(game,'P1',c),{level,grid}=terrain(108)
 for(let i=0;i<700&&c.fight.falling;i++)step(b=>b.tick())
 // An open cell just east of the western map edge, which here follows the coast.
 const k=grid.open.filter(k=>{const p=grid.center(k);return level.inside(p.x,p.z)&&!level.inside(p.x-30,p.z)&&grid.direct(p,{x:p.x-4,z:p.z})})
 assert.ok(k.length);const p=grid.center(k[k.length>>1])
 game.people.get('P1').sim.teleport({x:p.x,y:grid.ground(p.x,p.z)+1,z:p.z})
 for(let i=0;i<12;i++)step(b=>b.tick())
 c.errors.length=0
 for(let i=0;i<260;i++)step(b=>b.tick({a:-1,b:.3,run:true}))
 // The coast now lets people wade knee deep over a gentle beach, and no further.
 const q=c.sim.position();assert.ok(level.ashore(q.x,q.z)&&level.sea(q.x,q.z)<=.6)
 const [x,,z]=game.report('P1').me.at;assert.ok(level.ashore(x,z)&&level.sea(x,z)<=.6)
 assert.ok(Math.hypot(q.x-x,q.z-z)<.05)
 assert.ok(c.errors.filter(e=>e>.05).length<=3,c.errors.filter(e=>e>.05).length)
 c.close();game.close()
})
test('both sides agree on a boat trip from the beach, out to sea and back to the shallows',()=>{
 const game=districtGame({ids:['P1'],teams:[0],size:1,area:101,seed:12,count:40}),c=browser(101,'P1',game.report('P1')),step=wire(game,'P1',c),{level,grid}=terrain(101)
 try{
   for(let i=0;i<700&&c.fight.falling;i++)step(b=>b.tick())
   const index=game.state.vehicles.findIndex(v=>v.float),v=game.state.vehicles[index],boat=c.cars.cars[index]
   assert.ok(index>=24);assert.equal(boat.kind,'Boat');assert.equal(v.crew.length,4)
   // Walk from the nearest open ground down the beach to the berth.
   const land=grid.center(grid.closest(v.x,v.z)),person=game.people.get('P1')
   person.sim.teleport({x:land.x,y:grid.ground(land.x,land.z)+1,z:land.z})
   for(let i=0;i<12;i++)step(b=>b.tick())
   c.errors.length=0
   const toward=(b,at)=>{const p=b.sim.position();return Math.atan2(p.x-at.x,p.z-at.z)}
   for(let i=0;i<200&&!c.cars.nearby();i++)step(b=>b.tick({b:-1,yaw:toward(b,boat)}))
   assert.equal(c.cars.nearby(),boat)
   c.tick({},['ride']);for(let i=0;i<10;i++)step(b=>b.tick())
   assert.deepEqual(game.report('P1').me.ride,[index,0]);assert.equal(c.cars.current,boat)
   // Out to sea, a wide turn, then home until the hull touches the beach.
   let far=0,still=0
   const sail=(b,a,throttle=1)=>{b.tick({a,b:-throttle});far=Math.max(far,flat(boat,land))
     assert.ok(!level.inside(boat.x,boat.z)&&level.sea(boat.x,boat.z)>=.3)}
   for(let i=0;i<70;i++)step(b=>sail(b,0))
   for(let i=0;i<110;i++)step(b=>sail(b,1,.5))
   for(let i=0;i<500&&still<8;i++)step(b=>{
     const want=Math.atan2(boat.x-land.x,boat.z-land.z),turn=Math.atan2(Math.sin(want-boat.yaw),Math.cos(want-boat.yaw))
     sail(b,Math.max(-1,Math.min(1,-turn*2)));still=boat.speed?0:still+1
   })
   assert.ok(far>60,'sailed '+far);assert.ok(still>=8,'reached the beach');assert.equal(boat.hp,100)
   for(let i=0;i<10;i++)step(b=>b.tick())
   assert.ok(flat(boat,v)<.05&&Math.abs(boat.yaw-v.yaw)<.01,'hulls agree')
   c.tick({},['ride']);for(let i=0;i<12;i++)step(b=>b.tick())
   const at=game.report('P1').me,p=c.sim.position()
   assert.equal(at.ride,null);assert.equal(c.cars.current,null)
   assert.ok(Math.hypot(p.x-at.at[0],p.y-at.at[1],p.z-at.at[2])<.05)
   assert.ok(level.ashore(p.x,p.z)&&level.sea(p.x,p.z)<=.6)
   const corrections=c.errors.filter(e=>e>.05).length
   console.log({far,corrections,landed:[p.x,p.z],depth:level.sea(p.x,p.z)})
   assert.ok(corrections<=3,corrections)
 }finally{c.close();game.close()}
})
test('both sides agree on a helicopter flight, its landing, and a jump from it under the canopy',()=>{
 const game=districtGame({ids:['P1'],teams:[0],size:1,area:9,seed:4}),c=browser(9,'P1',game.report('P1')),step=wire(game,'P1',c),{grid}=terrain(9)
 try{
   for(let i=0;i<700&&c.fight.falling;i++)step(b=>b.tick())
   const index=game.state.vehicles.findIndex(v=>v.fly),v=game.state.vehicles[index],heli=c.cars.cars[index],person=game.people.get('P1')
   // It follows the six road vehicles; the quad bikes added since come after it.
   assert.equal(index,6);assert.equal(heli.kind,'Helicopter');assert.equal(v.crew.length,4)
   const pad={...v.spawn},side={x:pad.x+2.6*Math.cos(pad.yaw),z:pad.z-2.6*Math.sin(pad.yaw)}
   person.sim.teleport({...side,y:grid.ground(side.x,side.z)+1})
   for(let i=0;i<12;i++)step(b=>b.tick())
   c.errors.length=0
   const board=()=>{
     assert.equal(c.cars.nearby(),heli)
     c.tick({},['ride']);for(let i=0;i<10;i++)step(b=>b.tick())
     assert.deepEqual(game.report('P1').me.ride,[index,0]);assert.equal(c.cars.current,heli)
   }
   const agree=()=>{
     for(let i=0;i<10;i++)step(b=>b.tick())
     assert.ok(Math.hypot(heli.x-v.x,heli.y-v.y,heli.z-v.z)<.05&&Math.abs(heli.yaw-v.yaw)<.01,'machines agree')
   }
   board()
   // Up, round to face the middle of the map, away in a climbing right turn,
   // back level to the left, and to a hover.
   let high=0,far=0
   const flown=(b,input)=>{b.tick(input);high=Math.max(high,c.cars.height(heli));far=Math.max(far,flat(heli,pad))}
   const toward=to=>{const want=Math.atan2(heli.x-to.x,heli.z-to.z),turn=Math.atan2(Math.sin(want-heli.yaw),Math.cos(want-heli.yaw));return Math.max(-1,Math.min(1,-turn*2))}
   for(let i=0;i<90;i++)step(b=>flown(b,{brake:true,a:i>20?toward({x:0,z:0}):0}))
   for(let i=0;i<60;i++)step(b=>flown(b,{brake:true,b:-1,a:.3}))
   for(let i=0;i<50;i++)step(b=>flown(b,{b:-1,a:-.4}))
   for(let i=0;i<140&&heli.speed;i++)step(b=>flown(b,{}))
   agree()
   assert.ok(high>30&&far>120&&heli.speed===0&&heli.hp===100&&v.hp===100,JSON.stringify({high,far,hp:heli.hp,pad,at:[heli.x,heli.y,heli.z]}))
   // Home: turn for the stand, fly there and come down beside it.
   const beside={x:pad.x+9*Math.cos(pad.yaw),z:pad.z-9*Math.sin(pad.yaw)}
   for(let i=0;i<600&&flat(heli,beside)>1.5;i++)step(b=>{
     const d=flat(heli,beside)
     flown(b,{a:toward(beside),b:heli.speed<Math.min(28,d*.4)?-1:heli.speed>d*.6?1:0})
   })
   for(let i=0;i<140&&heli.speed;i++)step(b=>flown(b,{}))
   let down=0
   for(;down<600&&(heli.aloft||v.aloft);down++)step(b=>flown(b,{run:true}))
   agree()
   assert.ok(!heli.aloft&&!v.aloft&&c.cars.height(heli)===0&&grid.walkable(heli.x,heli.z)&&heli.hp===100,'landed on open ground '+JSON.stringify({down,aloft:[heli.aloft,v.aloft],height:c.cars.height(heli),walk:grid.walkable(heli.x,heli.z),hp:heli.hp,at:[heli.x,heli.y,heli.z],pad}))
   c.tick({},['ride']);for(let i=0;i<12;i++)step(b=>b.tick())
   let at=game.report('P1').me,p=c.sim.position()
   assert.equal(at.ride,null);assert.equal(c.cars.current,null);assert.deepEqual(v.crew,[null,null,null,null])
   assert.ok(Math.hypot(p.x-at.at[0],p.y-at.at[1],p.z-at.at[2])<.05&&flat(p,heli)<4)
   const flight=c.errors.filter(e=>e>.05).length
   // Aboard again, up and forward, then out at height: both sides fall and open the canopy.
   board()
   const ground=heli.y
   for(let i=0;i<120;i++)step(b=>flown(b,{brake:true,b:i>60?-1:0}))
   const height=heli.y-ground
   assert.ok(height>30&&c.cars.height(heli)>3&&heli.speed>15,JSON.stringify({height,over:c.cars.height(heli),speed:heli.speed}))
   c.tick({},['ride'])
   assert.ok(c.fight.falling&&!c.cars.current)
   let drop=0
   for(;drop<400&&c.fight.falling;drop++)step(b=>b.tick({b:-1,yaw:heli.yaw}))
   for(let i=0;i<12;i++)step(b=>b.tick())
   at=game.report('P1').me;p=c.sim.position()
   assert.ok(!at.falling&&at.ride===null&&c.fight.flags.chute&&c.sim.grounded())
   assert.ok(Math.hypot(p.x-at.at[0],p.y-at.at[1],p.z-at.at[2])<.05)
   // The room brings the empty machine down, and the browser follows it there.
   let sinking=0
   for(;sinking<400&&v.aloft;sinking++)step(b=>b.tick())
   for(let i=0;i<10;i++)step(b=>b.tick())
   assert.ok(!v.aloft&&v.hp===100&&v.y<pad.y+height+10&&Math.hypot(heli.x-v.x,heli.y-v.y,heli.z-v.z)<.02)
   const corrections=c.errors.filter(e=>e>.05).length
   console.log({high,far,down,flight,height,drop,sinking,corrections,landed:[heli.x,heli.z]})
   assert.ok(corrections<=3,corrections)
 }finally{c.close();game.close()}
})
test('the room brings down the helicopter of a pilot who falls silent, and the browser catches up',()=>{
 const game=districtGame({ids:['P1'],teams:[0],size:1,area:9,seed:4}),c=browser(9,'P1',game.report('P1')),step=wire(game,'P1',c),{grid}=terrain(9)
 try{
   // Nobody shoots at the hovering pilot: this is about the machine alone.
   for(const p of game.state.players)if(p.bot)Object.assign(p,{next:1e9,wait:1e9})
   for(let i=0;i<700&&c.fight.falling;i++)step(b=>b.tick())
   const index=game.state.vehicles.findIndex(v=>v.fly),v=game.state.vehicles[index],heli=c.cars.cars[index],person=game.people.get('P1')
   const pad={...v.spawn},side={x:pad.x+2.6*Math.cos(pad.yaw),z:pad.z-2.6*Math.sin(pad.yaw)}
   person.sim.teleport({...side,y:grid.ground(side.x,side.z)+1})
   for(let i=0;i<12;i++)step(b=>b.tick())
   c.tick({},['ride']);for(let i=0;i<10;i++)step(b=>b.tick())
   for(let i=0;i<100;i++)step(b=>b.tick({brake:true}))
   for(let i=0;i<24;i++)step(b=>b.tick())
   const high=v.y-pad.y
   assert.ok(high>25&&v.aloft&&v.lift===0&&v.crew[0]==='P1',JSON.stringify({high,aloft:v.aloft,lift:v.lift,crew:v.crew,ride:game.report('P1').me.ride,near:c.cars.nearby()===heli,cur:!!c.cars.current}))
   // Nothing arrives for a second: the room holds the hover it was last told.
   for(let i=0;i<20;i++)game.step()
   assert.ok(Math.abs(v.y-pad.y-high)<.01)
   // After that the room holds Down for them: pilot aboard, set down unharmed.
   let fastest=0,ticks=0
   for(;ticks<600&&v.aloft;ticks++){const y=v.y;game.step();fastest=Math.max(fastest,(y-v.y)*20)}
   assert.ok(!v.aloft&&v.y===pad.y&&v.hp===100&&v.crew[0]==='P1'&&Math.abs(fastest-6)<.01,JSON.stringify({ticks,fastest,y:v.y-pad.y}))
   assert.ok(ticks>high/6*20&&ticks<high/6*20+60)
   assert.deepEqual(game.report('P1').me.ride,[index,0]);assert.equal(game.report('P1').me.hp,100)
   // The browser comes back, is put where the room has it, and can fly on.
   for(let i=0;i<20;i++)step(b=>b.tick())
   assert.ok(c.cars.current===heli&&Math.hypot(heli.x-v.x,heli.y-v.y,heli.z-v.z)<.05)
   c.errors.length=0
   for(let i=0;i<60;i++)step(b=>b.tick({brake:true}))
   for(let i=0;i<24;i++)step(b=>b.tick())
   assert.ok(v.y-pad.y>15&&Math.hypot(heli.x-v.x,heli.y-v.y,heli.z-v.z)<.05&&c.errors.filter(e=>e>.05).length<=1,JSON.stringify({rose:v.y-pad.y,apart:Math.hypot(heli.x-v.x,heli.y-v.y,heli.z-v.z),errors:c.errors.filter(e=>e>.05)}))
   console.log({high,ticks,fastest})
 }finally{c.close();game.close()}
})
test('both sides agree on a drive that runs the tank dry and on filling it at a petrol station',()=>{
 const game=districtGame({ids:['P1'],teams:[0],size:1,area:9,seed:21}),c=browser(9,'P1',game.report('P1')),step=wire(game,'P1',c,1),{grid}=terrain(9)
 try{
   for(let i=0;i<450&&c.fight.falling;i++)step(b=>b.tick())
   const v=game.state.vehicles[0],car=c.cars.cars[0],person=game.people.get('P1'),{pumps}=game.state
   // The browser knows every tank and every station from the room's reports.
   assert.deepEqual(c.cars.cars.map(w=>w.fuel),game.state.vehicles.map(w=>w.fuel))
   assert.ok(v.fuel>=35&&pumps.length===3);assert.deepEqual(c.net.state.pumps.map(p=>Math.round(p.x)),pumps.map(p=>Math.round(p.x)))
   person.sim.teleport({x:v.x+Math.cos(v.yaw)*1.9,y:v.y+.95,z:v.z-Math.sin(v.yaw)*1.9})
   for(let i=0;i<8;i++)step(b=>b.tick())
   c.tick({},['ride']);for(let i=0;i<10;i++)step(b=>b.tick())
   assert.deepEqual(game.report('P1').me.ride,[0,0]);assert.equal(c.cars.current,car)
   // A few drops are left: away at full throttle until the engine cuts out.
   v.fuel=.9
   for(let i=0;i<3;i++)step(b=>b.tick())
   assert.equal(car.fuel,1)
   c.errors.length=0
   const from={x:v.x,z:v.z}
   let fastest=0,ticks=0
   for(;ticks<400&&(v.fuel>0||v.speed||car.speed);ticks++)step(b=>{b.tick({b:-1});fastest=Math.max(fastest,car.speed)})
   for(let i=0;i<10;i++)step(b=>b.tick({b:-1}))
   assert.ok(ticks<400&&fastest>5&&flat(from,v)>8,JSON.stringify({ticks,fastest,gone:flat(from,v)}))
   assert.deepEqual([v.fuel,v.speed,car.fuel,car.speed],[0,0,0,0])
   assert.ok(flat(car,v)<.05&&Math.abs(car.yaw-v.yaw)<.01,'both stopped in the same place')
   // Neither side moves it again, forwards or back.
   const dry={x:v.x,z:v.z}
   for(let i=0;i<40;i++)step(b=>b.tick({b:i<20?-1:1}))
   assert.ok(flat(dry,v)===0&&flat(dry,car)<.05)
   const run=c.errors.filter(e=>e>.05).length
   // Standing at a station, both tanks fill together.
   const pump=pumps.find(p=>grid.walkable(p.x,p.z))
   Object.assign(v,{x:pump.x,y:pump.y,z:pump.z})
   for(let i=0;i<20;i++)step(b=>b.tick())
   assert.ok(flat(car,v)<.05)
   let filled=0
   for(;filled<400&&v.fuel<100;filled++)step(b=>{b.tick();assert.ok(car.fuel<=Math.ceil(v.fuel)&&car.fuel>=Math.ceil(v.fuel)-3)})
   for(let i=0;i<4;i++)step(b=>b.tick())
   assert.ok(filled>100&&filled<160,'filled in '+filled+' ticks');assert.deepEqual([v.fuel,car.fuel],[100,100])
   // And it drives again.
   for(let i=0;i<50&&flat(pump,v)<12;i++)step(b=>b.tick({b:-1}))
   for(let i=0;i<60&&car.speed;i++)step(b=>b.tick({brake:true}))
   for(let i=0;i<10;i++)step(b=>b.tick())
   assert.ok(flat(pump,v)>8&&flat(car,v)<.05&&v.fuel<100&&car.fuel===Math.ceil(v.fuel),JSON.stringify({gone:flat(pump,v),apart:flat(car,v),fuel:[v.fuel,car.fuel]}))
   console.log({ticks,fastest,run,filled,corrections:c.errors.filter(e=>e>.05).length})
   assert.ok(run<=2,run)
 }finally{c.close();game.close()}
})
test('both sides agree on a quad bike ride over open ground, its fuel and its two seats',()=>{
 const game=districtGame({ids:['P1'],teams:[0],size:1,area:9,seed:4}),c=browser(9,'P1',game.report('P1')),step=wire(game,'P1',c),{grid}=terrain(9)
 try{
   for(let i=0;i<700&&c.fight.falling;i++)step(b=>b.tick())
   // The quad bikes follow the road vehicles and the helicopter, and the browser builds them from the row's mark.
   const index=game.state.vehicles.findIndex(v=>v.kind==='Quad'),v=game.state.vehicles[index],quad=c.cars.cars[index],person=game.people.get('P1')
   assert.equal(index,7);assert.equal(game.state.vehicles.length,9)
   assert.deepEqual([quad.kind,quad.seats,quad.w,quad.l,quad.clear,quad.crew.length],['Quad',2,v.w,v.l,.4,2])
   const stand={...v.spawn},side={x:stand.x+1.6*Math.cos(stand.yaw),z:stand.z-1.6*Math.sin(stand.yaw)}
   person.sim.teleport({...side,y:grid.ground(side.x,side.z)+1})
   for(let i=0;i<12;i++)step(b=>b.tick())
   assert.equal(c.cars.nearby(),quad)
   c.tick({},['ride']);for(let i=0;i<10;i++)step(b=>b.tick())
   assert.deepEqual(game.report('P1').me.ride,[index,0]);assert.equal(c.cars.current,quad)
   c.errors.length=0
   // Away over the open ground towards the middle of the map, weaving, then to a stop.
   const fuel=v.fuel
   let far=0,fastest=0,hits=0
   const ride=(b,input)=>{const hp=quad.hp;b.tick(input);far=Math.max(far,flat(quad,stand));fastest=Math.max(fastest,quad.speed);hits+=quad.hp<hp}
   const toward=to=>{const want=Math.atan2(quad.x-to.x,quad.z-to.z),turn=Math.atan2(Math.sin(want-quad.yaw),Math.cos(want-quad.yaw));return Math.max(-1,Math.min(1,-turn*2))}
   const goal=grid.lanes.map(k=>grid.center(k)).find(g=>flat(g,stand)>45&&flat(g,stand)<70&&grid.path(stand,g,true).length),route=grid.path(stand,goal,true)
   for(let i=0;i<300&&route.length;i++)step(b=>{
     while(route.length>1&&flat(quad,route[0])<5)route.shift()
     if(route.length&&flat(quad,route[0])<3)route.shift()
     if(route.length)ride(b,{b:quad.speed<9?-1:0,a:toward(route[0])});else b.tick()
   })
   for(let i=0;i<80&&quad.speed;i++)step(b=>ride(b,{brake:true}))
   for(let i=0;i<10;i++)step(b=>b.tick())
   assert.ok(far>40&&fastest>8&&!route.length&&hits===0,JSON.stringify({far,fastest,hits,at:[quad.x,quad.z]}))
   assert.ok(Math.hypot(quad.x-v.x,quad.y-v.y,quad.z-v.z)<.05&&Math.abs(quad.yaw-v.yaw)<.01&&quad.hp===v.hp,'machines agree')
   assert.ok(v.fuel<fuel&&quad.fuel===Math.ceil(v.fuel))
   // To the pillion and back, then off.
   c.tick({},['seat']);for(let i=0;i<10;i++)step(b=>b.tick())
   assert.deepEqual(game.report('P1').me.ride,[index,1]);assert.deepEqual(v.crew,[null,'P1']);assert.equal(c.cars.mine,1)
   const parked={x:v.x,z:v.z}
   for(let i=0;i<10;i++)step(b=>b.tick({b:-1}))
   assert.ok(flat(parked,v)===0,'nobody drives from the pillion')
   c.tick({},['seat']);for(let i=0;i<10;i++)step(b=>b.tick())
   assert.deepEqual(game.report('P1').me.ride,[index,0])
   c.tick({},['ride']);for(let i=0;i<12;i++)step(b=>b.tick())
   const at=game.report('P1').me,p=c.sim.position()
   assert.equal(at.ride,null);assert.equal(c.cars.current,null);assert.deepEqual(v.crew,[null,null])
   assert.ok(Math.hypot(p.x-at.at[0],p.y-at.at[1],p.z-at.at[2])<.05&&flat(p,quad)<3)
   const corrections=c.errors.filter(e=>e>.05).length
   console.log({far,fastest,hits,corrections,fuel:[fuel,v.fuel],stopped:[quad.x,quad.z]})
   assert.ok(corrections<=3,corrections)
 }finally{c.close();game.close()}
})
test('both sides agree on the body of every car, and on a drive in a van along a road',()=>{
 const game=districtGame({ids:['P1'],teams:[0],size:1,area:9,seed:4}),c=browser(9,'P1',game.report('P1')),step=wire(game,'P1',c),{grid}=terrain(9)
 try{
   for(let i=0;i<700&&c.fight.falling;i++)step(b=>b.tick())
   // The browser builds every vehicle from its row: the same body, box and seats as the room's.
   assert.deepEqual(c.cars.cars.map(v=>[v.kind,v.body,v.w,v.l,v.h,v.seats]),game.state.vehicles.map(v=>[v.kind,v.body,v.w,v.l,v.h,v.seats]))
   const index=game.state.vehicles.findIndex(v=>v.body===3),v=game.state.vehicles[index],van=c.cars.cars[index],person=game.people.get('P1')
   assert.equal(index,4);assert.deepEqual([van.kind,van.body,van.h,van.seats,van.crew.length],['Car',3,1.9,4,4])
   assert.deepEqual([c.cars.cars[0].kind,c.cars.cars[0].body,c.cars.cars[0].h],['Car',2,1.7],'a sport utility stands in the same match')
   const stand={...v.spawn},side={x:stand.x+1.9*Math.cos(stand.yaw),z:stand.z-1.9*Math.sin(stand.yaw)}
   person.sim.teleport({...side,y:grid.ground(side.x,side.z)+1})
   for(let i=0;i<12;i++)step(b=>b.tick())
   assert.equal(c.cars.nearby(),van)
   c.tick({},['ride']);for(let i=0;i<10;i++)step(b=>b.tick())
   assert.deepEqual(game.report('P1').me.ride,[index,0]);assert.equal(c.cars.current,van)
   c.errors.length=0
   let far=0,fastest=0,hits=0
   const ride=(b,input)=>{const hp=van.hp;b.tick(input);far=Math.max(far,flat(van,stand));fastest=Math.max(fastest,van.speed);hits+=van.hp<hp}
   const toward=to=>{const want=Math.atan2(van.x-to.x,van.z-to.z),turn=Math.atan2(Math.sin(want-van.yaw),Math.cos(want-van.yaw));return Math.max(-1,Math.min(1,-turn*2))}
   const goal=grid.lanes.map(k=>grid.center(k)).find(g=>flat(g,stand)>45&&flat(g,stand)<70&&grid.path(stand,g,true).length),route=grid.path(stand,goal,true)
   for(let i=0;i<260&&route.length;i++)step(b=>{
     while(route.length>1&&flat(van,route[0])<6)route.shift()
     if(route.length&&flat(van,route[0])<4)route.shift()
     if(route.length)ride(b,{b:van.speed<8?-1:0,a:toward(route[0])});else b.tick()
   })
   for(let i=0;i<80&&van.speed;i++)step(b=>ride(b,{brake:true}))
   for(let i=0;i<10;i++)step(b=>b.tick())
   assert.ok(far>40&&fastest>7&&!route.length&&hits===0,JSON.stringify({far,fastest,hits,left:route.length,at:[van.x,van.z]}))
   assert.ok(Math.hypot(van.x-v.x,van.y-v.y,van.z-v.z)<.05&&Math.abs(van.yaw-v.yaw)<.01&&van.hp===v.hp,'machines agree')
   // Out through the door, beside the taller body.
   c.tick({},['ride']);for(let i=0;i<12;i++)step(b=>b.tick())
   const at=game.report('P1').me,p=c.sim.position()
   assert.equal(at.ride,null);assert.equal(c.cars.current,null)
   assert.ok(Math.hypot(p.x-at.at[0],p.y-at.at[1],p.z-at.at[2])<.05&&flat(p,van)<3.5)
   const corrections=c.errors.filter(e=>e>.05).length
   console.log({far,fastest,hits,corrections,stopped:[van.x,van.z]})
   assert.ok(corrections<=3,corrections)
 }finally{c.close();game.close()}
})
// Seed 4 since Tyre's match area holds the Al-Bass arch: its plane stands where this flight
// comes down on open ground, with the arch and without it, as seed 6 still does without.
test('both sides agree on a plane: its take-off run, a climbing turn, a landing on open ground, and a jump from it',()=>{
 const game=districtGame({ids:['P1'],teams:[0],size:1,area:101,seed:4,count:40}),c=browser(101,'P1',game.report('P1')),step=wire(game,'P1',c),{grid}=terrain(101)
 try{
   for(let i=0;i<900&&c.fight.falling;i++)step(b=>b.tick())
   // The planes come last, after the quad bikes, and the browser builds them from the row's mark.
   const index=game.state.vehicles.findIndex(v=>v.kind==='Plane'),v=game.state.vehicles[index],plane=c.cars.cars[index],person=game.people.get('P1')
   assert.equal(index,game.state.vehicles.length-2)
   assert.deepEqual([plane.kind,plane.wing,plane.fly,plane.seats,plane.w,plane.l,plane.crew.length],['Plane',true,true,2,v.w,v.l,2])
   const stand={...v.spawn},side={x:stand.x+3.2*Math.cos(stand.yaw),z:stand.z-3.2*Math.sin(stand.yaw)}
   person.sim.teleport({...side,y:grid.ground(side.x,side.z)+1})
   for(let i=0;i<12;i++)step(b=>b.tick())
   c.errors.length=0
   const board=()=>{
     assert.equal(c.cars.nearby(),plane)
     c.tick({},['ride']);for(let i=0;i<10;i++)step(b=>b.tick())
     assert.deepEqual(game.report('P1').me.ride,[index,0]);assert.equal(c.cars.current,plane)
   }
   const agree=()=>{
     for(let i=0;i<10;i++)step(b=>b.tick())
     assert.ok(Math.hypot(plane.x-v.x,plane.y-v.y,plane.z-v.z)<.05&&Math.abs(plane.yaw-v.yaw)<.01&&plane.hp===v.hp,'machines agree')
   }
   board()
   const fuel=v.fuel
   let high=0,far=0,lifted=0,hits=0
   const flown=(b,input)=>{
     const hp=plane.hp;b.tick(input);hits+=plane.hp<hp
     high=Math.max(high,c.cars.height(plane));far=Math.max(far,flat(plane,stand))
     if(!lifted&&plane.aloft)lifted=flat(plane,stand)
   }
   // Throttle forward along the run, Up once it is fast enough, then a climbing turn to the right.
   for(let i=0;i<100;i++)step(b=>flown(b,{b:-1,brake:plane.speed>=21}))
   for(let i=0;i<60;i++)step(b=>flown(b,{b:-1,brake:true,a:.6}))
   for(let i=0;i<40;i++)step(b=>flown(b,{b:-1}))
   // In the air the room is the two delayed ticks behind, and no further apart than that.
   const gap=Math.hypot(plane.x-v.x,plane.y-v.y,plane.z-v.z)
   assert.ok(gap<plane.speed*.3&&Math.abs(plane.yaw-v.yaw)<.05&&Math.abs(plane.speed-v.speed)<1&&!c.errors.some(e=>e>.05),JSON.stringify({gap,speed:plane.speed}))
   assert.ok(lifted>0&&lifted<120&&high>30&&far>200&&plane.aloft&&v.aloft&&hits===0,JSON.stringify({lifted,high,far,hits}))
   // Everything let go but Down: it slows and comes in by itself. Brake on the wheels stops it.
   let down=0
   for(;down<900&&(plane.aloft||v.aloft||plane.speed>0);down++)step(b=>flown(b,{run:true,b:plane.aloft||plane.speed<=0?0:1}))
   for(let i=0;i<40&&plane.speed;i++)step(b=>flown(b,{}))
   agree()
   assert.ok(v.fuel<fuel-1&&plane.fuel===Math.ceil(v.fuel),'the room\'s tank, mirrored')
   assert.ok(!plane.aloft&&!v.aloft&&plane.speed===0&&c.cars.height(plane)===0&&plane.hp===100&&v.hp===100&&hits===0,'landed whole '+JSON.stringify({down,hp:[plane.hp,v.hp],at:[plane.x,plane.y,plane.z]}))
   c.tick({},['ride']);for(let i=0;i<12;i++)step(b=>b.tick())
   let at=game.report('P1').me,p=c.sim.position()
   assert.equal(at.ride,null);assert.equal(c.cars.current,null);assert.deepEqual(v.crew,[null,null])
   assert.ok(Math.hypot(p.x-at.at[0],p.y-at.at[1],p.z-at.at[2])<.05&&flat(p,plane)<5)
   const flight=c.errors.filter(e=>e>.05).length
   // Over to the other plane and up along its own run, then out at height:
   // both sides fall and open the canopy.
   const other=index+1,w=game.state.vehicles[other],second=c.cars.cars[other],next={...w.spawn},beside={x:next.x+3.2*Math.cos(next.yaw),z:next.z-3.2*Math.sin(next.yaw)}
   assert.equal(second.kind,'Plane')
   person.sim.teleport({...beside,y:grid.ground(beside.x,beside.z)+1})
   for(let i=0;i<14;i++)step(b=>b.tick())
   assert.equal(c.cars.nearby(),second)
   c.tick({},['ride']);for(let i=0;i<10;i++)step(b=>b.tick())
   assert.deepEqual(game.report('P1').me.ride,[other,0]);assert.equal(c.cars.current,second)
   for(let i=0;i<260&&c.cars.height(second)<40;i++)step(b=>b.tick({b:-1,brake:second.speed>=21}))
   const height=c.cars.height(second)
   assert.ok(height>=40&&second.speed>30&&second.hp===100,JSON.stringify({height,speed:second.speed,hp:second.hp}))
   c.tick({},['ride'])
   assert.ok(c.fight.falling&&!c.cars.current)
   let drop=0
   for(;drop<500&&c.fight.falling;drop++)step(b=>b.tick({yaw:second.yaw}))
   for(let i=0;i<12;i++)step(b=>b.tick())
   at=game.report('P1').me;p=c.sim.position()
   assert.ok(!at.falling&&at.ride===null&&c.fight.flags.chute&&c.sim.grounded())
   assert.ok(Math.hypot(p.x-at.at[0],p.y-at.at[1],p.z-at.at[2])<.05)
   // The room brings the empty plane down, and the browser follows it there.
   let sinking=0
   for(;sinking<600&&w.aloft;sinking++)step(b=>b.tick())
   for(let i=0;i<10;i++)step(b=>b.tick())
   assert.ok(!w.aloft&&w.speed===0&&w.hp===100&&Math.hypot(second.x-w.x,second.y-w.y,second.z-w.z)<.02)
   const corrections=c.errors.filter(e=>e>.05).length
   console.log({lifted,high,far,down,flight,height,drop,sinking,corrections,landed:[plane.x,plane.z]})
   assert.ok(corrections<=3,corrections)
 }finally{c.close();game.close()}
})
test('both sides agree on a lift ride to the roof, a walk on it and the ride back down',()=>{
 // Two people and no bots, so nobody is shot while standing in the shaft.
 const game=districtGame({ids:['P1','P2'],teams:[0,1],size:1,area:9,seed:4,count:2}),c=browser(9,'P1',game.report('P1')),step=wire(game,'P1',c)
 try{
   for(let i=0;i<700&&c.fight.falling;i++)step(b=>b.tick())
   const person=game.people.get('P1'),other=game.people.get('P2'),mine=c.level.doors[2],theirs=game.state.doors[2]
   assert.ok(mine.lift&&theirs.lift&&mine.lift!==theirs.lift)
   person.sim.teleport({x:11,y:1,z:-3})
   for(let i=0;i<12;i++)step(b=>b.tick())
   c.errors.length=0
   const walk=(x,z,n=120)=>{for(let i=0;i<n;i++)step(b=>{const p=b.sim.position(),d=Math.hypot(x-p.x,z-p.z);b.tick(d>.15?{b:-Math.min(1,d),yaw:Math.atan2(p.x-x,p.z-z)}:{})})}
   const agree=(y,slack=.05)=>{
     const at=game.report('P1').me.at,p=c.sim.position()
     assert.ok(Math.hypot(p.x-at[0],p.y-at[1],p.z-at[2])<slack,JSON.stringify({p,at}))
     assert.ok(Math.abs(p.y-.885-y)<.04,'height '+p.y)
   }
   walk(7.1,-3,40);agree(.05)
   assert.equal(c.sim.aboard(),true);assert.equal(person.sim.aboard(),true)
   // The rider's own presses start the lift in the browser at once and in the room when the orders arrive.
   // Two of them pick the roof, past the apartment stop.
   c.tick({},['door','door']);assert.equal(mine.open,true);assert.equal(theirs.open,false)
   let worst=0,steady=0,last=c.sim.position().y
   for(let i=0;i<70;i++)step(b=>{
     b.tick()
     const y=b.sim.position().y,up=y-last;last=y
     if(mine.lift.at<6.4){assert.ok(Math.abs(up-pace/60)<.004,'smooth in the browser: '+up+' at '+mine.lift.at);steady++}
     worst=Math.max(worst,Math.abs(mine.lift.at-theirs.lift.at))
   })
   assert.ok(steady>140);assert.ok(worst<.7,'the two decks stay within the delay: '+worst)
   assert.equal(mine.lift.at,6.4);assert.equal(theirs.lift.at,6.4);assert.equal(theirs.open,true);agree(6.45)
   assert.equal(game.report('P1').doors[2],1+2*640)
   // Onto the roof through the parapet gap and back to the deck.
   walk(4,-3,40);agree(6.4);walk(4,0,30);agree(6.4);walk(7.1,-3,60);agree(6.45)
   // A second player walks under the deck. The room holds it above their head and the rider's browser follows.
   other.sim.teleport({x:7.1,y:1,z:-3})
   c.tick({},['door']);for(let i=0;i<80;i++)step(b=>b.tick())
   assert.ok(theirs.lift.at-.15>=1.78&&theirs.lift.at<2.1,'held at '+theirs.lift.at)
   assert.ok(Math.abs(mine.lift.at-theirs.lift.at)<.01,'browser deck '+mine.lift.at);agree(.05+theirs.lift.at)
   assert.ok(other.sim.free(other.sim.position()))
   other.sim.teleport({x:14,y:1,z:-3})
   for(let i=0;i<50;i++)step(b=>b.tick())
   assert.equal(mine.lift.at,0);assert.equal(theirs.lift.at,0);agree(.05)
   walk(11,-3,40);agree(0)
   const corrections=c.errors.filter(e=>e>.05).length
   console.log({corrections,worst})
   assert.ok(corrections<=3,corrections)
 }finally{c.close();game.close()}
})
test('both sides agree on a lift ride to the apartment floor, a walk through its doorway and a call from there',()=>{
 const game=districtGame({ids:['P1','P2'],teams:[0,1],size:1,area:9,seed:4,count:2}),c=browser(9,'P1',game.report('P1')),step=wire(game,'P1',c)
 try{
   for(let i=0;i<700&&c.fight.falling;i++)step(b=>b.tick())
   const person=game.people.get('P1'),mine=c.level.doors[2],theirs=game.state.doors[2]
   person.sim.teleport({x:11,y:1,z:-3})
   for(let i=0;i<12;i++)step(b=>b.tick())
   c.errors.length=0
   const walk=(x,z,n=120)=>{for(let i=0;i<n;i++)step(b=>{const p=b.sim.position(),d=Math.hypot(x-p.x,z-p.z);b.tick(d>.15?{b:-Math.min(1,d),yaw:Math.atan2(p.x-x,p.z-z)}:{})})}
   const agree=(y,slack=.05)=>{
     const at=game.report('P1').me.at,p=c.sim.position()
     assert.ok(Math.hypot(p.x-at[0],p.y-at[1],p.z-at[2])<slack,JSON.stringify({p,at}))
     assert.ok(Math.abs(p.y-.885-y)<.04,'height '+p.y)
   }
   walk(7.1,-3,40);agree(.05)
   // One press: the apartment. The browser starts at once and the room when the order arrives.
   c.tick({},['door']);assert.equal(mine.lift.half,true);assert.equal(theirs.lift.half,false)
   let worst=0
   for(let i=0;i<45;i++)step(b=>{b.tick();worst=Math.max(worst,Math.abs(mine.lift.at-theirs.lift.at))})
   assert.equal(mine.lift.at,3.2);assert.equal(theirs.lift.at,3.2);assert.equal(theirs.lift.half,true);agree(3.25)
   assert.ok(worst<.7,'the two decks stay within the delay: '+worst)
   assert.equal(game.report('P1').doors[2],1+2*320+.5)
   // It rests there, in the room and in the browser, and neither takes that for a hold.
   for(let i=0;i<30;i++)step(b=>b.tick())
   assert.equal(mine.lift.at,3.2);assert.ok(!mine.lift.held);agree(3.25)
   // Through the doorway, along the gallery and back to the doorway.
   walk(5.4,-3,40);agree(3.2);walk(5.4,-5.5,40);agree(3.2);walk(5.4,-3.2,40);agree(3.2)
   // Somebody sends it to the roof. From the doorway it is called back.
   theirs.open=true;theirs.lift.half=false
   for(let i=0;i<70;i++)step(b=>b.tick())
   assert.equal(theirs.lift.at,6.4);assert.equal(mine.lift.at,6.4);agree(3.2)
   assert.equal(c.sim.nearby(),mine)
   c.tick({},['door']);for(let i=0;i<70;i++)step(b=>b.tick())
   assert.equal(theirs.lift.at,3.2);assert.equal(mine.lift.at,3.2);assert.equal(theirs.lift.half,true);agree(3.2)
   // Aboard and down to the yard: two presses.
   walk(7.1,-3,40);agree(3.25)
   c.tick({},['door','door']);for(let i=0;i<60;i++)step(b=>b.tick())
   assert.equal(theirs.lift.at,0);assert.equal(mine.lift.at,0);agree(.05)
   const corrections=c.errors.filter(e=>e>.05).length
   console.log({corrections,worst})
   assert.ok(corrections<=3,corrections)
 }finally{c.close();game.close()}
})
test('threaded matches report, accept orders, credit results and free their slot',async()=>{
 const host=districts(1),game=host.start({ids:['P1','P2'],teams:[0,1],size:1,area:22,seed:6,skill:1,count:20})
 assert.throws(()=>host.start({}),/busy/)
 const until=async f=>{for(let i=0;i<4000&&!f();i++){game.step();await new Promise(r=>setTimeout(r,1))}assert.ok(f())}
 assert.equal(game.report('P1'),undefined)
 await until(()=>game.report('P1'))
 assert.throws(()=>game.receive('P1',{commands:[{}]}))
 game.receive('P1',{commands:[{n:1,a:0,b:0,y:0,f:0}],loot:-1})
 await until(()=>game.report('P1').me.ack===1)
 const {lootVersion}=game.report('P1')
 assert.equal(game.report('P1',lootVersion).loot,undefined)
 game.release('P2');await until(()=>game.state.players[1].bot)
 assert.equal(game.report('P2'),undefined)
 game.close();game.close()
 assert.equal(host.available(),false)
 await until(()=>host.available())
 host.start({ids:['P1'],teams:[0],size:1,area:22,seed:6}).close()
})

test('elimination while input is unacknowledged immediately stops prediction and clears pending fire',()=>{
 const game=districtGame({ids:['P1','P2'],teams:[0,0],size:2,area:9,seed:4})
 const first=game.report('P1'),c=browser(9,'P1',first)
 try{
   c.net.act("door")
   assert.equal(c.net.doorsSettled(),false)
   c.tick({b:-1},[],{x:0,y:0,z:-1})
   assert.equal(c.net.outgoing().commands.length,1)
   assert.equal(c.net.outgoing().commands[0].f&4,4)
   const report=structuredClone(first)
   report.t++
   report.players.find(row=>row[0]==='P1')[2]=0
   report.me.hp=0
   c.net.receive(report)
   assert.ok(c.net.doorsSettled())
   assert.deepEqual(c.net.outgoing().commands,[])
   c.net.receive(first)
   c.tick()
   assert.equal(c.fight.falling,false)
   const resumed=browser(9,'P1',report)
   try{
     resumed.tick()
     assert.ok(resumed.combat.state.eliminated)
     assert.deepEqual(resumed.net.outgoing().commands,[])
   }finally{resumed.close()}
   assert.equal(c.combat.state.hp,0)
   assert.ok(c.combat.state.eliminated)
   assert.equal(c.net.outgoing().commands.length,0)
   assert.equal(c.net.state.players.find(p=>p.id==='P2').hp,100)
 }finally{c.close();game.close()}
})

test('squad health reflects server vehicle damage, first aid and elimination',t=>{
 const game=districtGame({ids:['a','b','c','d'],teams:[0,0,1,1],size:2,area:0,seed:5,count:4})
 t.after(()=>game.close())
 const player=game.people.get('b')
 const hp=id=>game.report(id).players.find(p=>p[0]==='b')[9]
 const rivalHP=()=>{
   // Ensure the rival is visible so the redaction check reads a full row.
   const [,b,c]=game.state.players
   const {x,z}=c
   Object.assign(c,{x:b.x,z:b.z})
   const value=hp('c')
   Object.assign(c,{x,z})
   return value
 }
 // A collision damages the loadout directly, bypassing a rival's shot.
 player.state.hurt(60)
 game.step()
 assert.equal(game.report('b').me.hp,40)
 assert.equal(hp('a'),40)
 assert.equal(rivalHP(),0)
 player.state.action('heal')
 for(let i=0;i<51;i++)game.step()
 assert.equal(game.report('b').me.hp,85)
 assert.equal(hp('a'),85)
 assert.equal(rivalHP(),0)
 // With a mate still standing the first fall is a knockdown, the second is final.
 player.state.hurt(100)
 game.step()
 assert.equal(game.report('b').me.down,1);assert.equal(hp('a'),100)
 assert.ok(game.report('a').players.find(p=>p[0]==='b')[2]&256)
 assert.equal(game.state.alive,4)
 player.state.hurt(100)
 game.step()
 assert.equal(hp('a'),0)
 assert.equal(game.state.alive,3)
 game.step()
 assert.equal(game.state.alive,3)
})

test('elimination clears the private vehicle seat before the next room snapshot',t=>{
 for(const cause of ['ring','impact']){
   const game=districtGame({ids:['P1','P2','P3'],teams:[0,0,1],size:2,area:9,seed:21,count:3})
   t.after(()=>game.close())
   for(let i=0;i<450&&game.report('P1').me.falling;i++)game.step()
   const v=game.state.vehicles[0],p=game.people.get('P1'),mate=game.people.get('P2')
   assert.ok(!p.report().falling&&!mate.report().falling)
   const place=player=>player.sim.teleport({x:v.x+Math.cos(v.yaw)*1.9,y:v.y+.95,z:v.z-Math.sin(v.yaw)*1.9})
   place(p);place(mate)
   for(let i=0;i<8;i++)game.step()
   const send=(id,n,k)=>game.receive(id,{commands:[{n,a:0,b:0,y:0,f:0,k}]})
   send('P1',1,['ride']);send('P2',1,['ride']);game.step()
   assert.deepEqual(v.crew.slice(0,2),['P1','P2'])
   assert.equal(p.report().ride?.[1],0)
   assert.equal(mate.report().ride?.[1],1)
   v.speed=1
   if(cause==='impact'){p.state.hurt(100);game.step()}
   else{
     p.state.hp=1
     game.state.zone.r=1
     while(game.state.t%20!==19)game.step()
     game.step()
     assert.match(p.report().notes.at(-2)[1],/Outside the ring/)
   }
   // A knockdown already gives up the seat. The second fall is the elimination.
   const first=game.report('P1').me
   assert.equal(first.down,1,cause);assert.equal(first.hp,100,cause);assert.deepEqual(first.ride,null,cause)
   assert.deepEqual(v.crew.slice(0,2),[null,'P2'],cause)
   assert.equal(game.state.events.length,0,cause)
   p.state.hurt(100);game.step()
   const {me}=game.report('P1')
   assert.equal(me.hp,0,cause)
   assert.deepEqual(me.ride,null,cause)
   assert.equal(me.car,undefined,cause)
   assert.deepEqual(v.crew.slice(0,2),[null,'P2'],cause)
   assert.equal(v.speed,0,cause)
   assert.equal(game.state.events.filter(e=>e.id==='P1').length,1,cause)
   for(let n=2;n<=v.seats;n++){send('P2',n,['seat']);game.step()}
   assert.equal(v.crew[0],'P2',cause)
   assert.equal(mate.report().ride?.[1],0,cause)
 }
})

test('authoritative last round and release reload at exactly the same tick as local gameplay',t=>{
 const game=districtGame({ids:['P1'],teams:[0],size:1,area:9,seed:4,count:2})
 t.after(()=>game.close())
 const p=game.people.get('P1'),local=loadout()
 let n=0
 function tick(f=0){
   game.receive('P1',{commands:[{n:++n,a:0,b:0,y:0,f,d:[0,1,0]}],view:0})
   p.tick()
 }
 for(let i=0;i<1000&&p.report().falling;i++)tick()
 assert.equal(p.report().falling,false)
 for(const s of [p.state,local]){s.mag=1;s.bag.ammo=7}
 const check=()=>{
   const r=p.report()
   assert.deepEqual([r.mag,r.bag.ammo,r.reload,r.cool],[local.mag,local.bag.ammo,local.reload,local.cool])
   assert.equal(p.state.shots,local.shots)
 }
 local.tick();local.fire();tick(4);check()
 assert.equal(p.report().reload,102)
 for(let i=0;i<102;i++){local.tick();tick();check()}
 assert.equal(p.report().mag,7);assert.equal(p.report().bag.ammo,0)
 assert.equal(p.state.shots,1)
})
test('server owns weapon slots, their magazines and thrown grenades',async()=>{
 const {guns,order}=await import('../src/arsenal.js')
 const game=districtGame({ids:['P1','P2'],teams:[0,1],size:1,area:9,seed:33,count:2})
 const c=browser(9,'P1',game.report('P1')),step=wire(game,'P1',c,1),two=game.state.players[1]
 const idle=b=>b.tick(),once=keys=>{let sent=false;step(b=>b.tick({},sent?[]:(sent=true,keys)));for(let i=0;i<8;i++)step(idle)}
 for(let i=0;i<450&&(c.fight.falling||two.air);i++)step(idle)
 for(let i=0;i<10;i++)step(idle)
 const person=game.people.get('P1'),s=c.combat.state,box=game.state.loot.find(l=>!l.node)
 box.stock={sniper:1,heavy:15,frag:2,helmet:1}
 person.sim.teleport({x:box.x+1,y:box.y+.95,z:box.z});for(let i=0;i<8;i++)step(idle)
 once(['take'])
 const same=()=>{
   const r=game.report('P1').me
   // Timers run a few predicted ticks ahead of the acknowledged answer.
   assert.deepEqual([s.slot,s.g0,s.g1,s.mag,s.spare,s.bag.heavy,s.bag.frag,s.bag.helmet],[r.slot,r.g0,r.g1,r.mag,r.spare,r.bag.heavy,r.bag.frag,r.bag.helmet])
   return r
 }
 assert.equal(order[same().g1],'sniper');assert.equal(s.held(),'carbine');assert.equal(s.bag.frag,2)
 assert.ok(!game.state.loot.includes(box),'an emptied case is removed')
 assert.deepEqual(game.state.players[0].guns,['carbine','sniper'])
 once(['swap'])
 assert.equal(s.held(),'sniper');assert.equal(same().slot,1);assert.equal(s.spare,24)
 for(let i=0;i<70;i++)step(idle)
 assert.equal(same().mag,5);assert.equal(s.bag.heavy,10)
 // One press of fire: the room spends one heavy round and holds the long bolt cycle.
 let fired=false
 step(b=>b.tick({},[],fired?null:(fired=true,{x:0,y:1,z:0})))
 for(let i=0;i<4;i++)step(idle)
 assert.equal(same().mag,4);assert.ok(person.state.cool>guns.sniper.cool-40)
 // A grenade: the pack count and the flight both come from the room.
 for(let i=0;i<30;i++)step(idle)
 let thrown=false
 step(b=>{
   if(!thrown&&b.combat.state.toss()){thrown=true;b.net.fire({x:.8,y:.6,z:0});b.net.act('frag')}
   b.tick()
 })
 for(let i=0;i<6;i++)step(idle)
 assert.equal(same().bag.frag,1);assert.equal(game.state.bombs.length,1)
 assert.equal(c.net.state.bombs.length,1)
 for(let i=0;i<70;i++)step(idle)
 assert.equal(game.state.bombs.length,0);assert.ok(c.net.state.blasts.length>=1||game.state.blasts.length===1)
 same()
 // A person who falls leaves both weapons' worth behind, bar the common carbine.
 const cases=game.state.loot.length
 game.state.players[0].air=false
 person.hurt(500,two)
 for(let i=0;i<4;i++)step(idle)
 assert.equal(game.state.loot.length,cases+1)
 assert.equal(game.state.loot.at(-1).stock.sniper,1);assert.equal(game.state.loot.at(-1).stock.carbine,undefined)
 c.close();game.close()
})

test('the server follows a slide, lying down, a crawl and getting up at 200 ms',()=>{
 const game=districtGame({ids:['P1'],teams:[0],size:1,area:9,seed:4}),c=browser(9,'P1',game.report('P1')),step=wire(game,'P1',c)
 let landed=0
 const seen=new Set(),own=()=>game.report('P1').me
 const row=()=>game.report('P1').players.find(p=>p[0]==='P1')[2]
 let last=0
 for(let i=0;i<1400&&last<900;i++){
   step((b,n)=>{
     if(!b.fight.falling)landed||=n
     if(b.fight.falling)return b.tick({b:-1,yaw:.7})
     const k=last=n-landed
     // Sprint, slide, walk on crouched, lie down, crawl, get up with Jump, sprint again.
     const keys=k===150?['crouch']:k===330?['prone']:[]
     b.tick({b:k<640||k>700?-1:0,run:k<300||k>720||k>420&&k<520,yaw:k/260,jump:k===660},keys)
     if(k===160)seen.add(b.sim.sliding()?'client slide':'no slide')
   })
   const me=own()
   if(landed){
     if(me.prone)seen.add('server prone')
     if(row()&4096)seen.add('row prone')
     if(me.duck&&!me.prone)seen.add('server crouch')
   }
 }
 assert.ok(landed>0,'landed')
 for(const k of ['client slide','server crouch','server prone','row prone'])assert.ok(seen.has(k),k)
 const me=own(),p=c.sim.position()
 assert.equal(me.prone,false);assert.equal(me.duck,false);assert.equal(c.sim.prone(),false)
 assert.ok(Math.hypot(p.x-me.at[0],p.y-me.at[1],p.z-me.at[2])<1.5,'client and server agree at the end')
 const jumps=c.errors.filter(e=>e>.05).length
 assert.ok(jumps<=3,'visible corrections '+jumps)
 c.close();game.close()
})
test('a pilot knocked down in a squad keeps the helicopter seat until the match ends them',()=>{
 const game=districtGame({ids:['P1','P2'],teams:[0,0],size:2,area:9,seed:4}),c=browser(9,'P1',game.report('P1')),step=wire(game,'P1',c),{grid}=terrain(9)
 try{
   const [me,mate]=game.state.players
   for(let i=0;i<900&&(c.fight.falling||mate.air);i++)step(b=>b.tick())
   assert.ok(!mate.air&&mate.hp>0,'the squad mate stands')
   const index=game.state.vehicles.findIndex(v=>v.fly),v=game.state.vehicles[index],person=game.people.get('P1')
   const pad={...v.spawn},side={x:pad.x+2.6*Math.cos(pad.yaw),z:pad.z-2.6*Math.sin(pad.yaw)}
   person.sim.teleport({...side,y:grid.ground(side.x,side.z)+1})
   for(let i=0;i<12;i++)step(b=>b.tick())
   c.tick({},['ride']);for(let i=0;i<10;i++)step(b=>b.tick())
   for(let i=0;i<60;i++)step(b=>b.tick({brake:true}))
   assert.ok(v.aloft&&v.crew[0]==='P1'&&v.y-pad.y>10)
   // The ring takes the last of their health while they fly.
   person.state.hp=1;Object.assign(game.state.zone,{x:mate.x,z:mate.z,r:3})
   for(let i=0;i<40&&!me.down;i++)step(b=>b.tick({brake:true}))
   assert.equal(me.down,1);assert.equal(person.state.down,1);assert.equal(person.state.eliminated,false)
   assert.equal(v.crew[0],'P1','still in the seat');assert.deepEqual(game.report('P1').me.ride,[index,0]);assert.equal(me.ride,v)
   // Nobody reaches them: they bleed out, and only then is the seat cleared.
   for(let i=0;i<900&&me.hp>0;i++)step(b=>b.tick())
   assert.equal(me.hp,0);assert.equal(v.crew[0],null);assert.equal(game.report('P1').me.ride,null)
 }finally{c.close();game.close()}
})
