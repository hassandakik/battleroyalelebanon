import {checksum} from './south-stream.js'

const valid=/^[A-Za-z_$][A-Za-z0-9_$]{2,62}$/
const words=/[A-Za-z_$][A-Za-z0-9_$]{2,}/g
// The longest codes use escape prefixes 124 through 127. Prefixes
// 128 and above still escape literal UTF-8 bytes.
const limit=1500000,maxWords=251+4*256
function invalid(){throw Error('Damaged game token stream')}

// A byte-aligned dictionary for the UTF-8 module, not a JS parser. Restore
// the original module before import, including every string and comment.
export function packTokens(raw){
 if(!raw.length||raw.length>limit)invalid()
 const text=Buffer.from(raw).toString('utf8')
 if(!Buffer.from(text).equals(Buffer.from(raw)))invalid()
 const counts=new Map()
 for(const [word] of text.matchAll(words))if(word.length<=63)counts.set(word,(counts.get(word)||0)+1)
 const score=([word,n])=>n*n*(word.length-1)
 const ranked=[...counts].filter(([,n])=>n>2).sort((a,b)=>score(b)-score(a)||(a[0]<b[0]?-1:1)).slice(0,maxWords).map(([word])=>word)
 // Keep frequent words in their existing code-width tier. Alphabetical
 // codes within each tier group related words for LZMA's literal context.
 // Reverse order reduces the compressed stream on the bundled module.
 const list=[...ranked.slice(0,127).sort().reverse(),...ranked.slice(127,251).sort().reverse(),...ranked.slice(251).sort().reverse()]
 const index=new Map(list.map((word,i)=>[word,128+i]))
 const out=new Uint8Array(2*raw.length+8192),header=new DataView(out.buffer)
 header.setUint32(0,raw.length,true);header.setUint32(4,checksum(raw),true);out[8]=list.length<=127?list.length:255
 let pos=9
 if(list.length>127){header.setUint16(pos,list.length,true);pos+=2}
 for(const word of list){
   out[pos++]=word.length
   for(const char of word)out[pos++]=char.charCodeAt(0)
 }
 function literal(s){
   for(const byte of Buffer.from(s)){
     if(byte>=128)out[pos++]=255
     out[pos++]=byte
   }
 }
 let at=0
 for(const m of text.matchAll(words)){
   const code=index.get(m[0])
   if(code===undefined)continue
   literal(text.slice(at,m.index))
   if(code<255)out[pos++]=code
   else{
     out[pos++]=255
     const n=code-255
     if(n<124)out[pos++]=n
     else{out[pos++]=124+((n-124)>>8);out[pos++]=(n-124)&255}
   }
   at=m.index+m[0].length
 }
 literal(text.slice(at))
 return out.slice(0,pos)
}

export function restoreTokens(input){
 if(input.length<9||input.length>limit)invalid()
 const head=new DataView(input.buffer,input.byteOffset,input.length),size=head.getUint32(0,true),wide=input[8]===255
 let at=9,count=input[8]
 if(wide){if(input.length<11)invalid();count=head.getUint16(at,true);at+=2}
 if(size<1||size>limit||count>(wide?maxWords:127)||wide&&count<=127)invalid()
 const table=[],seen=new Set()
 for(let i=0;i<count;i++){
   const n=input[at++]
   if(n<3||n>63||at+n>input.length)invalid()
   const word=input.subarray(at,at+n),text=String.fromCharCode(...word)
   if(!valid.test(text)||seen.has(text))invalid()
   seen.add(text);table.push(word);at+=n
 }
 const out=new Uint8Array(size)
 let pos=0
 while(at<input.length){
   const code=input[at++]
   let token=code-128
   if(code===255){
     const next=input[at++]
     if(next===undefined)invalid()
     if(next>=128){if(pos>=size)invalid();out[pos++]=next;continue}
     if(!wide)invalid()
     token=127+next
     if(next>=124){
       const tail=input[at++]
       if(tail===undefined)invalid()
       token=251+(next-124)*256+tail
     }
   }else if(code<128){
     if(pos>=size)invalid()
     out[pos++]=code;continue
   }
   const word=table[token]
   if(!word||pos+word.length>size)invalid()
   out.set(word,pos);pos+=word.length
 }
 if(pos!==size||checksum(out)!==head.getUint32(4,true))invalid()
 return out
}
