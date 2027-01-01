import {canvasStub} from './canvas-stub.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {loadout} from '../src/loadout.js'
import {district} from '../src/district.js'
import {field} from '../src/field.js'
import {royale} from '../src/royale.js'
import {crawl} from '../src/drill.js'
globalThis.document={createElement:canvasStub}
const level=district(0),grid=field(level.site.ground,level.solids,level.site.base)
const doors=()=>level.doors.map(d=>({...d,open:false}))
const spot=grid.center(grid.open[Math.floor(grid.open.length/2)])
const put=(p,dx,dz=0)=>Object.assign(p,{air:false,boarded:false,x:spot.x+dx,y:grid.ground(spot.x+dx,spot.z+dz),z:spot.z+dz,speed:0,route:[],target:null})
// Keep everybody else far away and idle so only the rule under test acts.
function squads(size,count=size*3){
 const calls=[]
 const m=royale({field:grid,count,size,seed:5,doors:doors(),humans:[{id:'A'}],
   hurt:(p,n,by,cause)=>{calls.push(['hurt',n,cause]);return Math.max(0,p.hp-n)},knock:p=>calls.push(['knock',p.id]),rise:p=>calls.push(['rise',p.id])})
 for(const [i,p] of m.state.players.entries())put(p,150+i*9,150)
 return {m,calls,a:m.state.players[0]}
}

test('solo matches have no knockdown',()=>{
 const {m}=squads(1,4),[,b,c]=m.state.players
 m.hit(b,500,c)
 assert.equal(b.hp,0);assert.ok(!b.down);assert.equal(m.state.alive,3);assert.equal(c.kills,1)
})

test('a squad member goes down, bleeds out, and the knocker gets the kill',()=>{
 const {m}=squads(2),bots=m.state.players.filter(p=>p.bot)
 const victim=bots.find(p=>p.team!==0),mate=bots.find(p=>p.team===victim.team&&p!==victim),rival=bots.find(p=>p.team!==0&&p.team!==victim.team)
 victim.armor=50
 // Hold the mate in place far away so nobody comes to help.
 const hold=()=>{mate.down=0;mate.hp=100;mate.next=Infinity;mate.route=[]}
 hold()
 assert.ok(m.hit(victim,500,rival))
 assert.equal(victim.down,1);assert.equal(victim.hp,100);assert.equal(victim.downBy,rival.id)
 assert.equal(m.state.alive,6);assert.equal(rival.kills,0);assert.equal(m.state.events.length,0)
 const at={x:victim.x,z:victim.z}
 let ticks=0
 while(victim.hp>0&&ticks++<800){hold();m.step()}
 assert.ok(ticks>=20*24&&ticks<=20*26,'about twenty five seconds: '+ticks)
 assert.deepEqual({x:victim.x,z:victim.z},at,'a downed bot stays put')
 assert.equal(rival.kills,1);assert.equal(m.state.alive,5)
 assert.deepEqual(m.state.events[0],{by:rival.id,id:victim.id,t:m.state.t})
})

test('a mate who stays close for six seconds revives; damage while down is final',()=>{
 const {m}=squads(2),bots=m.state.players.filter(p=>p.bot)
 const victim=bots.find(p=>p.team!==0),mate=bots.find(p=>p.team===victim.team&&p!==victim),rival=bots.find(p=>p.team!==0&&p.team!==victim.team)
 put(victim,0);put(mate,40)
 m.hit(victim,500,rival)
 assert.equal(victim.down,1)
 // The bot mate walks over on its own and stands by.
 let ticks=0
 while(victim.down&&ticks++<900)m.step()
 assert.equal(victim.down,0);assert.equal(victim.hp,30);assert.equal(victim.rescue,0)
 assert.ok(ticks<20*30,'reached and revived in '+ticks)
 assert.equal(m.state.alive,6)
 // Down again, then finished by another squad: that squad's shooter scores.
 m.hit(victim,500,rival);assert.equal(victim.down,1)
 const other=bots.find(p=>p.team!==victim.team&&p.team!==rival.team&&p.team!==0)||m.state.players[0]
 m.hit(victim,30,other);assert.equal(victim.hp,70,'no armour while down')
 m.hit(victim,500,other)
 assert.equal(victim.hp,0);assert.equal(other.kills,1);assert.equal(rival.kills,0)
})

