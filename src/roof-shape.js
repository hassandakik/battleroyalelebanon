// Unit roof shapes with matching outward triangles. The tank's polygon
// has the same ten segments and angle convention as scenery.cone.
const square=[.5,-.5,.5,.5,-.5,-.5,-.5,-.5,-.5,-.5,-.5,.5]
export const roofShapes=[
 [[...square,0,.5,0],[0,1,4,1,2,4,2,3,4,3,0,4,1,0,3,1,3,2]],
 [[...square,...square.map((v,i)=>i%3===1?.5:v)],
 [0,1,5,0,5,4,1,2,6,1,6,5,2,3,7,2,7,6,3,0,4,3,4,7,4,5,6,4,6,7,1,0,3,1,3,2]]
]
{
 const points=[],faces=[],n=10
 for(const y of [-.5,.5])for(let i=0;i<n;i++){
   const a=i*2*Math.PI/n
   points.push(.5*Math.sin(a),y,.5*Math.cos(a))
 }
 points.push(0,-.5,0,0,.5,0)
 for(let i=0;i<n;i++){
   const j=(i+1)%n
   faces.push(i,j,j+n,i,j+n,i+n,2*n,j,i,2*n+1,i+n,j+n)
 }
 roofShapes.push([points,faces])
}

// Derive the convex clipping planes from the same mesh data as Rapier.
// Visibility must test the pieces, not the group's encompassing AABB.
const planes=roofShapes.map(([v,faces])=>{
 const list=[]
 for(let i=0;i<faces.length;i+=3){
   const a=faces[i]*3,b=faces[i+1]*3,c=faces[i+2]*3
   const ux=v[b]-v[a],uy=v[b+1]-v[a+1],uz=v[b+2]-v[a+2]
   const vx=v[c]-v[a],vy=v[c+1]-v[a+1],vz=v[c+2]-v[a+2]
   const x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx,n=Math.hypot(x,y,z)
   const normal=[x/n,y/n,z/n,(x*v[a]+y*v[a+1]+z*v[a+2])/n]
   if(!list.some(p=>p.every((q,k)=>Math.abs(q-normal[k])<1e-7)))list.push(normal)
 }
 return list
})
export function roofCrosses(a,b,[x,y,z,,,,,parts]){
 const minx=Math.min(a.x,b.x),maxx=Math.max(a.x,b.x)
 const miny=Math.min(a.y,b.y),maxy=Math.max(a.y,b.y)
 const minz=Math.min(a.z,b.z),maxz=Math.max(a.z,b.z)
 pieces:for(const [u,v,t,w,h,d,kind=0] of parts){
   const cx=x+u,cy=y+v,cz=z+t
   if(cx+w/2<minx||cx-w/2>maxx||cy+h/2<miny||cy-h/2>maxy||cz+d/2<minz||cz-d/2>maxz)continue
   const ax=(a.x-cx)/w,ay=(a.y-cy)/h,az=(a.z-cz)/d
   const bx=(b.x-cx)/w,by=(b.y-cy)/h,bz=(b.z-cz)/d
   let lo=0,hi=1
   for(const [nx,ny,nz,r] of planes[kind]){
     const p=nx*ax+ny*ay+nz*az-r,q=nx*bx+ny*by+nz*bz-r
     if(p>0&&q>0)continue pieces
     if(p<=0&&q<=0)continue
     const hit=p/(p-q)
     if(p>0)lo=Math.max(lo,hit);else hi=Math.min(hi,hit)
     if(lo>hi)continue pieces
   }
   return true
 }
 return false
}
