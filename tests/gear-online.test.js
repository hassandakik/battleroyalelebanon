// The later gear, played in a real room: a browser that predicts as the page
// does, and the room's own match. Both must end up holding the same things.
import test from 'node:test'
import assert from 'node:assert/strict'
import {districtGame,terrain} from '../server/district-game.js'
import {simulation} from '../src/physics.js'
import {walk,glide,residency} from '../src/drill.js'
import {fleet,crewed} from '../src/fleet.js'
import {kinds} from '../src/motor.js'
import {loadout,goods,services} from '../src/loadout.js'
import {slots} from '../src/arsenal.js'
import {link,load} from '../src/link.js'
import {unpack} from '../src/lift.js'
import {burnTicks,burnRadius,burnDamage,scanTicks,scanRadius,callHeight} from '../src/royale.js'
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

test('a browser and the room agree on the later fittings, a fire, a scan, a called crate and getting up alone',()=>{
 const game=districtGame({ids:['P1','P2'],teams:[0,1],size:1,area:9,seed:33,count:2})
 const c=browser(9,'P1',game.report('P1')),step=wire(game,'P1',c,1),[one,two]=game.state.players
 const idle=b=>b.tick(),wait=n=>{for(let i=0;i<n;i++)step(idle)}
 // One command, sent once, then time for its answer to come back.
 const send=(key,n=8)=>{let sent=false;step(b=>{if(!sent){sent=true;b.net.act(key)}b.tick()});wait(n)}
 const once=keys=>{let sent=false;step(b=>b.tick({},sent?[]:(sent=true,keys)));wait(8)}
 for(let i=0;i<450&&(c.fight.falling||two.air);i++)step(idle)
 wait(10)
 const person=game.people.get('P1'),other=game.people.get('P2'),s=c.combat.state,r=person.state,shop=game.state.shops[0]
 const ground=(x,z)=>c.level.site.ground(x,z)
 const move=(who,x,z)=>{who.sim.teleport({x,y:ground(x,z)+.95,z});wait(8)}
 // What the browser holds and what it makes of it is what the room holds and makes of it.
 const agree=()=>{
   const m=game.report('P1').me
   for(const k of Object.keys(r.bag))assert.equal(s.bag[k],m.bag[k],k)
   for(const place of Object.keys(slots))assert.equal(s.fitted(place),r.fitted(place),place)
   assert.deepEqual([s.zoom(),s.muzzle(),s.loads(),s.mag,!!s.down,s.hp],[r.zoom(),r.muzzle(),r.loads(),m.mag,!!m.down,m.hp])
   return m
 }
 agree()
 // Fittings from a case: taken by the room, known to the browser, in use on both.
 const box=game.state.loot.find(l=>!l.node&&!l.house&&!l.perch)
 box.stock={holo:1,scope3:1,comp:1,choke:1,quickext:1,quick:1,pad:1,angled:1,stop:1,burn:2,cash:3000}
 move(person,box.x+1,box.z)
 once(['take'])
 agree()
 assert.deepEqual(Object.keys(slots).map(k=>s.fitted(k)),['scope3','comp','angled','quickext','pad'],'the choke and the spares are carried and not in use')
 assert.deepEqual([s.zoom(),s.muzzle(),s.bag.burn,s.bag.choke,s.bag.cash],[3,3,2,1,3000])
 // The larger, quicker magazine fills on both sides alike.
 once(['reload'])
 assert.ok(r.reload>0&&r.reload<=82,'the room reloads at the quicker rate')
 wait(40)
 assert.deepEqual([s.mag,agree().mag],[36,36])
 // A fire grenade: the count, the flight and the patch all come from the room.
 const lob=d=>{let thrown=false;step(b=>{if(!thrown&&b.combat.state.toss('burn')){thrown=true;b.net.fire(d);b.net.act('burn')}b.tick()})}
 lob({x:.8,y:.6,z:0});wait(4)
 assert.equal(agree().bag.burn,1)
 assert.equal(game.state.bombs[0].kind,'burn');assert.equal(c.net.state.bombs[0]?.kind,'burn')
 for(let i=0;i<60&&!game.state.burns.length;i++)step(idle)
 wait(4)
 const fire=game.state.burns[0],seen=c.net.state.burns[0]
 assert.ok(fire,'it broke into a fire');assert.equal(c.net.state.burns.length,1)
 assert.ok(Math.hypot(seen.x-fire.x,seen.y-fire.y,seen.z-fire.z)<.02);assert.deepEqual([seen.t,seen.until],[fire.t,fire.t+burnTicks])
 assert.equal(c.net.state.blasts[0]?.kind,'burn')
 assert.equal(game.state.bombs.length,0);assert.equal(c.net.state.bombs.length,0)
 // It burns its thrower, and the browser knows by how much.
 {
   person.sim.teleport({x:fire.x,y:fire.y+.95,z:fire.z})
   const before=r.hp
   for(let i=0;i<14;i++)step(idle)
   assert.ok(r.hp<=before-burnDamage,'burned');assert.equal(one.dealt||0,0,'nobody is paid for burning themselves')
   assert.ok(c.notes.some(t=>t.startsWith('Burning · −')))
   move(person,shop.x,shop.z);wait(6)
   agree()
 }
 for(let i=0;i<burnTicks&&game.state.burns.length;i++)step(idle)
 wait(4);assert.equal(c.net.state.burns.length,0,'and it goes out on both')
 // A scan, bought at a station: the buyer's browser is shown the rival, the rival's is not.
 move(person,shop.x,shop.z);move(other,shop.x+40,shop.z)
 const cash=r.bag.cash
 send('buy:scan')
 assert.equal(agree().bag.cash,cash-services.scan[0])
 const scan=c.net.state.scan
 assert.ok(scan,'the browser has the scan');assert.ok(flat(scan,one)<1);assert.equal(scan.until-game.state.scans[0].t,scanTicks)
 assert.equal(scan.seen.length,1);assert.ok(flat(scan.seen[0],two)<1.5,'the rival, where the room has them')
 assert.ok(flat(two,scan)<scanRadius);assert.equal(game.report('P2').scan,undefined)
 // Out of the radius the rival is gone from it.
 move(other,shop.x+scanRadius+30,shop.z)
 assert.equal(c.net.state.scan.seen.length,0)
 for(let i=0;i<scanTicks;i++)step(idle)
 assert.equal(c.net.state.scan,null,'twelve seconds');assert.equal(game.state.scans.length,0)
 // A called crate: the room sends it down, the browser sees it marked as called.
 send('buy:crate')
 assert.equal(agree().bag.cash,cash-services.scan[0]-services.crate[0])
 const drop=game.state.drops.at(-1),shown=c.net.state.drops.at(-1)
 assert.equal(drop.called,1);assert.equal(shown.called,1);assert.ok(flat(drop,one)<=22);assert.ok(flat(shown,drop)<.02)
 assert.ok(Math.abs(shown.y-drop.y)<.5&&drop.y>drop.land+callHeight-12)
 assert.ok(c.notes.some(t=>t.startsWith('Crate on its way')))
 // The kit, bought: one and no more.
 send('buy:revive');send('buy:revive')
 assert.equal(agree().bag.revive,1);assert.equal(r.bag.cash,cash-services.scan[0]-services.crate[0]-goods.revive[2])
 // Alone and brought down by their own fire, with the kit: down, not out, on both sides.
 r.hp=4
 lob({x:0,y:-1,z:0})
 for(let i=0;i<40&&!r.down;i++)step(idle)
 assert.ok(r.down,'knocked down in the room');assert.equal(game.state.alive,2);assert.equal(game.state.winner,null)
 move(person,shop.x+12,shop.z)
 assert.ok(agree().down);assert.ok(s.down)
 assert.ok(c.notes.includes('You are down · hold Use to get up'))
 // Use held for six seconds gets them up with the kit spent. Let go early and it starts over.
 const hold=n=>{for(let i=0;i<n;i++)step(b=>b.tick({use:true}))}
 hold(60)
 assert.ok(one.rescue>40,'the room counts the hold');assert.ok(r.down)
 wait(6);assert.equal(one.rescue,0)
 hold(130);wait(6)
 const up=agree()
 assert.deepEqual([!!up.down,up.hp,up.bag.revive],[false,30,0]);assert.deepEqual([!!s.down,s.hp,s.bag.revive],[false,30,0])
 assert.ok(c.notes.includes('Back on your feet'))
 // The crate lands and holds what a called crate holds.
 for(let i=0;i<400&&!drop.done;i++)step(idle)
 const crate=game.state.loot.find(l=>l.id===drop.id)
 assert.ok(crate&&crate.drop&&crate.stock.plate===3&&crate.stock.quickext===1)
 wait(6);assert.ok(c.net.state.loot.some(l=>l.id===drop.id),'and the browser has the case')
 c.close();game.close()
})
