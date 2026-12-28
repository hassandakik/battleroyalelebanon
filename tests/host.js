// Start the actual CLI twice with an isolated empty home. No access to a
// player's database. Refuse to run the test against any other local process.
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {request as raw} from 'node:http'
import {mkdtempSync,rmSync,existsSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {createHash,generateKeyPairSync,sign} from 'node:crypto'
import {local} from '../server/local.js'

const dir=mkdtempSync(join(tmpdir(),'brl-profile-'))
const database=join(dir,'.brl','rooftop.sqlite')
const {publicKey,privateKey}=generateKeyPairSync('ec',{namedCurve:'prime256v1'})
const pub=publicKey.export({type:'spki',format:'der'}).subarray(-65).toString('hex')
async function start(){
 const child=spawn(process.execPath,['server/local.js'],{env:{...process.env,HOME:dir,USERPROFILE:dir,BRL_DATA:join(dir,'.brl'),PORT:'8080'}})
 const closed=once(child,'exit')
 const ready=await Promise.race([once(child.stdout,'data'),closed])
 assert.ok(String(ready[0]).includes('Local rooftop rooms'),'CLI startup failed, check for occupied port')
 try{
   const base='http://127.0.0.1:8080'
   const post=(data,origin=base)=>fetch(base+'/match',{method:'POST',headers:{'Content-Type':'application/json',Origin:origin},body:JSON.stringify(data)})
   assert.equal((await post({op:'hello'},'http://localhost:3000')).status,403)
   assert.equal((await post({body:'ب'.repeat(9000)})).status,413)
   const request=async data=>{
     const res=await post(data)
     assert.equal(res.status,200)
     return res.json()
   }
   const {key}=await request({op:'hello'})
   const {nonce}=await request({op:'challenge',key})
   const proof=sign('sha256',Buffer.from(nonce),{key:privateKey,dsaEncoding:'ieee-p1363'}).toString('hex')
   const result=await request({op:'identify',key,proof,pub})
   assert.ok(existsSync(database))
   assert.equal((await post({op:'identify',key,proof,pub})).status,400)
   assert.ok(!JSON.stringify(result).includes(pub))
   return {key,id:result.self.id}
 }finally{child.kill();await closed}
}
try{
 const first=await start(),second=await start()
 assert.notEqual(first.key,second.key)
 assert.equal(first.id,second.id)
 const host=local(0,undefined,database)
 await once(host,'listening')
 const res=await fetch('http://127.0.0.1:'+host.address().port+'/match',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op:'profile',key:first.key})})
 // Only game pages and the optional national data are served.
 const root='http://127.0.0.1:'+host.address().port
 for(const path of ['/','/Lebanon-South.html?area=102']){
   const page=await fetch(root+path);assert.equal(page.status,200);assert.ok((await page.text()).includes('name="rooms" content="on"'))
 }
 const map=await fetch(root+'/lebanon.bin')
 assert.equal(map.status,200)
 assert.equal(map.headers.get('content-type'),'application/octet-stream')
 const bytes=Buffer.from(await map.arrayBuffer())
 assert.deepEqual(bytes,(await import('node:fs')).readFileSync('public/lebanon.bin'))
 const tag='"'+createHash('sha256').update(bytes).digest('hex')+'"'
 assert.equal(map.headers.get('etag'),tag)
 assert.equal(map.headers.get('cache-control'),'public, no-cache')
 for(const value of [tag,'W/'+tag,'"stale", W/'+tag,'*']){
   const repeated=await fetch(root+'/lebanon.bin',{headers:{'If-None-Match':value}})
   assert.equal(repeated.status,304)
   assert.equal(repeated.headers.get('etag'),tag)
   assert.equal((await repeated.arrayBuffer()).byteLength,0)
 }
 const stale=await fetch(root+'/lebanon.bin',{headers:{'If-None-Match':'"stale"'}})
 assert.equal(stale.status,200)
 assert.deepEqual(Buffer.from(await stale.arrayBuffer()),bytes)
 assert.equal((await fetch(root+'/lebanon.bin',{headers:{Origin:'http://localhost:3000','If-None-Match':tag}})).status,403)
 const hello=await fetch(root+'/match',{method:'POST',headers:{'Content-Type':'application/json'},body:'{"op":"hello"}'})
 assert.equal(hello.headers.get('cache-control'),'no-store')
 console.log('Map revalidation: '+bytes.byteLength+' body bytes avoided on each unchanged reload')
 for(const path of ['/south.bin','/../package.json','/constructor'])assert.equal((await fetch(root+path)).status,404)
 host.close();host.closeAllConnections()
 // A public address must be https, and outside binding needs one.
 assert.throws(()=>local(0,undefined,':memory:',{bind:'0.0.0.0'}),/BRL_ORIGIN/)
 assert.throws(()=>local(0,undefined,':memory:',{origin:'http://play.example'}),/https/)
 const open=local(0,undefined,':memory:',{origin:'https://play.example'});await once(open,'listening')
 const ask=headers=>new Promise((resolve,reject)=>raw({port:open.address().port,host:'127.0.0.1',path:'/match',method:'POST',headers:{'Content-Type':'application/json',...headers}},r=>{r.resume();resolve(r.statusCode)}).on('error',reject).end('{"op":"hello"}'))
 assert.equal(await ask({Host:'play.example',Origin:'https://play.example'}),200)
 assert.equal(await ask({Host:'play.example',Origin:'https://other.example'}),403)
 assert.equal(await ask({Host:'other.example'}),403)
 open.close();open.closeAllConnections()
 assert.equal(res.status,400)
 console.log('Real process restart, durable profile login, replay, expired session, origin and UTF-8 body limits passed')
}finally{rmSync(dir,{recursive:true})}
