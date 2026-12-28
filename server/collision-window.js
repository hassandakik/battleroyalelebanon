// Authoritative match geometry is fixed in town coordinates. Index the
// exact 120 m residency envelope conservatively, retaining source order.
// The browser's mutable/rebased geometry continues to use its live array.
export function collisionWindow(boxes){
 const bins=new Map(),traffic=new Map(),order=new Map(),cell=120,roadCell=48
 const key=(i,j)=>i+','+j,axis=v=>Math.floor(v/cell)
 for(const [n,b] of boxes.entries()){
   order.set(b,n)
   const [x,,z,w,,d]=b
   // Driving checks only the vehicle's oriented footprint, not the
   // 120 m physics residency envelope. Four metres conservatively cover
   // the half-diagonal of every supported vehicle, including the truck.
   for(let i=Math.floor((x-w/2-4)/roadCell);i<=Math.floor((x+w/2+4)/roadCell);i++)
     for(let j=Math.floor((z-d/2-4)/roadCell);j<=Math.floor((z+d/2+4)/roadCell);j++){
       const k=key(i,j)
       if(!traffic.has(k))traffic.set(k,[])
       traffic.get(k).push(b)
     }
   for(let i=axis(x-w/2-cell);i<=axis(x+w/2+cell);i++)
     for(let j=axis(z-d/2-cell);j<=axis(z+d/2+cell);j++){
       const k=key(i,j)
       if(!bins.has(k))bins.set(k,[])
       bins.get(k).push(b)
     }
 }
 const empty=[]
 return {at:p=>bins.get(key(axis(p.x),axis(p.z)))||empty,order,
   vehicleAt:v=>v.w>0&&v.l>0&&v.w*v.w+v.l*v.l<=64
     ?traffic.get(key(Math.floor(v.x/roadCell),Math.floor(v.z/roadCell)))||empty
     :boxes}
}
