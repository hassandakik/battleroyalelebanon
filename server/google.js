// Google sign-in for the room server. Inert until the operator sets
// GOOGLE_CLIENT_ID: without it nothing here is built, and no request of any
// kind leaves the machine. With it, a Google ID token (a JWT signed RS256) is
// checked with node:crypto only, against Google's published keys, and the one
// thing kept from it is the stable subject number, stored as a keyed hash.
// The email address, name and picture in a token are never read.
import {createPublicKey,createHmac,randomBytes,verify as verifySignature} from 'node:crypto'
export const ISSUERS=['accounts.google.com','https://accounts.google.com']
export const CERTS='https://www.googleapis.com/oauth2/v3/certs'
// Seconds. A token is good for an hour at Google; clocks may differ a little.
export const CLOCK_SKEW=60,TOKEN_LIFE=3600
// Keys are kept for as long as Google says, within these bounds, and a
// missing key triggers at most one new download a minute.
export const KEYS_MIN=300,KEYS_MAX=86400,REFRESH_GAP=60
const MAX_TOKEN=4096,MAX_KEYS=16
const refuse=reason=>Object.assign(Error('Google sign-in was not accepted'),{reason})
const part=text=>JSON.parse(Buffer.from(text,'base64url').toString('utf8'))
function parse(token){
 if(typeof token!=='string'||token.length>MAX_TOKEN)throw refuse('format')
 const parts=token.split('.')
 if(parts.length!==3||!parts.every(p=>/^[A-Za-z0-9_-]+$/.test(p)))throw refuse('format')
 let header,claims
 try{header=part(parts[0]);claims=part(parts[1])}catch{throw refuse('format')}
 if(!header||typeof header!=='object'||Array.isArray(header)||!claims||typeof claims!=='object'||Array.isArray(claims))throw refuse('format')
 return {header,claims,signed:parts[0]+'.'+parts[1],signature:Buffer.from(parts[2],'base64url')}
}
// fetchKeys returns {keys,maxAge}: a JWKS and how many seconds it may be kept.
export function googleVerifier({clientId,fetchKeys,now=Date.now}){
 if(typeof clientId!=='string'||!/^[\w-]{6,120}\.apps\.googleusercontent\.com$/.test(clientId))throw Error('GOOGLE_CLIENT_ID is not a Google web client ID')
 if(typeof fetchKeys!=='function')throw Error('Google sign-in needs a key source')
 let keys=new Map(),until=0,asked=-Infinity,loading=null
 async function load(){
   const reply=await fetchKeys()
   const next=new Map()
   for(const jwk of Array.isArray(reply?.keys)?reply.keys.slice(0,MAX_KEYS):[]){
     // Signature keys for RS256 only, and no short ones.
     if(!jwk||jwk.kty!=='RSA'||typeof jwk.kid!=='string'||!jwk.kid||jwk.kid.length>200||typeof jwk.n!=='string'||typeof jwk.e!=='string'||
        jwk.alg!==undefined&&jwk.alg!=='RS256'||jwk.use!==undefined&&jwk.use!=='sig')continue
     try{
       const key=createPublicKey({format:'jwk',key:{kty:'RSA',n:jwk.n,e:jwk.e}})
       if(key.asymmetricKeyDetails?.modulusLength>=2048)next.set(jwk.kid,key)
     }catch{}
   }
   if(!next.size)throw Error('Google sign-in keys are unavailable')
   const life=Number.isFinite(reply.maxAge)?reply.maxAge:3600
   keys=next;until=now()+1000*Math.min(KEYS_MAX,Math.max(KEYS_MIN,life))
 }
 return {
   clientId,
   // Make sure the key that signed this token is at hand, downloading the
   // set when it is missing or stale. Rotation at Google shows up as an
   // unknown key id; a flood of invented ids costs one download a minute.
   async ready(token){
     let kid
     try{kid=parse(token).header.kid}catch{return}
     if(typeof kid!=='string')return
     if(loading)return loading
     const time=now()
     if(keys.has(kid)&&time<until||time-asked<REFRESH_GAP*1000)return
     asked=time
     loading=load().finally(()=>{loading=null})
     return loading
   },
   // The subject of a token meant for this server and this challenge.
   // nonce is the value the server issued to one session, used once.
   verify(token,nonce){
     const {header,claims,signed,signature}=parse(token)
     // One algorithm. "none" and the shared-secret family never reach a key.
     if(header.alg!=='RS256'||typeof header.kid!=='string'||header.typ!==undefined&&header.typ!=='JWT')throw refuse('algorithm')
     const time=now(),key=time<until?keys.get(header.kid):undefined
     if(!key)throw refuse('key')
     let good=false
     try{good=verifySignature('RSA-SHA256',Buffer.from(signed),key,signature)}catch{}
     if(!good)throw refuse('signature')
     const seconds=time/1000
     if(!ISSUERS.includes(claims.iss))throw refuse('issuer')
     if(claims.aud!==clientId||claims.azp!==undefined&&claims.azp!==clientId)throw refuse('audience')
     if(!Number.isFinite(claims.exp)||seconds>=claims.exp+CLOCK_SKEW)throw refuse('expired')
     if(!Number.isFinite(claims.iat)||claims.iat>seconds+CLOCK_SKEW||claims.iat<seconds-TOKEN_LIFE-CLOCK_SKEW)throw refuse('issued')
     if(claims.nbf!==undefined&&!(Number.isFinite(claims.nbf)&&claims.nbf<=seconds+CLOCK_SKEW))throw refuse('issued')
     if(typeof nonce!=='string'||!nonce||claims.nonce!==nonce)throw refuse('nonce')
     if(typeof claims.sub!=='string'||!/^[\x21-\x7e]{1,255}$/.test(claims.sub))throw refuse('subject')
     return {sub:claims.sub}
   }
 }
}
// The only code that can reach Google, and only through a verifier that the
// operator's GOOGLE_CLIENT_ID brought into being.
export async function googleKeys(request=fetch){
 const reply=await request(CERTS,{redirect:'error',signal:AbortSignal.timeout(5000)})
 if(!reply.ok)throw Error('Google sign-in keys are unavailable')
 const age=/(?:^|[\s,])max-age=(\d+)/.exec(reply.headers.get('cache-control')||'')
 return {keys:(await reply.json())?.keys,maxAge:age?+age[1]:3600}
}
// null unless the operator configured a client ID. Building the verifier
// contacts nobody; keys are fetched when the first token arrives.
export function googleFromEnv(env,fetchKeys=googleKeys){
 const clientId=env.GOOGLE_CLIENT_ID
 return clientId?googleVerifier({clientId,fetchKeys}):null
}
// Which profile a Google identity belongs to. One identity, one profile.
export function googleLinks(db,clock,pepper=''){
 db.exec(`
   CREATE TABLE IF NOT EXISTS ledger_secrets(name TEXT PRIMARY KEY, value TEXT NOT NULL);
   CREATE TABLE IF NOT EXISTS google_links(
     player INTEGER PRIMARY KEY REFERENCES players(id), subject TEXT NOT NULL UNIQUE, linked INTEGER NOT NULL);
 `)
 const secret=db.prepare("SELECT value FROM ledger_secrets WHERE name='google-salt'")
 const bySubject=db.prepare('SELECT player FROM google_links WHERE subject=?'),byPlayer=db.prepare('SELECT subject FROM google_links WHERE player=?')
 // The salt is made when the first identity is linked and stays in the
 // ledger; the optional pepper lives only in the operator's environment.
 function digest(sub){
   let salt=secret.get()?.value
   if(!salt){
     db.prepare("INSERT OR IGNORE INTO ledger_secrets VALUES('google-salt',?)").run(randomBytes(32).toString('hex'))
     salt=secret.get().value
   }
   return createHmac('sha256',salt+String(pepper)).update('BRL google subject v1 '+sub).digest('hex')
 }
 return {
   googleOwner:sub=>bySubject.get(digest(sub))?.player,
   googleLinked:id=>!!byPlayer.get(id),
   googleLink(id,sub){
     const subject=digest(sub)
     db.exec('BEGIN IMMEDIATE')
     try{
       const owner=bySubject.get(subject)?.player,mine=byPlayer.get(id)?.subject
       if(owner!==undefined&&owner!==id)throw Error('This Google account already belongs to another profile')
       if(mine!==undefined&&mine!==subject)throw Error('Unlink the current Google account first')
       db.prepare('INSERT OR IGNORE INTO google_links VALUES(?,?,?)').run(id,subject,clock())
       db.exec('COMMIT')
     }catch(error){db.exec('ROLLBACK');throw error}
   },
   googleUnlink:id=>{db.prepare('DELETE FROM google_links WHERE player=?').run(id)}
 }
}
