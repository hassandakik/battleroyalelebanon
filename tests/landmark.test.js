// Landmarks of our own: where they stand, which can be climbed, what waits at
// the top and who leaves them alone. HOUSES=all climbs every one of them.
import test from 'node:test'
import assert from 'node:assert/strict'
import {places} from '../src/geo.js'
import {district} from '../src/district.js'
import {field} from '../src/field.js'
import {covers} from '../src/indoors.js'
import {ready,simulation} from '../src/physics.js'
import {royale} from '../src/royale.js'
import {reachable} from '../src/drill.js'
import {parking} from '../src/parking.js'
import {helipads} from '../src/helipad.js'
import {vehicle,drive,overlaps} from '../src/motor.js'
import {sets} from '../src/landmark.js'
await ready
const every=process.env.HOUSES==='all'
const levels=places.map((_,i)=>district(i,undefined,false))
const grids=levels.map(l=>field(l.site.ground,l.solids,l.site.base))
const flat=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const on=(m,p,pad=0)=>p.x>m.x0-pad&&p.x<m.x1+pad&&p.z>m.z0-pad&&p.z<m.z1+pad
const shut=i=>levels[i].doors.map(d=>({...d,open:false}))

test('every district has landmarks of the set that suits it, on a sequence of their own',()=>{
 const count={}
 let climbed=0
 for(const [i,g] of grids.entries()){
   const name=places[i].name,kinds=sets[places[i].style].map(f=>f.name)
   assert.ok(g.marks.length>=1&&g.marks.length<=3,name+': '+g.marks.length)
   // Each kind once, in the order of its set.
   const here=g.marks.map(m=>m.kind)
   assert.deepEqual(here,kinds.filter(k=>here.includes(k)),name)
   for(const m of g.marks)count[m.kind]=(count[m.kind]||0)+1
   climbed+=g.perches.length
   // They are the last solids of the map: everything before them is as it was.
   const solids=levels[i].solids,first=solids.findIndex(b=>b.mark)
   assert.ok(solids.slice(first).every(b=>!b[7]&&!b.house),name+': only landmarks after the first one')
   // Built twice, a district is the same.
   const again=field(levels[i].site.ground,district(i,undefined,false).solids,levels[i].site.base)
   assert.deepEqual(again.marks,g.marks);assert.deepEqual(again.open,g.open)
   // No route touches one.
   for(const m of g.marks)for(let x=m.x0;x<=m.x1;x+=.5)for(let z=m.z0;z<=m.z1;z+=.5)assert.ok(!g.walkable(x,z),name+' '+m.kind+' on the grid at '+[x,z])
 }
 console.log(count,{climbed})
 for(const kind of ['lookout','watertower','lighthouse','gateway','mast','fountain'])assert.ok(count[kind]>=4,kind+': '+count[kind])
 assert.ok(climbed>=20,'with a way up: '+climbed)
 // Lighthouses stand on coastal maps only and masts in the hills.
 for(const [i,g] of grids.entries())for(const m of g.marks){
   if(m.kind==='lighthouse')assert.ok(['coast','port'].includes(places[i].style))
   if(m.kind==='mast')assert.equal(places[i].style,'ridge')
 }
 assert.ok(Math.max(...levels.map(l=>l.solids.length))<650)
})

test('landmarks leave roads, buildings, small buildings, buy stations, parking and helipads alone',()=>{
 for(const [i,level] of levels.entries()){
   const g=grids[i],{site}=level,name=places[i].name,plain=level.solids.filter(b=>!b[7]&&!b.mark)
   for(const m of g.marks){
     for(let x=m.x0;x<=m.x1+.01;x+=(m.x1-m.x0)/6)for(let z=m.z0;z<=m.z1+.01;z+=(m.z1-m.z0)/6){
       assert.ok(site.clear(x+site.origin.x,z+site.origin.z,1),name+' '+m.kind+' on a road at '+[x,z])
       assert.ok(!covers({x,z})&&Math.hypot(x,z)>40,name+' '+m.kind+' too near the furnished building')
       assert.ok(site.ground(x,z)+site.base>=.5,name+' '+m.kind+' in the sea')
     }
     // Nothing that stood there before is within two metres, and no small building or its approach within eight.
     for(const b of plain)if(!level.solids.slice(level.solids.findIndex(s=>s.mark)).includes(b))
       assert.ok(Math.abs(b[0]-(m.x0+m.x1)/2)>=b[3]/2+(m.x1-m.x0)/2+(b.house?8:2)||Math.abs(b[2]-(m.z0+m.z1)/2)>=b[5]/2+(m.z1-m.z0)/2+(b.house?8:2),name+' '+m.kind+' against a solid at '+[b[0],b[2]])
     for(const o of g.marks)if(o!==m)assert.ok(Math.hypot(o.x0-m.x0,o.z0-m.z0)>55,name+' two landmarks together')
   }
   for(const seed of [1,2,3]){
     const match=royale({field:g,seed,count:4,crates:4,doors:[],humans:[{id:'A'}]})
     for(const s of match.state.shops)for(const m of g.marks)assert.ok(!on(m,s,1),name+' buy station at a '+m.kind)
     let r=seed
     const random=()=>((r=Math.imul(r,1664525)+1013904223>>>0)/4294967296),cars=parking(site,g,random,8)
     assert.ok(cars.length>=4,name+' parking '+cars.length)
     for(const p of cars)for(const m of g.marks)assert.ok(!on(m,p,3),name+' parking at a '+m.kind)
     for(const p of helipads(level,g,seed,cars,2))for(const m of g.marks)assert.ok(!on(m,p,6),name+' helipad at a '+m.kind)
   }
 }
})

