import {widths} from './geo.js'

// Coordinates in this map are integer metres. Endpoints shared by two
// segments are stored once. Each segment's ID is its first point offset.
export function roadIndex(head,remaining,get,signed,invalid){
 const {nx,nz,cell,ways}=head,maxX=nx*cell,maxZ=nz*cell
 const wide=maxX>65535||maxZ>65535
 if(maxX>200000||maxZ>200000||ways>remaining/6)invalid()
 const Coordinates=wide?Uint32Array:Uint16Array
 const capacity=Math.floor((remaining-ways*2)/2)
 const points=new Coordinates(2*capacity),types=new Uint8Array(capacity)
 // Carry the 3 m stripe + 4 m gap through bends and across tile cuts.
 // At 32 units per metre, a full period fits in one byte.
 const phase=new Uint8Array(capacity)
 const starts=new Uint32Array(ways+1)
 let count=0,x=0,z=0
 function point(u,v,type){
   if(u<0||v<0||u>maxX||v>maxZ||count>=capacity)invalid()
   points[2*count]=u;points[2*count+1]=v;types[count++]=type
 }
 for(let w=0;w<ways;w++){
   starts[w]=count
   const type=get(),n=get()
   if(type>=widths.length||n<2||count+n>capacity)invalid()
   x+=signed();z+=signed()
   let u=x,v=z
   point(u,v,type)
   let distance=0
   for(let k=1;k<n;k++){
     const dx=signed(),dz=signed()
     if(type<=4){
       phase[count-1]=Math.round((distance%7)*32)
       distance+=Math.hypot(dx,dz)
     }
     point(u+=dx,v+=dz,type)
   }
 }
 starts[ways]=count
 // Count then fill a flat list of IDs per tile, in source order. Allow
 // the 20 m verge to project into the tile just outside the map.
 const cols=Math.floor((maxX+20)/256)+2,rows=Math.floor((maxZ+20)/256)+2
 const offsets=new Uint32Array(cols*rows+1)
 function index(ids){
   let total=0
   for(let w=0;w<ways;w++)for(let k=starts[w];k<starts[w+1]-1;k++){
     const x=points[2*k],z=points[2*k+1],u=points[2*k+2],v=points[2*k+3]
     const left=Math.floor((Math.min(x,u)-20)/256)+1,right=Math.floor((Math.max(x,u)+20)/256)+1
     const top=Math.floor((Math.min(z,v)-20)/256)+1,bottom=Math.floor((Math.max(z,v)+20)/256)+1
     total+=(right-left+1)*(bottom-top+1)
     if(total>8*capacity)invalid()
     for(let i=left;i<=right;i++)for(let j=top;j<=bottom;j++){
       const bucket=i*rows+j
       if(ids)ids[offsets[bucket+1]++]=k
       else offsets[bucket+1]++
     }
   }
   return total
 }
 const ids=new Uint32Array(index())
 let next=0
 for(let i=1;i<offsets.length;i++){
   const n=offsets[i];offsets[i]=next;next+=n
 }
 index(ids)
 const empty=new Uint32Array()
 function roadIds(i,j){
   if(i< -1||i>=cols-1||j< -1||j>=rows-1)return empty
   const b=(i+1)*rows+j+1
   return ids.subarray(offsets[b],offsets[b+1])
 }
 function segment(k){
   const type=types[k],p=2*k
   return {a:{x:points[p],z:points[p+1]},b:{x:points[p+2],z:points[p+3]},type,width:widths[type],grade:0}
 }
 return {
   roadIds,segment,dashOffset:id=>phase[id]/32,
   roads:(i,j)=>Array.from(roadIds(i,j),segment),
   // Expand the licensed download only when requested.
   get ways(){
     return Array.from({length:ways},(_,w)=>[types[starts[w]],...points.subarray(2*starts[w],2*starts[w+1])])
   }
 }
}
