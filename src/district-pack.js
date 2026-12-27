// Preserve metadata, property order and exact integer geography. Group
// height residuals and road attributes before gzip for better locality.
export function encodeDistricts(data,strip){
 const bytes=[]
 function put(n){
   if(!Number.isSafeInteger(n))throw Error('Expected integer map field')
   let v=n<0?-2*n-1:n*2
   while(v>=128){bytes.push((v&127)|128);v=Math.floor(v/128)}
   bytes.push(v)
 }
 const json=JSON.stringify([data,strip],(key,a)=>key==='ways'||key==='heights'?a.length:a)
 bytes.push(...new TextEncoder().encode(json),0)
 const ways=[]
 for(const p of [...data.places,strip]){
   const h=p.heights,w=p===strip?53:19
   for(let i=0;i<h.length;i++){
     const left=i%w?h[i-1]:0,above=i>=w?h[i-w]:0,corner=i>=w&&i%w?h[i-w-1]:0
     put(h[i]-left-above+corner)
   }
   ways.push(...p.ways)
 }
 for(const way of ways)put((way.length-3)/2)
 for(const k of [1,2,0,3,4])for(const way of ways)put(way[k])
 for(const way of ways)for(let i=5;i<way.length;i++)put(way[i]-way[i-2])
 return Uint8Array.from(bytes)
}

export function decodeDistricts(raw){
 function invalid(){throw Error('Invalid district archive')}
 const end=raw.indexOf(0)
 if(end<0)invalid()
 const [data,strip]=JSON.parse(new TextDecoder().decode(raw.subarray(0,end)))
 let at=end+1
 function get(){
   let v=0
   for(let shift=0;shift<35;shift+=7){
     if(at>=raw.length)invalid()
     const b=raw[at++]
     v+=(b&127)*2**shift
     if(b<128)return v%2?-(v+1)/2:v/2
   }
   invalid()
 }
 const ways=[]
 for(const p of [...data.places,strip]){
   const w=p===strip?53:19,n=p.heights,count=p.ways
   if(n!==w*(p===strip?17:19)||!Number.isSafeInteger(count)||count<0||count>raw.length-at)invalid()
   const h=p.heights=[]
   for(let i=0;i<n;i++)h.push(get()+(i%w?h[i-1]:0)+(i>=w?h[i-w]:0)-(i>=w&&i%w?h[i-w-1]:0))
   p.ways=[]
   for(let i=0;i<count;i++){
     const way=[]
     p.ways.push(way);ways.push(way)
   }
 }
 const lengths=ways.map(()=>get())
 if(lengths.some(n=>n<2||n>raw.length/2))invalid()
 for(const k of [1,2,0,3,4])for(const way of ways)way[k]=get()
 for(const [i,way] of ways.entries())while(way.length<3+2*lengths[i])way.push(get()+way[way.length-2])
 if(at!==raw.length)invalid()
 return [data,strip]
}
