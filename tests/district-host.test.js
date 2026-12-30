import test from 'node:test'
import assert from 'node:assert/strict'
import {EventEmitter} from 'node:events'
import {districts} from '../server/district-host.js'

class FakeWorker extends EventEmitter{
 static instances=[]
 constructor(url,options){super();this.url=url;this.options=options;this.terminated=false;this.posts=[];FakeWorker.instances.push(this)}
 postMessage(value){this.posts.push(value)}
 terminate(){this.terminated=true;return Promise.resolve(0)}
}
const cfg=()=>({ids:['P1'],teams:[0],size:1,area:0,seed:1})

test('unexpected worker exit fails the match closed and releases its capacity slot',()=>{
 FakeWorker.instances=[]
 const host=districts(1,FakeWorker),match=host.start(cfg()),worker=FakeWorker.instances[0]
 worker.emit('exit',1)
 assert.equal(match.state.winner,-1)
 assert.equal(match.state.failed,true)
 assert.equal(worker.terminated,false)
 assert.doesNotThrow(()=>host.start(cfg()).close())
})

test('worker error followed by exit releases capacity exactly once',()=>{
 FakeWorker.instances=[]
 const host=districts(1,FakeWorker),match=host.start(cfg()),worker=FakeWorker.instances[0]
 worker.emit('error',new Error('injected failure'))
 assert.equal(host.available(),false)
 worker.emit('exit',1)
 worker.emit('exit',1)
 assert.equal(match.state.winner,-1)
 assert.equal(match.state.failed,true)
 assert.doesNotThrow(()=>host.start(cfg()).close())
})

test('reported match result closes the worker and ignores its expected exit',()=>{
 FakeWorker.instances=[]
 const host=districts(1,FakeWorker),match=host.start(cfg()),worker=FakeWorker.instances[0]
 worker.emit('message',{t:20,winner:0,players:[{id:'P1',team:0}],reports:{P1:{lootVersion:0}}})
 assert.equal(match.state.winner,0)
 assert.equal(match.state.failed,false)
 assert.equal(host.available(),false)
 assert.throws(()=>host.start(cfg()),/busy/)
 assert.deepEqual(match.report('P1'),{lootVersion:0})
 worker.emit('exit',0)
 assert.equal(match.state.winner,0)
 assert.doesNotThrow(()=>host.start(cfg()).close())
})

test('operator close is idempotent and does not misreport an intentional stop',()=>{
 FakeWorker.instances=[]
 const host=districts(1,FakeWorker),match=host.start(cfg()),worker=FakeWorker.instances[0]
 match.close();match.close()
 assert.equal(host.available(),false)
 assert.deepEqual(worker.posts,[['close']])
 worker.emit('message',{t:1,winner:0,players:[],reports:{P1:{t:1}}})
 assert.equal(match.report('P1'),undefined)
 worker.emit('error',new Error('late stop'));worker.emit('exit',1)
 assert.equal(match.state.winner,null)
 assert.equal(match.state.failed,false)
 assert.equal(worker.terminated,false)
 assert.doesNotThrow(()=>host.start(cfg()).close())
})

test('an unresponsive closing worker is terminated after the grace period',t=>{
 t.mock.timers.enable({apis:['setTimeout']})
 const host=districts(1,FakeWorker),match=host.start(cfg()),worker=FakeWorker.instances.at(-1)
 match.close()
 t.mock.timers.tick(9999)
 assert.equal(worker.terminated,false)
 t.mock.timers.tick(1)
 assert.equal(worker.terminated,true)
 assert.equal(host.available(),false)
 worker.emit('exit',1)
 assert.equal(host.available(),true)
 assert.equal(match.state.failed,false)
})

test('a failed worker constructor does not consume district capacity',()=>{
 let attempts=0
 class FailingWorker extends FakeWorker{
   constructor(...args){if(++attempts===1)throw Error('injected launch failure');super(...args)}
 }
 const host=districts(1,FailingWorker)
 assert.equal(host.available(),true)
 assert.throws(()=>host.start(cfg()),/injected launch failure/)
 assert.equal(host.available(),true)
 const match=host.start(cfg())
 assert.equal(host.available(),false)
 match.close()
 assert.equal(host.available(),false)
 FakeWorker.instances.at(-1).emit('exit',0)
 assert.equal(host.available(),true)
})

test('worker completion timing is opt-in and stays outside client snapshots',()=>{
 FakeWorker.instances=[]
 const observations=[],host=districts(1,FakeWorker,(id,m,at)=>observations.push([id,m,at]))
 const match=host.start(cfg()),worker=FakeWorker.instances[0]
 assert.equal(worker.options.workerData.profile,true)
 const snapshot={lootVersion:1}
 worker.emit('message',{t:0,winner:null,players:[],reports:{P1:snapshot}})
 const profile={t:1,at:120.5,cost:3.2}
 worker.emit('message',{t:1,winner:null,players:[],reports:{P1:snapshot},profile})
 assert.deepEqual(observations.map(([id,m])=>[id,m]),[[1,profile]])
 assert.ok(Number.isFinite(observations[0][2]))
 match.step()
 assert.equal(worker.posts[0][0],'step')
 assert.ok(Number.isFinite(worker.posts[0][1]))
 assert.deepEqual(match.report('P1'),snapshot)
 assert.equal(match.state.profile,undefined)
 match.close()
 const plain=districts(1,FakeWorker).start(cfg())
 assert.equal(FakeWorker.instances[1].options.workerData.profile,undefined)
 FakeWorker.instances[1].emit('message',{t:0,winner:null,players:[],reports:{}})
 plain.step()
 assert.deepEqual(FakeWorker.instances[1].posts,[['step']])
 plain.close()
})


test('district reports reuse each player and loot variant only within one published frame',()=>{
 const host=districts(1,FakeWorker),match=host.start({...cfg(),ids:['P1','P2'],teams:[0,1]})
 const worker=FakeWorker.instances.at(-1)
 const emit=(t,lootVersion)=>worker.emit('message',{t,winner:null,players:[],reports:{
   P1:{t,lootVersion,loot:[[1,0,0,0]],me:{ack:t}},
   P2:{t,lootVersion,loot:[[1,0,0,0]],me:{ack:0}}
 }})
 try{
   emit(1,7)
   const known=match.report('P1',7),full=match.report('P1',6)
   assert.equal(match.report('P1',7),known)
   assert.equal(match.report('P1',6),full)
   assert.equal(known.loot,undefined)
   assert.deepEqual(full.loot,[[1,0,0,0]])
   assert.equal(match.report('P2',7).me.ack,0)
   emit(2,8)
   assert.equal(match.report('P1',8).me.ack,2)
   assert.notEqual(match.report('P1',8),known)
   assert.notEqual(match.report('P1',7),full)
   assert.deepEqual(match.report('P1',7).loot,[[1,0,0,0]])
 }finally{match.close()}
})
