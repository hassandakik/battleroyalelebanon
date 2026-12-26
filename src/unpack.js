import {gunzipSync} from 'three/addons/libs/fflate.module.js'

// Standalone pages cannot fetch sibling files. Keep decoded bytes out of
// the JS source and stream inflation where the browser supports it.
export function unpack(bytes){
 if(typeof DecompressionStream==='undefined')return gunzipSync(bytes)
 const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
 return new Response(stream).arrayBuffer()
}

export function fromBase64(data){
 if(Uint8Array.fromBase64)return Uint8Array.fromBase64(data)
 const text=atob(data),bytes=new Uint8Array(text.length)
 for(let k=0;k<text.length;k++)bytes[k]=text.charCodeAt(k)
 return bytes
}
