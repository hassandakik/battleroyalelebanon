import {canvasStub} from './canvas-stub.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {district} from '../src/district.js'
import {field} from '../src/field.js'
import {royale} from '../src/royale.js'
globalThis.document={createElement:canvasStub}
const level=district(0),grid=field(level.site.ground,level.solids,level.site.base)
const doors=()=>level.doors.map(d=>({...d,open:false}))
const flat=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const home=grid.center(grid.open[Math.floor(grid.open.length/2)])
const land=(m,p,at=home)=>m.sync(p.id,{air:false,boarded:false,chute:false,x:at.x,y:grid.ground(at.x,at.z),z:at.z,speed:0})
// One seeded match with a person who lands in the middle and then stands
// still. Returns a digest of everything that decides the match, taken every
// five seconds.
function play(seed,size,ticks,each=()=>{},more={}){
 const m=royale({field:grid,count:12,size,seed,doors:doors(),humans:[{id:'You'}],...more})
 const me=m.get('You'),hash=createHash('sha256')
 while(m.state.t<ticks&&m.state.winner===null){
   if(m.state.t===60)land(m,me)
   each(m,me)
   m.step()
   if(m.state.t%100===0)hash.update(JSON.stringify([m.state.t,m.state.alive,m.state.zone,m.state.lootVersion,m.state.events.length,m.state.bombs.length,
     m.state.players.map(p=>[p.id,Math.round(p.x*1e3),Math.round(p.y*1e3),Math.round(p.z*1e3),Math.round(p.hp),p.kills,p.down||0,p.heal||0,!!p.ride,p.armor,p.med,p.target?.id||''])]))
 }
 return {m,me,digest:hash.digest('hex')}
}
// Recorded from the rules as they were before quick calls existed (with the
// later weapons and bot buying, which came in beside them), and again on the
// maps with the later buildings and landmarks. A match in which nobody calls
// must still play out move for move like this. Bots that take the later
// fittings and fire grenades change every match, so these are played with
// that gear switched off: the older rules still give the older numbers.
const golden={
 '961/2':'0888bd70d44a49defeea8a8f767a7f76bb7d27eca72561d10feb76af65fedae1',
 '7/4':'104eb2538bd4cce35f7f848445d591636fd05e9e267199470717518c898b1f6f',
 '5/1':'ed884d9c48b744413c8cef5e98d72f2e0abb4afc01ba7298add0753885d17812',
 '2024/3':'713b346f5092ec51df7a4c20a8998361385ed026b7d70c44d734aef464b0dbb5',
 '31/2':'292c1961b86a7c0287c1239f5ee873c49632ec062c6d9a5938c130d1791a06b1',
 '88/4':'124750fb6719a704b488749a78e59bc11d0ec897ff5f1b63422da09b6265d51a',
 '1234/2':'6b7f492f41b66ddff19afdaedfbb7dc5c19156bd619eb8aa50d3413f1edc2258',
 '409/3':'05e150048ddc32e7fffc554ba521732b4803600f841333be9d14490cfe4c8460',
}
test('a match in which nobody makes a call plays out exactly as before',()=>{
 for(const [seed,size] of [[961,2],[7,4],[5,1],[2024,3],[31,2],[88,4],[1234,2],[409,3]]){
   const {digest,m}=play(seed,size,20*240,()=>{},{extras:false})
   assert.ok(m.state.events.length>3,'the match was fought')
   if(process.env.RECORD)console.log(` '${seed}/${size}':'${digest}',`)
   else assert.equal(digest,golden[seed+'/'+size],'seed '+seed+' squads of '+size)
 }
})
// A squad of one person and bots standing together near the middle, with the
// rival squad far off and idle, so only the call under test moves anybody.
function squad(size=3){
 const m=royale({field:grid,count:size*2,size,seed:5,doors:doors(),humans:[{id:'You'}]})
 const me=m.get('You'),mates=m.state.players.filter(p=>p.team===me.team&&p!==me),rivals=m.state.players.filter(p=>p.team!==me.team)
 const put=(p,x,z)=>Object.assign(p,{air:false,boarded:false,chute:false,x,y:grid.ground(x,z),z,speed:0,route:[],target:null})
 put(me,home.x,home.z)
 for(const [i,p] of mates.entries())put(p,home.x+6+i*3,home.z+5)
 for(const [i,p] of rivals.entries()){put(p,home.x+230+i*4,home.z+230);p.wait=1e9}
 // The first ring stays open for the whole test.
 m.state.zone.until=1e9
 // Nothing lies about to be fetched either.
 m.state.loot.length=0
 const run=n=>{for(let i=0;i<n;i++)m.step()}
 return {m,me,mates,rivals,run,put,spot:(dx,dz)=>grid.center(grid.closest(home.x+dx,home.z+dz))}
}
test('a call is the latest one from a living person in a squad, and nothing else',()=>{
 const {m,me,mates,rivals}=squad()
 assert.deepEqual(m.state.calls,{})
 assert.equal(m.call(mates[0],'follow'),false,'a bot cannot call')
 assert.equal(m.call(me,'dance'),false,'only the four known calls')
 assert.equal(m.call(null,'follow'),false)
 assert.deepEqual(m.state.calls,{})
 assert.equal(m.call(me,'hold'),true)
 assert.deepEqual(m.state.calls[me.team],{by:'You',kind:'hold',t:m.state.t,until:m.state.t+800,x:me.x,z:me.z})
 assert.equal(m.call(me,'follow'),false,'not twice inside a second')
 for(let i=0;i<20;i++)m.step()
 assert.equal(m.call(me,'attack',{x:me.x+40,z:me.z-10}),true)
 assert.equal(m.state.calls[me.team].kind,'attack');assert.equal(m.state.calls[me.team].x,me.x+40)
 for(let i=0;i<20;i++)m.step()
 assert.equal(m.call(me,'attack',{x:NaN,z:3}),true,'a point that is not a place falls back to the caller')
 assert.equal(m.state.calls[me.team].x,me.x)
 assert.equal(m.state.calls[rivals[0].team],undefined,'a call belongs to one squad')
 me.hp=0
 assert.equal(m.call(me,'regroup'),false,'the dead cannot call')
 // Solo matches have no squad to call.
 const solo=royale({field:grid,count:4,size:1,seed:5,doors:doors(),humans:[{id:'You'}]})
 assert.equal(solo.call(solo.get('You'),'follow'),false)
})
test('making a call draws from no seeded sequence',()=>{
 const a=squad(),b=squad()
 a.m.call(a.me,'attack',{x:a.me.x+30,z:a.me.z})
 for(let i=0;i<8;i++)assert.equal(a.m.random(),b.m.random())
 // A call nobody can answer leaves the whole match as it was.
 const plain=play(31,2,20*120)
 const called=play(31,2,20*120,(m,me)=>{if(m.state.t===400){me.hp=0;m.call(me,'follow');me.hp=100}})
 assert.equal(called.digest,plain.digest)
 // One that is answered changes the match from then on, as it should.
 const led=play(31,2,20*120,(m,me)=>{if(m.state.t===400)m.call(me,'attack',{x:me.x+60,z:me.z+20})})
 assert.ok(led.m.state.calls[led.me.team])
})
test('"Follow me" keeps the bots close as the caller moves',()=>{
 const {m,me,mates,run,put,spot}=squad()
 m.call(me,'follow');run(160)
 for(const p of mates)assert.ok(flat(p,me)<8.5,p.id+' stands '+flat(p,me).toFixed(1)+' m away')
 const far=spot(45,-30)
 put(me,far.x,far.z);run(400)
 for(const p of mates)assert.ok(flat(p,me)<8.5,p.id+' came along: '+flat(p,me).toFixed(1)+' m')
 assert.ok(flat(mates[0],mates[1])>.5,'each keeps its own side')
})
test('"Hold here" keeps them at the spot until the call runs out',()=>{
 const {m,me,mates,run,put,spot}=squad()
 const post={x:me.x,z:me.z},far=spot(60,40)
 m.call(me,'hold');run(120)
 put(me,far.x,far.z);run(400)
 for(const p of mates){
   assert.ok(flat(p,post)<4,p.id+' holds: '+flat(p,post).toFixed(1)+' m from the post')
   assert.ok(flat(p,me)>40,'and did not follow')
 }
 // After forty seconds they go back to staying with their leader.
 run(800)
 for(const p of mates)assert.ok(flat(p,me)<25,p.id+' rejoined: '+flat(p,me).toFixed(1)+' m')
})
test('"Attack where I look" sends them to the point',()=>{
 const {m,me,mates,run,spot}=squad()
 const aim=spot(55,-45)
 m.call(me,'attack',aim);run(500)
 for(const p of mates)assert.ok(flat(p,aim)<12,p.id+' reached the point: '+flat(p,aim).toFixed(1)+' m')
 assert.ok(flat(me,aim)>60,'the caller stayed behind')
})
test('"Regroup" brings them right in, and to a caller who is down',()=>{
 const {m,me,mates,run,put,spot}=squad()
 const far=spot(-50,35)
 put(me,far.x,far.z)
 m.call(me,'regroup');run(420)
 for(const p of mates)assert.ok(flat(p,me)<5.5,p.id+' regrouped: '+flat(p,me).toFixed(1)+' m')
 // Down and far beyond where bots normally notice: the call still brings help.
 const b=squad(),away=b.spot(70,-60)
 b.put(b.me,away.x,away.z);b.m.down('You')
 assert.ok(b.me.down,'the caller is down')
 assert.equal(b.m.call(b.me,'regroup'),true,'and can still call')
 b.run(20);assert.ok(b.mates.some(p=>p.goal===b.me),'somebody sets out at once')
 b.run(700)
 assert.ok(!b.me.down&&b.me.hp>0,'and was revived')
})
test('the ring and a downed mate still come first',()=>{
 // An order to a point outside the ring is not followed.
 const a=squad(),z=a.m.state.zone
 Object.assign(z,{x:home.x,z:home.z,r:40});z.to={x:home.x,z:home.z,r:40}
 const out=a.spot(85,0)
 a.m.call(a.me,'attack',out);a.run(400)
 for(const p of a.mates){
   assert.ok(flat(p,z)<=z.r+.01,p.id+' stayed in the ring')
   assert.ok(flat(p,out)>30,p.id+' did not walk out to the point')
 }
 // Bots told to hold are not left outside when the ring moves off them.
 const b=squad(),ring=b.m.state.zone
 b.m.call(b.me,'hold');b.run(60)
 const inner=b.spot(90,0)
 Object.assign(ring,{x:inner.x,z:inner.z,r:30});ring.to={x:inner.x,z:inner.z,r:30}
 b.put(b.me,inner.x,inner.z)
 b.run(600)
 for(const p of b.mates)assert.ok(flat(p,ring)<=ring.r+.01,p.id+' left the post for the ring: '+flat(p,ring).toFixed(1))
 // A mate who goes down nearby is revived before the attack order is carried on.
 const c=squad(),[first,second]=c.mates
 c.m.call(c.me,'attack',c.spot(60,-40))
 c.m.down(first.id);assert.ok(first.down)
 c.run(20);assert.equal(second.goal,first,'the standing bot turns to the one who fell')
 c.run(400)
 assert.ok(!first.down&&first.hp>0,first.id+' was revived')
})
test('a call ends with its caller',()=>{
 const {m,me,mates,run,put,spot}=squad()
 const post={x:me.x,z:me.z},far=spot(60,40)
 m.call(me,'hold');run(100)
 put(me,far.x,far.z);run(100)
 for(const p of mates)assert.ok(flat(p,post)<4)
 // The caller hands over to a bot: the order no longer binds anybody.
 m.release('You');run(500)
 assert.ok(mates.some(p=>flat(p,post)>6),'the squad moved on')
})
// The wire format, the command whitelist and the room server.
const {snapshot,restore,blankState}=await import('../src/duty.js')
const {valid}=await import('../src/orders.js')
const {calls,callTicks,callNames,called,callKey}=await import('../src/calls.js')
test('the call travels to the caller\'s squad only, and old snapshots still read',()=>{
 const {m,me,mates,rivals,run}=squad()
 const before=snapshot(m.state,'You',{},-1)
 assert.equal('call' in before,false,'nothing is added until somebody calls')
 m.call(me,'attack',{x:me.x+12.345,z:me.z-3});run(3)
 const mine=snapshot(m.state,mates[0].id,{},-1),theirs=snapshot(m.state,rivals[0].id,{},-1)
 assert.deepEqual(mine.call,['You',2,m.state.t-3,Math.round((me.x+12.345)*100),Math.round((me.z-3)*100)])
 assert.equal('call' in theirs,false)
 assert.deepEqual(Object.keys(mine).filter(k=>!(k in before)),['call'],'appended, nothing else changed')
 // Read back by a squad mate's browser.
 const seen=blankState()
 restore(seen,structuredClone(mine),mates[0].id)
 assert.deepEqual(seen.calls[me.team],{by:'You',kind:'attack',t:m.state.t-3,x:Math.round((me.x+12.345)*100)/100,z:Math.round((me.z-3)*100)/100,until:Infinity})
 // A snapshot from before calls existed, or one with a kind this build does not know, leaves none.
 restore(seen,structuredClone(before),mates[0].id);assert.equal(seen.calls[me.team],undefined)
 restore(seen,{...structuredClone(mine),call:['You',9,1,0,0]},mates[0].id);assert.equal(seen.calls[me.team],undefined)
 const fresh=blankState();restore(fresh,structuredClone(before),'You');assert.equal(fresh.calls?.[me.team],undefined)
 // It leaves the wire when it runs out.
 run(callTicks.attack)
 assert.equal('call' in snapshot(m.state,mates[0].id,{},-1),false)
})
test('the four calls and the squad marker are whitelisted commands and nothing else is',()=>{
 assert.deepEqual(calls,['follow','hold','attack','regroup','go'])
 const command=k=>({n:1,a:0,b:0,y:0,f:0,k})
 for(const kind of calls){
   assert.equal(valid(command([callKey(kind)])),true,kind)
   assert.equal(called(callKey(kind)),kind)
   assert.ok(callTicks[kind]>=400&&callTicks[kind]<=1200,'a call lasts a limited time')
   assert.match(callNames[kind][0],/^[A-Z][A-Za-z ]+$/);assert.match(callNames[kind][1],/^[\u0600-\u06FF ]+$/)
 }
 for(const bad of ['call:dance','call:','call','call:follow ','CALL:follow'])assert.equal(valid(command([bad])),false,bad)
 assert.equal(called('call:dance'),null);assert.equal(called('reload'),null);assert.equal(called(undefined),null)
})
test('the room server takes a call as a command and shows it to the squad',async()=>{
 const {districtGame}=await import('../server/district-game.js')
 const game=districtGame({ids:['P1','P2','P3'],teams:[0,0,1],size:3,area:0,seed:9,count:9})
 try{
   for(let i=0;i<5;i++)game.step()
   assert.equal(game.report('P2',-1).call,undefined)
   game.receive('P1',{commands:[{n:1,a:0,b:0,y:0,f:0,k:['call:hold']}]})
   game.step()
   const p1=game.state.players.find(p=>p.id==='P1'),seen=game.report('P2',-1).call
   assert.deepEqual(seen.slice(0,2),['P1',1])
   assert.ok(Math.abs(seen[3]/100-p1.x)<3&&Math.abs(seen[4]/100-p1.z)<3,'at the caller\'s place')
   assert.equal(game.report('P3',-1).call,undefined,'the rival squad is not told')
   assert.equal(game.report('P1',-1).call[0],'P1','the caller sees it confirmed')
   // Anything but the four calls is refused whole.
   assert.throws(()=>game.receive('P1',{commands:[{n:2,a:0,b:0,y:0,f:0,k:['call:dance']}]}),/Invalid commands/)
   // The latest call replaces it, and an aimed attack lands along the look.
   for(let i=0;i<25;i++)game.step()
   game.receive('P2',{commands:[{n:1,a:0,b:0,y:0,f:0,k:['call:attack'],d:[1,0,0]}]})
   game.step()
   const next=game.report('P1',-1).call
   assert.deepEqual(next.slice(0,2),['P2',2])
 }finally{game.close()}
})
test('the nearest bot answers a new call once',async()=>{
 const {chatter,lines}=await import('../src/chatter.js')
 const me={id:'You',team:0,hp:100,x:0,z:0,kills:0}
 const bot=(id,team,x)=>({id,team,bot:true,hp:100,x,z:0,kills:0,down:0,heal:0,shot:null,ride:false,air:false})
 for(const kind of calls){
   const c=chatter(),near=bot('Rami',0,4),far=bot('Nour',0,30),foe=bot('Dana',1,2),all=[me,near,far,foe]
   c.hear(all,me,me,0,{})
   assert.equal(c.hear(all,me,me,1,{}),null)
   const call={by:'You',kind,t:1}
   const line=c.hear(all,me,me,2,{call})
   assert.equal(line.kind,kind);assert.equal(line.id,'Rami');assert.equal(line.mate,true)
   assert.ok(lines[kind].some(([en,ar])=>en===line.text&&ar===line.ar))
   assert.equal(c.hear(all,me,me,3,{call}),null,'answered once')
   assert.equal(c.hear(all,me,me,200,{call:{by:'You',kind,t:150}}).id,'Rami','and again for the next call')
 }
 // Nobody able to act on it: no answer. A bot that just spoke still answers.
 const c=chatter(),down={...bot('Rami',0,4),down:1}
 c.hear([me,down],me,me,0,{});assert.equal(c.hear([me,down],me,me,1,{call:{by:'You',kind:'follow',t:1}}),null)
 const d=chatter(),m=bot('Rami',0,4)
 d.hear([me,m],me,me,0,{});m.kills=1;assert.equal(d.hear([me,m],me,me,1,{}).kind,'kill')
 assert.equal(d.hear([me,m],me,me,2,{call:{by:'You',kind:'hold',t:2}}).kind,'hold')
})
