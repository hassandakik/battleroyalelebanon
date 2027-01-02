// Small buildings to go inside: where they stand, what their walls stop and
// who can get in. HOUSES=all runs the slow cases on all 27 districts.
import test from 'node:test'
import assert from 'node:assert/strict'
import {places} from '../src/geo.js'
import {district} from '../src/district.js'
import {field} from '../src/field.js'
import {covers} from '../src/indoors.js'
import {ready,simulation} from '../src/physics.js'
import {royale} from '../src/royale.js'
import {parking} from '../src/parking.js'
import {helipads} from '../src/helipad.js'
import {vehicle,drive,overlaps,kinds} from '../src/motor.js'
await ready
const every=process.env.HOUSES==='all',some=every?places.map((_,i)=>i):[1,3,13]
const levels=places.map((_,i)=>district(i,undefined,false))
const grids=levels.map(l=>field(l.site.ground,l.solids,l.site.base))
const flat=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
// Inside the outer walls of a small building, with `pad` metres to spare.
const within=(h,p,pad=0)=>Math.abs(p.x-h.floor.x)<h.floor.w/2+.25+pad&&Math.abs(p.z-h.floor.z)<h.floor.d/2+.25+pad

test('the plots keep their places and each small building takes its kind from a sequence of its own',()=>{
 const count={}
 let lots=0,houses=0
 for(const [i,g] of grids.entries()){
   lots+=levels[i].lots.length;houses+=g.houses.length
   for(const h of g.houses){
     count[h.kind]=(count[h.kind]||0)+1
     assert.ok(h.gate&&g.walkable(h.gate.x,h.gate.z),places[i].name+' '+h.kind+' has an open cell before its doorway')
     assert.ok(!g.walkable(h.x,h.z)&&!g.walkable(h.floor.x,h.floor.z),'the floor is off the grid')
   }
   // Built twice, a district is the same.
   const again=field(levels[i].site.ground,district(i,undefined,false).solids,levels[i].site.base)
   assert.deepEqual(again.houses,g.houses);assert.deepEqual(again.open,g.open)
 }
 // The same lots and the same 172 plots as when every one was a one-room house.
 assert.equal(lots,5696);assert.equal(houses,172)
 for(const kind of ['cabin','shop','workshop','duplex'])assert.ok(count[kind]>=15,kind+': '+count[kind])
 // Walls, steps and furniture share the roofs' mesh collider: a building costs one solid.
 assert.ok(Math.max(...levels.map(l=>l.solids.length))<650)
})

test('walls and roofs of every kind stop sight and shots, and the doorway does not',()=>{
 const seen=new Set()
 for(const i of some){
   const level=levels[i],g=grids[i],sim=simulation(level.solids,level.bounds,level)
   for(const h of g.houses){
     seen.add(h.kind)
     const [foot,sill]=h.way,side=Math.sign(foot.z-sill.z),y=h.y+1.2,eye={x:h.x,y,z:h.z},name=places[i].name+' '+h.kind
     const {floor}=h,out=[[floor.w/2+4,0],[-floor.w/2-4,0],[0,-side*(floor.d/2+4)]].map(([u,v])=>({x:floor.x+u,y,z:floor.z+v}))
     // Nobody outside sees the case through a wall, nor from above through the roof.
     for(const p of out){assert.equal(g.sight(eye,p),false,name+' wall');assert.equal(g.sight(p,eye),false)}
     assert.equal(g.sight({x:h.x,y:h.y+7,z:h.z},eye),false,name+' roof')
     const door={x:foot.x,y,z:foot.z}
     if(h.kind==='duplex'){
       // The inner wall hides the back room from the doorway. Each room sees the next.
       assert.equal(g.sight(eye,door),false,'the back room is out of sight of the street')
       const [, ,front,back]=h.way
       assert.equal(g.sight({...front,y},door),true);assert.equal(g.sight({...front,y},{...back,y}),true);assert.equal(g.sight({...back,y},eye),true)
     }else assert.equal(g.sight(eye,door),true,name+' doorway')
     // A shot is stopped by the same walls, and passes through the opening.
     for(const p of out){
       const d=flat(p,eye),hit=sim.ray(p,{x:(eye.x-p.x)/d,y:0,z:(eye.z-p.z)/d},d)
       assert.ok(hit<d-1,name+' shot through a wall: '+hit)
     }
     const from={x:foot.x,y,z:foot.z+side*2},reach=Math.abs(from.z-sill.z)+1
     assert.ok(sim.ray(from,{x:0,y:0,z:-side},reach)>=reach,name+' shot through the doorway')
     assert.ok(sim.ray({x:h.x,y:h.y+9,z:h.z},{x:0,y:-1,z:0},9)<7,name+' shot through the roof')
     // The stride a bot takes between the open cell before the doorway and the foot of the steps is clear for a walker.
     for(const [a,b] of [[h.gate,foot],[foot,h.gate]]){
       sim.teleport({x:a.x,y:g.ground(a.x,a.z)+1.2,z:a.z});for(let n=0;n<40;n++)sim.tick(0,0,false)
       for(let n=0;n<300;n++){const q=sim.position(),d=flat(q,b);if(d<.2)break;sim.tick((b.x-q.x)/d*3,(b.z-q.z)/d*3,false)}
       assert.ok(flat(sim.position(),b)<.3,name+' the stride before the doorway is blocked '+flat(sim.position(),b).toFixed(2)+' short')
     }
   }
   sim.dispose()
 }
 assert.deepEqual([...seen].sort(),['cabin','duplex','shop','workshop'])
})

