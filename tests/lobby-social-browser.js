// Real independent browser contexts: device keys are generated only inside
// the isolated test browsers. No credentials or link codes go into logs.
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {chromium} from 'playwright'
import {local} from '../server/local.js'
let host,browser
try{
 host=local();await once(host,'listening')
 const url='http://127.0.0.1:'+host.address().port+'/',errors=[]
 browser=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox','--disable-webgpu','--enable-unsafe-swiftshader']})
 async function open(width=390,height=844){
   const page=await browser.newPage({viewport:{width,height},hasTouch:width<1000,reducedMotion:'reduce'})
   page.on('pageerror',e=>errors.push(e.message))
   await page.goto(url);await page.waitForSelector('#signIn:enabled')
   return page
 }
 async function signIn(page){
   await page.click('#signIn');await page.waitForSelector('#missions li:visible')
   return await page.textContent('#accountName')
 }
 const a=await open(1280,760),b=await open(),linked=await open()
 const an=await signIn(a),bn=await signIn(b)
 assert.notEqual(an,bn)
 await a.locator('#deviceLink summary').click()
 await a.click('#linkStart');await a.waitForSelector('#linkOutput:visible')
 const token=await a.inputValue('#linkOutput')
 await linked.locator('#deviceLink summary').click()
 await linked.fill('#linkInput',token);await linked.click('#linkClaim')
 await linked.waitForSelector('#missions li:visible')
 assert.equal(await linked.textContent('#accountName'),an)
 assert.equal(await linked.inputValue('#linkInput'),'')
 await linked.reload();await linked.waitForSelector('#missions li:visible')
 assert.equal(await linked.textContent('#accountName'),an)
 // Use a separately signed room session from each actual browser's
 // nonextractable device key to establish the mutual friendship fixture.
 async function roomSession(page){
   return page.evaluate(async()=>{
     const pair=await new Promise((resolve,reject)=>{
       const r=indexedDB.open('brl-device',1);r.onerror=reject
       r.onsuccess=()=>{const db=r.result,tx=db.transaction('device'),q=tx.objectStore('device').get('key');q.onsuccess=()=>{resolve(q.result);db.close()};q.onerror=reject}
     })
     const post=async data=>{
       const r=await fetch('/match',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
       const v=await r.json();if(!r.ok)throw Error(v.error);return v
     }
     const hello=await post({op:'hello'})
     window.roomRequest=(op,data={})=>post({key:hello.key,op,...data})
     const {nonce}=await window.roomRequest('challenge')
     const hex=b=>Array.from(new Uint8Array(b),n=>n.toString(16).padStart(2,'0')).join('')
     const pub=hex(await crypto.subtle.exportKey('raw',pair.publicKey))
     const proof=hex(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},pair.privateKey,new TextEncoder().encode(nonce)))
     await window.roomRequest('identify',{pub,proof})
     return hello.id
   })
 }
 const pa=await roomSession(a),pb=await roomSession(b)
 const request=(page,op,data={})=>page.evaluate(([op,data])=>window.roomRequest(op,data),[op,data])
 const room=await request(a,'create',{mode:'Relay',size:2,cap:8})
 await a.evaluate(()=>{window.hostKeep=setInterval(()=>window.roomRequest('poll').catch(()=>{}),5000)})
 await request(b,'join',{code:room.code})
 await request(a,'friend',{id:pb});await request(b,'friend',{id:pa});await request(b,'leave')
 await b.locator('#friendPresence').check()
 // The host lobby can see only mutual opt-in presence, not the test room
 // session's key or the recipient's position.
 await a.getByRole('button',{name:'Invite',exact:true}).waitFor({timeout:15000})
 await a.getByRole('button',{name:'Invite',exact:true}).click()
 await b.getByRole('button',{name:'Accept',exact:true}).waitFor({timeout:15000})
 assert.equal(await b.evaluate(()=>document.documentElement.scrollWidth),390)
 await b.getByRole('button',{name:'Accept',exact:true}).click()
 await b.waitForSelector('#join:visible',{timeout:120000})
 assert.equal(await b.inputValue('#invite'),room.code)
 assert.equal(await b.inputValue('#format'),'Relay')
 await b.click('#join');await b.waitForSelector('#members:visible')
 assert.match(await b.textContent('#roomCode'),/Relay/)
 await b.click('#leaveRoom')
 await a.evaluate(()=>clearInterval(window.hostKeep))
 await request(a,'leave')
 // Revoke from original device through the real UI, not a synthetic
 // account state. The linked browser loses access on its next request.
 await a.getByRole('button',{name:'Remove all linked devices'}).waitFor({timeout:15000})
 a.once('dialog',d=>d.accept())
 await a.click('#revokeLinks')
 await a.waitForFunction(()=>document.querySelector('#linkedCount').textContent.startsWith('0 of 4'))
 await linked.reload()
 await linked.waitForFunction(()=>document.querySelector('#profileMessage').textContent.includes('Device link revoked'))
 assert.equal(await linked.textContent('#accountName'),'Guest · unranked')
 assert.deepEqual(errors,[])
 console.log('Independent browsers: persistent linked key, opt-in mutual presence, Relay invite and actual join, original-device revocation')
}finally{await browser?.close();host?.close();host?.closeAllConnections()}
