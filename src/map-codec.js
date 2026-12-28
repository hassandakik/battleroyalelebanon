// Byte-normalized range asymmetric numeral systems (rANS). Encoding
// records probabilities at build time, then pushes the bits in reverse.
// The browser only needs the running counts and one decoded map.
const base=1<<23,scale=4096,legacy=0x334c5242,v4=0x344c5242,v5=0x354c5242,v6=0x364c5242,v7=0x374c5242,magic=0x384c5242
function invalid(){throw Error('Invalid packed South map')}
function view(bytes){return new DataView(bytes.buffer,bytes.byteOffset,bytes.length)}
function checksum(bytes){
 let h=2166136261
 for(let i=0;i<bytes.length;i++)h=Math.imul(h^bytes[i],16777619)
 return h>>>0
}

// Each context has its own bit tree. Rescale the counts before the
// smaller branch could receive a zero-width interval.
function* model(raw,bit,lookup,version=magic){
 const shared=version===magic,grouped=shared||version===v7,extended=grouped||version===v6
 const counts=new Uint16Array(512*(grouped?196:extended?160:140)).fill(1)
 // Share a small adaptive prior across similar fields. This improves
 // cold contexts without changing any original map bytes or old formats.
 const prior=shared?new Uint16Array(5*512).fill(1):null
 const size=view(raw).getUint32(0,true)+4
 if(size>raw.length||size>65536)invalid()
 const {nx,nz,ways}=JSON.parse(new TextDecoder().decode(raw.subarray(4,size)))
 if(![nx,nz,ways].every(Number.isSafeInteger)||nx<2||nz<2||ways<0||
     nx*nz>raw.length||ways>raw.length/6)invalid()
 let at=size
 function code(context,symbol){
   const start=context*512
   const group=(context<11||context>=80&&context<110?0:context>=110&&context<140?1:context>=160?2:context<34?3:4)*512
   let node=1
   for(let j=7;j>=0;j--){
     const i=start+2*node,a=counts[i],b=counts[i+1]
     let zero=(a*scale/(a+b))|0
     const p=group+2*node
     if(prior){
       const pa=prior[p],pb=prior[p+1]
       // Integer arithmetic (within Number's exact integer range).
       zero=Math.max(1,Math.min(scale-1,Math.floor((a*(pa+pb)+8*pa)*scale/((a+b+8)*(pa+pb)))))
     }
     const next=bit(zero,(symbol>>j)&1)
     counts[i+next]++
     if(prior){
       prior[p+next]++
       if(prior[p]+prior[p+1]>4095){prior[p]=(prior[p]+1)>>1;prior[p+1]=(prior[p+1]+1)>>1}
     }
     if(a+b>=4095){
       counts[i]=(counts[i]+1)>>1
       counts[i+1]=(counts[i+1]+1)>>1
     }
     node=node*2+next
   }
   return node-256
 }
 function field(context,extra,flip=0){
   let value=0
   for(let factor=1;factor<=2**28;factor*=128){
     if(at>=raw.length)invalid()
     const byte=code(context,raw[at]^flip)^flip
     raw[at++]=byte
     value+=(byte&127)*factor
     if(byte<128)return value
     flip=0;context=extra
   }
   invalid()
 }
 // Neighbouring relief predicts how wide the next height residual is.
 const row=new Uint8Array(nx)
 for(let j=0;j<nz;j++){
   if(!(j%8))yield at
   let left=0
   for(let i=0;i<nx;i++){
     const group=32-Math.clz32(left+row[i])
     // Neighbouring signed residuals also predict the next turn of the slope.
     const l=(left>>1)^-(left&1),u=(row[i]>>1)^-(row[i]&1)
     const context=version!==legacy?80+group*3+Math.sign(l+u)+1:group
     left=row[i]=Math.min(255,field(context,10))
   }
 }
 for(let k=0,r=0;k<nx*nz;r++){
   if(!(r%2048))yield at
   const run=field(11,12)
   if(!run&&r||run>nx*nz-k)invalid()
   k+=run
 }
 // A junction often occurs in several nearby ways. Reuse the exact
 // endpoint, including across ways that run in opposite directions.
 const mask=extended?511:255
 const history=new Uint32Array(mask+1)
 const signed=n=>(n>>>1)^-(n&1)
 const zig=n=>n<0?-2*n-1:2*n
 let count=0,lastType=0,sx=0,sz=0
 function store(n){
   do{
     if(at>=raw.length)invalid()
     raw[at++]=(n&127)|(n>127?128:0)
     n>>>=7
   }while(n)
 }
 function peek(){
   let n=0
   for(let shift=0;shift<=14;shift+=7){
     if(at>=raw.length)invalid()
     const b=raw[at++]
     n|=(b&127)<<shift
     if(b<128)return signed(n)
   }
   invalid()
 }
 for(let i=0;i<ways;i++){
   if(!(i%512))yield at
   const type=field(13+lastType,23)
   if(type>8)invalid()
   const n=field(24+type,33)
   if(n<2||n>(raw.length-at)/2)invalid()
   lastType=type
   let x=0,z=0,u=sx,v=sz
   for(let j=0;j<n;j++){
     if(j&&!(j%1024))yield at
     let distance=0
     if(lookup){
       const saved=at,key=(u+peek())*65536+v+peek()
       at=saved
       const back=count-lookup.get(key)
       if(back<=mask)distance=back
       lookup.set(key,count)
     }
     // The first, interior and last points have different reuse patterns.
     // Escape at 255 to reference the rest of the 511-point history.
     const offset=distance
     const reuse=grouped?160+Math.min(5,j)+6*Number(j===n-1)+12*Math.min(2,Math.floor(type/3)):extended?142+Math.min(8,j)+9*Number(j===n-1):!j?74:j===n-1?75:76
     distance=code(reuse,Math.min(255,distance))
     if(extended&&distance===255){
       const extra=lookup?offset-255:0
       distance+=code(140,extra&255)+256*code(141,extra>>8)
     }
     if(distance){
       if(distance>count||distance>mask)invalid()
       const key=history[(count-distance)&mask]
       x=zig((key>>>16)-u);z=zig((key&65535)-v)
       store(x);store(z)
     }else if(!j){
       x=field(34,35)
       z=field(36+Math.min(12,32-Math.clz32(x)),49)
     }else{
       // Each axis tends to keep its step length along the same road.
       // Share the model across horizontal and vertical road segments.
       const a=Math.min(9,32-Math.clz32(x)),b=Math.min(9,32-Math.clz32(z))
       const s=Math.max(a,b)
       const cx=(extended||version===v5)?110+3*a+Math.min(2,s-a):(x>=z?52:62)+s
       const cz=(extended||version===v5)?110+3*b+Math.min(2,s-b):(x>=z?62:52)+s
       x=field(j===1?50:cx,72,x&1)
       z=field(j===1?51:cz,73,z&1)
     }
     if(x>131070||z>131070)invalid()
     u+=signed(x);v+=signed(z)
     if(u<0||u>65535||v<0||v>65535)invalid()
     history[count++&mask]=u*65536+v
     if(!j){sx=u;sz=v;x=z=0}
   }
 }
 if(at!==raw.length)invalid()
}

