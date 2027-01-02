import test from 'node:test'
import assert from 'node:assert/strict'
import {phone,advice,sideways} from '../src/turn.js'

// A stand-in window: a phone held upright in a browser tab that can go full
// screen and hold an orientation, unless told otherwise.
function device({width=390,height=844,coarse=true,upright=true,installed=false,fullscreen=true,lock=true,refuse=false}={}){
 const calls=[],listeners={},queries={}
 const media=q=>queries[q]??={matches:q==='(pointer:coarse)'?coarse:q==='(orientation: portrait)'?upright:q==='(display-mode: standalone)'?installed:false,
   addEventListener(_,f){this.change=f}}
 const doc={fullscreenElement:null,documentElement:{},
   addEventListener(name,f){listeners[name]=f},
   exitFullscreen(){calls.push('exit');doc.fullscreenElement=null;return Promise.resolve()}}
 if(fullscreen)doc.documentElement.requestFullscreen=options=>{calls.push('full '+options.navigationUI);doc.fullscreenElement=doc.documentElement;return Promise.resolve()}
 const win={document:doc,navigator:{},matchMedia:media,screen:{width,height,orientation:lock?{
   lock(way){calls.push('lock '+way);return refuse?Promise.reject(Error('no')):Promise.resolve()},
   unlock(){calls.push('unlock')}}:{}}}
 const note={hidden:true},text={textContent:''},go={hidden:true}
 let want=true
 const control=sideways(win,{wanted:()=>want,note,text,go})
 const tap=(target={closest:()=>null},pointerType='touch')=>listeners.pointerup({pointerType,target})
 return {calls,note,text,go,control,tap,doc,listeners,media,set want(v){want=v},settle:()=>new Promise(r=>setTimeout(r))}
}

test('only a small touch screen counts as a phone',()=>{
 const w=(width,height,coarse)=>({matchMedia:()=>({matches:coarse}),screen:{width,height}})
 assert.equal(phone(w(390,844,true)),true)
 assert.equal(phone(w(844,390,true)),true)
 assert.equal(phone(w(768,1024,true)),false)
 assert.equal(phone(w(390,844,false)),false)
})

test('the menu offers the turn, asks for it, or says nothing',()=>{
 const base={phone:true,want:true,upright:true,able:true,failed:false}
 assert.equal(advice(base),'offer')
 assert.equal(advice({...base,able:false}),'turn')
 assert.equal(advice({...base,failed:true}),'turn')
 for(const off of ['phone','want','upright'])assert.equal(advice({...base,[off]:false}),null)
})

test('the first tap goes full screen and holds landscape, once',async()=>{
 const d=device()
 assert.equal(d.note.hidden,false);assert.equal(d.go.hidden,false);assert.match(d.text.textContent,/sideways/)
 d.tap();await d.settle()
 assert.deepEqual(d.calls,['full hide','lock landscape'])
 d.tap();await d.settle()
 assert.equal(d.calls.length,2)
})

test('a tap on a list, a slider or with a mouse waits for the next one',async()=>{
 const d=device()
 d.tap({closest:()=>({})});d.tap(undefined,'mouse');await d.settle()
 assert.deepEqual(d.calls,[])
 // The note's button asks once for its tap, not once more for the tap itself.
 d.tap(d.go);await d.settle();d.go.onclick();await d.settle()
 assert.deepEqual(d.calls,['full hide','lock landscape'])
 d.tap();await d.settle()
 assert.equal(d.calls.length,2)
})

test('an installed app holds landscape without going full screen',async()=>{
 const d=device({installed:true})
 d.tap();await d.settle()
 assert.deepEqual(d.calls,['lock landscape'])
})

test('a refused hold leaves full screen and asks the player to turn the phone',async()=>{
 const d=device({refuse:true})
 d.tap();await d.settle()
 assert.deepEqual(d.calls,['full hide','lock landscape','exit'])
 assert.equal(d.note.hidden,false);assert.equal(d.go.hidden,true);assert.match(d.text.textContent,/rotation lock/)
})

test('a browser that can do neither is only asked to turn',async()=>{
 for(const d of [device({fullscreen:false}),device({lock:false})]){
   assert.equal(d.note.hidden,false);assert.equal(d.go.hidden,true);assert.match(d.text.textContent,/Turn your phone/)
   d.tap();await d.settle()
   assert.deepEqual(d.calls,[])
 }
})

test('tablets, desktops and a phone already sideways see no note',async()=>{
 assert.equal(device({width:768,height:1024}).note.hidden,true)
 assert.equal(device({coarse:false}).note.hidden,true)
 const d=device({upright:false})
 assert.equal(d.note.hidden,true)
 // It is still held there, so a turn of the wrist cannot stand the battle up.
 d.tap();await d.settle()
 assert.deepEqual(d.calls,['full hide','lock landscape'])
})

test('Follow phone lets go, and Landscape takes the next tap again',async()=>{
 const d=device()
 d.tap();await d.settle()
 d.want=false;d.control.refresh()
 assert.deepEqual(d.calls.slice(2),['unlock','exit'])
 assert.equal(d.note.hidden,true)
 d.tap();await d.settle()
 assert.equal(d.calls.length,4)
 d.want=true;d.control.refresh()
 d.tap();await d.settle()
 assert.deepEqual(d.calls.slice(4),['full hide','lock landscape'])
})

test('leaving full screen is respected until the player asks again',async()=>{
 const d=device()
 d.tap();await d.settle()
 d.doc.fullscreenElement=null;d.listeners.fullscreenchange()
 d.tap();await d.settle()
 assert.equal(d.calls.length,2)
 assert.equal(d.go.hidden,false)
 d.go.onclick();await d.settle()
 assert.deepEqual(d.calls.slice(2),['full hide','lock landscape'])
})

test('turning the phone by hand clears the note',()=>{
 const d=device({fullscreen:false})
 assert.equal(d.note.hidden,false)
 const q=d.media('(orientation: portrait)');q.matches=false;q.change()
 assert.equal(d.note.hidden,true)
})
