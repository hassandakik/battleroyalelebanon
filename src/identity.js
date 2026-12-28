export function wantsProfile(){try{return sessionStorage.getItem('brl.profile.1')==='1'}catch{return false}}
export function rememberProfile(on){try{sessionStorage.setItem('brl.profile.1',on?'1':'0')}catch{}}
const hex=buf=>Array.from(new Uint8Array(buf),n=>n.toString(16).padStart(2,'0')).join('')

// Generate a candidate before the write transaction so simultaneous first
// sign-ins both pick the same stored key. No private key leaves IndexedDB.
async function deviceKey(){
 const pair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},false,['sign','verify'])
 return new Promise((resolve,reject)=>{
   const req=indexedDB.open('brl-device',1)
   req.onupgradeneeded=()=>req.result.createObjectStore('device')
   req.onerror=req.onblocked=()=>reject(Error('Profile storage unavailable'))
   req.onsuccess=()=>{
     const db=req.result,tx=db.transaction('device','readwrite')
     const store=tx.objectStore('device'),read=store.get('key')
     let key
     read.onsuccess=()=>{key=read.result||pair;if(!read.result)store.put(pair,'key')}
     tx.oncomplete=()=>{db.close();resolve(key)}
     tx.onabort=()=>{db.close();reject(Error('Profile storage unavailable'))}
   }
 })
}
export async function login(request){
 const pair=await deviceKey()
 const {nonce}=await request({op:'challenge'})
 const pub=hex(await crypto.subtle.exportKey('raw',pair.publicKey))
 const proof=hex(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},pair.privateKey,new TextEncoder().encode(nonce)))
 return request({op:'identify',pub,proof})
}
export function profileUI(){
 const el=id=>document.getElementById(id)
 return data=>{
   const player=data?.self
   el('signIn').hidden=!!player;el('signOut').hidden=!player
   el('accountName').textContent=player?'Cedar '+player.id+' · Level '+(1+Math.floor(player.xp/200)):'Guest · unranked'
   el('accountStats').textContent=player?player.xp+' XP · '+player.played+' played · '+player.wins+(player.wins===1?' win · ':' wins · ')+player.kills+(player.kills===1?' kill':' kills'):''
   const pass=data?.pass
   el('pass').hidden=!pass
   if(pass){
     const date=time=>new Date(time).toISOString().slice(0,10)
     el('passSeason').textContent=pass.xp+' pass XP · '+pass.wins+' wins · Season ends '+date(pass.ends)+' UTC · Daily reset '+date(pass.resets)+' UTC'
     el('missions').replaceChildren(...pass.missions.map(m=>{
       const item=document.createElement('li')
       item.textContent=m.label+' · '+m.progress+'/'+m.goal
       return item
     }))
     el('passOutfit').replaceChildren(new Option('Cedar','Cedar'),...pass.outfits.filter(o=>o.owned).map(o=>new Option(o.name,o.name)))
     el('passOutfit').value=pass.outfit
     el('outfitUnlocks').textContent=pass.outfits.map(o=>o.name+(o.owned?' unlocked':' · '+o.xp+' XP'+(o.wins?' + '+o.wins+' wins':''))).join(' / ')
   }
   el('friends').textContent=(data?.friends||[]).map(f=>'Cedar '+f.id+(f.accepted?'':' · pending')).join(' / ')||'Add friends from a room roster.'
   el('standings').replaceChildren(...(data?.top||[]).map(row=>{
     const li=document.createElement('li')
     li.textContent='Cedar '+row.id+' · '+row.xp+' XP · '+row.wins+(row.wins===1?' win':' wins')
     return li
   }))
 }
}
