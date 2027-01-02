import test from 'node:test'
import assert from 'node:assert/strict'
import {stored,keep,clearOffset,movable,sizes} from '../src/arrange.js'

const store=text=>({getItem:()=>text})
test('a saved touch layout keeps only known buttons with sane offsets and sizes',()=>{
 assert.deepEqual(stored(store(null)),{})
 assert.deepEqual(stored(store('not json')),{})
 assert.deepEqual(stored(store('[1,2]')),{})
 const got=stored(store(JSON.stringify({trigger:[.1,-.2,1.2],jump:[5,-5,9],zoom:[0,0,.1],pause:[0,0,1],stick:[0,'x',1],actions:[0,0],quickRide:[0,0,null]})))
 assert.deepEqual(got,{trigger:[.1,-.2,1.2],jump:[1,-1,sizes[1]],zoom:[0,0,sizes[0]]})
 assert.ok(movable.includes('stick')&&movable.includes('actions'))
 assert.deepEqual(stored({getItem(){throw Error('blocked')}}),{})
})
test('a moved button stops at the screen edges',()=>{
 const r={left:700,right:780,top:300,bottom:380,width:80,height:80}
 assert.deepEqual(keep(r,-50,-40,800,400),[-50,-40])
 assert.deepEqual(keep(r,500,500,800,400),[20,20])
 assert.deepEqual(keep(r,-5000,-5000,800,400),[-700,-300])
 // An oversized box centers on that axis.
 assert.deepEqual(keep({left:-10,right:810,top:0,bottom:40,width:820,height:40},30,30,800,400),[0,30])
})
test('safe-area bounds clamp both axes and keep oversized or exact-fit controls centered',()=>{
 const r={left:700,right:780,top:300,bottom:380},insets=[36,18,42,21]
 assert.deepEqual(keep(r,500,500,800,400,insets),[-22,-1])
 assert.deepEqual(keep(r,-5000,-5000,800,400,insets),[-664,-282])
 assert.deepEqual(keep({left:0,right:722,top:0,bottom:361},-100,100,800,400,insets),[36,18])
 assert.deepEqual(keep({left:0,right:820,top:0,bottom:450},-100,100,800,400,insets),[-13,-26.5])
})
test('custom touch targets choose the nearest clear offset inside the safe area',()=>{
 const r={left:10,right:50,top:10,bottom:50},near={left:50,right:100,top:10,bottom:50}
 const screen=[0,0,0,0]
 assert.deepEqual(clearOffset(r,0,0,160,120,screen,[near]),[0,0])
 assert.deepEqual(clearOffset(r,20,0,160,120,screen,[near]),[-1,0])
 assert.deepEqual(clearOffset(r,20,0,160,120,[15,10,0,0],[near]),[20,41])
 assert.equal(clearOffset(r,20,0,80,60,screen,[{left:0,right:80,top:0,bottom:60}]),null)
})
