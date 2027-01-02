// Google sign-in, checked entirely on this machine: the RSA keys are made
// here and handed to the verifier through its injected key source. No test
// contacts Google, and the first test shows the server cannot either unless
// the operator has configured a client ID.
import test from 'node:test'
import assert from 'node:assert/strict'
import {generateKeyPairSync,createSign,createHmac,sign as signWith} from 'node:crypto'
import {once} from 'node:events'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {accounts} from '../server/accounts.js'
import {hub} from '../server/hub.js'
import {googleVerifier,googleFromEnv,googleKeys,CERTS,CLOCK_SKEW,TOKEN_LIFE,REFRESH_GAP,KEYS_MIN} from '../server/google.js'

const clientId='1234567890-localtestonly.apps.googleusercontent.com'
const b64=value=>Buffer.from(typeof value==='string'?value:JSON.stringify(value)).toString('base64url')
function signer(kid,bits=2048){
 const {publicKey,privateKey}=generateKeyPairSync('rsa',{modulusLength:bits})
 const jwk={...publicKey.export({format:'jwk'}),kid,alg:'RS256',use:'sig'}
 const mint=(claims,header={})=>{
   const body=b64({alg:'RS256',kid,typ:'JWT',...header})+'.'+b64(claims)
   return body+'.'+createSign('RSA-SHA256').update(body).sign(privateKey).toString('base64url')
 }
 return {jwk,mint,publicKey}
}
const first=signer('key-1'),second=signer('key-2')
// A key source that counts how often it is asked.
function source(keys,maxAge=3600){
 const state={calls:0,keys,maxAge,fail:false}
 state.fetch=async()=>{state.calls++;if(state.fail)throw Error('offline');return {keys:state.keys.map(k=>k.jwk),maxAge:state.maxAge}}
 return state
}
const start=Date.UTC(2027,0,2,12)
function setup(keys=[first]){
 const clock={now:start},from=source(keys)
 const google=googleVerifier({clientId,fetchKeys:from.fetch,now:()=>clock.now})
 const claims=(over={})=>({iss:'https://accounts.google.com',aud:clientId,azp:clientId,sub:'110169484474386276334',
   email:'someone@example.test',email_verified:false,name:'Some One',picture:'https://example.test/p.png',
   iat:Math.floor(clock.now/1000),exp:Math.floor(clock.now/1000)+3600,nonce:'n-1',...over})
 return {clock,from,google,claims}
}
const reason=expected=>error=>{assert.equal(error.message,'Google sign-in was not accepted');assert.equal(error.reason,expected);return true}
function identity(){
 const {publicKey,privateKey}=generateKeyPairSync('ec',{namedCurve:'prime256v1'})
 const pub=publicKey.export({type:'spki',format:'der'}).subarray(-65).toString('hex')
 return nonce=>({pub,proof:signWith('sha256',Buffer.from(nonce),{key:privateKey,dsaEncoding:'ieee-p1363'}).toString('hex')})
}

