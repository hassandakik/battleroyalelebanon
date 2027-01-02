// The real monuments of the connected maps: where each is put, that it
// leaves roads, towns and the rest of the map alone, that the server and the
// browsers build the same thing, which can be climbed or walked through, and
// that everything decided before them keeps its course.
import {canvasStub} from './canvas-stub.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import * as T from 'three/webgpu'
import {ready,simulation} from '../src/physics.js'
import {decode,country} from '../src/region.js'
import {restoreRoads} from '../src/road-pack.js'
import {field,withinField} from '../src/field.js'
import {royale} from '../src/royale.js'
import {scenery,collisionScenery} from '../src/scenery.js'
import {heritage,survey,raise,span} from '../src/heritage.js'
import {snowy,snowLine,terrainTint} from '../src/land.js'
import {distance} from '../src/geo.js'
await ready
globalThis.document={createElement:canvasStub}
const nation=decode(gunzipSync(readFileSync('public/lebanon.bin')),true)
const south=decode(restoreRoads(new Uint8Array(gunzipSync(readFileSync('public/south.bin')))))
const maps=[['national',nation],['south',south]]
const flat=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const brief=b=>[...b.slice(0,6).map(v=>Math.round(v*1000)/1000),b[7]?b[7].map(p=>p.map(v=>typeof v==='number'?Math.round(v*1000)/1000:v)):0,b.mark?JSON.stringify(b.mark):'']
// One monument alone on the ground of a real game, in a frame centred on it.
function alone(data,s,kit=collisionScenery()){
 let start=0,best=Infinity
 for(const [i,t] of data.spots.entries()){const d=Math.hypot(t.x-s.x,t.z-s.z);if(d<best){best=d;start=i}}
 const level=country(data,start,false),o=level.site.where(),bed=(x,z)=>level.bed(x+s.x-o.x,z+s.z-o.z)
 raise(kit,s,-s.x,-s.z,bed,level.waterline,snowy(s.x,s.z,data.height(s.x,s.z)))
 return {kit,bed,level,start}
}

