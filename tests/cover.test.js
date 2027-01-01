import {canvasStub} from './canvas-stub.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three/webgpu'
import {cover,layout,paved,hash,CELL,REACH,GRASS,SHRUBS,STONES} from '../src/cover.js'
import {district} from '../src/district.js'
import {field} from '../src/field.js'
globalThis.document={createElement:canvasStub}

test('a cell always lays out the same plants and respects the ground test',()=>{
 const all=()=>true,a=layout(4,-9,.7,all),b=layout(4,-9,.7,all)
 assert.deepEqual(a,b);assert.equal(a.length,GRASS+SHRUBS+STONES)
 for(const p of a.filter(Boolean)){
   assert.ok(p.x>=4*CELL&&p.x<5*CELL&&p.z>=-9*CELL&&p.z<-8*CELL)
   assert.ok(p.size>=.7&&p.size<=1.3&&p.tint>=0&&p.tint<1)
 }
 assert.ok(layout(4,-9,.7,()=>false).every(p=>p===null))
 for(let i=0;i<50;i++){const h=hash(i,-i*3,i);assert.ok(h>=0&&h<1)}
 // Lush land carries more than dry land.
 const count=lush=>{let n=0;for(let x=0;x<30;x++)for(let z=0;z<30;z++)n+=layout(x,z,lush,all).slice(0,GRASS).filter(Boolean).length;return n}
 assert.ok(count(.85)>count(.3)*2,count(.85)+' '+count(.3))
})

test('cover stays off roads, out of buildings and follows the camera',()=>{
 const level=district(0),grid=field(level.site.ground,level.solids,level.site.base),road=paved(level.site)
 assert.equal(road(0,20),true,'the main street');assert.equal(road(0,0),true,'the plaza')
 const parent=new T.Group()
 const c=cover(parent,{ground:grid.ground,walkable:grid.walkable,road,lush:.7})
 assert.equal(parent.children.length,3)
 let left=c.update({x:0,z:0})
 const cells=(REACH*2+1)**2
 assert.equal(left,cells-3)
 while(left)left=c.update({x:0,z:0},20)
 assert.equal(c.held.size,cells)
 const m=new T.Matrix4(),p=new T.Vector3(),q=new T.Quaternion(),s=new T.Vector3()
 let shown=0
 for(const k of c.kinds)for(let i=0;i<k.mesh.count;i++){
   k.mesh.getMatrixAt(i,m);m.decompose(p,q,s)
   if(!s.x)continue
   shown++
   assert.ok(grid.walkable(p.x,p.z)&&!road(p.x,p.z))
   assert.ok(Math.abs(p.y+.03-grid.ground(p.x,p.z))<1e-4)
   assert.ok(Math.max(Math.abs(p.x),Math.abs(p.z))<=(REACH+1)*CELL)
 }
 assert.ok(shown>150,'plants shown: '+shown)
 // Standing still costs nothing. A step into the next cell swaps one row.
 assert.equal(c.update({x:1,z:1}),0)
 left=c.update({x:CELL+1,z:1},0)
 assert.equal(left,REACH*2+1);assert.equal(c.held.size,cells-(REACH*2+1))
 while(left)left=c.update({x:CELL+1,z:1},20)
 assert.equal(c.held.size,cells)
 // An origin shift relays everything in the new local frame.
 let o={x:0,z:0}
 const moving=cover(new T.Group(),{ground:()=>0,walkable:()=>true,road:()=>false,origin:()=>o,lush:1})
 while(moving.update({x:0,z:0},50));
 o={x:480,z:0}
 assert.equal(moving.update({x:-480,z:0},0),cells);assert.equal(moving.held.size,0)
 c.dispose();assert.equal(parent.children.length,0)
})