test('no vehicle gets into a workshop, at any speed or angle',()=>{
 let tried=0
 for(const i of some){
   const level=levels[i],shops=grids[i].houses.filter(h=>h.kind==='workshop')
   if(!shops.length)continue
   const sim=simulation(level.solids,level.bounds,level)
   for(const h of shops){
     const [foot,sill]=h.way,side=Math.sign(foot.z-sill.z)
     for(const kind of kinds)for(const [offset,turn,pace] of [[0,0,1],[0,0,.3],[.9,0,1],[-.9,0,.6],[2.5,-.35,1],[-2.5,.35,1],[0,.12,.1]]){
       // Pointed at the opening with its nose at the foot of the steps, already at speed.
       const v=vehicle(kind,foot.x+offset,0,0,(side>0?0:Math.PI)+turn)
       v.z=foot.z+side*(v.l/2+.4);v.y=level.site.ground(v.x,v.z)
       v.seat=0;v.speed=v.top*pace
       // The ground as the player's vehicle feels it, and the walls in its way.
       const ground=(x,z)=>{const y=v.y+1.4;return y-sim.ray({x,y,z},{x:0,y:-1,z:0},3.2)}
       const blocked=q=>level.solids.some(b=>overlaps(q,b))
       // A long vehicle may have no room to line up between two buildings.
       if(blocked(v))continue
       for(let n=0;n<420;n++){
         drive(v,1,0,false,ground,blocked)
         assert.ok(!within(h,v),places[i].name+' '+kind+' inside a workshop after '+n+' ticks from '+[offset,turn,pace])
       }
       // Driven straight at the opening it is stopped on the steps, short of the sill.
       if(!offset&&!turn){
         assert.ok((v.z-sill.z)*side>.3&&(v.z-foot.z)*side<v.l/2,kind+' stopped at '+((v.z-sill.z)*side).toFixed(2))
         assert.equal(v.speed,0)
       }
       tried++
     }
   }
   sim.dispose()
 }
 assert.ok(tried>=40,'approaches tried: '+tried)
})

test('small buildings leave roads, the furnished building, buy stations, parking and helipads alone',()=>{
 for(const [i,level] of levels.entries()){
   const g=grids[i],{site}=level,name=places[i].name
   for(const h of g.houses){
     const [foot,sill]=h.way,side=Math.sign(foot.z-sill.z),{floor}=h,a=floor.w/2+.5,b=floor.d/2+.5
     // The walls, the roof edge, the steps and the ground before them are off every road.
     const points=[[-a,-b],[a,-b],[-a,b],[a,b],[0,-b],[-a,0],[a,0]].map(([u,v])=>[floor.x+u,floor.z+v])
     for(let z=sill.z;(z-foot.z)*side<=0;z+=side*.5)points.push([foot.x-1.2,z],[foot.x+1.2,z])
     for(const [x,z] of points){
       assert.ok(site.clear(x+site.origin.x,z+site.origin.z,.3),name+' '+h.kind+' on a road at '+[x,z])
       assert.ok(!covers({x,z})&&Math.hypot(x,z)>15,name+' too near the furnished building')
       // The vehicles of an open session wait on the lane south of it.
       assert.ok(!(Math.abs(x)<7&&z>9&&z<19),name+' on the parking lane')
     }
   }
   for(const seed of [1,2,3]){
     const m=royale({field:g,seed,count:4,crates:4,doors:[],humans:[{id:'A'}]})
     for(const s of m.state.shops)for(const h of g.houses)assert.ok(!within(h,s,1.2),name+' buy station at a wall')
     let r=seed
     const random=()=>((r=Math.imul(r,1664525)+1013904223>>>0)/4294967296),cars=parking(site,g,random,8)
     assert.ok(cars.length>=4,name+' parking '+cars.length)
     for(const p of cars)for(const h of g.houses)assert.ok(!within(h,p,4),name+' parking by a wall')
     for(const p of helipads(level,g,seed,cars,2))for(const h of g.houses)assert.ok(!within(h,p,7),name+' helipad by a wall')
   }
 }
})

