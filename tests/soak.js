import assert from 'node:assert/strict'
import {simulation,ready} from '../src/physics.js'
import {clientSimulation} from '../src/client-physics.js'
import {city} from '../src/world.js'
await ready
const {solids,bounds}=city()
const sim=(process.env.POSE_CACHE==='1'?clientSimulation:simulation)(solids,bounds)
const trace=[]
let seed=961
const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
const moves=Array.from({length:3000},()=>[random()*2*Math.PI,random()>.6?8:4.5,random()<.4])
try{
  for(let pass=0;pass<2;pass++){
    let ticks=0
    for(const [a,v,jump] of moves){
      if(ticks%3600===0)sim.reset()
      for(let frame=0;frame<24;frame++){
        const last=sim.position()
        sim.tick(Math.sin(a)*v,Math.cos(a)*v,frame===0&&jump)
        const {x,y,z}=sim.position()
        assert.ok([x,y,z].every(Number.isFinite))
        assert.ok(y>=.86&&y<5,'outside vertical bounds at '+ticks)
        assert.ok(Math.abs(x)<17.65&&Math.abs(z)<21.65,'escaped roof '+[x,y,z,ticks])
        assert.ok(Math.hypot(x-last.x,z-last.z)<.17,'unexpected displacement')
        for(const [cx,cy,cz,w,h,d] of solids.slice(1)){
          const dx=Math.max(0,Math.abs(x-cx)-w/2),dz=Math.max(0,Math.abs(z-cz)-d/2)
          const dy=Math.max(0,Math.abs(y-cy)-h/2-.55)
          assert.ok(Math.hypot(dx,dy,dz)>.31,'penetration at '+ticks)
        }
        if(frame===23){
          const i=Math.floor(ticks/24)
          if(!pass)trace.push([x,y,z])
          else assert.deepEqual([x,y,z],trace[i])
        }
        ticks++
      }
    }
    console.log(ticks,'physics ticks completed, pass',pass+1)
  }
}finally{sim.dispose()}
