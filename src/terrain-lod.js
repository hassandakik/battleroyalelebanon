// Far relief uses a fan over each nearly planar 32 m (or 16 m)
// patch. All 4 m perimeter vertices survive, including between unlike
// patches, so no skirts or T-junctions are needed. For any point in the
// patch, both triangulations interpolate within the same residual range
// around a single plane; its width bounds their vertical difference.
export const reliefError=.125
export function distantRelief(vertices,normals){
 const out=[]
 const stride=65
 const id=(u,v)=>v*stride+u
 const y=(u,v)=>vertices[3*id(u,v)+1]
 function planar(u,v,n){
   const a=y(u,v),dx=(y(u+n,v)-a)/n,dz=(y(u,v+n)-a)/n
   let lo=0,hi=0
   const min=[1,1,1],max=[-1,-1,-1]
   for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
     const h=y(u+i,v+j)-a-dx*i-dz*j
     lo=Math.min(lo,h);hi=Math.max(hi,h)
     if(hi-lo>reliefError)return false
     // Keep smooth normals close to the original interpolation as well.
     const k=3*id(u+i,v+j)
     for(let axis=0;axis<3;axis++){
       const value=normals[k+axis]
       min[axis]=Math.min(min[axis],value);max[axis]=Math.max(max[axis],value)
       if(max[axis]-min[axis]>.05)return false
     }
   }
   return true
 }
 function patch(u,v,n){
   if(!planar(u,v,n)){
     if(n===4){
       for(let j=v;j<v+4;j++)for(let i=u;i<u+4;i++){
         const k=id(i,j)
         out.push(k,k+65,k+1,k+65,k+66,k+1)
       }
     }else for(let j=0;j<n;j+=n/2)for(let i=0;i<n;i+=n/2)patch(u+i,v+j,n/2)
     return
   }
   const c=id(u+n/2,v+n/2)
   for(let i=0;i<n;i++)out.push(c,id(u,v+i),id(u,v+i+1))
   for(let i=0;i<n;i++)out.push(c,id(u+i,v+n),id(u+i+1,v+n))
   for(let i=0;i<n;i++)out.push(c,id(u+n,v+n-i),id(u+n,v+n-i-1))
   for(let i=0;i<n;i++)out.push(c,id(u+n-i,v),id(u+n-i-1,v))
 }
 for(let v=0;v<64;v+=8)for(let u=0;u<64;u+=8)patch(u,v,8)
 return new Uint32Array(out)
}
// A band prevents repeated reallocations when travelling along a tier edge.
export function farRelief(tile,p,tier,coarse){
 if(tier==='High')return false
 const d=Math.hypot(Math.max(0,tile.ox-p.x,p.x-tile.ox-256),Math.max(0,tile.oz-p.z,p.z-tile.oz-256))
 return d> (tier==='Low'?(coarse?128:160):(coarse?176:208))
}
