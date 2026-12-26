import test from 'node:test'
import assert from 'node:assert/strict'
import {match,clear,sight,waypoint,walls,coverDistance} from '../src/round.js'
import {pack,unpack} from '../src/wire.js'
test('routes clear every obstacle and low cover permits sight',()=>{
 for(const [x,z,w,d,h] of walls){
   const start={x,z:z-d-.65},end={x,z:z+d+.65}
   assert.equal(sight(start,end),h<1.2)
   assert.ok(clear(start)&&clear(end))
   for(let step=0;step<160;step++){
     const q=waypoint(start,end),dx=q.x-start.x,dz=q.z-start.z
     const n=Math.max(.2,Math.hypot(dx,dz))
     start.x+=dx*.2/n;start.z+=dz*.2/n
     assert.ok(clear(start))
     if(Math.hypot(start.x-end.x,start.z-end.z)<.001)break
   }
   assert.ok(Math.hypot(start.x-end.x,start.z-end.z)<.001)
 }
})
test('150 seeded solo and squad matches finish on all difficulty levels without escaping',()=>{
 const duration=[]
 let kills=0
 for(let skill=0;skill<3;skill++)for(let size=1;size<=5;size++)for(let seed=1;seed<=10;seed++){
   const count=Math.floor(10/size)*size
   const m=match({count,skill,size,seed}),s=m.state
   while(s.winner===null&&s.t<1200){
     m.step()
     if(s.t%10===0)assert.ok(s.players.every(clear))
   }
   assert.ok(s.winner>=0&&s.t<1200)
   assert.deepEqual([...new Set(s.players.filter(p=>p.hp).map(p=>p.team))],[s.winner])
   const end=s.t
   m.step();assert.equal(s.t,end)
   duration.push(end/20);kills+=s.players.reduce((sum,p)=>sum+p.kills,0)
 }
 assert.ok(kills>500)
 console.log({rounds:duration.length,minimum:Math.min(...duration),maximum:Math.max(...duration),kills})
})
test('manual and automatic parachutes, steering, damage, final zone and new match',()=>{
 const options={ids:['a','b'],count:2}
 const m=match(options),[a,b]=m.state.players
 a.x=0;a.z=0;b.x=5;b.z=18
 m.step({a:{open:true,dx:1}})
 assert.ok(a.chute&&a.x>0&&a.y>b.y&&!b.chute)
 for(let i=0;i<40;i++)m.step()
 assert.ok(b.chute)
 for(let i=0;i<120;i++)m.step()
 assert.ok(!a.chute&&!a.y&&!b.y)
 while(m.state.t<550)m.step()
 assert.ok(m.state.radius<18&&b.hp<100&&a.hp===100)
 while(m.state.winner===null&&m.state.t<1200)m.step()
 assert.equal(m.state.winner,0)
 const again=match(options)
 assert.equal(again.state.events.length,0)
 assert.equal(again.state.t,0);assert.ok(again.state.players.every(p=>p.y===26&&p.hp===100))
})
test('friendly fire, blocked fire and single-shot damage are authoritative',()=>{
 const m=match({ids:['a','b','c','d'],size:2,count:4})
 const [a,b,c,d]=m.state.players
 for(const p of [a,b,c,d])Object.assign(p,{x:-5,y:0})
 a.z=-4;b.z=-3;c.z=4;d.z=6
 m.step({a:{fire:true,yaw:0}})
 assert.equal(c.hp,100);assert.equal(b.hp,100)
 for(const p of [a,b,c,d])p.x=0
 for(let i=0;i<4;i++)m.step({a:{fire:true,yaw:0}})
 assert.equal(c.hp,74);assert.equal(d.hp,100);assert.equal(b.hp,100)
 const s=unpack(JSON.parse(JSON.stringify(pack(m.state))))
 assert.equal(s.players[2].hp,74);assert.equal(s.players[0].ammo,22)
})
test('deathmatch and free for all respawn and stop at score or time',()=>{
 for(const mode of ['TDM','FFA']){
   const m=match({mode})
   let respawn=false
   for(let i=0;i<2400&&m.state.winner===null;i++){
     m.step()
     respawn||=m.state.players.some(p=>p.respawn&&p.hp)
   }
   assert.ok(respawn&&m.state.winner!==null)
   assert.ok(m.state.t===2400||Math.max(...Object.values(m.state.scores))>=12)
 }
})
test('real bots leave every cover corner and regain sight at each decision cadence',()=>{
 for(let skill=0;skill<3;skill++)for(const [x,z,w,d] of walls){
   const m=match({count:2,ids:['player'],skill})
   const [p,q]=m.state.players
   Object.assign(p,{x,y:0,z:z-d-.65})
   Object.assign(q,{x,y:0,z:z+d+.65})
   for(let step=0;step<190&&!sight(p,q);step++)m.step()
   assert.ok(sight(p,q),JSON.stringify({skill,x,z,q}))
 }
})
import {quay} from '../src/quay.js'
test('street props merge into a single valid render mesh',()=>{
 const mesh=quay()
 assert.ok(mesh.geometry.attributes.position.count>1000)
 assert.equal(mesh.geometry.attributes.position.count,mesh.geometry.attributes.color.count)
 assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite))
 mesh.geometry.dispose();mesh.material.dispose()
})
test('aim and tracers stop exactly at the nearest high cover from either side',()=>{
 const origin={x:0,z:0}
 assert.equal(coverDistance(origin,-1,0,50),3.5)
 assert.equal(coverDistance({x:-9,z:0},1,0,50),2.5)
 assert.equal(coverDistance(origin,-1,0,3),Infinity)
 assert.equal(coverDistance(origin,0,-1,50),Infinity)
 assert.equal(coverDistance(origin,0,-1,50,.4),7.6)
 assert.equal(coverDistance({x:-5,z:4},0,-1,50),3)
 assert.equal(coverDistance({x:5,z:-3},0,-1,50),2)
 assert.equal(coverDistance({x:-3.5,z:1},-1,0,50),0)
 const m=match({ids:['a','b'],count:2,mode:'FFA'})
 const [a,b]=m.state.players
 Object.assign(a,origin);Object.assign(b,{x:-9,z:0,shield:0})
 m.step({a:{fire:true,yaw:-Math.PI/2}})
 assert.equal(b.hp,100);assert.equal(a.shot.x,-3.5)
})
