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
 assert.equal(worker.terminated,true)
 assert.doesNotThrow(()=>host.start(cfg()).close())
})

test('worker error followed by exit releases capacity exactly once',()=>{
 FakeWorker.instances=[]
 const host=districts(1,FakeWorker),match=host.start(cfg()),worker=FakeWorker.instances[0]
 worker.emit('error',new Error('injected failure'))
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
 worker.emit('exit',0)
 assert.equal(match.state.winner,0)
 assert.doesNotThrow(()=>host.start(cfg()).close())
})

test('operator close is idempotent and does not misreport an intentional stop',()=>{
 FakeWorker.instances=[]
 const host=districts(1,FakeWorker),match=host.start(cfg()),worker=FakeWorker.instances[0]
 match.close();match.close();worker.emit('error',new Error('late stop'));worker.emit('exit',1)
 assert.equal(match.state.winner,null)
 assert.equal(match.state.failed,false)
 assert.equal(worker.terminated,true)
 assert.doesNotThrow(()=>host.start(cfg()).close())
})
