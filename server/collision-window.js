// Authoritative match geometry is fixed in town coordinates. Index the
// exact 120 m residency envelope conservatively, retaining source order.
// The browser's mutable/rebased geometry continues to use its live array.
export function collisionWindow(boxes){
 const bins=new Map(),order=new Map(),cell=120
 const key=(i,j)=>i+','+j,axis=v=>Math.floor(v/cell)
 for(const [n,b] of boxes.entries()){
   order.set(b,n)
   const [x,,z,w,,d]=b
   for(let i=axis(x-w/2-cell);i<=axis(x+w/2+cell);i++)
     for(let j=axis(z-d/2-cell);j<=axis(z+d/2+cell);j++){
       const k=key(i,j)
       if(!bins.has(k))bins.set(k,[])
       bins.get(k).push(b)
     }
 }
 const empty=[]
 return {at:p=>bins.get(key(axis(p.x),axis(p.z)))||empty,order}
}
