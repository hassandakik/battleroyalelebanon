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
   b('join',{code});const {round}=a('start')
   const r=h.rooms.get(code),entry=r.ranked
   a('poll',{round,seq:1,input:{dx:0,dz:0,yaw:0,xp:99999,kills:999}})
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

test('operator review evicts active sessions, survives restart, permits reversal and expires old cases',()=>{
 const dir=mkdtempSync(join(tmpdir(),'brl-review-')),path=join(dir,'case.sqlite')
 let now=1000
 const open=()=>accounts(path,()=>now)
 let db=open(),operator=open()
 try{
   const h=hub(db),a=guest(h),b=guest(h),key=identity()
   const owner=login(a,identity()).self.id,target=login(b,key).self.id
   const {code}=a('create',config)
   const {id}=b('join',{code})
   a('report',{id})
   const [report]=operator.cases()
   assert.equal(report.target,target)
   assert.equal(report.owner,owner)
   assert.equal(report.status,'pending')
   assert.throws(()=>a('suspend',{id,caseId:report.caseId}))
   assert.throws(()=>operator.decide(report.caseId,'invalid'))
   operator.decide(report.caseId,'suspend')
   assert.throws(()=>operator.decide(report.caseId,'suspend'))
   for(let i=0;i<20;i++)h.advance()
   assert.equal(a('poll').roster.length,1)
   assert.throws(()=>b('poll'),/expired/)
   db.close();db=open()
   assert.throws(()=>login(guest(hub(db)),key),/suspended/)
   operator.decide(report.caseId,'restore')
   assert.equal(login(guest(hub(db)),key).self.id,target)
   db.flag(owner,target,'next')
   const getPending=()=>operator.cases().find(c=>c.status==='pending')
   operator.decide(getPending().caseId,'dismiss')
   db.flag(owner,target,'third')
   operator.decide(getPending().caseId,'suspend')
   now+=86400000
   assert.equal(db.suspended(target),false)
   now+=30*86400000
   assert.deepEqual(operator.cases(),[])
 }finally{operator.close();db.close();rmSync(dir,{recursive:true})}
})
test('a removed profile stays out of the same room across a fresh login',()=>{
 const db=accounts()
 try{
   const h=hub(db),a=guest(h),b=guest(h),c=guest(h),key=identity()
   login(b,key)
   const {code}=a('create',config)
   const {id}=b('join',{code})
   a('remove',{id})
   login(c,key)
   assert.throws(()=>c('join',{code}),/restricted/)
   const {code:next}=c('create',config)
   assert.notEqual(next,code)
 }finally{db.close()}
})

test('legacy reports migrate and the operator CLI records decisions without disclosing keys or room codes',async()=>{
 const {DatabaseSync}=await import('node:sqlite')
 const {execFileSync}=await import('node:child_process')
 const {mkdirSync}=await import('node:fs')
 const dir=mkdtempSync(join(tmpdir(),'brl-old-'))
 try{
   mkdirSync(join(dir,'.brl'))
   const file=join(dir,'.brl','rooftop.sqlite')
   const db=new DatabaseSync(file)
   db.exec(`CREATE TABLE flags(owner INTEGER,target INTEGER,room TEXT,created INTEGER,PRIMARY KEY(owner,target,room));`)
   db.prepare('INSERT INTO flags VALUES(?,?,?,?)').run(1,2,'hidden-room',Date.now())
   db.close()
   const migrated=accounts(file)
   const [prior]=migrated.cases()
   assert.equal(prior.reason,'Player conduct')
   assert.equal(prior.status,'pending')
   migrated.flag(1,2,'other','Spam')
   migrated.close()
   const run=(...args)=>execFileSync(process.execPath,['tools/moderate.js',...args],{encoding:'utf8',env:{...process.env,HOME:dir,USERPROFILE:dir}})
   const result=run('list')
   assert.match(result,/Spam/)
   assert.ok(!result.includes('hidden-room'))
   assert.match(run('suspend',prior.caseId),/suspended/)
   assert.match(run('restore',prior.caseId),/restored/)
 }finally{rmSync(dir,{recursive:true})}
})
test('failed settlement is rolled back and surfaced to the room',()=>{
 const db=accounts()
 try{
   const h=hub(db),a=guest(h),b=guest(h)
   login(a,identity());login(b,identity())
   const {code}=a('create',config)
   b('join',{code});a('start')
   const room=h.rooms.get(code)
   // A database constraint failure after crediting the first participant.
   room.game.state.players[1].kills=Symbol('invalid fixture')
   room.game.state.winner=room.game.state.players[0].team
   h.advance()
   assert.ok(a('poll').creditError)
   a('leave');b('leave')
   assert.equal(a('profile').self.xp,0)
   assert.equal(b('profile').self.xp,0)
 }finally{db.close()}
})

