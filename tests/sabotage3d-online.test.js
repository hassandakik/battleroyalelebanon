// Sabotage 3D in a room: the room server plays the same rules, and a browser's
// own commands buy, plant and defuse over the wire.
import test from 'node:test'
import assert from 'node:assert/strict'
import {districtGame,terrain} from '../server/district-game.js'
import {districts,known} from '../server/district-host.js'
import {hub} from '../server/hub.js'
import {simulation} from '../src/physics.js'
import {walk,residency} from '../src/drill.js'
import {fleet} from '../src/fleet.js'
import {loadout,goods} from '../src/loadout.js'
import {link,load} from '../src/link.js'
import {rules,pay,leash,usable,unwire} from '../src/sabotage3d.js'
const flat=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
// A browser without drawing: the same prediction and correction as actions.js.
function browser(area,id,first){
 const {level:base}=terrain(area),level={...base,doors:base.doors.map(d=>({...d,open:false,...(d.lift?{lift:{...d.lift,at:0}}:{})}))}
 const net=link(id,JSON.parse(JSON.stringify(first))),sim=simulation(level.solids,level.bounds,level)
 const cars=fleet(level,sim,()=>{},{shared:[],me:id}),combat={state:loadout(),mark(){this.marks=(this.marks||0)+1}}
 const fight={falling:net.falling,flags:{chute:false}},stream=residency(level,sim),notes=[]
 sim.teleport(net.start);stream(net.start)
 const me=()=>net.state.players.find(p=>p.id===id)
 return {id,net,sim,combat,fight,notes,me,errors:[],
   tick(c={},keys=[],fire=null){
     const before=sim.position()
     net.reconcile({sim,cars,combat,fight,notify:t=>notes.push(t)})
     const after=sim.position();this.errors.push(Math.hypot(after.x-before.x,after.y-before.y,after.z-before.z))
     sim.doors()
     if(combat.state.eliminated)return
     for(const k of keys)net.act(k)
     const m={a:0,b:0,run:false,jump:false,yaw:0,brake:false,...c}
     walk(sim,m)
     // As the battle page: kept at one's own end while the buy clock runs.
     const q=sim.position(),at=leash(net.state.plant,me(),q)
     if(at)sim.teleport({x:at.x,y:q.y,z:at.z})
     stream(sim.position());combat.state.tick()
     if(fire&&combat.state.fire())net.fire(fire)
     const p=sim.position()
     net.record(m,!!fire,false,{x:p.x,y:p.y,z:p.z,lift:sim.aboard(),falling:false,duck:sim.crouched(),prone:sim.prone(),ride:null,car:null,load:load(combat.state)})
   },close(){sim.dispose()}}
}
// Runs the room and its browsers with 100 ms of delay in each direction: one room tick and three frames a step.
function wire(game,clients,delay=2){
 const lines=clients.map(()=>({up:[],down:[]}))
 let t=0
 return (script=b=>b.tick())=>{
   t++
   for(const [i,c] of clients.entries()){
     const {up}=lines[i]
     for(let k=0;k<3;k++)script(c,t*3+k)
     up.push([t+delay,JSON.stringify(c.net.outgoing())])
     while(up[0]?.[0]<=t)game.receive(c.id,JSON.parse(up.shift()[1]))
   }
   game.step()
   for(const [i,c] of clients.entries()){
     const {down}=lines[i]
     down.push([t+delay,JSON.stringify(game.report(c.id,c.net.state.lootVersion))])
     while(down[0]?.[0]<=t)c.net.receive(JSON.parse(down.shift()[1]))
   }
 }
}
// Ten people, so that nobody but the test decides what happens.
function room(area=9,seed=4){
 const ids=Array.from({length:10},(_,i)=>'P'+(i+1)),teams=ids.map((_,i)=>+(i>=5))
 // The side that attacks first goes by the seed. These cases want P1's.
 let game
 for(;;seed++){
   game=districtGame({ids,teams,size:1,area,seed,plant:true,count:10})
   if(game.state.plant.attackers===0)break
   game.close()
 }
 const {grid}=terrain(area)
 const a=browser(area,'P1',game.report('P1')),d=browser(area,'P6',game.report('P6')),step=wire(game,[a,d])
 const put=(id,at)=>game.people.get(id).sim.teleport({x:at.x,y:(at.y??grid.ground(at.x,at.z))+.95,z:at.z})
 const agree=(c,slack=.12)=>{const at=game.report(c.id).me.at,p=c.sim.position();assert.ok(Math.hypot(p.x-at[0],p.y-at[1],p.z-at[2])<slack,c.id+' '+JSON.stringify({p,at}))}
 return {game,grid,a,d,step,put,agree,P:game.state.plant,run(n,script){for(let i=0;i<n;i++)step(script)},close(){a.close();d.close();game.close()}}
}
test('a room plays a round on the shared rules with real commands: buy, plant with Use held, defuse',()=>{
 const r=room(),{game,a,d,P}=r,state=game.state
 try{
   assert.equal(state.players.length,10);assert.ok(state.players.every(p=>!p.bot))
   assert.equal(state.vehicles.length,0);assert.equal(state.plane,undefined)
   // The first snapshot already stands everybody at their end, in buy time.
   assert.equal(a.fight.falling,false)
   assert.deepEqual([a.net.state.plant.phase,a.net.state.plant.round,a.net.state.plant.clock],['buy',1,rules.buy])
   assert.equal(a.net.state.plant.charge.carrier,'P1');assert.equal(d.net.state.plant.charge.hidden,true)
   r.run(10)
   r.agree(a);r.agree(d)
   assert.equal(a.combat.state.bag.cash,pay.start);assert.equal(a.combat.state.held(),'pistol')
   // Walking off during buy time goes no further than the edge of one's end, on both sides of the wire.
   r.run(70,b=>b.tick({b:-1,run:true,yaw:b===a?.4:2}))
   for(const c of [a,d]){
     const home=P.spawns[c===a?0:1],at=game.report(c.id).me.at
     assert.ok(flat({x:at[0],z:at[2]},home)<=rules.spawn+.01,c.id)
     assert.ok(flat(c.sim.position(),home)<=rules.spawn+.01,c.id)
     r.agree(c,.3)
   }
   // One purchase, by the existing buy command.
   let sent=false
   r.run(12,b=>b.tick({},b===a&&!sent?(sent=true,['buy:smg']):[]))
   assert.equal(a.combat.state.held(),'smg');assert.equal(a.combat.state.bag.cash,pay.start-goods.smg[2])
   assert.equal(game.report('P1').me.bag.cash,pay.start-goods.smg[2])
   // Each side reads its own team's money in the snapshot, and not the other's.
   assert.equal(a.net.state.plant.cash[0],pay.start-goods.smg[2]);assert.equal(d.net.state.plant.cash[0],-1)
   while(P.phase==='buy')r.step()
   r.run(6)
   assert.equal(a.net.state.plant.phase,'live')
   // No buying once the round is live.
   sent=false
   r.run(10,b=>b.tick({},b===d&&!sent?(sent=true,['buy:smg']):[]))
   assert.equal(d.combat.state.held(),'pistol');assert.equal(d.combat.state.bag.cash,pay.start)
   assert.ok(d.notes.includes('Buy at your end during buy time'))
   // The carrier is put on site B and holds Use for three seconds.
   r.put('P1',P.sites[1]);r.run(10);r.agree(a)
   assert.equal(usable(a.net.state.plant,a.me()),'plant')
   r.run(rules.plant-20,b=>b.tick(b===a?{use:true}:{}))
   assert.equal(P.phase,'live');assert.ok(P.progress>20&&P.by==='P1')
   assert.ok(a.net.state.plant.progress>0);assert.equal(a.net.state.plant.by,'P1')
   r.run(30,b=>b.tick(b===a?{use:true}:{}))
   assert.equal(P.phase,'planted');assert.equal(P.charge.site,1)
   r.run(4)
   // Now the defenders are told where it is.
   for(const c of [a,d]){
     assert.equal(c.net.state.plant.phase,'planted');assert.ok(flat(c.net.state.plant.charge,P.charge)<.01)
   }
   assert.equal(a.combat.state.bag.cash,pay.start-goods.smg[2]+pay.plant)
   // A defender beside it holds Use for five seconds; letting go starts it over.
   r.put('P6',{x:P.charge.x+1.2,z:P.charge.z});r.run(10);r.agree(d)
   assert.equal(usable(d.net.state.plant,d.me()),'defuse')
   r.run(50,b=>b.tick(b===d?{use:true}:{}))
   assert.ok(P.progress>30)
   r.run(8);assert.equal(P.progress,0)
   r.run(rules.defuse+8,b=>b.tick(b===d?{use:true}:{}))
   assert.deepEqual(P.last,{team:1,how:'defused'});assert.deepEqual(P.score,[0,1])
   r.run(4)
   for(const c of [a,d]){assert.equal(c.net.state.plant.phase,'over');assert.deepEqual(c.net.state.plant.score,[0,1]);assert.deepEqual(c.net.state.plant.last,{team:1,how:'defused'})}
   assert.equal(d.combat.state.bag.cash,pay.start+pay.defuse+pay.win)
   assert.equal(a.combat.state.bag.cash,pay.start-goods.smg[2]+pay.plant+pay.loss)
   // The next round stands both at their ends again, and the survivor keeps the weapon.
   while(P.phase==='over')r.step()
   r.run(12)
   assert.equal(a.net.state.plant.round,2);assert.equal(a.net.state.plant.phase,'buy')
   for(const c of [a,d]){r.agree(c);assert.ok(flat(c.sim.position(),P.spawns[c===a?0:1])<rules.spawn)}
   assert.equal(a.combat.state.held(),'smg');assert.equal(a.combat.state.hp,100)
   assert.equal(state.winner,null)
 }finally{r.close()}
})
test('a room: shots that eliminate, the charge picked up, time running out, and the fallen back with a pistol next round',()=>{
 const r=room(9,11),{game,grid,a,d,P}=r,state=game.state
 try{
   let sent=false
   r.run(12,b=>b.tick({},b===a&&!sent?(sent=true,['buy:smg']):[]))
   assert.equal(a.combat.state.held(),'smg')
   // No harm is done while the buy clock runs.
   const aim=(from,to)=>{const o=from.sim.position(),q=game.report(to.id).me.at,v={x:q[0]-o.x,y:q[1]+.25-(o.y+.52),z:q[2]-o.z},n=Math.hypot(v.x,v.y,v.z);return {x:v.x/n,y:v.y/n,z:v.z/n}}
   while(P.phase==='buy')r.step()
   // Face to face in the open, six metres apart.
   const at=P.sites[1]
   let spot
   for(let k=0;k<64&&!spot;k++){
     const q={x:at.x+Math.sin(k/10)*6,z:at.z+Math.cos(k/10)*6}
     if(grid.walkable(q.x,q.z)&&grid.direct(at,q)&&Math.abs(grid.ground(q.x,q.z)-at.y)<.4)spot=q
   }
   r.put('P1',{x:at.x+3.4,z:at.z});r.put('P6',spot);r.run(12);r.agree(a);r.agree(d)
   const one=state.players[0]
   for(let i=0;i<200&&one.hp>0;i++)r.step(b=>b===d?b.tick({},[],aim(d,a)):b.tick())
   assert.equal(one.hp,0);assert.ok(!one.down);assert.ok(d.combat.marks>=2)
   r.run(6)
   assert.equal(a.combat.state.eliminated,true)
   assert.equal(d.combat.state.bag.cash,pay.start+pay.kill)
   // The charge lies where the carrier fell, and a team mate put over it takes it.
   assert.equal(P.charge.carrier,null);assert.ok(flat(P.charge,one)<2.2)
   assert.equal(a.net.state.plant.charge.carrier,null);assert.ok(flat(a.net.state.plant.charge,P.charge)<.01)
   assert.equal(d.net.state.plant.charge.hidden,true)
   r.put('P2',P.charge);r.run(6)
   assert.equal(P.charge.carrier,'P2');assert.equal(a.net.state.plant.charge.carrier,'P2')
   // Nobody plants: the clock runs out for the defenders.
   while(P.phase==='live')r.step()
   assert.deepEqual(P.last,{team:1,how:'time'})
   while(P.phase==='over')r.step()
   r.run(15)
   // The fallen is back at their end with pistol and knife, and the money for the lost round.
   assert.equal(P.round,2)
   assert.equal(a.combat.state.eliminated,false);assert.equal(a.combat.state.hp,100)
   assert.equal(a.combat.state.held(),'pistol');assert.equal(a.combat.state.g0,0)
   assert.equal(a.combat.state.bag.cash,pay.start-goods.smg[2]+pay.loss)
   r.agree(a);assert.ok(flat(a.sim.position(),P.spawns[0])<rules.spawn)
   // They walk and buy again like anyone else.
   sent=false
   r.run(12,b=>b.tick({b:-.5},b===a&&!sent?(sent=true,['buy:smg']):[]))
   assert.equal(a.combat.state.held(),'smg');r.agree(a,.3)
 }finally{r.close()}
})
test('the hub opens Sabotage 3D rooms for up to ten people, fills them with bots and plays rounds',()=>{
 const district={known,count:()=>20,start:districtGame}
 const h=hub(null,district),people=Array.from({length:12},()=>h.request({op:'hello'}))
 const act=(i,op,data={})=>h.request({key:people[i].key,op,...data}),cfg={mode:'District',size:1,cap:10,area:9,skill:1,plant:true}
 for(const bad of [{size:2},{cap:16},{cap:8},{area:108},{transport:true},{plant:false},{plant:1}])assert.throws(()=>act(0,'create',{...cfg,...bad}),JSON.stringify(bad))
 const {code}=act(0,'create',cfg)
 assert.equal(act(0,'poll').plant,true)
 // A game that does not know the mode cannot walk in on it.
 assert.throws(()=>act(1,'join',{code}),/Update the game/)
 for(let i=1;i<10;i++)act(i,'join',{code,plant:true})
 assert.throws(()=>act(10,'join',{code,plant:true}))
 const full=act(0,'start').duty
 assert.equal(full.players.length,10);assert.equal(full.plant[0],1)
 assert.deepEqual(full.players.map(p=>p[1]),[0,0,0,0,0,1,1,1,1,1])
 for(let i=0;i<10;i++)act(i,'leave')
 assert.equal(h.rooms.size,0)
 // Three people: two on one side, and bots in every other place.
 const again=act(0,'create',cfg).code
 act(1,'join',{code:again,plant:true});act(2,'join',{code:again,plant:true})
 const {round,duty}=act(0,'start'),game=h.rooms.get(again).game,P=game.state.plant
 assert.equal(duty.players.length,10)
 assert.deepEqual([0,1].map(t=>game.state.players.filter(p=>p.team===t).length),[5,5])
 assert.equal(game.state.players.filter(p=>p.bot).length,7)
 assert.ok(game.state.players.filter(p=>!p.bot).every(p=>p.team===0))
 // A command with Use held passes the hub.
 act(0,'poll',{round,duty:{commands:[{n:1,a:0,b:0,y:0,f:16}],loot:duty.lootVersion}})
 h.advance();assert.equal(act(0,'poll').duty.me.ack,1)
 assert.throws(()=>act(0,'poll',{round,duty:{commands:[{n:2,a:0,b:0,y:0,f:32}]}}))
 // One leaves and a bot takes the place; the rounds go on to a score.
 act(1,'leave')
 assert.equal(game.state.players.filter(p=>p.bot).length,8)
 for(let i=0;i<20*320&&P.score[0]+P.score[1]<2;i++){h.advance();if(i%20===0){act(0,'poll');act(2,'poll')}}
 assert.equal(P.score[0]+P.score[1],2);assert.equal(P.round>=2,true)
 const seen=act(0,'poll').duty
 assert.equal(seen.plant[3][0]+seen.plant[3][1],2)
 // The public queue keeps these rooms apart from battle royale ones.
 for(const i of [3,4,5])people[i]=h.request({op:'hello'})
 act(3,'queue',cfg);act(4,'queue',{mode:'District',size:1,cap:16,area:9,skill:1,transport:true});act(5,'queue',cfg)
 const rooms=[3,4,5].map(i=>act(i,'poll').code)
 assert.equal(rooms[0],rooms[2]);assert.notEqual(rooms[0],rooms[1])
 assert.equal(act(3,'poll').plant,true);assert.equal(act(4,'poll').plant,undefined)
 for(const i of [0,2,3,4,5])act(i,'leave')
 assert.equal(h.rooms.size,0)
})
test('a Sabotage 3D room runs in a district thread like any other room',async()=>{
 const host=districts(1),game=host.start({ids:['P1','P2'],teams:[0,0],size:1,area:9,seed:6,skill:1,count:10,plant:true})
 const until=async f=>{for(let i=0;i<6000&&!f();i++){game.step();await new Promise(r=>setTimeout(r,1))}assert.ok(f())}
 try{
   await until(()=>game.report('P1'))
   const first=game.report('P1')
   assert.equal(first.players.length,10);assert.equal(first.vehicles.length,0)
   assert.deepEqual([unwire(first.plant).phase,unwire(first.plant).round],['buy',1])
   // Orders with Use held and a purchase cross to the thread and back.
   game.receive('P1',{commands:[1,2,3].map(n=>({n,a:0,b:0,y:0,f:16,...(n===3?{k:['buy:smg']}:{})})),loot:-1})
   await until(()=>game.report('P1').me.ack===3)
   await until(()=>game.report('P1').me.bag.cash===pay.start-goods.smg[2])
   await until(()=>unwire(game.report('P2').plant).cash[0]===pay.start-goods.smg[2])
   await until(()=>unwire(game.report('P1').plant).phase==='live')
   game.release('P2');await until(()=>game.state.players[1].bot)
 }finally{
   game.close()
   await until(()=>host.available())
 }
})
