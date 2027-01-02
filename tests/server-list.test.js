// The server list: what a stranger is shown, and what the game page does
// with a row picked in the lobby. No network and no real district worker.
import test from 'node:test'
import assert from 'node:assert/strict'
import {hub,LIST_MAX} from '../server/hub.js'
import {listRow,listed,rowText,entry,modeName} from '../src/server-list.js'
const district={known:a=>Number.isInteger(a)&&a>=0&&a<27,count:()=>20,start({ids,teams}){
 return {state:{mode:'District',winner:null,players:ids.map((id,i)=>({id,team:teams[i],kills:0,bot:false}))},step(){},release(){}}
}}
function world(){
 const h=hub(undefined,district)
 const person=()=>{const p=h.request({op:'hello'});return Object.assign((op,data={})=>h.request({key:p.key,op,...data}),{id:p.id})}
 return {h,person,wait:n=>{for(let i=0;i<n;i++)h.advance()}}
}
const fields=['age','area','cap','code','kind','mode','open','people','plant','size','skill','state','transport']
test('only open queues and rooms their host listed appear, and rows name nobody',()=>{
 const {h,person,wait}=world(),host=person(),mate=person(),waiter=person(),viewer=person()
 const invite=host('create',{mode:'District',size:2,cap:16,area:4,skill:2,transport:true})
 mate('join',{code:invite.code,transport:true})
 assert.deepEqual(viewer('list'),{rooms:[],more:false})
 waiter('queue',{mode:'Control',size:2,cap:10})
 wait(20)
 let {rooms,more}=viewer('list')
 assert.equal(more,false)
 assert.deepEqual(rooms,[{kind:'queue',mode:'Control',size:2,cap:10,people:1,state:'lobby',age:1,open:true}])
 // The invite room stays hidden until its host says otherwise.
 assert.throws(()=>mate('listing',{listed:true}),/host/)
 assert.throws(()=>waiter('listing',{listed:true}),/host/)
 assert.throws(()=>host('listing',{listed:'yes'}),/host/)
 assert.equal(host('listing',{listed:true}).listed,true)
 assert.throws(()=>host('listing',{listed:false}),/Slow down/)
 wait(20)
 rooms=viewer('list').rooms
 assert.deepEqual(rooms[0],{kind:'room',code:invite.code,mode:'District',size:2,cap:16,area:4,skill:2,transport:true,people:2,state:'lobby',age:2,open:true})
 assert.equal(rooms.length,2)
 const text=JSON.stringify(rooms)
 for(const p of [host,mate,waiter,viewer])assert.ok(!text.includes('"'+p.id+'"'))
 for(const row of rooms)for(const key of Object.keys(row))assert.ok(fields.includes(key),key)
 assert.ok(!('host' in rooms[0])&&!('roster' in rooms[0]))
 // A stranger joins the listed room with the code the list gave.
 assert.equal(viewer('join',{code:rooms[0].code,transport:true,plant:true}).code,invite.code)
 viewer('leave')
 assert.equal(host('listing',{listed:false}).listed,undefined)
 wait(20)
 assert.deepEqual(viewer('list').rooms.map(r=>r.kind),['queue'])
 assert.equal(h.rooms.get(invite.code).listed,false)
})
test('the list is rate limited per session, bounded, and hides rooms the asker cannot enter',()=>{
 const {h,person,wait}=world(),viewer=person(),other=person()
 viewer('list')
 assert.throws(()=>viewer('list'),/Slow down/)
 assert.deepEqual(other('list'),{rooms:[],more:false})
 const hosts=[]
 for(let i=0;i<LIST_MAX+4;i++){
   if(i%16===0)wait(20) // the arrival limit is per second
   const host=person(),{code}=host('create',{mode:'FFA',size:1,cap:8})
   host('listing',{listed:true});hosts.push({host,code})
 }
 wait(20)
 const first=viewer('list')
 assert.equal(first.rooms.length,LIST_MAX);assert.equal(first.more,true)
 // The fullest rooms come first.
 const guest=person();guest('join',{code:hosts.at(-1).code})
 wait(20)
 assert.equal(viewer('list').rooms[0].code,hosts.at(-1).code)
 // Removed from a room: it is no longer offered to that person.
 const {host,code}=hosts.at(-1)
 viewer('join',{code});host('remove',{id:viewer.id})
 wait(20)
 assert.ok(!viewer('list').rooms.some(r=>r.code===code))
 assert.equal(other('list').rooms[0].code,code)
 // A session that stops asking stops being counted; the rooms close with their hosts.
 wait(620)
 assert.equal(h.rooms.size,0)
})
test('running matches are shown as running and a finished or full room is not open',()=>{
 const {person,wait}=world(),a=person(),b=person(),c=person(),viewer=person()
 const cfg={mode:'District',size:1,cap:8,area:3,skill:1,transport:true}
 a('queue',cfg);b('queue',cfg)
 wait(20)
 assert.deepEqual(viewer('list').rooms.map(r=>[r.state,r.open,r.people]),[['lobby',true,2]])
 wait(100)
 const running=viewer('list').rooms
 assert.deepEqual(running.map(r=>[r.kind,r.state,r.open]),[['queue','running',false]])
 // An arena match that admits late arrivals is open while a bot seat is free.
 const x=person(),y=person()
 x('queue',{mode:'TDM',size:2,cap:10});y('queue',{mode:'TDM',size:2,cap:10});x('start')
 wait(20)
 const arena=viewer('list').rooms.find(r=>r.mode==='TDM')
 assert.deepEqual([arena.kind,arena.state,arena.open],['live','running',true])
 assert.equal(c('live',{mode:'TDM',size:2,cap:10}).mode,'TDM')
 // Sabotage 3D rooms say so.
 const s=person()
 s('queue',{mode:'District',size:1,cap:10,area:5,skill:0,plant:true})
 wait(20)
 const plant=viewer('list').rooms.find(r=>r.plant)
 assert.deepEqual([plant.area,plant.cap,plant.transport,plant.skill],[5,10,false,0])
})
test('a listed row is checked before it is shown or used',()=>{
 const good={kind:'queue',mode:'District',size:2,cap:16,area:104,skill:1,transport:true,people:3,state:'lobby',age:75,open:true}
 assert.deepEqual(listed(good),good)
 assert.equal(rowText(listed(good),'Tyre'),'Tyre · Battle royale · Duo · 3 of 16 people · Waiting in queue · 1 min')
 assert.equal(modeName({mode:'District',plant:true}),'Sabotage 3D')
 assert.equal(modeName({mode:'Relay'}),'Relay')
 for(const bad of [null,[],'x',{...good,kind:'admin'},{...good,size:9},{...good,cap:12},{...good,area:150},{...good,area:1.5},{...good,skill:7},
   {...good,people:17},{...good,people:-1},{...good,state:'secret'},{...good,age:-3},{...good,mode:'Unknown'},{...good,kind:'live'},
   {...good,kind:'room'},{...good,kind:'room',code:'<script>'}])assert.equal(listed(bad),null,JSON.stringify(bad))
 // Anything the server did not need to say is dropped rather than passed on.
 const extra=listed({...good,host:'P1',account:7,key:'secret',open:'yes'})
 assert.deepEqual(extra,{...good,open:false})
 assert.equal(listRow({...good,kind:'room',code:' ABCDEF0123 '}).code,'abcdef0123')
})
test('the game page turns a stored choice into one request for its own map only',()=>{
 const note=row=>JSON.stringify(listRow(row))
 const queue={kind:'queue',mode:'District',size:3,cap:16,area:7,skill:2,transport:true}
 assert.deepEqual(entry(note(queue),7),{op:'queue',data:{mode:'District',size:3,cap:16,area:7,skill:2,transport:true}})
 assert.equal(entry(note(queue),8),null)
 assert.equal(entry(note(queue),-1),null)
 assert.deepEqual(entry(note({...queue,transport:false,plant:true,size:1,cap:10}),7),{op:'queue',data:{mode:'District',size:1,cap:10,area:7,skill:2,plant:true}})
 assert.deepEqual(entry(note({...queue,kind:'room',code:'abcdef0123'}),7),{op:'join',data:{code:'abcdef0123',party:false,transport:true,plant:true,bout:true}})
 assert.deepEqual(entry(note({kind:'queue',mode:'Circuit',size:5,cap:10}),-1),{op:'queue',data:{mode:'Circuit',size:5,cap:10}})
 assert.deepEqual(entry(note({kind:'live',mode:'FFA',size:1,cap:8}),-1),{op:'live',data:{mode:'FFA',size:1,cap:8}})
 assert.equal(entry(note({kind:'queue',mode:'Circuit',size:5,cap:10}),3),null)
 for(const junk of [null,'','{','null','[]','{"op":"start"}','{"kind":"queue","mode":"District","size":1,"cap":8,"area":7,"skill":1,"op":"remove"}'.replace('"cap":8','"cap":9')])assert.equal(entry(junk,7),null)
 // Extra fields in the note never reach the request.
 const forged=entry(JSON.stringify({...queue,op:'start',key:'x',host:'P1'}),7)
 assert.deepEqual(Object.keys(forged.data).sort(),['area','cap','mode','size','skill','transport'])
})
