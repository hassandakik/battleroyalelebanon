// The photo texture pack: a four-byte length, a JSON header and the WebP
// pictures one after another. Each picture holds its photo divided by twice
// its mean colour, which the header records as `flat`; `metres` is the side
// of one repeat on a wall.
export const skinNames=['blocks','ashlar','stone','rock','snow','plaster','concrete','metal','bark','rubble']
export const layerOf=Object.fromEntries(skinNames.map((name,i)=>[name,i]))
// The side of one repeat on a wall, in metres, in that order.
export const spans=[3,3,2,6,4,2,3,2,1,2]
// The mean colour of each photo, which is what a piece shows on Low graphics
// or before the pack arrives. tests/skin.test.js holds these to the pack.
export const flats={blocks:0xb3a088,ashlar:0xa59275,stone:0xa98f6a,rock:0x9e8160,snow:0xa6a5a7,plaster:0xd7d3d0,concrete:0xa1998c,metal:0x55493e,bark:0x645b47,rubble:0xa58767}
export function encodeSkins(skins){
 const head=new TextEncoder().encode(JSON.stringify({version:1,skins:skins.map(({name,id,size,metres,flat,picture})=>({name,id,size,metres,flat,bytes:picture.length}))}))
 const out=new Uint8Array(4+head.length+skins.reduce((n,s)=>n+s.picture.length,0))
 new DataView(out.buffer).setUint32(0,head.length,true)
 out.set(head,4)
 let at=4+head.length
 for(const s of skins){out.set(s.picture,at);at+=s.picture.length}
 return out
}
export function decodeSkins(raw){
 const invalid=()=>{throw Error('Invalid texture pack')}
 if(!(raw instanceof Uint8Array)||raw.length<4)invalid()
 const length=new DataView(raw.buffer,raw.byteOffset,raw.byteLength).getUint32(0,true)
 if(length>raw.length-4)invalid()
 let head
 try{head=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw.subarray(4,4+length)))}catch{invalid()}
 if(head?.version!==1||!Array.isArray(head.skins)||!head.skins.length||head.skins.length>32)invalid()
 let at=4+length
 const seen=new Set(),skins=head.skins.map(s=>{
   const {name,id,size,metres,flat,bytes}=s||{}
   if(typeof name!=='string'||seen.has(name)||typeof id!=='string'||![size,flat,bytes].every(Number.isSafeInteger)||
      size<1||size>1024||size&size-1||flat<0||flat>0xffffff||!(metres>0)||!Number.isFinite(metres)||bytes<16||bytes>raw.length-at)invalid()
   seen.add(name)
   const picture=raw.subarray(at,at+bytes)
   at+=bytes
   // RIFF....WEBP
   if(picture[0]!==82||picture[1]!==73||picture[2]!==70||picture[3]!==70||picture[8]!==87||picture[9]!==69||picture[10]!==66||picture[11]!==80)invalid()
   return {name,id,size,metres,flat,picture}
 })
 if(at!==raw.length)invalid()
 return skins
}