test('an unconfigured server answers "not configured" and contacts nobody',async t=>{
 const outside=[]
 t.mock.method(globalThis,'fetch',async url=>{outside.push(String(url));throw Error('No network in tests')})
 assert.equal(googleFromEnv({}),null)
 assert.equal(googleFromEnv({GOOGLE_CLIENT_ID:''}),null)
 assert.throws(()=>googleFromEnv({GOOGLE_CLIENT_ID:'not-a-client-id'}),/GOOGLE_CLIENT_ID/)
 const db=accounts(),h=hub(db),s=h.request({op:'hello'}),act=(op,data={})=>h.request({key:s.key,op,...data})
 try{
   for(const op of ['googleChallenge','googleLink','googleRestore','googleUnlink'])
     assert.throws(()=>act(op,{credential:first.mint({sub:'1'})}),/Google sign-in is not configured/)
   const key=identity()
   h.advance()
   const profile=act('identify',key(act('challenge').nonce))
   assert.equal(act('social').social.google,undefined)
   assert.equal(profile.self.id,1)
 }finally{db.close()}
 // The room server itself, started the way `npm run rooms` starts it without the variable.
 const {local}=await import('../server/local.js')
 const host=local();await once(host,'listening')
 try{
   const base='http://127.0.0.1:'+host.address().port
   t.mock.restoreAll()
   const seen=[],real=globalThis.fetch
   t.mock.method(globalThis,'fetch',async(url,options)=>{seen.push(String(url));if(!String(url).startsWith(base))throw Error('No network in tests');return real(url,options)})
   const post=async data=>(await fetch(base+'/match',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})).json()
   const status=await (await fetch(base+'/lobby-status')).json()
   assert.deepEqual(status,{version:1,players:0,waiting:0,active:0})
   const {key}=await post({op:'hello'})
   assert.deepEqual(await post({key,op:'googleChallenge'}),{error:'Google sign-in is not configured'})
   assert.deepEqual(await post({key,op:'googleRestore',credential:first.mint({sub:'1'})}),{error:'Google sign-in is not configured'})
   assert.ok(seen.every(url=>url.startsWith(base)),seen.join(' '))
 }finally{host.close();host.closeAllConnections()}
 assert.deepEqual(outside,[])
 // Configuring it still contacts nobody until a token arrives, and then only the key address.
 const asked=[]
 const configured=googleFromEnv({GOOGLE_CLIENT_ID:clientId},()=>googleKeys(async(url,options)=>{
   asked.push([url,options.redirect]);return {ok:true,headers:new Headers({'cache-control':'public, max-age=19000, must-revalidate'}),json:async()=>({keys:[first.jwk]})}
 }))
 assert.equal(configured.clientId,clientId);assert.deepEqual(asked,[])
 const now=Math.floor(Date.now()/1000)
 const token=first.mint({iss:'accounts.google.com',aud:clientId,sub:'42',iat:now,exp:now+600,nonce:'x'})
 await configured.ready(token)
 assert.deepEqual(asked,[[CERTS,'error']])
 assert.deepEqual(configured.verify(token,'x'),{sub:'42'})
 assert.equal(new URL(CERTS).hostname,'www.googleapis.com')
 await assert.rejects(googleKeys(async()=>({ok:false})),/unavailable/)
})
test('a valid token yields only its subject; audience, issuer, time and nonce are enforced',async()=>{
 const {clock,from,google,claims}=setup()
 const good=first.mint(claims())
 assert.throws(()=>google.verify(good,'n-1'),reason('key'),'No key before it was fetched')
 await google.ready(good)
 assert.equal(from.calls,1)
 // email_verified is not required, and nothing but the subject comes back.
 assert.deepEqual(google.verify(good,'n-1'),{sub:'110169484474386276334'})
 assert.deepEqual(google.verify(first.mint(claims({iss:'accounts.google.com',azp:undefined,email_verified:undefined})),'n-1'),{sub:'110169484474386276334'})
 await google.ready(good);assert.equal(from.calls,1,'Keys are cached')
 // Audience: another client, a list, or a different authorised party.
 assert.throws(()=>google.verify(first.mint(claims({aud:'999-other.apps.googleusercontent.com'})),'n-1'),reason('audience'))
 assert.throws(()=>google.verify(first.mint(claims({aud:[clientId]})),'n-1'),reason('audience'))
 assert.throws(()=>google.verify(first.mint(claims({aud:undefined})),'n-1'),reason('audience'))
 assert.throws(()=>google.verify(first.mint(claims({azp:'999-other.apps.googleusercontent.com'})),'n-1'),reason('audience'))
 // Issuer: exactly Google's two spellings.
 for(const iss of ['https://accounts.google.com.evil.test','http://accounts.google.com','accounts.google.com/','https://evil.test',undefined,['accounts.google.com']])
   assert.throws(()=>google.verify(first.mint(claims({iss})),'n-1'),reason('issuer'),String(iss))
 // Time, with a minute of tolerance either way.
 const s=Math.floor(clock.now/1000)
 assert.throws(()=>google.verify(first.mint(claims({exp:s-CLOCK_SKEW})),'n-1'),reason('expired'))
 assert.deepEqual(google.verify(first.mint(claims({exp:s-CLOCK_SKEW+1})),'n-1'),{sub:'110169484474386276334'})
 assert.throws(()=>google.verify(first.mint(claims({exp:undefined})),'n-1'),reason('expired'))
 assert.throws(()=>google.verify(first.mint(claims({exp:'never'})),'n-1'),reason('expired'))
 assert.throws(()=>google.verify(first.mint(claims({iat:s+CLOCK_SKEW+1})),'n-1'),reason('issued'))
 assert.deepEqual(google.verify(first.mint(claims({iat:s+CLOCK_SKEW})),'n-1'),{sub:'110169484474386276334'})
 assert.throws(()=>google.verify(first.mint(claims({iat:s-TOKEN_LIFE-CLOCK_SKEW-1,exp:s+9999})),'n-1'),reason('issued'))
 assert.throws(()=>google.verify(first.mint(claims({iat:undefined})),'n-1'),reason('issued'))
 assert.throws(()=>google.verify(first.mint(claims({nbf:s+3600})),'n-1'),reason('issued'))
 // The same token an hour and two minutes later.
 clock.now+=(3600+CLOCK_SKEW+1)*1000
 await google.ready(good)
 assert.throws(()=>google.verify(good,'n-1'),reason('expired'))
 clock.now=start
 // Nonce: the one this server issued, exactly.
 for(const nonce of ['n-2','','N-1',undefined,null,7])assert.throws(()=>google.verify(good,nonce),reason('nonce'),String(nonce))
 assert.throws(()=>google.verify(first.mint(claims({nonce:undefined})),'n-1'),reason('nonce'))
 assert.throws(()=>google.verify(first.mint(claims({nonce:undefined})),undefined),reason('nonce'))
 // Subject must be there and plain.
 for(const sub of [undefined,'',7,'a b','x'.repeat(256),{id:1}])assert.throws(()=>google.verify(first.mint(claims({sub})),'n-1'),reason('subject'),String(sub))
})
test('bad signatures, alg none and HS256 key confusion are refused',async()=>{
 const {google,claims}=setup()
 const good=first.mint(claims())
 await google.ready(good)
 const [h,p,sig]=good.split('.')
 // The payload changed after signing, or the signature did.
 assert.throws(()=>google.verify(h+'.'+b64(claims({sub:'999'}))+'.'+sig,'n-1'),reason('signature'))
 assert.throws(()=>google.verify(h+'.'+p+'.'+sig.slice(0,-4)+(sig.endsWith('AAAA')?'BBBB':'AAAA'),'n-1'),reason('signature'))
 assert.throws(()=>google.verify(h+'.'+p+'.'+b64('short'),'n-1'),reason('signature'))
 // Signed by someone else under the known key id.
 const impostor=signer('key-1')
 assert.throws(()=>google.verify(impostor.mint(claims()),'n-1'),reason('signature'))
 // alg none, with and without a signature part.
 for(const alg of ['none','None','NONE','']){
   const body=b64({alg,kid:'key-1',typ:'JWT'})+'.'+b64(claims())
   assert.throws(()=>google.verify(body+'.',  'n-1'),reason('format'),alg)
   assert.throws(()=>google.verify(body+'.'+sig,'n-1'),reason('algorithm'),alg)
   assert.throws(()=>google.verify(body+'.AA','n-1'),reason('algorithm'),alg)
 }
 // HS256 confusion: an HMAC keyed with the public key, in each form an attacker can derive.
 const secrets=[first.publicKey.export({type:'spki',format:'pem'}),first.publicKey.export({type:'pkcs1',format:'pem'}),first.publicKey.export({type:'spki',format:'der'}),JSON.stringify(first.jwk),first.jwk.n]
 for(const secret of secrets)for(const alg of ['HS256','HS384','HS512']){
   const body=b64({alg,kid:'key-1',typ:'JWT'})+'.'+b64(claims())
   const forged=body+'.'+createHmac('sha'+alg.slice(2),secret).update(body).digest('base64url')
   assert.throws(()=>google.verify(forged,'n-1'),reason('algorithm'),alg)
   // The same bytes presented as RS256 are not an RSA signature either.
   const relabelled=h+'.'+b64(claims())+'.'+createHmac('sha256',secret).update(h+'.'+b64(claims())).digest('base64url')
   assert.throws(()=>google.verify(relabelled,'n-1'),reason('signature'))
 }
 for(const alg of ['RS384','RS512','PS256','ES256',undefined,['RS256']])assert.throws(()=>google.verify(first.mint(claims(),{alg}),'n-1'),reason('algorithm'),String(alg))
 assert.throws(()=>google.verify(first.mint(claims(),{typ:'at+jwt'}),'n-1'),reason('algorithm'))
 assert.throws(()=>google.verify(first.mint(claims(),{kid:undefined}),'n-1'),reason('algorithm'))
 // A key named in the token itself is ignored: only fetched keys count.
 const own=signer('attacker')
 assert.throws(()=>google.verify(own.mint(claims(),{jwk:own.jwk,jku:'https://evil.test/keys',x5u:'https://evil.test/cert'}),'n-1'),reason('key'))
 // Things that are not a token at all.
 for(const junk of [undefined,null,7,{},'', 'a.b','a.b.c.d','not a token','..','ey.ey.ey',h+'.'+p+'.'+sig+'=',' '+good,b64('[]')+'.'+p+'.'+sig,b64('null')+'.'+p+'.'+sig,h+'.'+b64('"x"')+'.'+sig,good+'.'+'A'.repeat(5000)])
   assert.throws(()=>google.verify(junk,'n-1'),reason('format'),String(junk).slice(0,20))
})
test('an unknown key id is fetched once, rotation is followed, and invented ids cost one download a minute',async()=>{
 const {clock,from,google,claims}=setup([first])
 const old=first.mint(claims())
 await google.ready(old);assert.equal(from.calls,1)
 // Google starts signing with a new key the server has not seen.
 const fresh=second.mint(claims())
 assert.throws(()=>google.verify(fresh,'n-1'),reason('key'))
 // Too soon after the last download: no new one, still refused.
 clock.now+=(REFRESH_GAP-1)*1000
 await google.ready(fresh);assert.equal(from.calls,1)
 assert.throws(()=>google.verify(fresh,'n-1'),reason('key'))
 // After the gap the set is fetched again and both keys work.
 from.keys=[first,second]
 clock.now+=2000
 await google.ready(fresh);assert.equal(from.calls,2)
 assert.deepEqual(google.verify(fresh,'n-1'),{sub:'110169484474386276334'})
 assert.deepEqual(google.verify(first.mint(claims()),'n-1'),{sub:'110169484474386276334'})
 // A flood of made-up key ids: at most one download per gap, however many arrive.
 const bogus=signer('made-up')
 for(let i=0;i<50;i++)await google.ready(bogus.mint(claims(),{kid:'made-up-'+i}))
 assert.equal(from.calls,2)
 clock.now+=REFRESH_GAP*1000
 await Promise.all(Array.from({length:50},(_,i)=>google.ready(bogus.mint(claims(),{kid:'other-'+i}))))
 assert.equal(from.calls,3)
 assert.throws(()=>google.verify(bogus.mint(claims()),'n-1'),reason('key'))
 // The old key is retired: tokens signed with it stop being accepted.
 from.keys=[second]
 clock.now+=REFRESH_GAP*1000
 await google.ready(second.mint(claims(),{kid:'key-3'}));assert.equal(from.calls,4)
 assert.throws(()=>google.verify(first.mint(claims()),'n-1'),reason('key'))
 assert.deepEqual(google.verify(second.mint(claims()),'n-1'),{sub:'110169484474386276334'})
 // The cached set expires when Google says, within bounds, and is fetched again.
 from.maxAge=1
 clock.now+=REFRESH_GAP*1000
 await google.ready(bogus.mint(claims(),{kid:'again'}));assert.equal(from.calls,5)
 clock.now+=(KEYS_MIN+1)*1000
 const later=second.mint(claims())
 assert.throws(()=>google.verify(later,'n-1'),reason('key'),'A stale set is not used')
 await google.ready(later);assert.equal(from.calls,6)
 assert.deepEqual(google.verify(later,'n-1'),{sub:'110169484474386276334'})
 // The key source is down: the answer is a refusal, not an exception that escapes or a stale key.
 from.fail=true
 clock.now+=(KEYS_MIN+REFRESH_GAP)*1000
 const offline=second.mint(claims())
 await assert.rejects(google.ready(offline),/offline/)
 assert.throws(()=>google.verify(offline,'n-1'),reason('key'))
 // Keys that are too short, of another kind or for another use are never loaded.
 const weak=signer('weak',1024),other=setup([weak])
 await assert.rejects(other.google.ready(weak.mint(other.claims())),/unavailable/)
 assert.throws(()=>other.google.verify(weak.mint(other.claims()),'n-1'),reason('key'))
 const wrongUse=source([{jwk:{...first.jwk,use:'enc'}},{jwk:{...first.jwk,alg:'RS512'}},{jwk:{...first.jwk,kty:'EC'}},{jwk:null},{jwk:{kid:'x'}}])
 await assert.rejects(googleVerifier({clientId,fetchKeys:wrongUse.fetch}).ready(old),/unavailable/)
})
// A hub with Google configured and the keys already at hand, as local.js arranges before each request.
async function world(file=':memory:',pepper=''){
 const {clock,from,google,claims}=setup(),db=accounts(file,()=>clock.now,{googlePepper:pepper}),h=hub(db,null,()=>clock.now,google)
 await google.ready(first.mint(claims()))
 function session(key=identity()){
   const s=h.request({op:'hello'}),act=(op,data={})=>h.request({key:s.key,op,...data})
   act.key=key
   act.signIn=()=>{h.advance();act.account=act('identify',key(act('challenge').nonce)).self.id;return act}
   // What the browser does: ask for a challenge, have Google sign its value into a token.
   act.token=(sub,over={})=>{for(let i=0;i<20;i++)h.advance();const c=act('googleChallenge');return {c,credential:first.mint(claims({sub,nonce:c.google,...over}))}}
   act.restore=sub=>{const {c,credential}=act.token(sub);return act('googleRestore',{credential,...key(c.nonce)})}
   return act
 }
 return {db,h,session,claims,clock,from,wait:n=>{for(let i=0;i<n;i++)h.advance()}}
}
test('linking binds a token to a server challenge: replayed, expired, swapped and cross-session tokens fail',async()=>{
 const w=await world()
 try{
   const a=w.session().signIn(),b=w.session().signIn()
   assert.equal(a('social').social.google,false)
   const {c,credential}=a.token('sub-A')
   assert.deepEqual(Object.keys(c).sort(),['clientId','google','nonce'])
   assert.equal(c.clientId,clientId);assert.match(c.google,/^[0-9a-f]{64}$/);assert.equal(c.nonce,'BRL google login v1 '+c.google)
   assert.throws(()=>a('googleChallenge'),/Slow down/)
   // Another session cannot use a token minted for this session's challenge.
   b.token('sub-B')
   assert.throws(()=>b('googleLink',{credential}),/not accepted/)
   assert.equal(b('social').social.google,false)
   // The right session links, once.
   assert.equal(a('googleLink',{credential}).social.google,true)
   assert.throws(()=>a('googleLink',{credential}),/Challenge expired/,'The challenge is spent')
   // A fresh challenge does not revive the old token.
   a.token('sub-A')
   assert.throws(()=>a('googleLink',{credential}),/not accepted/)
   // A failed attempt spends its challenge too.
   const again=a.token('sub-A')
   assert.throws(()=>a('googleLink',{credential:again.credential.slice(0,-3)+'AAA'}),/not accepted/)
   assert.throws(()=>a('googleLink',{credential:again.credential}),/Challenge expired/)
   // A challenge lasts five minutes and no longer.
   const slow=b.token('sub-B')
   w.wait(6001)
   assert.throws(()=>b('googleLink',{credential:slow.credential}),/Session expired|Challenge expired/)
   // Tokens without a challenge, or with junk, never reach a profile.
   const c2=w.session().signIn()
   assert.throws(()=>c2('googleLink',{credential}),/Challenge expired/)
   c2.token('x');assert.throws(()=>c2('googleLink',{}),/not accepted/)
   c2.token('x');assert.throws(()=>c2('googleLink',{credential:{sub:'sub-A'},sub:'sub-A',account:a.account}),/not accepted/)
   // Linking needs a signed-in profile; a guest can only restore.
   const guest=w.session(),g=guest.token('sub-G')
   assert.throws(()=>guest('googleLink',{credential:g.credential}),/Sign in first/)
   assert.throws(()=>guest('googleUnlink'),/Sign in first/)
   // Not while in a room.
   const inRoom=w.session().signIn();inRoom('create',{mode:'FFA',size:1,cap:8})
   assert.throws(()=>inRoom('googleChallenge'),/Leave the room first/)
 }finally{w.db.close()}
})
test('one Google identity maps to one profile, can be unlinked, and restores it on a new device',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'brl-google-')),file=join(dir,'ledger.sqlite')
 let w=await world(file,'operator-pepper')
 try{
   const a=w.session().signIn(),b=w.session().signIn()
   const link=(who,sub)=>who('googleLink',{credential:who.token(sub).credential})
   link(a,'sub-A')
   // The same identity cannot be attached to a second profile, nor a second identity to the first.
   assert.throws(()=>link(b,'sub-A'),/already belongs to another profile/)
   assert.throws(()=>link(a,'sub-Other'),/Unlink the current Google account first/)
   assert.equal(link(a,'sub-A').social.google,true,'Linking again is harmless')
   assert.equal(b('social').social.google,false)
   // A new device with its own key: Google names the profile, the key is linked to it.
   const phone=w.session()
   assert.throws(()=>phone.restore('sub-Nobody'),/No profile is linked to this Google account/)
   const restored=phone.restore('sub-A')
   assert.equal(restored.self.id,a.account);assert.equal(restored.social.google,true)
   assert.deepEqual(restored.social.devices,{primary:false,count:1})
   assert.equal(phone('profile').self.id,a.account)
   // From then on the new device signs in with its own key, with no Google involved.
   const later=w.session(phone.key).signIn()
   assert.equal(later.account,a.account)
   // The device proof must be this device's, over this challenge.
   const thief=w.session(),t=thief.token('sub-A')
   assert.throws(()=>thief('googleRestore',{credential:t.credential,...thief.key('BRL google login v1 '+'0'.repeat(64))}),/Invalid profile proof/)
   const t2=thief.token('sub-A')
   assert.throws(()=>thief('googleRestore',{credential:t2.credential}),/Invalid profile proof/)
   // A signed-in session restores nothing, and a device that owns another profile is not merged.
   assert.throws(()=>{const x=b.token('sub-A');b('googleRestore',{credential:x.credential,...b.key(x.c.nonce)})},/Switch to guest/)
   const other=w.session(b.key)
   assert.throws(()=>other.restore('sub-A'),/already belongs to another profile/)
   // The original device can still remove every linked device, restored ones included.
   w.wait(20)
   a('revokeLinks')
   assert.throws(()=>phone('profile'),/Session expired|revoked/)
   // Stored: a keyed hash and a date. No subject, email, name or picture anywhere in the file.
   w.db.close()
   const raw=new DatabaseSync(file)
   const rows=raw.prepare('SELECT * FROM google_links').all().map(r=>({...r}))
   assert.equal(rows.length,1);assert.deepEqual(Object.keys(rows[0]).sort(),['linked','player','subject'])
   assert.match(rows[0].subject,/^[0-9a-f]{64}$/)
   const dump=raw.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(({name})=>JSON.stringify(raw.prepare('SELECT * FROM "'+name+'"').all())).join('\n')
   for(const secret of ['sub-A','sub-Other','someone@example.test','Some One','example.test/p.png','operator-pepper'])assert.ok(!dump.includes(secret),secret)
   assert.match(raw.prepare("SELECT value FROM ledger_secrets WHERE name='google-salt'").get().value,/^[0-9a-f]{64}$/)
   raw.close()
   // After a restart the link is still there, and unlinking frees the identity.
   w=await world(file,'operator-pepper')
   const back=w.session(a.key).signIn()
   assert.equal(back('social').social.google,true)
   assert.equal(w.db.googleOwner('sub-A'),a.account)
   assert.equal(back('googleUnlink').social.google,false)
   assert.throws(()=>back('googleUnlink'),/Slow down/)
   assert.equal(w.db.googleOwner('sub-A'),undefined)
   assert.throws(()=>w.session().restore('sub-A'),/No profile is linked/)
   const second=w.session(b.key).signIn()
   assert.equal(second('googleLink',{credential:second.token('sub-A').credential}).social.google,true)
   // A different pepper cannot find the same identity: the hash is keyed outside the ledger.
   w.db.close()
   w=await world(file,'another-pepper')
   assert.equal(w.db.googleOwner('sub-A'),undefined)
 }finally{try{w.db.close()}catch{};rmSync(dir,{recursive:true})}
})
test('the room server reports the client ID only when configured and fetches keys through its own source',async t=>{
 const {local}=await import('../server/local.js')
 const {from,google,claims}=setup([second])
 const host=local(0,undefined,':memory:',{google});await once(host,'listening')
 const base='http://127.0.0.1:'+host.address().port,real=globalThis.fetch,seen=[]
 t.mock.method(globalThis,'fetch',async(url,options)=>{seen.push(String(url));if(!String(url).startsWith(base))throw Error('No network in tests');return real(url,options)})
 try{
   const post=async data=>(await fetch(base+'/match',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})).json()
   assert.deepEqual(await (await fetch(base+'/lobby-status')).json(),{version:1,players:0,waiting:0,active:0,google:clientId})
   const {key}=await post({op:'hello'}),device=identity()
   const {nonce}=await post({key,op:'challenge'})
   const me=await post({key,op:'identify',...device(nonce)})
   assert.equal(me.self.id,1)
   // The first token arrives before any key was fetched: the server fetches, then checks.
   const c=await post({key,op:'googleChallenge'})
   assert.equal(from.calls,0)
   const linked=await post({key,op:'googleLink',credential:second.mint(claims({nonce:c.google}))})
   assert.equal(from.calls,1)
   assert.equal(linked.social.google,true)
   // A refusal tells the browser nothing about why.
   await new Promise(r=>setTimeout(r,1100))
   const c2=await post({key,op:'googleChallenge'})
   const refused=await post({key,op:'googleLink',credential:second.mint(claims({nonce:c2.google,aud:'other.apps.googleusercontent.com'}))})
   assert.deepEqual(refused,{error:'Google sign-in was not accepted'})
   assert.ok(seen.every(url=>url.startsWith(base)))
 }finally{host.close();host.closeAllConnections()}
})
