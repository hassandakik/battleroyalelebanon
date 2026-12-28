import test from 'node:test'
import assert from 'node:assert/strict'
import {field} from '../src/field.js'

const corner=()=>field(()=>0,[],100,{half:12,size:3,home:false,
 inside:(x,z)=>!(x===1.5&&z===-1.5||x===-1.5&&z===1.5)})
const a={x:-1.5,z:-1.5},b={x:1.5,z:1.5}
test('route simplification cannot undo the search prohibition on diagonal blocked corners',()=>{
 const g=corner()
 assert.ok(g.walkable(a.x,a.z)&&g.walkable(b.x,b.z))
 assert.ok(!g.walkable(a.x,b.z)&&!g.walkable(b.x,a.z))
 assert.equal(g.direct(a,b),false)
 assert.equal(g.direct(b,a),false)
 for(const [from,to] of [[a,b],[b,a]]){
   const route=g.path(from,to)
   assert.ok(route.length>1)
   assert.deepEqual(route.at(-1),to)
   let p=from
   for(const q of route){assert.ok(g.direct(p,q));p=q}
 }
})
test('a short crossing of a blocked corner cannot hide between fixed-distance samples',()=>{
 const g=corner(),p={x:-.1,z:-.2},q={x:1,z:.8}
 assert.ok(g.walkable(p.x,p.z)&&g.walkable(q.x,q.z))
 assert.equal(g.direct(p,q),false)
 assert.equal(g.direct(q,p),false)
})
test('vehicle and walking topology remain independent when routes are repeated',()=>{
 const g=field(()=>0,[],100,{half:18,size:3,home:false,
   inside:(x,z)=>Math.abs(x)>4||Math.abs(z)<2})
 const from={x:-10.5,z:1.5},to={x:10.5,z:1.5}
 const walk=g.path(from,to),road=g.path(from,to,true)
 assert.deepEqual(walk.at(-1),to)
 assert.deepEqual(road,[])
 for(let i=0;i<50;i++){
   assert.deepEqual(g.path(from,to,true),road)
   assert.deepEqual(g.path(from,to),walk)
 }
})
test('a moving bot must reach its first shortcut from its actual cell position',()=>{
 const g=corner(),p={x:-8.9,z:-9.1},q={x:10.5,z:1.5}
 const route=g.path(p,q)
 assert.deepEqual(route.at(-1),q)
 let from=p
 for(const to of route){assert.ok(g.direct(from,to),JSON.stringify({from,to}));from=to}
})
test('vehicle shortcuts cannot enter diagonal lane corners even on walkable ground',()=>{
 const g=field(()=>0,[],100,{half:24,size:3,home:false,
   inside:(x,z)=>!(x===4.5&&z===-4.5||x===-4.5&&z===4.5)})
 assert.equal(g.direct(a,b),true)
 assert.equal(g.direct(a,b,true),false)
 const route=g.path(a,b,true)
 assert.ok(route.length>1)
 let p=a
 for(const q of route){assert.ok(g.direct(p,q,true));p=q}
 assert.deepEqual(p,b)
})
// Independent exhaustive segment/rectangle oracle for non-boundary probes.
// Exact diagonal ties and both directions are covered explicitly above.
function intersects(a,b,x,z,half){
 let lo=0,hi=1
 for(const [o,d,min,max] of [[a.x,b.x-a.x,x-half,x+half],[a.z,b.z-a.z,z-half,z+half]]){
   if(!d){if(o<min||o>max)return false;continue}
   const t=(min-o)/d,u=(max-o)/d
   lo=Math.max(lo,Math.min(t,u));hi=Math.min(hi,Math.max(t,u))
   if(lo>hi)return false
 }
 return true
}
test('boundary traversal agrees with every inaccessible cell in independent segment checks',()=>{
 const g=field(()=>0,[[3,1,3,5,2,3],[-7,1,7,3,2,5]],100,{half:18,size:3,home:false,
   inside:(x,z)=>!(x<-8&&z<-8)})
 const blocked=[g.open,g.lanes].map(list=>{
   const yes=new Set(list)
   return Array.from({length:(2*g.half/g.size)**2},(_,k)=>k).filter(k=>!yes.has(k)).map(g.center)
 })
 let seed=82
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const point=()=>({x:(random()-.5)*35.8,z:(random()-.5)*35.8})
 for(let i=0;i<1000;i++){
   const p=point(),q=point()
   for(const drive of [false,true]){
     const expected=!blocked[+drive].some(c=>intersects(p,q,c.x,c.z,g.size/2))
     assert.equal(g.direct(p,q,drive),expected,JSON.stringify({p,q,drive}))
     assert.equal(g.direct(q,p,drive),expected)
   }
 }
})

test('reused search heap keeps route ordering across long, short and unreachable goals',()=>{
 const make=()=>field(()=>0,[],100,{half:120,size:3,home:false,
   inside:(x,z)=>Math.abs(x)>3||z>100||z<-100})
 const g=make(),queries=[[{x:-109.5,z:-109.5},{x:109.5,z:109.5},false],
   [{x:-109.5,z:100.5},{x:-106.5,z:100.5},true],
   [{x:109.5,z:4.5},{x:-109.5,z:4.5},true],
   [{x:-109.5,z:4.5},{x:109.5,z:4.5},false]]
 const expected=queries.map(q=>make().path(...q))
 assert.ok(expected[0].length>1)
 for(let i=0;i<8;i++)for(const j of [0,2,1,3,1,0])
   assert.deepEqual(g.path(...queries[j]),expected[j])
})
