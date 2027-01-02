// Metres from a point to the middle line of a road segment.
export function roadGap(x,z,{a,b}){
 const ux=b.x-a.x,uz=b.z-a.z,n=ux*ux+uz*uz,t=n?Math.max(0,Math.min(1,((x-a.x)*ux+(z-a.z)*uz)/n)):0
 return Math.hypot(x-a.x-ux*t,z-a.z-uz*t)
}
// Road positions with room for a vehicle, spread across the match area.
export function parking(site,grid,random,count){
 const list=[],roads=site.segments.filter(s=>!s.grade&&s.width>=5&&Math.hypot(s.a.x-s.b.x,s.a.z-s.b.z)>7)
 for(let i=0;i<900&&list.length<count&&roads.length;i++){
   const {a,b}=roads[Math.floor(random()*roads.length)]
   const x=(a.x+b.x)/2-site.origin.x,z=(a.z+b.z)/2-site.origin.z,yaw=Math.atan2(a.x-b.x,a.z-b.z)
   if(Math.max(Math.abs(x),Math.abs(z))>grid.half-26||list.some(p=>Math.hypot(p.x-x,p.z-z)<(i<600?55:16)))continue
   const ends=[-4.5,4.5].map(d=>({x:x+Math.sin(yaw)*d,z:z+Math.cos(yaw)*d}))
   if(!grid.walkable(x,z)||!grid.direct(...ends)||Math.abs(site.ground(ends[0].x,ends[0].z)-site.ground(ends[1].x,ends[1].z))>2)continue
   list.push({x,z,y:site.ground(x,z),yaw})
 }
 return list
}
