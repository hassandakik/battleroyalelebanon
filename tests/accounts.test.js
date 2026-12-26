import test from 'node:test'
import assert from 'node:assert/strict'
import {generateKeyPairSync,sign} from 'node:crypto'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {accounts} from '../server/accounts.js'
import {hub} from '../server/hub.js'
import {callouts} from '../src/callouts.js'

function identity(){
 const {publicKey,privateKey}=generateKeyPairSync('ec',{namedCurve:'prime256v1'})
 const pub=publicKey.export({type:'spki',format:'der'}).subarray(-65).toString('hex')
 return nonce=>({pub,proof:sign('sha256',Buffer.from(nonce),{key:privateKey,dsaEncoding:'ieee-p1363'}).toString('hex')})
}
function guest(h){
 const {key}=h.request({op:'hello'})
 return (op,data={})=>h.request({key,op,...data})
}
function login(client,key){return client('identify',key(client('challenge').nonce))}
const config={mode:'FFA',cap:8,size:1}
test('device challenge is single-use, expiring and bound to a session and key',()=>{
 const db=accounts(),h=hub(db),a=guest(h),b=guest(h),key=identity()
 try{
   const proof=key(a('challenge').nonce)
   assert.throws(()=>b('identify',proof),/expired/)
   assert.throws(()=>a('identify',{...proof,pub:identity()('different').pub}),/Invalid profile/)
   assert.throws(()=>a('identify',proof),/expired/)
   const delayed=key(b('challenge').nonce)
   for(let i=0;i<401;i++)h.advance()
   assert.throws(()=>b('identify',delayed),/expired/)
   assert.throws(()=>b('profile',{account:1}),/Sign in/)
   const account=login(a,key)
   assert.equal(account.self.xp,0)
   assert.deepEqual(Object.keys(account.self).sort(),['id','kills','played','wins','xp'])
   assert.equal(login(b,key).self.id,account.self.id)
   const room=a('create',config)
   assert.throws(()=>b('join',{code:room.code}),/already playing/)
   assert.throws(()=>a('guest'),/Leave/)
   a('leave');a('guest')
   assert.throws(()=>a('profile'),/Sign in/)
 }finally{db.close()}
})
test('server credits a finished room once, persists scores and blocks through restart',()=>{
 const dir=mkdtempSync(join(tmpdir(),'brl-test-')),file=join(dir,'test.sqlite')
 let db=accounts(file)
 try{
   const h=hub(db),a=guest(h),b=guest(h),ka=identity(),kb=identity()
   login(a,ka);login(b,kb)
   const {code}=a('create',config)
   b('join',{code});a('start')
   const r=h.rooms.get(code),entry=r.ranked
   a('poll',{seq:1,input:{dx:0,dz:0,yaw:0,xp:99999,kills:999}})
   assert.throws(()=>b('credit',{xp:1000}))
   for(let i=0;i<2401;i++){
     if(i%50===0){a('poll');b('poll')}
     h.advance()
   }
   assert.equal(r.game.state.winner,-1)
   r.ranked=entry;db.finish(r)
   a('report',{id:b('poll').id,body:'conduct'})
   a('block',{id:b('poll').id})
   a('leave');b('leave')
   assert.equal(a('profile').self.xp,20)
   db.close();db=accounts(file)
   const next=hub(db),c=guest(next),d=guest(next)
   const profile=login(c,ka)
   assert.equal(profile.self.played,1);assert.equal(profile.self.kills,0)
   assert.equal(profile.top.length,2)
   login(d,kb)
   const room=c('create',config)
   assert.throws(()=>d('join',{code:room.code}),/restricted/)
 }finally{db.close();rmSync(dir,{recursive:true})}
})
test('guest opposition has no ranking and request limits reset',()=>{
 const db=accounts(),h=hub(db),a=guest(h),b=guest(h)
 try{
   login(a,identity())
   const {code}=a('create',config)
   b('join',{code});a('start')
   assert.ok(!h.rooms.get(code).ranked)
   assert.throws(()=>{for(let i=0;i<41;i++)a('poll')},/Slow down/)
   for(let i=0;i<20;i++)h.advance()
   assert.equal(a('poll').code,code)
 }finally{db.close()}
})
test('Lebanese cues fall back to captions when only remote speech is available',()=>{
 const choice={value:'voice'},caption={},status={}
 const c=callouts(choice,caption,status,{getVoices:()=>[{lang:'ar-LB',localService:false}],speak:()=>assert.fail(),addEventListener(){}})
 choice.onchange()
 assert.match(status.textContent,/captions only/)
 c.update({mode:'Royale',t:1,radius:20},{hp:100,chute:true,y:12})
 assert.match(caption.textContent,/المظلّة/)
 c.update({mode:'Royale',t:80,radius:2},{hp:90,x:3,z:0,y:0})
 assert.match(caption.textContent,/الدائرة/)
 c.clear()
 assert.equal(caption.textContent,'')
})
test('room results determine rankings, logout cannot read standings and abandoned seats cannot claim rewards',()=>{
 const db=accounts(),h=hub(db),a=guest(h),b=guest(h)
 try{
   login(a,identity());login(b,identity())
   const {code}=a('create',config)
   b('join',{code});a('start')
   const room=h.rooms.get(code)
   const [winner,loser]=room.game.state.players
   // A server fixture for the credit transaction. Browser rounds separately
   // play through a complete match with normal server-owned scoring.
   winner.kills=12;loser.kills=2;room.game.state.winner=winner.team
   h.advance()
   a('start')
   const rematch=room.game.state
   b('leave')
   rematch.winner=rematch.players[1].team
   h.advance();a('leave')
   const first=a('profile',{id:b('profile').self.id,xp:5000})
   assert.equal(first.self.xp,200)
   assert.equal(first.self.played,2)
   assert.equal(first.self.wins,1)
   assert.equal(first.self.kills,12)
   assert.deepEqual(first.top.map(p=>p.xp),[200,40])
   assert.equal(b('profile').self.played,1)
   b('guest')
   assert.throws(()=>b('profile',{id:first.self.id}),/Sign in/)
 }finally{db.close()}
})