export function encodeMap(input){
 if(input.length<4||input.length>4194304)invalid()
 const raw=new Uint8Array(input),header=4+view(raw).getUint32(0,true)
 const bits=new Uint16Array(raw.length*12)
 let count=0
 const steps=model(raw,(zero,bit)=>{
   bits[count++]=(zero<<1)|bit
   return bit
 },new Map())
 while(!steps.next().done){}
 let state=base
 const tail=[]
 while(count){
   const entry=bits[--count],zero=entry>>1,one=entry&1
   const width=one?scale-zero:zero
   while(state>=width*(base/scale)*256){
     tail.push(state&255);state>>>=8
   }
   state=Math.floor(state/width)*scale+(state%width)+(one?zero:0)
 }
 const out=new Uint8Array(16+header+tail.length),v=view(out)
 v.setUint32(0,magic,true);v.setUint32(4,raw.length,true)
 v.setUint32(8,checksum(raw),true);v.setUint32(12,state,true)
 out.set(raw.subarray(0,header),16)
 out.set(tail.reverse(),16+header)
 return out
}

export async function decodeMap(input,progress){
 const v=view(input)
 if(input.length<4)return input
 const version=v.getUint32(0,true)
 if(version!==magic&&version!==v7&&version!==v6&&version!==v5&&version!==v4&&version!==legacy)return input
 if(input.length<20)invalid()
 const n=v.getUint32(4,true),header=4+v.getUint32(16,true)
 let at=16+header,state=v.getUint32(12,true)
 if(n>4194304||header>n||at>input.length||state<base||state>=base*256)invalid()
 const raw=new Uint8Array(n)
 raw.set(input.subarray(16,at))
 const steps=model(raw,zero=>{
   const low=state&(scale-1),one=low>=zero?1:0
   state=(state>>>12)*(one?scale-zero:zero)+low-(one?zero:0)
   while(state<base){
     if(at>=input.length)invalid()
     state=state*256+input[at++]
   }
   return one
 },null,version)
 // Bound main-thread work during offline startup, even without workers.
 let start=performance.now()
 for(const offset of steps){
   if(progress&&performance.now()-start>=6){
     progress(Math.floor(offset*100/n))
     if(globalThis.scheduler?.yield)await scheduler.yield()
     else await new Promise(done=>setTimeout(done,0))
     start=performance.now()
   }
 }
 if(state!==base||at!==input.length||checksum(raw)!==v.getUint32(8,true))invalid()
 return raw
}
