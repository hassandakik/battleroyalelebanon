import test from 'node:test'
import assert from 'node:assert/strict'
import {districtRadar} from '../src/district-radar.js'

// Records every drawing call, and where each point lands on the canvas.
globalThis.Path2D??=class{arc(){}moveTo(){}lineTo(){}}
function surface(){
 const calls=[],stack=[]
 let m=[1,0,0,1,0,0]
 const at=(x,y)=>[m[0]*x+m[2]*y+m[4],m[1]*x+m[3]*y+m[5]]
 const g=new Proxy({
   save(){stack.push(m.slice())},restore(){m=stack.pop()},
   translate(x,y){m=[m[0],m[1],m[2],m[3],...at(x,y)]},
   rotate(a){const c=Math.cos(a),s=Math.sin(a);m=[m[0]*c+m[2]*s,m[1]*c+m[3]*s,m[2]*c-m[0]*s,m[3]*c-m[1]*s,m[4],m[5]]}
 },{
   get(own,key){
     return (...args)=>{
       const point=['arc','moveTo','lineTo','fillText','strokeText'].includes(key)?at(...(key.endsWith('Text')?args.slice(1,3):args.slice(0,2))).map(v=>Math.round(v*1e3)/1e3):null
       calls.push({key,args,point,angle:Math.atan2(m[1],m[0])})
       return own[key]?.(...args)
     }
   },
   set(){return true}
 })
 return {g,calls,balanced:()=>stack.length===0&&m.every((v,i)=>Math.abs(v-[1,0,0,1,0,0][i])<1e-9)}
}
const zone={x:40,z:0,r:120,to:{x:120,z:40,r:55}}
const draw=(yaw,turned,marks=[],ring=zone,scale=2)=>{
 const s=surface()
 districtRadar(s.g,{x:0,z:0},yaw,ring,marks,scale,Math.PI/6,{start:{x:-100,z:-80},end:{x:200,z:110}},turned)
 return s
}
const near=(a,b,slack=.01)=>Math.abs(a[0]-b[0])<slack&&Math.abs(a[1]-b[1])<slack

test('north up is drawn exactly as before when the map does not turn',()=>{
 for(const yaw of [0,1.21,-2.17]){
   const plain=surface(),off=surface()
   const args=[{x:3,z:-4},yaw,zone,[{x:70,z:-80,color:'#41ffe2'},{x:-260,z:200,color:'#ffe14d'}],2,.35,{start:{x:-100,z:-80},end:{x:200,z:110}}]
   districtRadar(plain.g,...args);districtRadar(off.g,...args,false)
   assert.deepEqual(plain.calls,off.calls)
   assert.ok(plain.balanced())
   const n=plain.calls.find(c=>c.key==='fillText')
   assert.deepEqual(n.point,[128,41],'N at the top')
   // The view sector points along the heading and the arrow turns with it.
   const sector=plain.calls.find(c=>c.key==='arc'&&c.args[2]===86)
   assert.ok(Math.abs((sector.args[3]+sector.args[4])/2-(-Math.PI/2-yaw))<1e-9)
   assert.ok(Math.abs(plain.calls.filter(c=>c.key==='rotate').at(-1).args[0]+yaw)<1e-9)
 }
})
test('turned with the player, the view points up and the compass turns about the centre',()=>{
 for(const yaw of [0,Math.PI/2,1.21,-2.17]){
   const s=draw(yaw,true)
   assert.ok(s.balanced(),'every save is restored')
   const sector=s.calls.find(c=>c.key==='arc'&&c.args[2]===86)
   assert.ok(Math.abs((sector.args[3]+sector.args[4])/2+Math.PI/2)<1e-9,'the sector faces up')
   // The player arrow is drawn unturned: its tip is straight above the centre.
   const tip=s.calls.filter(c=>c.key==='moveTo').at(-1)
   assert.ok(near(tip.point,[128,113]),'arrow tip '+tip.point)
   // N sits where north has turned to, and its letter stays upright.
   const n=s.calls.find(c=>c.key==='fillText')
   assert.ok(Math.abs(n.angle)<1e-9,'upright letter')
   assert.ok(near(n.point,[128+95*Math.sin(yaw),128+8-95*Math.cos(yaw)]),'N at '+n.point)
 }
 // Facing east (yaw −90°), north is on the left of the map.
 const east=draw(-Math.PI/2,true).calls.find(c=>c.key==='fillText')
 assert.ok(east.point[0]<40&&Math.abs(east.point[1]-136)<.01)
})
test('marks, ring arrows and edge chevrons turn with the map',()=>{
 // Facing west (yaw +90°): something west of the player is ahead, so up.
 const yaw=Math.PI/2
 const marks=[{x:-60,z:0,color:'#4dff88',r:6},{x:0,z:-400,color:'#41ffe2'}]
 const s=draw(yaw,true,marks,{x:-500,z:0,r:50,to:{x:-500,z:0,r:20}})
 const dot=s.calls.find(c=>c.key==='arc'&&c.args[2]===6)
 assert.ok(near(dot.point,[128,98]),'a buy station 60 m west is 30 px up: '+dot.point)
 // A squad mate far to the north is off the map: its chevron sits at the right edge.
 const chevron=s.calls.find(c=>c.key==='moveTo'&&c.args[0]===121)
 assert.ok(near(chevron.point,[249,128]),'chevron '+chevron.point)
 // The arrow to the ring far in the west points up.
 const shaft=s.calls.find(c=>c.key==='moveTo'&&c.args[0]===19)
 assert.ok(near(shaft.point,[128,109]),'ring arrow '+shaft.point)
 // The same scene with north up keeps west on the left.
 const flat=draw(yaw,false,marks,{x:-500,z:0,r:50,to:{x:-500,z:0,r:20}})
 assert.ok(near(flat.calls.find(c=>c.key==='arc'&&c.args[2]===6).point,[98,128]))
 assert.ok(near(flat.calls.find(c=>c.key==='moveTo'&&c.args[0]===121).point,[128,7]))
})