// Bots and the small buildings.
const shut=i=>levels[i].doors.map(d=>({...d,open:false}))
// How far p is from the stretch of a building's way that its bot is on.
function astray(p){
 const a=p.den.way[p.hop],b=p.den.way[p.hop+1]||a,dx=b.x-a.x,dz=b.z-a.z,n=dx*dx+dz*dz
 const t=n?Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/n)):0
 return Math.hypot(p.x-a.x-t*dx,p.z-a.z-t*dz)
}
test('a bot that needs armour walks in by the doorway of every kind, takes from the case and walks out',()=>{
 const seen=new Set()
 for(const i of [1,3,13])for(const h of grids[i].houses){
   if(seen.has(h.kind))continue
   seen.add(h.kind)
   const g=grids[i],name=places[i].name+' '+h.kind
   const run=()=>{
     const m=royale({field:g,seed:4,count:1,crates:0,doors:shut(i),humans:[]}),[b]=m.state.players
     const c=m.state.loot.find(c=>c.house&&c.x===h.x&&c.z===h.z)
     assert.equal(c.den,h);Object.assign(c.stock,{plate:2,med:2})
     // Landed four cells from the doorway, with nothing on.
     const [foot,sill]=h.way,side=Math.sign(foot.z-sill.z),start=g.center(g.closest(foot.x+6,foot.z+side*9))
     Object.assign(b,start,{y:g.ground(start.x,start.z),air:false,boarded:false,armor:0,med:0,route:[],next:0,wait:0})
     const trail=[]
     let inside=0,deepest=-1,out=null
     for(let n=0;n<1200&&out===null;n++){
       m.step();trail.push([b.x,b.y,b.z])
       if(b.den&&b.hop>=0){
         inside++;deepest=Math.max(deepest,b.hop)
         assert.ok(astray(b)<1e-6,name+' strays from the way in at hop '+b.hop)
         // On the floor once over the sill, and climbing to it on the steps.
         if(b.hop>=1)assert.ok(Math.abs(b.y-h.y)<1e-9,name+' floor');else assert.ok(b.y<=h.y+1e-9&&b.y>=Math.min(h.y,foot.y)-1e-9)
       }else{
         assert.ok(!within(h,b),name+' in the walls at '+[b.x,b.z])
         // Outdoors its height follows the ground, one step behind.
         assert.ok(Math.abs(b.y-g.ground(b.x,b.z))<.3)
         if(inside&&!b.den)out=n
       }
     }
     // It reached the case, took armour and a kit, and is out on open ground again.
     assert.equal(deepest,h.way.length-1,name+' reached hop '+deepest)
     assert.ok(b.armor>=50&&b.med>=1,name+' took '+b.armor+' '+b.med)
     assert.ok((c.stock.plate||0)<2&&(c.stock.med||0)<2)
     assert.ok(out!==null&&b.den===null&&g.walkable(b.x,b.z),name+' came out')
     assert.ok(inside<20*25,name+' spent '+inside+' ticks inside')
     return trail
   }
   assert.deepEqual(run(),run(),name+' twice the same')
 }
 assert.deepEqual([...seen].sort(),['cabin','duplex','shop','workshop'])
})

test('a case indoors is left alone by a bot that did not come in by the doorway, and so is gear dropped indoors',()=>{
 const g=grids[3],h=g.houses[0],m=royale({field:g,seed:9,count:3,crates:0,doors:shut(3),humans:[]})
 const [a,b]=m.state.players,c=m.state.loot.find(c=>c.house&&c.x===h.x),before=JSON.stringify(c.stock)
 for(const p of m.state.players)Object.assign(p,{air:false,boarded:false})
 // Put down beside the case from nowhere, it takes nothing.
 for(let n=0;n<40;n++){Object.assign(a,{x:h.x,y:h.y,z:h.z,armor:0,med:0,route:[],den:null,next:0});m.step()}
 assert.equal(JSON.stringify(c.stock),before)
 // Somebody eliminated in there leaves gear no bot fetches through the wall.
 Object.assign(b,{x:h.x+1,y:h.y,z:h.z,med:3});m.hit(b,500,null)
 const gear=m.state.loot.at(-1)
 assert.equal(gear.x,h.x+1);assert.equal(gear.house,true);assert.equal(gear.den,undefined)
})

