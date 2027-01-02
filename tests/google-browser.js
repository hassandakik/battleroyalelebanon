// Google sign-in in the lobby, in a real local browser, without Google: the
// room server is given a verifier whose keys are made here, and the browser's
// request for Google's script is answered by a stand-in from this file, so
// nothing leaves the machine. What this cannot show is Google's real button,
// consent screen, or an origin authorised for a real client ID.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {generateKeyPairSync,createSign} from 'node:crypto'
import {local} from '../server/local.js'
import {googleVerifier} from '../server/google.js'
const clientId='1234567890-localtestonly.apps.googleusercontent.com',script='https://accounts.google.com/gsi/client'
const {publicKey,privateKey}=generateKeyPairSync('rsa',{modulusLength:2048})
const b64=value=>Buffer.from(JSON.stringify(value)).toString('base64url')
function mint(nonce,audience,sub){
 const now=Math.floor(Date.now()/1000)
 const body=b64({alg:'RS256',kid:'local-1',typ:'JWT'})+'.'+b64({iss:'https://accounts.google.com',aud:audience,azp:audience,sub,email:'someone@example.test',name:'Some One',iat:now,exp:now+3600,nonce})
 return body+'.'+createSign('RSA-SHA256').update(body).sign(privateKey).toString('base64url')
}
// What the stand-in does in place of Google's library: remember the options
// and draw a button that hands the page a token for them.
const standIn=`window.google={accounts:{id:{initialize(o){window.gisOptions=o},renderButton(el,o){
 const b=document.createElement('button');b.id='fakeGoogle';b.type='button';b.textContent='Google button (test stand-in)';b.dataset.text=o.text
 b.onclick=async()=>window.gisOptions.callback({credential:await window.mintGoogle(window.gisOptions.nonce,window.gisOptions.client_id)});el.append(b)}}}}`
