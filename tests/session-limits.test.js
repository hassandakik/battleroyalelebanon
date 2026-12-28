import test from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {request} from 'node:http'
import {hub} from '../server/hub.js'
test('one network cannot exhaust the public session pool',()=>{
 const h=hub(null)
 const first=h.request({op:'hello'},'203.0.113.5')
 for(let i=1;i<16;i++)h.request({op:'hello'},'203.0.113.5')
 assert.throws(()=>h.request({op:'hello'},'203.0.113.5'),/Too many sessions/)
 assert.ok(h.request({op:'hello'},'203.0.113.6').key)
 // Existing sessions keep working, and expired ones free their place.
 assert.equal(h.request({op:'poll',key:first.key},'203.0.113.5').id,first.id)
 for(let i=0;i<620;i++)h.advance()
 assert.ok(h.request({op:'hello'},'203.0.113.5').key)
})
test('loopback play has no per-network limit',()=>{
 const h=hub(null)
 for(let i=0;i<40;i++)h.request({op:'hello'})
})
test('the limit reads only the proxy header named by the operator',async t=>{
 let local
 try{({local}=await import('../server/local.js'))}catch(e){return t.skip(e.message)}
 const server=local(0,undefined,undefined,{origin:'https://play.example',clientHeader:'cf-connecting-ip'})
 await once(server,'listening')
 const hello=headers=>new Promise((done,fail)=>{
   const r=request({port:server.address().port,host:'127.0.0.1',path:'/match',method:'POST',headers:{host:'play.example',origin:'https://play.example','content-type':'application/json',...headers}},res=>{
     let body='';res.on('data',c=>body+=c).on('end',()=>done({status:res.statusCode,...JSON.parse(body)}))
   })
   r.on('error',fail);r.end('{"op":"hello"}')
 })
 try{
   for(let i=0;i<16;i++)assert.ok((await hello({'cf-connecting-ip':'198.51.100.7','x-forwarded-for':'10.0.0.'+i})).key)
   assert.match((await hello({'cf-connecting-ip':'198.51.100.7','x-forwarded-for':'10.9.9.9'})).error,/Too many sessions/)
   assert.ok((await hello({'cf-connecting-ip':'198.51.100.8'})).key)
 }finally{server.close();server.closeAllConnections()}
})