// A whole match, hashed tick by tick.
function digest(m,each=()=>{}){
 let h=2166136261
 const mix=n=>{h=Math.imul(h^(Math.round(n*1000)|0),16777619)>>>0}
 while(m.state.winner===null&&m.state.t<20*400){
   m.step();each()
   for(const p of m.state.players){mix(p.x);mix(p.y);mix(p.z);mix(p.hp);mix(p.armor||0);mix(p.kills)}
 }
 mix(m.state.t);mix(m.state.loot.length)
 return [h,m.state.t,m.state.winner]
}
const matches=[[0,5,1],[9,961,2],[13,77,1]]
test('matches on a map without small buildings run exactly as they did before bots went indoors',()=>{
 // Recorded with the bot rules from before they learned the way in, on grids
 // that list no buildings. Recorded again the same way when landmarks changed
 // the open ground of every map, and once more when the later weapons and
 // bots that buy changed every match: the rules with the way in taken out
 // gave these same numbers. The later fittings, the fire grenade and the
 // self-revive kit change every match again, so these are played with that
 // gear switched off: the older rules still give the older numbers.
 const pinned=[[673850379,3954,15],[4265275117,3664,7],[3321258504,4327,16]]
 for(const [n,[area,seed,size]] of matches.entries())
   assert.deepEqual(digest(royale({field:{...grids[area],houses:[],perches:[]},seed,size,count:20,extras:false,doors:shut(area),humans:[]})),pinned[n],places[area].name)
})

test('seeded matches run to the end with bots going in and out of small buildings and nobody stuck in a wall',()=>{
 let entered=0,took=0,left=0
 for(const [area,seed,size] of [...matches,[3,11,1],[20,3,4],[10,8,2]]){
   const g=grids[area],name=places[area].name+' seed '+seed
   const m=royale({field:g,seed,size,count:20,doors:shut(area),humans:[]}),stay=new Map(),cases=m.state.loot.filter(c=>c.house)
   const stock=()=>cases.reduce((n,c)=>n+Object.values(c.stock).reduce((a,b)=>a+b,0),0)
   let last=stock()
   const result=digest(m,()=>{
     for(const p of m.state.players){
       // The furnished building has its own route, from the yard before its door.
       if(p.hp<=0||p.air||p.ride||p.node||Math.abs(p.x)<7.6&&p.z>-10.5&&p.z<7.6){stay.delete(p);continue}
       if(p.den&&p.hop>=0){
         // Indoors a bot is on the way its building records, which a walker can follow.
         assert.ok(astray(p)<1e-6,name+' '+p.id+' off the way at hop '+p.hop)
         if(!stay.has(p)){stay.set(p,0);entered++}
         // Waiting is fighting, healing or lying wounded. Anything else is being stuck.
         const busy=p.down||p.heal||p.target
         stay.set(p,busy?0:stay.get(p)+1)
         assert.ok(stay.get(p)<20*30,name+' '+p.id+' idle indoors at '+[p.x,p.z])
       }else{
         if(stay.delete(p))left++
         // Between the open cell before a doorway and the foot of its steps a bot walks straight, as a walker can.
         if(p.den){
           const a=p.den.gate,b=p.den.way[0],dx=b.x-a.x,dz=b.z-a.z,t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz)))
           assert.ok(Math.hypot(p.x-a.x-t*dx,p.z-a.z-t*dz)<1e-6,name+' '+p.id+' off the stride before a doorway at '+[p.x,p.z])
         }else assert.ok(g.walkable(p.x,p.z),name+' '+p.id+' off the open ground at '+[p.x,p.z])
         for(const h of g.houses)assert.ok(!within(h,p),name+' '+p.id+' in the walls of a '+h.kind)
       }
     }
     const now=stock()
     if(now<last)took++
     last=now
   })
   assert.notEqual(result[2],null,name+' finished');assert.ok(result[1]<20*400)
 }
 assert.ok(entered>=8&&took>=4&&left>=4,JSON.stringify({entered,took,left}))
})
