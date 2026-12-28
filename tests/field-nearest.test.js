import assert from 'node:assert/strict'
import test from 'node:test'
import {field} from '../src/field.js'

function expected(grid,x,z,drive){
 const {half,size,center,open,lanes}=grid,span=2*half/size
 const axis=v=>Math.floor((Math.max(-half,Math.min(half-.01,v))+half)/size)
 const k=axis(x)+axis(z)*span,p=center(k),list=drive?lanes:open
 let found=list[0],gap=Infinity
 for(const q of list){
   const c=center(q),d=(c.x-p.x)**2+(c.z-p.z)**2
   if(d<gap){gap=d;found=q}
 }
 return found
}
test('nearest walkable and driveable cells retain exhaustive row-order ties across terrain and blocked edges',()=>{
 const grid=field((x,z)=>x<-25?0:Math.max(0,z-30)*.3,[
   [-8,1,0,12,2,28],[18,1,-13,16,2,12],[-19,1,22,7,2,9]
 ],100,{half:48,size:3,home:false,inside:(x,z)=>x> -40&&z> -42&&Math.hypot(x-20,z-24)>9})
 let n=0
 for(let x=-55;x<=55;x+=2.7)for(let z=-55;z<=55;z+=3.1)for(const drive of [false,true]){
   assert.equal(grid.closest(x,z,drive),expected(grid,x,z,drive),JSON.stringify({x,z,drive}))
   n++
 }
 assert.ok(n>=2500)
})
test('nearest lookup matches brute force on a national-scale grid with disconnected regions',()=>{
 const grid=field(()=>0,[
   [0,1,0,120,2,60],[180,1,100,25,2,30],[-220,1,80,45,2,65]
 ],100,{half:1000,size:5,home:false,inside:(x,z)=>x>-555&&x<950&&z>-660&&z<570&&Math.hypot(x+190,z+220)>150})
 let seed=82
 const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 for(let i=0;i<180;i++){
   const x=(rnd()-.5)*2400,z=(rnd()-.5)*2400
   for(const drive of [false,true])assert.equal(grid.closest(x,z,drive),expected(grid,x,z,drive),JSON.stringify({x,z,drive}))
 }
})
