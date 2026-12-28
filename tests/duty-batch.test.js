import test from 'node:test'
import assert from 'node:assert/strict'
import {districtGame} from '../server/district-game.js'
import {blankState,snapshot,snapshotBatch} from '../src/duty.js'

test('one publication preserves team-only health, spectator sight and loot versions',()=>{
 const state=blankState()
 const player=(id,team,x,hp,more={})=>({id,team,x,y:2.345,z:0,yaw:.321,speed:4.567,hp,kills:1,...more})
 state.t=20;state.alive=4;state.teams=3;state.lootVersion=4
 state.players=[player('dead',0,-600,0),player('mate',0,0,73,{duck:true,shot:{x:4,y:5,z:6,t:17}}),
   player('near',1,239.99,27,{air:true,chute:true}),player('edge',2,240,88,{shot:{x:1,y:2,z:3,t:16}}),
   player('far',1,-700,44),player('out',2,1200,0)]
 state.places[0]=2;state.loot=[{id:9,x:2.1,y:3.2,z:-4.1,stock:{ammo:60}}]
 state.doors=[{open:true},{open:false}]
 const batch=snapshotBatch(state)
 const order=['far','dead','near','edge','mate','out']
 const full=Object.fromEntries(order.map((id,i)=>[id,batch(id,{ack:i},i%2?4:3)]))
 const cloned=structuredClone(full)
 for(const [i,id] of order.entries())assert.deepEqual(cloned[id],snapshot(state,id,{ack:i},i%2?4:3))
 for(const id of order){
   const me=state.players.find(p=>p.id===id),eyes=me.hp>0?me:state.players.find(p=>p.team===me.team&&p.hp>0)||me
   for(const [i,r] of full[id].players.entries()){
     const p=state.players[i],mate=p.team===me.team,known=mate||p.hp<=0||Math.hypot(p.x-eyes.x,p.z-eyes.z)<240
     if(!known)assert.deepEqual(r,[p.id,p.team,-1,p.kills])
     else {assert.equal(r.length,11);assert.equal(r[9],mate?p.hp:0)}
   }
 }
 assert.deepEqual(full.dead.players[1],[ 'mate',0,9,1,0,235,0,32,457,73,[400,500,600,17]])
 assert.equal(full.dead.players[2][2],7)
 assert.deepEqual(full.dead.players[3],['edge',2,-1,1])
 assert.equal(full.near.players[3][10],0)
 assert.equal(full.dead.loot,undefined)
 assert.deepEqual(full.far.loot,[[9,210,320,-410]])
 // Same public data is reused even through the worker's structured clone.
 assert.equal(cloned.dead.players[1],cloned.mate.players[1])
 assert.notEqual(cloned.dead.players[1],cloned.near.players[1])
 assert.equal(cloned.dead.doors,cloned.far.doors)
 assert.equal(cloned.far.loot,cloned.near.loot)
 state.t++;state.players[1].hp=45;state.players[1].x=24;state.lootVersion++
 const next=snapshotBatch(state)('dead',{},4)
 assert.equal(next.players[1][9],45);assert.equal(next.players[1][4],2400)
 assert.equal(next.players[1][10],0);assert.ok(next.loot)
 assert.equal(full.dead.players[1][9],73)
})

test('actual 16-human authority batch matches individual views including release',()=>{
 const ids=Array.from({length:16},(_,i)=>'P'+(i+1))
 const game=districtGame({ids,teams:ids.map((_,i)=>i>>2),size:4,area:208,seed:82,count:40})
 try{
   for(let i=0;i<100;i++){
     if(i===50)game.release(ids[4])
     game.step()
     const reports=game.reports(id=>id==='P1'?game.state.lootVersion:-1)
     assert.deepEqual(Object.keys(reports),ids.filter(id=>i<50||id!==ids[4]))
     const allRows=Object.values(reports).flatMap(r=>r.players)
     assert.ok(new Set(allRows).size<=120,'at most three visibility/health variants per player')
     for(const [id,r] of Object.entries(reports))
       assert.deepEqual(r,game.report(id,id==='P1'?game.state.lootVersion:-1))
   }
 }finally{game.close()}
})
