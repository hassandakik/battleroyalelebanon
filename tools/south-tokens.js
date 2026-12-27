import {checksum} from './south-stream.js'

const valid=/^[A-Za-z_$][A-Za-z0-9_$]{2,62}$/
const words=/[A-Za-z_$][A-Za-z0-9_$]{2,}/g
const limit=1500000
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
 const list=[...counts].filter(([,n])=>n>2).sort((a,b)=>score(b)-score(a)||(a[0]<b[0]?-1:1)).slice(0,127).map(([word])=>word)
 const index=new Map(list.map((word,i)=>[word,128+i]))
 const out=new Uint8Array(2*raw.length+8192),header=new DataView(out.buffer)
 header.setUint32(0,raw.length,true);header.setUint32(4,checksum(raw),true);out[8]=list.length
 let pos=9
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
   out[pos++]=code;at=m.index+m[0].length
 }
 literal(text.slice(at))
 return out.slice(0,pos)
}

export function restoreTokens(input){
 if(input.length<9||input.length>limit)invalid()
 const head=new DataView(input.buffer,input.byteOffset,input.length),size=head.getUint32(0,true),count=input[8]
 if(size<1||size>limit||count>127)invalid()
 const table=[],seen=new Set()
 let at=9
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
   if(code<128||code===255){
     const byte=code===255?input[at++]:code
     if(byte===undefined||code===255&&byte<128||pos>=size)invalid()
     out[pos++]=byte
   }else{
     const word=table[code-128]
     if(!word||pos+word.length>size)invalid()
     out.set(word,pos);pos+=word.length
   }
 }
 if(pos!==size||checksum(out)!==head.getUint32(4,true))invalid()
 return out
}
