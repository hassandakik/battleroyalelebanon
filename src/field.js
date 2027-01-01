// Walkable grid for one district, built from the same terrain and collision
// boxes as the player. Bots use it for routes and for bot-to-bot sight lines.
import {covers} from './indoors.js'
import {roofCrosses} from './roof-shape.js'
export const withinField=(b,reach)=>Math.abs(b[0])-(b[7]?b[3]/2:0)<reach&&Math.abs(b[2])-(b[7]?b[5]/2:0)<reach
const sideways=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]
export function field(ground,boxes,base=100,{half=216,size=3,home=true,inside=null}={}){
 const span=2*half/size,count=span*span
 const shell=home?boxes.filter(b=>!b[7]&&covers({x:b[0],z:b[2]})):[]
 const blocked=new Uint8Array(count),tops=new Float32Array(count).fill(-Infinity),heights=new Float32Array(count)
 const axis=v=>Math.floor((v+half)/size),mid=i=>size*(i+.5)-half
 const index=(x,z)=>{
   const i=axis(x),j=axis(z)
   return i<0||j<0||i>=span||j>=span?-1:i+j*span
 }
 const center=k=>({x:mid(k%span),z:mid(Math.floor(k/span))})
 for(let j=0,k=0;j<span;j++)for(let i=0;i<span;i++,k++){
   const x=mid(i),z=mid(j),y=heights[k]=ground(x,z)
   // Sea and slopes steeper than the player can climb.
   if(inside&&!inside(x,z))blocked[k]=1
   else if(y+base<.4||Math.hypot(ground(x+1,z)-ground(x-1,z),ground(x,z+1)-ground(x,z-1))>1.6)blocked[k]=1
   // The furnished building has stairs and doors that bots do not use.
   if(home&&Math.abs(x)<7.6&&z>-10.5&&z<6)blocked[k]=1
 }
 // Roof group envelopes are not walls. Check only individual projecting
 // facade pieces where the local terrain can reach the player's clearance.
 // Their exact grouped triangles remain the sight and physics authority.
 function obstacle(x,y,z,w,h,d,facade=false){
   for(let j=Math.max(0,axis(z-d/2-.6));j<=Math.min(span-1,axis(z+d/2+.6));j++)
   for(let i=Math.max(0,axis(x-w/2-.6));i<=Math.min(span-1,axis(x+w/2+.6));i++){
     const k=i+j*span,dx=Math.abs(mid(i)-x),dz=Math.abs(mid(j)-z)
     if(y+h/2<heights[k]+(facade?.25:.35)||y-h/2>heights[k]+1.9)continue
     // Test the whole cell for thick shapes so a route never clips a corner.
     const pad=Math.min(w,d)<1?.75:1.3
     if(dx<w/2+pad&&dz<d/2+pad)blocked[k]=1
     if(!facade&&Math.min(w,d)>=1&&dx<w/2&&dz<d/2)tops[k]=Math.max(tops[k],y+h/2)
   }
 }
 for(const [x,y,z,w,h,d,,roof] of boxes){
   if(!roof)obstacle(x,y,z,w,h,d)
   else for(const [u,v,t,a,b,c,,facade] of roof)
     if(facade)obstacle(x+u,y+v,z+t,a,b,c,true)
 }
 // No route touches a small building. Its thin walls would let two open
 // cells face each other across them, so every cell that reaches its floor
 // or walls is closed. Bots go in by the way its floor records.
 for(const b of boxes){
   if(!b.house)continue
   const [x,,z,w,,d]=b,rx=w/2+.25+size/2,rz=d/2+.25+size/2
   for(let j=Math.max(0,axis(z-rz));j<=Math.min(span-1,axis(z+rz));j++)
   for(let i=Math.max(0,axis(x-rx));i<=Math.min(span-1,axis(x+rx));i++)
     if(Math.abs(mid(i)-x)<rx&&Math.abs(mid(j)-z)<rz)blocked[i+j*span]=1
 }
 // Nor does one touch a landmark: bots walk round its stairs, legs and arch.
 for(const b of boxes){
   if(!b.mark)continue
   const [u0,u1,v0,v1]=b.mark.rect,x0=b[0]+u0-size/2,x1=b[0]+u1+size/2,z0=b[2]+v0-size/2,z1=b[2]+v1+size/2
   for(let j=Math.max(0,axis(z0));j<=Math.min(span-1,axis(z1));j++)
   for(let i=Math.max(0,axis(x0));i<=Math.min(span-1,axis(x1));i++)
     if(mid(i)>x0&&mid(i)<x1&&mid(j)>z0&&mid(j)<z1)blocked[i+j*span]=1
 }
 // Index the overhead groups separately. They can hide a rooftop
 // player, but their empty space must not affect ground pathfinding.
 const roofBins=new Map(),bin=v=>Math.floor(v/96),key=(i,j)=>i+','+j
 for(const b of boxes){
   if(!b[7])continue
   const [x,,z,w,,d]=b
   for(let i=bin(x-w/2);i<=bin(x+w/2);i++)for(let j=bin(z-d/2);j<=bin(z+d/2);j++){
     const k=key(i,j)
     if(!roofBins.has(k))roofBins.set(k,[])
     roofBins.get(k).push(b)
   }
 }
 // The thin walls and roofs of small houses, binned the same way.
 const wallBins=new Map()
 for(const b of boxes){
   if(!b.wall)continue
   const k=key(bin(b[0]),bin(b[2]))
   if(!wallBins.has(k))wallBins.set(k,[])
   wallBins.get(k).push(b)
 }
 // Keep only the largest connected area. Loot and landings stay reachable.
 let region=new Int32Array(count),queue=new Uint32Array(count)
 let best=0,most=0,label=0
 // Reuse a bounded work queue for both flood fills. The scan order and
 // strict largest-component tie break stay the same.
 function flood(start,wide){
   region[start]=++label;queue[0]=start
   let end=1
   for(let n=0;n<end;n++){
     const k=queue[n],i=k%span
     for(let s=0;s<4;s++){
       if(s===0&&i===span-1||s===1&&!i)continue
       const q=k+(s===0?1:s===1?-1:s===2?span:-span)
       if(q<0||q>=count||region[q]||(wide?!wide[q]:blocked[q]))continue
       region[q]=label;queue[end++]=q
     }
   }
   return end
 }
 for(let start=0;start<count;start++){
   if(blocked[start]||region[start])continue
   const n=flood(start,null)
   if(n>most){most=n;best=label}
 }
 const open=[]
 for(let k=0;k<count;k++)if(!blocked[k]&&region[k]===best)open.push(k);else blocked[k]=1
 // Cells with open ground on every side take a vehicle.
 const wide=new Uint8Array(count),lanes=[]
 for(const k of open){
   const i=k%span
   if(i&&i<span-1&&k>=span&&k<count-span&&!blocked[k-1]&&!blocked[k+1]&&
     !blocked[k-span-1]&&!blocked[k-span]&&!blocked[k-span+1]&&
     !blocked[k+span-1]&&!blocked[k+span]&&!blocked[k+span+1]){wide[k]=1;lanes.push(k)}
 }
 // Diagonal moves require both orthogonal neighbours, so four-way
 // component labels also cover the legal diagonal graph. Reject an
 // impossible vehicle trip without draining the A* heap for an island.
 // Reuse the walking labels and scratch queue.
 region.fill(0);label=0
 for(const start of lanes)if(!region[start])flood(start,wide)
 // Most fields need very few island labels. Release the larger scratch
 // table when the labels fit in 16 bits (including zero for non-lanes).
 const islands=label<=65535?new Uint16Array(region):region
 region=queue=null
 const walkable=(x,z)=>{const k=index(x,z);return k>=0&&!blocked[k]}
 // Cross each grid boundary, not just regularly spaced samples. This
 // keeps route shortcuts from slipping through a blocked diagonal corner
 // or missing a narrow crossing of a blocked cell.
 function direct(a,b,drive=false){
   const dx=b.x-a.x,dz=b.z-a.z
   if(!Number.isFinite(dx+dz))return false
   let i=axis(a.x),j=axis(a.z)
   const u=axis(b.x),v=axis(b.z),sx=Math.sign(dx),sz=Math.sign(dz)
   const pass=(i,j)=>i>=0&&j>=0&&i<span&&j<span&&!blocked[i+j*span]&&(!drive||wide[i+j*span])
   if(!pass(i,j)||!pass(u,v))return false
   const stepX=size/Math.abs(dx),stepZ=size/Math.abs(dz)
   let x=dx?((i+(sx>0?1:0))*size-half-a.x)/dx:Infinity
   let z=dz?((j+(sz>0?1:0))*size-half-a.z)/dz:Infinity
   while(i!==u||j!==v){
     const tx=i===u?Infinity:x,tz=j===v?Infinity:z
     if(Math.abs(tx-tz)<1e-10){
       if(!pass(i+sx,j)||!pass(i,j+sz))return false
       i+=sx;j+=sz;x+=stepX;z+=stepZ
     }else if(tx<tz){i+=sx;x+=stepX}
     else{j+=sz;z+=stepZ}
     if(!pass(i,j))return false
   }
   return true
 }
 // Segment against one box, for sight lines through the furnished building.
 function crosses(a,b,[x,y,z,w,h,d]){
   let lo=0,hi=1
   for(const [o,v,c,r] of [[a.x,b.x-a.x,x,w/2],[a.y,b.y-a.y,y,h/2],[a.z,b.z-a.z,z,d/2]]){
     if(Math.abs(v)<1e-9){if(Math.abs(o-c)>r)return false;continue}
     const t=(c-o)/v,s=Math.abs(r/v)
     lo=Math.max(lo,t-s);hi=Math.min(hi,t+s)
     if(lo>hi)return false
   }
   return true
 }
 // a and b carry eye heights in y. Thin poles and trunks do not hide anyone.
 function sight(a,b,doors=[]){
   let near=false
   const n=Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/1.5)
   for(let i=1;i<n;i++){
     const t=i/n,x=a.x+(b.x-a.x)*t,z=a.z+(b.z-a.z)*t,k=index(x,z),y=a.y+(b.y-a.y)*t
     if(shell.length&&covers({x,z})){near=true;continue}
     if(k>=0&&(y<tops[k]||y<heights[k]-.6))return false
   }
   for(let i=bin(Math.min(a.x,b.x));i<=bin(Math.max(a.x,b.x));i++)
     for(let j=bin(Math.min(a.z,b.z));j<=bin(Math.max(a.z,b.z));j++)
       for(const group of roofBins.get(key(i,j))||[])
         if(crosses(a,b,group)&&roofCrosses(a,b,group))return false
   if(wallBins.size)for(let i=bin(Math.min(a.x,b.x)-4);i<=bin(Math.max(a.x,b.x)+4);i++)
     for(let j=bin(Math.min(a.z,b.z)-4);j<=bin(Math.max(a.z,b.z)+4);j++)
       for(const w of wallBins.get(key(i,j))||[])if(crosses(a,b,w))return false
   if((near||shell.length&&(covers(a)||covers(b)))&&(shell.some(s=>crosses(a,b,s))||doors.some(d=>!d.open&&crosses(a,b,d.shape))))return false
   return true
 }
 // Open and vehicle lanes are already in row-major order. Index row
 // ranges instead of scanning the entire national grid for a blocked goal.
 const rows=list=>{
   const offsets=new Int32Array(span+1)
   for(let j=0,k=0;j<=span;j++){
     while(k<list.length&&list[k]<j*span)k++
     offsets[j]=k
   }
   return offsets
 }
 const walkRows=rows(open),driveRows=rows(lanes)
 function closest(x,z,drive=false){
   const mask=drive?wide:null,list=drive?lanes:open
   const k=index(Math.max(-half,Math.min(half-.01,x)),Math.max(-half,Math.min(half-.01,z)))
   if(mask?mask[k]:!blocked[k])return k
   const p=center(k),row=Math.floor(k/span),offsets=drive?driveRows:walkRows
   let found=list[0],gap=Infinity
   function search(j){
     if(j<0||j>=span)return false
     const dz=(mid(j)-p.z)**2
     if(dz>gap)return false
     const start=offsets[j],end=offsets[j+1],target=j*span+k%span
     let lo=start,hi=end
     while(lo<hi){
       const m=(lo+hi)>>1
       if(list[m]<target)lo=m+1;else hi=m
     }
     // Only the closest column on either side can win in this row.
     for(let i=Math.max(start,lo-1);i<Math.min(end,lo+1);i++){
       const q=list[i],d=(mid(q%span)-p.x)**2+dz
       if(d<gap||d===gap&&q<found){gap=d;found=q}
     }
     return true
   }
   search(row)
   for(let r=1;r<span;r++){
     const above=search(row-r),below=search(row+r)
     if(!above&&!below)break
   }
   return found
 }
 // Navigation topology is immutable for the lifetime of a field. Cache
 // ordered legal moves only for cells actually visited by A*, separately
 // for pedestrians and vehicles. Zero is also safe for isolated cells.
 const offsets=sideways.map(([x,z])=>x+z*span)
 let walks,drives
 function links(k,i,j,drive){
   const shut=drive?q=>!wide[q]:q=>blocked[q]
   let mask=0
   for(let s=0;s<8;s++){
     const [u,v]=sideways[s]
     if(i+u<0||i+u>=span||j+v<0||j+v>=span)continue
     if(shut(k+offsets[s])||s>3&&(shut(k+u)||shut(k+v*span)))continue
     mask|=1<<s
   }
   return mask
 }
 const cost=new Float32Array(count),from=new Int32Array(count),stamp=new Int32Array(count)
 let run=0,pending=0,heap,rank
 // Reuse numeric heap storage instead of growing and discarding JS
 // arrays on each A* call. Ranks remain Float64 and ties retain order.
 function push(k,f){
   if(!heap){heap=new Uint32Array(128);rank=new Float64Array(128)}
   if(pending===heap.length){
     const next=new Uint32Array(2*pending),scores=new Float64Array(2*pending)
     next.set(heap);scores.set(rank);heap=next;rank=scores
   }
   let i=pending++
   while(i){
     const p=i-1>>1
     if(rank[p]<=f)break
     heap[i]=heap[p];rank[i]=rank[p];i=p
   }
   heap[i]=k;rank[i]=f
 }
 function pop(){
   const top=heap[0],n=--pending,k=heap[n],f=rank[n]
   if(n){
     let i=0
     for(;;){
       let c=2*i+1
       if(c>=n)break
       if(c+1<n&&rank[c+1]<rank[c])c++
       if(rank[c]>=f)break
       heap[i]=heap[c];rank[i]=rank[c];i=c
     }
     heap[i]=k;rank[i]=f
   }
   return top
 }
 function path(a,b,drive=false){
   const edges=drive?(drives??=new Uint8Array(count)):(walks??=new Uint8Array(count))
   const start=closest(a.x,a.z,drive),goal=closest(b.x,b.z,drive),gx=goal%span,gz=Math.floor(goal/span)
   if(start===undefined||goal===undefined||drive&&islands[start]!==islands[goal])return []
   pending=0
   run++
   cost[start]=0;from[start]=-1;stamp[start]=run;push(start,0)
   while(pending){
     const f=rank[0],k=pop()
     if(k===goal)break
     const i=k%span,j=Math.floor(k/span),dx=Math.abs(i-gx),dz=Math.abs(j-gz)
     if(f>cost[k]+Math.max(dx,dz)+.414*Math.min(dx,dz)+.001)continue
     const mask=edges[k]||(edges[k]=links(k,i,j,drive)),prior=cost[k]
     for(let s=0;s<8;s++){
       if(!(mask&1<<s))continue
       const [u,v]=sideways[s],q=k+offsets[s]
       const c=prior+(s>3?1.414:1)
       if(stamp[q]===run&&c>=cost[q])continue
       stamp[q]=run;cost[q]=c;from[q]=k
       const x=Math.abs(i+u-gx),z=Math.abs(j+v-gz)
       push(q,c+Math.max(x,z)+.414*Math.min(x,z))
     }
   }
   if(stamp[goal]!==run)return []
   const cells=[]
   for(let k=goal;k!==-1;k=from[k])cells.push(center(k))
   cells.reverse()
   // Drop corners that a straight walk can skip.
   const route=[]
   let i=0
   while(i<cells.length-1){
     let j=Math.min(cells.length-1,i+18)
     while(j>i+1&&!direct(cells[i],cells[j],drive))j--
     route.push(cells[j]);i=j
   }
   // A bot can request a new route mid-stride. If the shortcut from
   // the cell centre is unsafe from its live position, visit that
   // centre first. The existing nearest-cell snap still handles
   // starts outside the walkable/driveable grid.
   if(route.length&&index(a.x,a.z)===start&&(a.x!==cells[0].x||a.z!==cells[0].z)&&!direct(a,route[0],drive))route.unshift(cells[0])
   return route
 }
 // The floor of each small building, where its loot rests, and the way in:
 // from an open cell in front of the doorway, over the sill, to the case.
 const houses=boxes.filter(b=>b.house).map(b=>{
   const y=b[1]+b[4]/2,{kind,at:[u,v]=[0,0],way}=b.house
   if(!way)return {x:b[0]+u,y,z:b[2]+v}
   const steps=way.map(([u,v],i)=>({x:b[0]+u,z:b[2]+v,y:i?y:ground(b[0]+u,b[2]+v)})),[foot,sill]=steps
   const side=Math.sign(foot.z-sill.z),k=closest(foot.x,foot.z+side*1.5),c=k===undefined?null:center(k)
   // Bots use it only when that cell lies squarely in front of the doorway.
   const gate=c&&Math.hypot(c.x-foot.x,c.z-foot.z)<5.5&&(c.z-foot.z)*side>-1&&Math.abs(c.x-foot.x)<4.3?c:null
   return {x:b[0]+u,y,z:b[2]+v,kind,way:steps,gate,floor:{x:b[0],z:b[2],w:b[3],d:b[5]}}
 })
 // The ground each landmark covers and, where it can be climbed, the supply
 // case at its top and the way a walker takes up to it.
 const marks=boxes.filter(b=>b.mark).map(b=>{
   const {kind,rect:[u0,u1,v0,v1],perch,way}=b.mark
   return {kind,x0:b[0]+u0,x1:b[0]+u1,z0:b[2]+v0,z1:b[2]+v1,
     ...(perch?{perch:{x:b[0]+perch[0],y:b[1]+perch[1],z:b[2]+perch[2],kind},way:way.map(([u,v])=>({x:b[0]+u,z:b[2]+v}))}:{})}
 })
 return {half,size,open,lanes,center,walkable,direct,sight,path,closest,ground,houses,marks,perches:marks.filter(m=>m.perch).map(m=>m.perch),solids:boxes}
}