test('ranked settlement awards daily missions and permanent outfits once and survives UTC rollover',()=>{
 const dir=mkdtempSync(join(tmpdir(),'brl-pass-')),file=join(dir,'pass.sqlite')
 const day=86400000,epoch=Date.UTC(2026,11,28)
 let time=epoch+day-1, db=accounts(file,()=>time)
 const ka=identity(),kb=identity()
 try{
   const h=hub(db),a=guest(h),b=guest(h),late=guest(h)
   const owner=login(a,ka).self.id
   login(b,kb)
   assert.throws(()=>a('equip',{outfit:'Coast'}),/locked/)
   assert.throws(()=>late('equip',{outfit:'Cedar'}),/Sign in/)
   const cfg={mode:'Control',size:2,cap:8}
   const {code}=a('create',cfg);a('party');guest(h)('queue',cfg);b('queue',cfg);a('start')
   assert.throws(()=>late('live',cfg),/No live arena/)
   const room=h.rooms.get(code)
   function settle(kills){
     const receipt=room.ranked
     room.game.state.players[0].kills=kills
     room.game.state.winner=room.game.state.players[0].team
     h.advance()
     room.ranked=receipt;db.finish(room)
   }
   settle(5)
   const one=db.profile(owner)
   assert.deepEqual(one.pass.missions.map(m=>m.progress),[1,5,1])
   assert.equal(one.self.xp,110)
   assert.equal(one.pass.xp,190)
   assert.equal(one.pass.wins,1)
   assert.equal(one.pass.outfits.find(o=>o.name==='Coast').owned,true)
   for(let i=0;i<4;i++){a('start');settle(5)}
   assert.equal(db.profile(owner).pass.xp,670)
   assert.equal(db.profile(owner).pass.outfits.find(o=>o.name==='Orchard').owned,true)
   a('leave');b('leave');a('equip',{outfit:'Orchard'})
   time=epoch+day
   assert.deepEqual(a('profile').pass.missions.map(m=>m.progress),[0,0,0])
   assert.equal(a('profile').pass.xp,670)
   db.close()
   time=epoch+28*day
   db=accounts(file,()=>time)
   const persisted=login(guest(hub(db)),ka).pass
   assert.equal(persisted.xp,0)
   assert.equal(persisted.wins,0)
   assert.equal(persisted.outfit,'Orchard')
   assert.ok(persisted.outfits.every(o=>o.owned))
 }finally{db.close();rmSync(dir,{recursive:true,force:true})}
})

test('signed friendship is mutual, persists after new sessions and restart, and blocking removes it',()=>{
 const dir=mkdtempSync(join(tmpdir(),'brl-friends-')),file=join(dir,'friends.sqlite')
 const ka=identity(),kb=identity()
 let db=accounts(file)
 try{
   let h=hub(db),a=guest(h),b=guest(h)
   const aid=login(a,ka).self.id,bid=login(b,kb).self.id
   const {code}=a('create',config);b('join',{code})
   const pa=a('poll').id,pb=b('poll').id
   a('friend',{id:pb})
   assert.ok(b('poll').roster.find(r=>r.id===pa).ask)
   assert.equal(a('poll').roster.find(r=>r.id===pb).friend,false)
   b('friend',{id:pa})
   assert.equal(a('poll').roster.find(r=>r.id===pb).friend,true)
   a('leave');b('leave')
   assert.deepEqual(a('profile').friends,[{id:bid,accepted:1}])
   db.close();db=accounts(file);h=hub(db);a=guest(h);b=guest(h)
   assert.deepEqual(login(a,ka).friends,[{id:bid,accepted:1}])
   assert.deepEqual(login(b,kb).friends,[{id:aid,accepted:1}])
   const room=a('create',config);b('join',{code:room.code})
   assert.ok(a('poll').roster.find(r=>r.id===b('poll').id).friend)
   a('unfriend',{id:b('poll').id});assert.equal(a('poll').roster.find(r=>r.id===b('poll').id).friend,false)
   a('friend',{id:b('poll').id});b('friend',{id:a('poll').id})
   b('block',{id:a('poll').id})
   a('leave');b('leave')
   assert.deepEqual(a('profile').friends,[])
   assert.deepEqual(b('profile').friends,[])
   assert.throws(()=>db.friend(aid,bid),/unavailable/)
 }finally{db.close();rmSync(dir,{recursive:true,force:true})}
})