test('each monument is named in English and Arabic and stands near its real position',()=>{
 assert.ok(heritage.length>=8)
 assert.equal(new Set(heritage.map(h=>h.id)).size,heritage.length)
 for(const h of heritage){
   assert.match(h.name,/^[A-Z][A-Za-z ·'-]+$/,h.id)
   assert.match(h.ar,/^[\u0600-\u06ff ·]+$/,h.id)
   assert.ok(h.lat>33&&h.lat<34.7&&h.lon>35.1&&h.lon<36.7,h.id)
 }
 assert.deepEqual(nation.sites.map(s=>s.id),heritage.map(h=>h.id))
 assert.deepEqual(south.sites.map(s=>s.id),['sidon','beaufort','tyre','tibnin'])
 for(const [name,data] of maps){
   const {north,west,mx,mz}=data.head
   for(const s of data.sites){
     const away=Math.hypot(s.x-(s.def.lon-west)*mx,s.z-(north-s.def.lat)*mz)
     assert.ok(away<=300&&Math.abs(away-s.moved)<8,name+' '+s.id+' is '+Math.round(away)+' m from its real position')
     assert.ok(s.def.turns.includes(s.turn))
   }
   // Worked from the map alone: a second survey, and a second decode, agree.
   const again=survey(data)
   assert.deepEqual(again.map(({x,z,turn,reach})=>[x,z,turn,reach]),data.sites.map(({x,z,turn,reach})=>[x,z,turn,reach]))
 }
 const second=decode(gunzipSync(readFileSync('public/lebanon.bin')),true)
 assert.deepEqual(second.sites.map(s=>[s.id,s.x,s.z,s.turn]),nation.sites.map(s=>[s.id,s.x,s.z,s.turn]))
})

test('monuments stand inside the map on land, or in open water, clear of roads, towns and each other',()=>{
 for(const [name,data] of maps){
   const {nx,nz,cell}=data.head
   for(const s of data.sites){
     const r=span(s.x,s.z,s.turn,s.def.room),label=name+' '+s.id
     assert.ok(r.x0>256&&r.z0>256&&r.x1<(nx-1)*cell-256&&r.z1<(nz-1)*cell-256,label+' inside the map')
     for(let i=0;i<=10;i++)for(let j=0;j<=10;j++){
       const x=r.x0+(r.x1-r.x0)*i/10,z=r.z0+(r.z1-r.z0)*j/10
       if(s.def.sea){
         assert.ok(!data.inside(x,z),label+' in the water at '+[x,z])
         assert.ok(data.depth(x,z)>=s.def.sea-.2,label+' water deep enough at '+[x,z])
       }else{
         assert.ok(data.inside(x,z)&&!data.offshore(x,z)&&data.height(x,z)>=1.2,label+' on land at '+[x,z])
       }
     }
     // No road crosses the ground it needs, nor a causeway.
     for(const part of [r,...(s.deck||[]).slice(1)]){
       for(let i=Math.floor((part.x0-40)/256);i<=Math.floor((part.x1+40)/256);i++)for(let j=Math.floor((part.z0-40)/256);j<=Math.floor((part.z1+40)/256);j++)
         for(const id of data.roadIds(i,j)){
           const road=data.segment(id)
           let near=Infinity
           for(let a=0;a<=12;a++)for(let b=0;b<=12;b++)near=Math.min(near,distance(part.x0+(part.x1-part.x0)*a/12,part.z0+(part.z1-part.z0)*b/12,road))
           assert.ok(near>road.width/2,label+' on a road: '+near.toFixed(1)+' m from the middle of one '+road.width+' m wide')
         }
     }
     // Every town keeps its own square, with forty metres to spare.
     for(const t of data.spots)assert.ok(Math.max(Math.max(r.x0-t.x,t.x-r.x1),Math.max(r.z0-t.z,t.z-r.z1))>=296,label+' in the square of '+t.place.name)
     for(const o of data.sites)if(o!==s)assert.ok(Math.max(Math.max(r.x0-o.rect.x1,o.rect.x0-r.x1),Math.max(r.z0-o.rect.z1,o.rect.z0-r.z1))>=30,label+' against '+o.id)
     // A sea castle reaches the land.
     if(s.def.causeway){
       assert.ok(s.reach>=8&&s.reach<=s.def.causeway,label+' causeway '+s.reach)
       const c=[1,0,-1,0][s.turn],q=[0,1,0,-1][s.turn],v=s.def.room[3]+s.reach-4
       assert.ok(data.inside(s.x+4*c+v*q,s.z-4*q+v*c),label+' causeway lands')
     }
   }
 }
})

test('the server and a browser build the same solids, inside the ground the monument claims',()=>{
 let triangles=0
 for(const s of nation.sites){
   const {kit,bed,level}=alone(nation,s),scene=new T.Scene(),shown=scenery(scene,undefined,128)
   raise(shown,s,-s.x,-s.z,bed,level.waterline,snowy(s.x,s.z,nation.height(s.x,s.z)))
   assert.deepEqual(shown.solids.map(brief),kit.solids.map(brief),s.id)
   // The first solid is a plain box that carries the mark, and the only one that does.
   const [first,...rest]=kit.solids
   assert.ok(!first[7]&&first.mark.kind===s.id&&rest.every(b=>!b.mark),s.id)
   assert.equal(!!first.mark.perch,!['pigeon','cedars','tyre'].includes(s.id),s.id+' climbed')
   // Every piece lies on the ground the survey kept clear for it.
   const r=span(0,0,s.turn,s.def.room),pad=s.def.causeway?s.reach+12:1
   const inside=(x,z,w,d)=>x-w/2>=r.x0-pad&&x+w/2<=r.x1+pad&&z-d/2>=r.z0-pad&&z+d/2<=r.z1+pad
   for(const b of kit.solids){
     assert.ok(b.slice(0,6).every(Number.isFinite),s.id)
     if(!b[7])assert.ok(inside(b[0],b[2],b[3],b[5]),s.id+' box at '+[b[0],b[2]])
     else for(const p of b[7])assert.ok(inside(b[0]+p[0],b[2]+p[2],p[3],p[5]),s.id+' part at '+[b[0]+p[0],b[2]+p[2]])
   }
   const m=first.mark.rect
   assert.ok(first[0]+m[0]>=r.x0-pad&&first[0]+m[1]<=r.x1+pad&&first[2]+m[2]>=r.z0-pad&&first[2]+m[3]<=r.z1+pad,s.id+' mark')
   assert.ok(kit.solids.reduce((n,b)=>n+(b[7]?b[7].length:1),0)<=420,s.id+' parts')
   // Drawn, it is one textured mesh, with the needles of the cedars beside it.
   shown.finish()
   const worn=[]
   scene.traverse(o=>{if(o.userData.skinned)worn.push(o)})
   assert.equal(worn.length,1,s.id+' textured meshes')
   const count=worn[0].geometry.index.count/3
   assert.ok(count>=300&&count<=9000,s.id+' '+count+' triangles')
   assert.ok(worn[0].geometry.attributes.uv.array.every(Number.isFinite))
   triangles+=count
 }
 console.log({triangles})
})

test('a match area holds its monuments after everything else, and is as it was without them',()=>{
 const reach=1040,seen=new Set()
 for(const [start,t] of nation.spots.entries()){
   const near=nation.sites.filter(s=>s.x>t.x-reach&&s.x<t.x+reach&&s.z>t.z-reach&&s.z<t.z+reach)
   if(!near.length)continue
   const level=country(nation,start,false).server(),bare=country(nation,start,false,true).server(),name=t.place.name
   const mine=level.solids.filter(b=>b.mark&&heritage.some(h=>h.id===b.mark.kind))
   assert.deepEqual(mine.map(b=>b.mark.kind).sort(),near.map(s=>s.id).sort(),name)
   assert.ok(!bare.solids.some(b=>b.mark&&heritage.some(h=>h.id===b.mark.kind)),name)
   for(const s of near)seen.add(s.id)
   // The town itself is untouched, and so is every square of country that no monument reaches.
   const town=l=>l.solids.slice(0,l.solids.findIndex(b=>b.mark)+3).map(brief)
   assert.deepEqual(town(level),town(bare),name)
   const claimed=b=>near.some(s=>b[0]+t.x>s.rect.x0-400&&b[0]+t.x<s.rect.x1+400&&b[2]+t.z>s.rect.z0-400&&b[2]+t.z<s.rect.z1+400)
   assert.deepEqual(level.solids.filter(b=>!claimed(b)).map(brief),bare.solids.filter(b=>!claimed(b)).map(brief),name+' away from its monuments')
   // Nothing else stands on the ground a monument claims.
   for(const s of near)for(const b of level.solids){
     if(b.mark||b[7]||mine.includes(b))continue
     const x=b[0]+t.x,z=b[2]+t.z
     assert.ok(x+b[3]/2<s.rect.x0||x-b[3]/2>s.rect.x1||z+b[5]/2<s.rect.z0||z-b[5]/2>s.rect.z1||level.solids.indexOf(b)>level.solids.indexOf(mine[0]),name+' '+s.id+' shares its ground with a solid at '+[x,z])
   }
   const grid=l=>field(l.site.ground,l.solids.filter(b=>withinField(b,l.half+24)),l.site.base,{half:l.half,size:l.cell,inside:l.inside})
   const g=grid(level),old=grid(bare)
   // Its marks come after the town's own, so the cases at the town's landmarks keep their rolls.
   assert.deepEqual(g.marks.slice(0,old.marks.length),old.marks,name)
   assert.deepEqual(g.marks.slice(old.marks.length).map(m=>m.kind).sort(),near.map(s=>s.id).sort(),name)
   for(const m of g.marks.slice(old.marks.length))for(let x=m.x0+.01;x<m.x1;x+=2.5)for(let z=m.z0+.01;z<m.z1;z+=2.5)assert.ok(!g.walkable(x,z),name+' '+m.kind+' on the bot grid at '+[x,z])
   const match=l=>royale({field:l,seed:961,count:6,crates:12,doors:[],humans:[{id:'A'}]}).state
   const now=match(g),then=match(old),cases=s=>s.loot.filter(c=>c.perch)
   assert.deepEqual(cases(now).slice(0,cases(then).length),cases(then),name+' cases at the town landmarks')
   assert.equal(cases(now).length,Math.min(8,g.perches.length),name)
   for(const c of cases(now).slice(cases(then).length))assert.ok(g.marks.slice(old.marks.length).some(m=>m.perch&&flat(m.perch,c)<.01),name)
   // No buy station on a monument, and no ordinary case either.
   for(const m of g.marks.slice(old.marks.length)){
     for(const p of now.shops)assert.ok(!(p.x>m.x0-1&&p.x<m.x1+1&&p.z>m.z0-1&&p.z<m.z1+1),name+' buy station at '+m.kind)
     for(const c of now.loot)if(!c.perch)assert.ok(!(c.x>m.x0&&c.x<m.x1&&c.z>m.z0&&c.z<m.z1),name+' case inside '+m.kind)
   }
 }
 // Six towns have a monument within their match area; a map with none is exactly as before.
 assert.deepEqual([...seen].sort(),['bacchus','byblos','jupiter','sidon','tibnin','tripoli','tyre'])
 const plain=country(nation,0,false).server(),same=country(nation,0,false,true).server()
 assert.deepEqual(plain.solids.map(brief),same.solids.map(brief))
})

test('monuments are climbed on foot to the case at the top and walked down again, and gates let a walker through',()=>{
 let climbs=0
 for(const s of nation.sites){
   const {kit,bed,level}=alone(nation,s),n=140,step=2.5,vertices=new Float32Array((n+1)*(n+1)*3),indices=new Uint32Array(n*n*6)
   const m=field(bed,kit.solids,0,{half:100,size:5}).marks[0]
   for(let j=0,k=0;j<=n;j++)for(let i=0;i<=n;i++,k+=3){
     const x=(i-n/2)*step,z=(j-n/2)*step
     vertices[k]=x;vertices[k+1]=bed(x,z);vertices[k+2]=z
   }
   for(let j=0,k=0;j<n;j++)for(let i=0;i<n;i++,k+=6){const a=j*(n+1)+i;indices.set([a,a+n+1,a+1,a+1,a+n+1,a+n+2],k)}
   const sim=simulation(kit.solids,null,{fall:-4000,tiles:[{vertices,indices}]})
   const walk=(from,stops,pace=3,steps=2600)=>{
     sim.teleport(from)
     for(let k=0;k<40;k++)sim.tick(0,0,false)
     for(const to of stops)for(let k=0;k<steps;k++){
       const p=sim.position(),d=flat(p,to)
       if(d<.25)break
       sim.tick((to.x-p.x)/d*pace,(to.z-p.z)/d*pace,false)
     }
     return sim.position()
   }
   const c=[1,0,-1,0][s.turn],q=[0,1,0,-1][s.turn],at=(u,v)=>({x:u*c+v*q,z:-u*q+v*c})
   if(m.perch){
     climbs++
     const [foot,...up]=m.way,out=bed(foot.x,foot.z)
     for(const pace of [3,6.5]){
       const top=walk({...foot,y:out+1.2},up,pace)
       assert.ok(flat(top,m.perch)<.4,s.id+' reached the top at pace '+pace+': '+flat(top,m.perch).toFixed(2)+' from it')
       assert.ok(Math.abs(top.y-.88-m.perch.y)<.1,s.id+' stands on the top: '+(top.y-.88-m.perch.y).toFixed(2))
       const down=walk(top,[...m.way].reverse().slice(1),pace)
       assert.ok(flat(down,foot)<.4,s.id+' came down: '+flat(down,foot).toFixed(2))
       assert.ok(Math.abs(down.y-.88-out)<.25,s.id+' back on the ground: '+(down.y-.88-out).toFixed(2))
     }
     assert.ok(m.perch.y-out>3.3,s.id+' the top is well above the ground')
     // Nobody walks up the outside of a temple platform or through a castle wall.
     const back=at(0,s.def.room[2]-4),held=walk({...back,y:bed(back.x,back.z)+1.2},[at(0,0)],3,500)
     assert.ok(flat(held,at(0,0))>2||held.y-.88-m.perch.y< -1,s.id+' held outside')
   }else if(s.def.sea){
     // The sea arch is open at the waterline and rock above it: a shot passes under the span and not through it.
     const from=at(0,-20),way=at(0,1),aim={x:way.x,y:0,z:way.z}
     assert.equal(sim.ray({...from,y:level.waterline+6},aim,40),Infinity,s.id+' open under the arch')
     const stopped=sim.ray({...from,y:level.waterline+22},aim,40)
     assert.ok(stopped>10&&stopped<18,s.id+' rock over the arch: '+stopped)
     for(const u of [-9.5,9.5,-32])assert.ok(sim.ray({...at(u,-20),y:level.waterline+6},aim,40)<26,s.id+' rock at '+u)
   }else{
     // Under the arch of Tyre along its road, and in at one gate of the grove and out at the other.
     const from=at(0,s.def.room[3]+3),to=at(0,s.def.room[2]-3),end=walk({...from,y:bed(from.x,from.z)+1.2},[to],3,2600)
     assert.ok(flat(end,to)<.4,s.id+' walked through: '+flat(end,to).toFixed(2)+' short')
     // A column of the colonnade, and the wall of the grove, stop a walker who comes at them from outside.
     const [off,aim,line]=s.id==='tyre'?[at(12,-20.4),at(0,-20.4),6.6]:[at(-32,10),at(0,10),24.3]
     const stopped=walk({...off,y:bed(off.x,off.z)+1.2},[aim],3,700)
     assert.ok(Math.abs(stopped.x*c-stopped.z*q)>line,s.id+' stops a walker: '+(stopped.x*c-stopped.z*q).toFixed(2))
   }
   sim.dispose()
 }
 console.log({climbs})
 assert.equal(climbs,9)
})

test('the address and the radar name a monument where the player stands at one',()=>{
 const start=nation.spots.findIndex(t=>t.place.name==='Baalbek'),level=country(nation,start,false),{site}=level
 const s=nation.sites[0],o=site.where(),p={x:s.x-o.x,z:s.z-o.z}
 assert.equal(site.monument(p).id,'jupiter')
 assert.equal(site.monument({x:p.x+40,z:p.z}).id,'jupiter')
 assert.equal(site.monument({x:0,z:0}),null)
 const near=site.monuments({x:0,z:0},1060)
 assert.deepEqual(near.map(m=>m.name),['Temple of Jupiter · Baalbek','Temple of Bacchus · Baalbek'])
 assert.ok(Math.abs(near[0].x-p.x)<.01&&Math.abs(near[0].z-p.z)<.01&&near[0].ar==='معبد جوبيتر · بعلبك')
 // Without monuments the site answers with none.
 const bare=country(nation,start,false,true).site
 assert.equal(bare.monument(p),null);assert.deepEqual(bare.monuments({x:0,z:0},1060),[])
})

test('snow lies above about 1,800 m: on the heights and the cedar grove, on no town square',()=>{
 assert.equal(snowLine,1800)
 for(const [x,z] of [[0,0],[5000,12345],[99999,-7]]){
   assert.ok(snowy(x,z,1861));assert.ok(!snowy(x,z,1739))
   // Snow is nearly white and a touch blue; the ground below it is not.
   const white=terrainTint(x,z,2400),soil=terrainTint(x,z,1700)
   assert.ok((white>>16)>=0xd0&&(white&255)>=(white>>16),white.toString(16))
   assert.ok((soil>>16)<0xc8&&(soil&255)<(soil>>16),soil.toString(16))
 }
 // The line wanders: at one height some ground is white and some is not.
 let white=0
 for(let i=0;i<400;i++)white+=snowy(i*97,i*53,1800)
 assert.ok(white>120&&white<280,'at the line: '+white)
 assert.ok(nation.snow&&south.snow)
 const grove=nation.sites.find(s=>s.id==='cedars')
 assert.ok(snowy(grove.x,grove.z,nation.height(grove.x,grove.z)),'the Cedars of God stand in the snow')
 for(const [name,data] of maps)for(const t of data.spots)for(let x=-288;x<=288;x+=32)for(let z=-288;z<=288;z+=32)
   assert.ok(!snowy(t.x+x,t.z+z,data.height(t.x+x,t.z+z)),name+' '+t.place.name+' square in the snow')
 // The peaks are white and the coast is not.
 const {north,west,mx,mz}=nation.head,peak=[(36.11513-west)*mx,(north-34.30128)*mz]
 assert.ok(snowy(...peak,nation.height(...peak)))
 assert.ok(!snowy(nation.spots[0].x,nation.spots[0].z,20))
})
