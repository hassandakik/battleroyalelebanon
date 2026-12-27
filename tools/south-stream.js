import {decompressAsync} from 'lzma1'

// Detect damaged downloads before importing code. The release manifest
// independently checks the SHA-256 of the complete file.
export function checksum(data){
 let n=2166136261
 for(let i=0;i<data.length;i++)n=Math.imul(n^data[i],16777619)
 return n>>>0
}

export async function expand(text,[lc,size,packedHash,plainHash],onProgressAsync){
 const invalid=()=>{throw Error('Damaged game package')}
 if(text.length>2000000||size<1||size>1500000||lc<2||lc>4)invalid()
 const s=atob(text),bytes=new Uint8Array(s.length)
 for(let i=0;i<s.length;i++)bytes[i]=s.charCodeAt(i)
 if(bytes.length<13||checksum(bytes)!==packedHash)invalid()
 const h=new DataView(bytes.buffer)
 if(bytes[0]!==lc||h.getUint32(1,true)>2097152||
    h.getUint32(5,true)!==size||h.getUint32(9,true)!==0)invalid()
 const result=await decompressAsync(bytes,{maxOutputLength:size,onProgressAsync})
 if(result.length!==size||checksum(result)!==plainHash)invalid()
 return result
}