test('a lookout and a water tower are climbed on foot to the case at the top, and walked down again',()=>{
 const seen=new Set()
 let climbs=0
 for(const [i,level] of levels.entries()){
   const g=grids[i]
   if(!g.perches.length||!every&&seen.has('lookout')&&seen.has('watertower'))continue
   const sim=simulation(level.solids,level.bounds,level)
   const walk=(from,stops,pace=3,steps=900)=>{
     sim.teleport(from)
     for(let n=0;n<40;n++)sim.tick(0,0,false)
     for(const to of stops)for(let n=0;n<steps;n++){
       const p=sim.position(),d=flat(p,to)
       if(d<.25)break
       sim.tick((to.x-p.x)/d*pace,(to.z-p.z)/d*pace,false)
     }
     return sim.position()
   }
   for(const m of g.marks){
     if(!m.perch||!every&&seen.has(m.kind))continue
     seen.add(m.kind);climbs++
     const name=places[i].name+' '+m.kind,[foot,...up]=m.way,out=level.site.ground(foot.x,foot.z)
     for(const pace of [3,6.5]){
       const top=walk({...foot,y:out+1.2},up,pace)
       assert.ok(flat(top,m.perch)<.4,name+' reached the top at pace '+pace+': '+flat(top,m.perch).toFixed(2)+' from it, at height '+(top.y-.88-out).toFixed(2))
       assert.ok(Math.abs(top.y-.88-m.perch.y)<.1,name+' stands on the top: '+(top.y-.88-m.perch.y).toFixed(2))
       // The case is within reach there and nowhere on the ground below.
       assert.equal(reachable(sim,[m.perch]),m.perch,name+' case within reach')
       const down=walk(top,[...m.way].reverse().slice(1),pace)
       assert.ok(flat(down,foot)<.4,name+' came down: '+flat(down,foot).toFixed(2))
       assert.ok(Math.abs(down.y-.88-out)<.2,name+' back on the ground: '+(down.y-.88-out).toFixed(2))
       assert.ok(sim.free(sim.position()))
     }
     assert.ok(m.perch.y-out>3.3,name+' the top is well above the ground')
     for(const [u,v] of [[3,0],[-3,0],[0,3],[0,-3]]){
       const x=m.perch.x+u*2,z=m.perch.z+v*2
       if(on(m,{x,z}))continue
       sim.teleport({x,y:level.site.ground(x,z)+1.2,z});for(let n=0;n<40;n++)sim.tick(0,0,false)
       assert.equal(reachable(sim,[m.perch]),undefined,name+' case out of reach from the ground')
     }
     // Nobody walks up the outside: from each side the walls and the rails hold.
     const cx=(m.x0+m.x1)/2,cz=(m.z0+m.z1)/2
     for(const [u,v] of [[-1,0],[0,foot.z>cz?-1:1]]){
       const from={x:cx+u*((m.x1-m.x0)/2+3),z:cz+v*((m.z1-m.z0)/2+3)},held=walk({...from,y:level.site.ground(from.x,from.z)+1.2},[{x:cx+u,z:cz+v}],3,300)
       assert.ok(held.y-.88-out<1.2,name+' held on the ground: '+(held.y-.88-out).toFixed(2))
     }
   }
   sim.dispose()
 }
 assert.ok(seen.has('lookout')&&seen.has('watertower'),[...seen]+'');console.log({climbs})
})

