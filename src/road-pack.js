// A lossless column layout for the offline South page. A single gzip
// stream now sees adjacent road classes, lengths, starts, steps and
// continuation bytes. The map parser still receives the original format.
const magic=0x324c5242 // BRL2, little endian
function invalid(){throw Error('Invalid packed South map')}
function view(bytes){return new DataView(bytes.buffer,bytes.byteOffset,bytes.length)}

// Share field ordering in both directions. A damaged count must not turn
// into an unbounded loop, even before the full map validator runs.
function fields(count,byte){
 function field(column,flip=0){
   let value=0
   for(let shift=0;shift<35;shift+=7){
     const b=byte(shift?(column===2?6:7):column,shift?0:flip)
     value+=(b&127)*2**shift
     if(b<128)return value
   }
   invalid()
 }
 for(let i=0;i<count;i++){
   field(0)
   const n=field(1)
   if(n<2)invalid()
   field(2);field(2)
   // A road usually continues in the previous direction. Group its
   // dominant and transverse axes and predict the low zigzag sign bit.
   let x=0,z=0
   for(let j=1;j<n;j++){
     const alongX=x>=z
     x=field(j===1?3:alongX?4:5,x&1)
     z=field(j===1?3:alongX?5:4,z&1)
   }
 }
}

export function packRoads(raw){
 const start=4+view(raw).getUint32(0,true)
 const {nx,nz,ways}=JSON.parse(new TextDecoder().decode(raw.subarray(4,start)))
 let cursor=start
 function next(){
   let n=0
   for(let k=0;k<35;k+=7){
     if(cursor>=raw.length)invalid()
     const b=raw[cursor++]
     n+=(b&127)*2**k
     if(b<128)return n
   }
   invalid()
 }
 for(let k=0;k<nx*nz;k++)next()
 for(let k=0;k<nx*nz;)k+=next()
 const prefix=cursor,columns=Array.from({length:8},()=>[])
 fields(ways,(i,flip)=>{
   if(cursor>=raw.length)invalid()
   const b=raw[cursor++]
   columns[i].push(b^flip)
   return b
 })
 if(cursor!==raw.length)invalid()
 const out=new Uint8Array(raw.length+36),header=view(out)
 header.setUint32(0,magic,true)
 out.set(raw.subarray(0,prefix),36)
 let at=36+prefix
 columns.forEach((col,i)=>{
   header.setUint32(4+i*4,at,true)
   out.set(col,at);at+=col.length
 })
 return out
}

export function restoreRoads(bytes){
 const header=view(bytes)
 if(bytes.length<4||header.getUint32(0,true)!==magic)return bytes
 if(bytes.length<36)invalid()
 const pos=Array.from({length:8},(_,i)=>header.getUint32(4+4*i,true))
 const end=[...pos.slice(1),bytes.length]
 if(pos[0]<40||pos.some((p,i)=>p>end[i]))invalid()
 const count=end[0]-pos[0]
 const out=new Uint8Array(bytes.length-36)
 out.set(bytes.subarray(36,pos[0]))
 let at=pos[0]-36
 fields(count,(i,flip)=>{
   if(pos[i]>=end[i])invalid()
   return out[at++]=bytes[pos[i]++]^flip
 })
 if(at!==out.length)invalid()
 return out
}
