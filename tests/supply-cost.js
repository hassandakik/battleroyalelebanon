// CPU-only diagnostic with actual seeded map cases and actual supply meshes.
// No renderer or physical GPU. The fallback is the parent's unchanged
// theatre membership loop, factored into a function solely for comparison.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import * as T from 'three/webgpu'
import {range} from '../src/range.js'
import * as theatre from '../src/theatre.js'
import {districtGame} from '../server/district-game.js'
function prior(combat,state){
 const crates=new Map();let version=-2;const known=new Set()
 return ()=>{
   for(const [c,box] of crates)if(!combat.crates.includes(box)){
     const i=state.loot.indexOf(c)
     if(i>=0){state.loot.splice(i,1);state.lootVersion++}
   }
   for(const box of combat.crates)if(!known.has(box)){
     const c={id:-1-state.lootVersion,x:box.x,y:box.y,z:box.z,stock:box.stock}
     known.add(box);crates.set(c,box);state.loot.push(c);state.lootVersion++
   }
   if(version===state.lootVersion)return
   version=state.lootVersion
   const live=new Set(state.loot)
   for(const c of state.loot)if(!crates.has(c)){const box=combat.add(c.x,c.y,c.z,c.stock);known.add(box);crates.set(c,box)}
   for(const [c,box] of crates)if(!live.has(c)){combat.remove(box);crates.delete(c)}
 }
}
const game=districtGame({ids:['P1'],teams:[0],size:1,area:208,seed:82,count:40})
const state=game.state,p={x:0,y:1,z:0},scene=new T.Scene(),camera=new T.PerspectiveCamera(70,1,.1,420)
const sim={position:()=>p,ray:()=>Infinity,grounded:()=>true,vaulting:()=>false,crouched:()=>false,support:()=>({height:0})}
const combat=range(scene,sim,true,()=>{})
combat.engage({cast:()=>null})
const sync=theatre.syncSupplies?theatre.syncSupplies(combat,state,true):prior(combat,state)
const hash=createHash('sha256'),syncTimes=[],drawTimes=[]
let attached=0,visible=0,peakAttached=0
try{
 sync()
 const initial=state.loot.length
 for(let i=0;i<3600;i++){
   // Reproduce the membership changes of pickups/drops from either owner;
   // do not time the test driver. Stock values and IDs are hashed.
   if(i%61===0){
     const j=i%state.loot.length
     state.loot.splice(j,1);state.lootVersion++
     combat.add(Math.sin(i*.19)*940,2,Math.cos(i*.13)*940,{ammo:12})
   }
   if(i%71===0&&combat.crates.length)combat.remove(combat.crates[i%combat.crates.length])
   const start=performance.now();sync();syncTimes.push(performance.now()-start)
   assert.equal(combat.crates.length,state.loot.length)
   if(i%3)continue
   camera.position.set(Math.sin(i*.013)*970,4,Math.cos(i*.009)*970)
   camera.rotation.y=i*.031
   const enabled=i%150!==0
   const render=performance.now()
   combat.render(camera,null,enabled)
   scene.updateMatrixWorld()
   drawTimes.push(performance.now()-render)
   const drawn=combat.crates.filter(c=>c.object.visible&&c.object.parent===scene)
   for(const q of drawn){
     const {geometry:g,material:m,matrixWorld}=q.object
     hash.update(JSON.stringify([q.x,q.y,q.z,q.stock,matrixWorld.toArray(),m.vertexColors,m.metalness,m.roughness,q.object.castShadow,q.object.receiveShadow]))
     hash.update(Buffer.from(g.index.array.buffer,g.index.array.byteOffset,g.index.array.byteLength))
   }
   hash.update(JSON.stringify(state.loot))
   const n=combat.crates.filter(q=>q.object.parent===scene).length
   attached+=n;visible+=drawn.length;peakAttached=Math.max(peakAttached,n)
 }
 console.log(JSON.stringify({initial,final:state.loot.length,syncs:syncTimes.length,frames:drawTimes.length,syncMs:syncTimes.reduce((n,v)=>n+v,0),
   renderMatrixMs:drawTimes.reduce((n,v)=>n+v,0),attached,visible,peakAttached,digest:hash.digest('hex')}))
}finally{game.close()}
