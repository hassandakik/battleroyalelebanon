// Walking route through the furnished building: shop, stairs, apartment and
// roof. Heights are the floor under each point, in the building's own frame.
const points={
 O:[0,0,7.5],D:[0,0,3.6],G:[0,0,1.8],S:[-1,0,-4.5],B:[3.8,0,1.9],B1:[3.8,.1,1.05],T1:[3.8,3.2,-5.5],T:[3.8,3.2,-6.6],
 L:[1.4,3.2,-7],A:[-1.2,3.2,-7],A2:[-1.2,3.2,-3],A3:[-1.2,3.2,1.6],
 U:[1.38,3.2,-6.4],U1:[1.38,3.3,-5.5],V1:[1.38,6.4,1.1],V:[1.38,6.4,1.9],R2:[-1.6,6.4,1.9],R3:[-1.6,6.4,-5.5]
}
export const nodes=Object.fromEntries(Object.entries(points).map(([id,[x,y,z]])=>[id,{id,x,y,z}]))
const links='O-D D-G G-S G-B B-B1 B1-T1 T1-T T-L L-A A-A2 A2-A3 L-U U-U1 U1-V1 V1-V V-R2 R2-R3'.split(' ').map(s=>s.split('-'))
export const lootNodes=['S','A2','A3','R3']
// Door in the way of a link: 1 is the shop front, 0 the apartment.
export const doorAt={'D-G':1,'G-D':1,'L-A':0,'A-L':0}
export function chain(from,to){
 const came={[from]:null},queue=[from]
 for(const id of queue){
   if(id===to)break
   for(const [a,b] of links)for(const [u,v] of [[a,b],[b,a]])if(u===id&&!(v in came)){came[v]=u;queue.push(v)}
 }
 const list=[]
 for(let id=to;id&&id!==from;id=came[id])list.unshift(nodes[id])
 return list
}
export const covers=p=>Math.abs(p.x)<7&&p.z>-10&&p.z<5.6
