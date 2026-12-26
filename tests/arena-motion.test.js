import {arenaMotion} from '../src/arena-motion.js'
import test from 'node:test'
import assert from 'node:assert/strict'

test('offline rendering interpolates positions without delaying hits, aim, or touchdown',()=>{
 const m=arenaMotion()
 const a={x:0,y:1,z:0,yaw:0,hp:100,id:1},b={...a,id:2,yaw:Math.PI-.1}
 const state={players:[a,b],mode:'FFA',t:10}
 m.remember(state)
 Object.assign(a,{x:.2,y:0,yaw:2,hp:74})
 Object.assign(b,{z:.1,y:.6,yaw:-Math.PI+.1})
 const scene=m.sample(state,a,.5),[p,q]=scene.players
 assert.deepEqual([p.x,p.y,p.yaw,p.hp],[.1,0,2,74])
 assert.deepEqual([q.z,q.y],[.05,.8])
 assert.ok(Math.abs(q.yaw-Math.PI)<1e-6)
 assert.equal(a.x,.2)
 assert.equal(b.y,.6)
 b.shot={t:10}
 assert.equal(m.sample(state,a,.6).players[1].yaw,b.yaw)
 assert.equal(m.sample(state,a,.8).players[0],p)
 m.reset()
 assert.equal(m.sample(state,a,.2),state)
})
test('room renders never blend dead players, teleports, roster changes or new rounds',()=>{
 const m=arenaMotion()
 const p={id:1,hp:100,x:1,y:0,z:0,yaw:0}
 const s={players:[p]}
 for(const changes of [{hp:0},{id:2},{x:-3},{y:26}]){
   assert.deepEqual(m.sample(s,p,.4,[{...p,x:0,...changes}]).players[0],p)
 }
 assert.equal(m.sample(s,p,-.1,[{...p,x:0}]).players[0].x,0)
 assert.equal(m.sample(s,p,.5,null),s)
 assert.equal(m.sample(s,p,1.2,[p]),s)
 assert.equal(m.sample({...s,winner:1},p,.1,[p]).players[0],p)
})