let plain,host,browser
const shots=process.env.SHOTS
try{
 browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox','--disable-webgpu','--enable-unsafe-swiftshader']})
 const errors=[]
 async function open(root,viewport,subject){
   const context=await browser.newContext({viewport,hasTouch:viewport.width<1000,reducedMotion:'reduce'}),page=await context.newPage()
   page.outside=[]
   // Every request that is not for this room server stops here.
   await context.route(url=>!url.href.startsWith(root),route=>{
     page.outside.push(route.request().url())
     return route.request().url()===script?route.fulfill({contentType:'text/javascript',body:standIn}):route.abort()
   })
   await context.exposeFunction('mintGoogle',(nonce,audience)=>mint(nonce,audience,subject))
   page.on('pageerror',e=>errors.push(e.message))
   await page.goto(root);await page.waitForSelector('#rankCard')
   return page
 }
 const desktop={width:1280,height:800},phone={width:390,height:844}
 // A room server without GOOGLE_CLIENT_ID: no Google anything.
 plain=local();await once(plain,'listening')
 const off=await open('http://127.0.0.1:'+plain.address().port+'/',desktop,'nobody')
 await off.waitForTimeout(1500)
 assert.equal(await off.locator('#googleBox').count(),0)
 assert.equal(await off.getByText('Google',{exact:false}).count(),0)
 assert.deepEqual(off.outside,[])
 await off.close()
 // A room server configured with a client ID and local keys.
 let keyRequests=0
 const google=googleVerifier({clientId,fetchKeys:async()=>{keyRequests++;return {keys:[{...publicKey.export({format:'jwk'}),kid:'local-1',alg:'RS256',use:'sig'}],maxAge:3600}}})
 host=local(0,undefined,':memory:',{google});await once(host,'listening')
 const root='http://127.0.0.1:'+host.address().port+'/'
 const a=await open(root,desktop,'subject-one')
 // Shown to a guest, and still nothing has been asked of Google.
 await a.waitForSelector('#googleBox:visible')
 assert.equal(await a.textContent('#googleStart'),'Sign in with Google')
 assert.deepEqual(a.outside,[]);assert.equal(keyRequests,0)
 // Sign in with the device profile and link a Google account to it.
 await a.click('#signIn');await a.waitForSelector('#missions li:visible')
 const name=await a.textContent('#accountName')
 await a.waitForFunction(()=>document.querySelector('#googleStart').textContent==='Link a Google account')
 assert.deepEqual(a.outside,[])
 await a.focus('#googleStart');await a.keyboard.press('Enter')
 await a.waitForSelector('#fakeGoogle')
 assert.deepEqual(a.outside,[script],'Google is contacted only after the button is pressed, and only for its script')
 assert.equal(await a.evaluate(()=>window.gisOptions.client_id),clientId)
 assert.match(await a.evaluate(()=>window.gisOptions.nonce),/^[0-9a-f]{64}$/)
 assert.equal(await a.getAttribute('#fakeGoogle','data-text'),'continue_with')
 if(shots)await a.screenshot({path:shots+'/google-link.png',fullPage:true})
 await a.click('#fakeGoogle')
 await a.getByText('Google account linked.',{exact:true}).waitFor()
 assert.equal(keyRequests,1)
 assert.equal(await a.isVisible('#googleUnlink'),true);assert.equal(await a.isVisible('#googleStart'),false)
 assert.equal(await a.locator('#fakeGoogle').count(),0)
 // A second device, phone sized: the same Google identity brings the profile over.
 const b=await open(root,phone,'subject-one')
 await b.waitForSelector('#googleBox:visible')
 assert.equal(await b.textContent('#accountName'),'Guest · unranked')
 assert.equal(await b.evaluate(()=>document.documentElement.scrollWidth),phone.width)
 if(shots)await b.screenshot({path:shots+'/google-phone.png',fullPage:true})
 await b.locator('#googleStart').tap();await b.waitForSelector('#fakeGoogle')
 assert.equal(await b.getAttribute('#fakeGoogle','data-text'),'signin_with')
 assert.ok((await b.locator('#googleStart').boundingBox()).height>=44)
 await b.locator('#fakeGoogle').tap()
 await b.waitForFunction(expected=>document.querySelector('#accountName').textContent===expected,name,{timeout:20000})
 await b.waitForSelector('#missions li:visible')
 assert.equal(await b.evaluate(()=>document.documentElement.scrollWidth),phone.width)
 // It is now a linked device: after a reload it signs in with its own key, with no Google request.
 const asked=b.outside.length
 await b.reload();await b.waitForSelector('#missions li:visible')
 assert.equal(await b.textContent('#accountName'),name)
 assert.equal(b.outside.length,asked)
 await a.waitForFunction(()=>document.querySelector('#linkedCount').textContent.startsWith('1 of 4'),null,{timeout:20000})
 // A Google identity nobody linked restores nothing.
 const c=await open(root,phone,'subject-two')
 await c.waitForSelector('#googleBox:visible')
 await c.locator('#googleStart').tap();await c.waitForSelector('#fakeGoogle');await c.locator('#fakeGoogle').tap()
 await c.getByText('No profile is linked to this Google account',{exact:true}).waitFor()
 assert.equal(await c.textContent('#accountName'),'Guest · unranked')
 // A token for another audience is refused without saying why.
 await c.evaluate(()=>{window.gisOptions=null})
 await c.waitForTimeout(1100)
 await c.locator('#googleStart').tap();await c.waitForSelector('#fakeGoogle')
 await c.evaluate(()=>{window.gisOptions.client_id='999-someone-else.apps.googleusercontent.com'})
 await c.locator('#fakeGoogle').tap()
 await c.getByText('Google sign-in was not accepted',{exact:true}).waitFor()
 // Unlink on the first device.
 await a.click('#googleUnlink')
 await a.getByText('Google account unlinked.',{exact:true}).waitFor()
 assert.equal(await a.textContent('#googleStart'),'Link a Google account')
 if(shots)await a.screenshot({path:shots+'/google-desktop.png',fullPage:true})
 for(const page of [a,b,c])assert.ok(page.outside.every(url=>url===script),page.outside.join(' '))
 assert.deepEqual(errors,[])
 console.log('Google sign-in (stand-in keys and script, no Google contact): absent when unconfigured, link by keyboard, restore on a second device by touch, unknown identity and wrong audience refused, unlink')
}finally{await browser?.close();for(const s of [plain,host]){s?.close();s?.closeAllConnections()}}