test('when the last standing member falls the downed ones are out with them',()=>{
 const {m}=squads(3),bots=m.state.players.filter(p=>p.bot)
 const team=bots.find(p=>p.team!==0).team,[x,y,z]=bots.filter(p=>p.team===team),rival=bots.find(p=>p.team!==0&&p.team!==team)
 const teams=m.state.teams
 m.hit(x,500,rival);m.hit(y,500,rival)
 assert.deepEqual([x.down,y.down,m.state.alive],[1,1,9])
 m.hit(z,500,rival)
 assert.deepEqual([x.hp,y.hp,z.hp],[0,0,0])
 assert.equal(m.state.alive,6);assert.equal(rival.kills,3);assert.equal(m.state.teams,teams-1)
 assert.equal(m.state.places[team],teams)
})

test('a person is told when they go down and when they are back up',()=>{
 const {m,calls,a}=squads(2),mate=m.state.players.find(p=>p.team===a.team&&p!==a),rival=m.state.players.find(p=>p.team!==a.team)
 put(a,0);put(mate,1.2)
 mate.next=Infinity
 m.hit(a,500,rival)
 assert.deepEqual(calls.map(c=>c[0]),['hurt','knock']);assert.equal(a.down,1)
 for(let i=0;i<119;i++){mate.next=Infinity;mate.route=[];m.step()}
 assert.equal(a.down,1);assert.equal(a.rescue,119)
 assert.ok(!calls.some(c=>c[2]==='bleed'),'no bleeding while somebody helps')
 mate.next=Infinity;m.step()
 assert.equal(a.down,0);assert.equal(a.hp,30);assert.deepEqual(calls.at(-1),['rise','A'])
 // Alone and down: the bleed arrives as its own cause, once a second.
 m.hit(a,500,rival);put(mate,80)
 for(let i=0;i<20;i++){mate.next=Infinity;mate.route=[];m.step()}
 assert.deepEqual(calls.at(-1),['hurt',4,'bleed'])
})

test('a downed loadout cannot act, and gets up with what it carried',()=>{
 const s=loadout()
 s.take({plate:2,frag:1},'plate',2);s.take({frag:1},'frag',1);s.action('plate')
 s.hurt(500);assert.ok(s.eliminated)
 s.knock()
 assert.deepEqual([s.eliminated,s.down,s.hp,s.armor>0],[false,1,100,false])
 assert.equal(s.fire(),false);assert.equal(s.toss(),false);assert.equal(s.collect({ammo:5}),0)
 s.action('reload');s.action('heal');s.action('swap');assert.deepEqual([s.reload,s.heal,s.slot],[0,0,0])
 s.hurt(40);assert.equal(s.hp,60)
 s.rise(30);assert.deepEqual([s.down,s.hp,s.bag.frag,s.mag],[0,30,1,24])
 assert.ok(s.fire())
 s.knock();s.hurt(500);assert.ok(s.eliminated);s.rise(30);assert.equal(s.hp,0)
 assert.deepEqual(crawl({a:1,b:-1,run:true,jump:true,yaw:2}),{a:.3,b:-.3,run:false,jump:false,yaw:2})
})

test('the hit indicator points at the nearest shooter relative to the view',async()=>{
 const {bearing}=await import('../src/theatre.js')
 const at={x:10,z:10},near=(a,b)=>assert.ok(Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)))<1e-9,a+' '+b)
 assert.equal(bearing(at,0,[]),null)
 // Yaw zero looks down -Z: ahead is up, +X is to the right.
 near(bearing(at,0,[{x:10,z:0}]),0)
 near(bearing(at,0,[{x:20,z:10}]),Math.PI/2)
 near(bearing(at,0,[{x:10,z:20}]),Math.PI)
 near(bearing(at,0,[{x:0,z:10}]),-Math.PI/2)
 // Turning left by a quarter brings the +X shooter behind.
 near(bearing(at,Math.PI/2,[{x:20,z:10}]),Math.PI)
 near(bearing(at,Math.PI/2,[{x:0,z:10}]),0)
 // The closest shooter wins.
 near(bearing(at,0,[{x:10,z:-90},{x:14,z:10}]),Math.PI/2)
})