test('every kind stops shots and sight, and a gateway lets a walker and a truck through',()=>{
 const seen=new Set()
 for(const [i,level] of levels.entries()){
   const g=grids[i]
   if(!every&&g.marks.every(m=>seen.has(m.kind)))continue
   const sim=simulation(level.solids,level.bounds,level),name=places[i].name
   for(const m of g.marks){
     if(!every&&seen.has(m.kind))continue
     seen.add(m.kind)
     const b=level.solids.find(s=>s.mark?.kind===m.kind),x=b[0],z=b[2],y=level.site.ground(x,z)
     // A shot across the main mass is stopped, and bots do not see through it.
     // A water tower stands open between its legs: its tank and its deck are what stop a shot.
     const eye=m.kind==='watertower'?m.perch.y+1.3:y+1.5,a={x:x-6,y:eye,z},c={x:x+6,y:eye,z}
     if(m.kind==='watertower')assert.ok(sim.ray({x:m.perch.x,y:y+1,z:m.perch.z},{x:0,y:1,z:0},6)<3,name+' the deck stops a shot from below')
     if(m.kind!=='gateway'){
       assert.ok(sim.ray(a,{x:1,y:0,z:0},12)<7,name+' '+m.kind+' stops a shot')
       // A fountain hides nobody: its pillar is no wider than a lamp post.
       if(m.kind!=='fountain')assert.equal(g.sight(a,c),false,name+' '+m.kind+' stops sight')
     }else{
       // Through the arch it is clear, and through a pier it is not.
       // The piers stand five metres over their base.
       const mid=(m.x0+m.x1)/2,base=b[1]+b[4]/2-5,north={x:mid,y:base+1.5,z:z-4},south={x:mid,y:base+1.5,z:z+4}
       assert.ok(sim.ray(north,{x:0,y:0,z:1},8)>=8,name+' the way under the arch is open')
       assert.ok(sim.ray({...north,x},{x:0,y:0,z:1},8)<4,name+' a pier stops a shot')
       assert.ok(sim.ray({...north,y:base+4.8},{x:0,y:0,z:1},8)<4,name+' the arch stops a shot')
       const walk=(from,to)=>{
         sim.teleport(from);for(let n=0;n<40;n++)sim.tick(0,0,false)
         for(let n=0;n<600;n++){const p=sim.position(),d=flat(p,to);if(d<.25)break;sim.tick((to.x-p.x)/d*3,(to.z-p.z)/d*3,false)}
         return sim.position()
       }
       assert.ok(flat(walk({...north,y:level.site.ground(north.x,north.z)+1.2},south),south)<.4,name+' walked through the gateway')
       // A truck, the tallest and widest thing on wheels, clears the piers and the arch.
       const truck=vehicle('Truck',mid,0,z,0)
       for(const at of [-3,0,3]){
         const v={...truck,z:z+at,y:Math.max(level.site.ground(mid,z+at-2.9),level.site.ground(mid,z+at+2.9))}
         assert.ok(!level.solids.some(s=>!s[7]&&overlaps(v,s)),name+' the piers leave room for a truck')
         assert.ok(sim.ray({x:mid,y:v.y+v.h,z:z+at},{x:0,y:1,z:0},1)>.3,name+' headroom for a truck under the arch')
       }
     }
   }
   sim.dispose()
 }
 for(const kind of ['lookout','watertower','lighthouse','gateway','mast','fountain'])assert.ok(seen.has(kind),kind)
})

test('the case at the top is added after everything else and rolls on a sequence of its own',()=>{
 for(const [area,seed] of [[1,5],[12,961],[13,77]]){
   const g=grids[area],m=royale({field:g,seed,count:20,doors:shut(area),humans:[{id:'A'}]})
   const bare=royale({field:{...g,perches:[]},seed,count:20,doors:shut(area),humans:[{id:'A'}]})
   const high=m.state.loot.filter(c=>c.perch),row=c=>[c.id,c.x,c.y,c.z,JSON.stringify(c.stock),!!c.house]
   assert.equal(high.length,g.perches.length);assert.ok(high.length>=1)
   // Every other case, every player and every buy station is where it was without them.
   assert.deepEqual(m.state.loot.filter(c=>!c.perch).map(row),bare.state.loot.map(row))
   assert.deepEqual(m.state.loot.slice(-high.length),high,'they are the last in the list')
   assert.deepEqual(m.state.players.map(p=>[p.id,p.x,p.z,p.gun]),bare.state.players.map(p=>[p.id,p.x,p.z,p.gun]))
   assert.deepEqual(m.state.shops,bare.state.shops)
   for(const [n,c] of high.entries()){
     assert.deepEqual([c.x,c.y,c.z],[g.perches[n].x,g.perches[n].y,g.perches[n].z])
     assert.ok(c.stock.plate>=1&&c.stock.cash>=150&&c.stock.ammo===60)
   }
   // Another seed fills them differently; the same seed the same.
   const again=royale({field:g,seed,count:20,doors:shut(area),humans:[{id:'A'}]}).state.loot.filter(c=>c.perch)
   assert.deepEqual(again.map(row),high.map(row))
 }
})

test('bots leave the landmarks and the cases on them alone, through seeded matches run to the end',()=>{
 for(const [area,seed,size] of [[1,5,1],[12,961,2],[13,77,4],[5,3,1]]){
   const g=grids[area],name=places[area].name+' seed '+seed
   const m=royale({field:g,seed,size,count:20,doors:shut(area),humans:[]}),high=m.state.loot.filter(c=>c.perch),before=JSON.stringify(high)
   assert.ok(high.length>=1,name)
   let ticks=0
   for(;ticks<20*400&&!m.state.winner&&m.state.winner!==0&&m.state.players.filter(p=>p.hp>0).length>1;ticks++){
     m.step()
     for(const p of m.state.players){
       if(p.hp<=0||p.air||p.ride)continue
       for(const k of g.marks)assert.ok(!on(k,p),name+' '+p.id+' in a '+k.kind+' at '+[p.x,p.z])
       assert.ok(!p.want?.perch,name+' '+p.id+' is after a case it cannot reach')
     }
   }
   assert.ok(ticks<20*400,name+' finished')
   assert.equal(JSON.stringify(m.state.loot.filter(c=>c.perch)),before,name+' the cases at the top are untouched')
 }
})
