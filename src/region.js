import {decodeMap} from './map-codec.js'
import {distantRelief,farRelief} from './terrain-lod.js'
// South Lebanon as one continuous map at true scale. The twelve southern
// districts sit at their real positions with countryside streamed in between.
import {fromBase64,unpack} from './unpack.js'
import * as T from 'three/webgpu'
import {uniform,texture,smoothstep,mix,vec3} from 'three/tsl'
import {restoreRoads} from './road-pack.js'
import {roadIndex} from './road-index.js'
import {places,plan,distance} from './geo.js'
import {district} from './district.js'
import {bakeGroundExposure,groundExposureTexture,terrainNormal,terrainTint,paintConnectedRoads,snowy,snowLine} from './land.js'
import {scenery,collisionScenery,paintwork,tree,hipRoof,roofBox,roofTank} from './scenery.js'
import {prepare,showcase} from './stream.js'
import {crewed} from './fleet.js'
import {survey,raise} from './heritage.js'
import {snowGrain} from './skin.js'
export const towns=[9,10,17,18,19,20,21,22,23,24,25,26]
export const connected=100,national=200
export const placeOf=area=>area>=national?places[area-national]:area>=connected?places[towns[area-connected]]:places[area]
export const known=area=>Number.isInteger(area)&&(area>=0&&area<places.length||area>=connected&&area<connected+towns.length||area>=national&&area<national+places.length)
const size=256,edge=256,feather=170
export function townWindow(spots){
 const bin=v=>Math.floor(v/512),r=edge+feather,rows=new Map(),empty=[]
 // Malformed or enormous coordinates cannot enter unbounded bin loops.
 if(spots.some(t=>!Number.isSafeInteger(t.x)||!Number.isSafeInteger(t.z)))return ()=>spots
 for(const t of spots)for(let i=bin(t.x-r);i<=bin(t.x+r);i++){
   let row=rows.get(i)
   if(!row)rows.set(i,row=new Map())
   for(let j=bin(t.z-r);j<=bin(t.z+r);j++){
     let list=row.get(j)
     if(!list)row.set(j,list=[])
     list.push(t)
   }
 }
 let left=Infinity,top=Infinity,last
 return (x,z)=>{
   if(x>=left&&x<left+512&&z>=top&&z<top+512)return last
   if(!Number.isFinite(x)||!Number.isFinite(z))return spots
   const i=bin(x),j=bin(z)
   left=i*512;top=j*512;last=rows.get(i)?.get(j)||empty
   return last
 }
}
export function decode(raw,all=false){
 const ids=all?places.map((_,i)=>i):towns
 const invalid=()=>{throw Error(all?'Invalid Lebanon map':'Invalid South Lebanon map')}
 if(raw.byteLength<4)invalid()
 const view=new DataView(raw.buffer,raw.byteOffset,raw.byteLength),length=view.getUint32(0,true)
 if(length>raw.byteLength-4)invalid()
 const head=JSON.parse(new TextDecoder().decode(raw.subarray(4,4+length))),{nx,nz,cell}=head
 let at=4+length
 if(head.version!==1||![nx,nz,cell,head.ways].every(Number.isSafeInteger)||
    nx<2||nz<2||cell<=0||nx*nz>raw.length-at||head.ways<0||
    !Array.isArray(head.towns)||head.towns.length!==ids.length||
    head.towns.some(([id,x,z],i)=>id!==ids[i]||!Number.isFinite(x)||!Number.isFinite(z)))invalid()
 // A short read must never turn into a zero-length coastline run.
 const get=()=>{
   let n=0
   for(let factor=1;factor<=2**28;factor*=128){
     if(at>=raw.length)invalid()
     const b=raw[at++]
     n+=(b&127)*factor
     if(b<128)return n
   }
   invalid()
 }
 const signed=()=>{const n=get();return n%2?-(n+1)/2:n/2}
 const heights=new Int16Array(nx*nz),mask=new Uint8Array(nx*nz)
 for(let j=0,k=0;j<nz;j++)for(let i=0;i<nx;i++,k++)
   heights[k]=signed()+(i&&j?heights[k-1]+heights[k-nx]-heights[k-nx-1]:i?heights[k-1]:j?heights[k-nx]:0)
 for(let k=0,v=0;k<mask.length;v^=1){
   const n=get()
   if(!n&&(k||v)||n>mask.length-k)invalid()
   mask.fill(v,k,k+n);k+=n
 }
 const network=roadIndex(head,raw.length-at,get,signed,invalid)
 if(at!==raw.length)invalid()
 // Fine 32 m relief and the flat lot of each district join the wide grid smoothly.
 const spots=head.towns.map(([id,x,z])=>{
   const site=plan(places[id])
   return {id,place:places[id],site,x:4*Math.round((x+site.origin.x)/4),z:4*Math.round((z+site.origin.z)/4)}
 })
 // Town relief, coast clearance and district cutouts all have bounded
 // influence. A 512 m bucket retains only the possible towns, in the
 // original order, and the exact distance tests still decide coverage.
 const nearby=townWindow(spots)
 const wide=(x,z)=>{
   const u=Math.min(nx-1.001,Math.max(0,x/cell)),v=Math.min(nz-1.001,Math.max(0,z/cell)),i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j,k=i+j*nx
   return (heights[k]*(1-a)+heights[k+1]*a)*(1-b)+(heights[k+nx]*(1-a)+heights[k+nx+1]*a)*b
 }
 const clamp=v=>Math.max(-edge,Math.min(edge,v))
 function height(x,z){
   for(const t of nearby(x,z)){
     const u=x-t.x,v=z-t.z
     if(Math.abs(u)>edge+feather||Math.abs(v)>edge+feather)continue
     const d=Math.hypot(u-clamp(u),v-clamp(v)),y=t.site.ground(clamp(u),clamp(v))+t.site.base
     if(!d)return y
     const k=Math.min(1,d/feather),s=k*k*(3-2*k)
     return y*(1-s)+wide(x,z)*s
   }
   return wide(x,z)
 }
 const inside=(x,z)=>{
   const i=Math.floor(x/cell),j=Math.floor(z/cell)
   if(i>=0&&j>=0&&i<nx&&j<nz&&mask[i+j*nx]===1)return true
   for(const t of nearby(x,z))if(Math.abs(x-t.x)<edge-30&&Math.abs(z-t.z)<edge-30)return true
   return false
 }
 // In this map the western border follows the Mediterranean until it
 // turns inland south of Naqoura. Keep other borders and holes intact.
 const west=new Int32Array(nz)
 for(let j=0;j<nz;j++){
   let i=0
   while(i<nx&&!mask[j*nx+i])i++
   if(i<nx)west[j]=i*cell
 }
 // Keep the 56 km South cutoff at the same latitude on the national grid.
 const coastEnd=56000+(head.north-33.61)*head.mz
 const offshore=(x,z)=>x<west[Math.floor(z/cell)]&&z<coastEnd
 // Distance to nearby land rounds the square corners of the coarse
 // mask. Vary only the visual beach width, never the match boundary.
 function depth(x,z){
   const a=Math.floor(x/cell),b=Math.floor(z/cell)
   let d=48
   for(let i=a-1;i<=a+1;i++)for(let j=b-1;j<=b+1;j++){
     if(i<0||j<0||i>=nx||j>=nz||!mask[i+j*nx])continue
     d=Math.min(d,Math.hypot(Math.max(0,i*cell-x,x-(i+1)*cell),Math.max(0,j*cell-z,z-(j+1)*cell)))
   }
   // Leave room for the district meshes, including their shared edges.
   for(const t of nearby(x,z))d=Math.min(d,Math.max(0,Math.abs(x-t.x)-edge,Math.abs(z-t.z)-edge))
   const width=11+5*Math.sin(z*.047+x*.025)+3*Math.sin(z*.13-x*.09)
   return Math.min(1.8,d/width)
 }
 // The real monuments of this map, placed on first use.
 let sites,snow
 return Object.defineProperties(Object.assign(network,{head,heights,spots,nearby,height,inside,depth,offshore,coastEnd}),{
   sites:{get:()=>sites??=survey(network)},
   // Whether any ground of the map reaches the snow.
   snow:{get:()=>snow??=heights.some(h=>h>snowLine-60)}})
}
export async function fetchRegion(progress,all=false){
 if(all){
   const response=await fetch('lebanon.bin')
   if(!response.ok)throw Error('Map data missing')
   const bytes=new Uint8Array(await response.arrayBuffer())
   return decode(bytes[0]===31?new Uint8Array(await unpack(bytes)):bytes,true)
 }
 const embedded=document.getElementById('region')
 const bytes=embedded?fromBase64(embedded.textContent.trim()):new Uint8Array(await fetch('south.bin').then(r=>{if(!r.ok)throw Error('Map data missing');return r.arrayBuffer()}))
 embedded?.remove()
 // Some servers already unpack gzip in transit.
 const raw=bytes[0]===31&&bytes[1]===139?new Uint8Array(await unpack(bytes)):bytes
 performance.mark('brl-inflated')
 const restored=restoreRoads(await decodeMap(raw,progress))
 performance.mark('brl-decoded')
 return decode(restored)
}
// Keep one contiguous template for the physics and render index buffers.
const whole=new Uint32Array(64*64*6),uv=new Float32Array(65*65*2)
for(let k=0;k<65*65;k++){
 uv[2*k]=(k%65)/64
 uv[2*k+1]=1-Math.floor(k/65)/64
}
for(let n=0;n<4096;n++){
 const k=n+Math.floor(n/64),a=n*6
 whole[a]=k;whole[a+1]=whole[a+3]=k+65
 whole[a+2]=whole[a+5]=k+1;whole[a+4]=k+66
}
// `bare` leaves the monuments out: the map as it was before them.
export function country(data,start,draw=true,bare=false){
 const home=data.spots[start],base=home.site.base,origin={x:home.x,z:home.z},dusk=uniform(0)
 const {spots,nearby}=data
 // Each monument is built with the square its centre lies in. Every square
 // its ground reaches keeps its houses and trees off it.
 const sites=bare?[]:data.sites,stands=new Map(),claims=new Map()
 for(const s of sites){
   const own=Math.floor(s.x/size)*4096+Math.floor(s.z/size)
   stands.set(own,[...stands.get(own)||[],s])
   for(let i=Math.floor((s.rect.x0-14)/size);i<=Math.floor((s.rect.x1+14)/size);i++)
     for(let j=Math.floor((s.rect.z0-14)/size);j<=Math.floor((s.rect.z1+14)/size);j++)claims.set(i*4096+j,[...claims.get(i*4096+j)||[],s.rect])
 }
 const claimed=(i,j,x,z)=>!!claims.get(i*4096+j)?.some(r=>x>r.x0-14&&x<r.x1+14&&z>r.z0-14&&z<r.z1+14)
 const decks=sites.flatMap(s=>s.deck||[])
 const lift=(x,z)=>data.height(x,z)-base
 const within=(x,z,m)=>nearby(x,z).some(t=>Math.abs(x-t.x)<edge+m&&Math.abs(z-t.z)<edge+m)
 // Houses and trees for one 256 m square, in that square's own coordinates.
 function furnish(kit,i,j){
   // Each site is 12..15 m into a 23 m cell. A road more than 34 m
   // from its verge cannot affect the tree/house decision. Keep source
   // order for ties and do the exact segment test on the shortlist.
   const bins=Array.from({length:121},()=>[]),seen=new Set()
   for(const p of [-1,0,1])for(const q of [-1,0,1])for(const id of data.roadIds(i+p,j+q)){
     if(seen.has(id))continue
     seen.add(id)
     const s=data.segment(id)
     const {a,b,width}=s,r=34+width/2
     const u0=Math.max(0,Math.ceil((Math.min(a.x,b.x)-i*size-r-15)/23))
     const u1=Math.min(10,Math.floor((Math.max(a.x,b.x)-i*size+r-12)/23))
     const v0=Math.max(0,Math.ceil((Math.min(a.z,b.z)-j*size-r-15)/23))
     const v1=Math.min(10,Math.floor((Math.max(a.z,b.z)-j*size+r-12)/23))
     for(let u=u0;u<=u1;u++)for(let v=v0;v<=v1;v++)bins[u*11+v].push(s)
   }
   let seed=Math.imul(i,73856093)^Math.imul(j,19349663)^961
   const rnd=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
   for(let u=0;u<11;u++)for(let v=0;v<11;v++){
     const x=12+u*23+rnd()*3,z=12+v*23+rnd()*3,a=rnd(),b=rnd(),c=rnd(),wx=i*size+x,wz=j*size+z
     if(!data.inside(wx,wz)||within(wx,wz,12)||claimed(i,j,wx,wz))continue
     const abs=data.height(wx,wz)
     if(abs<1.2)continue
     let near=Infinity,type=9
     for(const s of bins[u*11+v]){const d=distance(wx,wz,s)-s.width/2;if(d<near){near=d;type=s.type}}
     const y=abs-base,high=abs>620
     if(near<10.5||near>34||type<3||a>[0,0,0,.45,.6,.72,.4,.7,.5][type]){
       if(near>3&&a<(near>34?.13:.3))tree(kit,x,y,z,high||b<.25,snowy(wx,wz,abs))
       continue
     }
     const floors=1+Math.floor(b*(high?2.4:4.4)),h=floors*3.25,w=10+Math.floor(c*4)
     const stone=[0xe1bb89,0xd1a48a,0xe6d3b0,0xc9ae8c][Math.floor(c*97)%4],accent=[0x237169,0x873e2c,0x286995,0x7a4934][Math.floor(b*89)%4]
     kit.box(x,y+h/2-4,z,w,h+8,10,stone,true,-2)
     roofBox(kit,x,y+h,z,w+.46,.37,10.48,accent)
     if(high)hipRoof(kit,x,y+h+1.4,z,w)
     else roofTank(kit,x-2,y+h+.96,z,0x374959)
     kit.windows?.(x,y,z,w,floors)
     for(let f=1;f<floors;f++)for(const s of [-1,1]){
       roofBox(kit,x,y+.6+f*3.25,z+s*5.6,w*.86,.9,1.1,accent,true)
     }
   }
 }
 // The monuments whose centre lies in one square, in that square's own
 // coordinates, fitted to the ground as it is drawn there.
 function monuments(kit,i,j){
   for(const s of stands.get(i*4096+j)||[])
     raise(kit,s,-i*size,-j*size,(x,z)=>sample(i*size+x,j*size+z),waterline,snowy(s.x,s.z,data.height(s.x,s.z)))
 }
 // The height map includes raised ground offshore. Taper it under the
 // sea for drawing and collision alike, so boats, wading and shots meet
 // the water the picture shows. Land inside the border keeps its height.
 // Use the same function for normal samples beyond a tile so loading
 // the next patch never changes edge lighting.
 function sample(x,z,y=Math.fround(lift(x,z))){
   const flat=y+base<=.001
   if(!flat&&!data.offshore(x,z)||data.inside(x,z))return y
   const d=data.depth(x,z)
   if(flat)return Math.fround(-base-d)
   const k=Math.min(1,d*.6,(data.coastEnd-z)/480)
   return Math.fround(y-(y+base+d)*k*k*(3-2*k))
 }
 function relief(i,j){
   const vertices=new Float32Array(65*65*3)
   let wet=false
   for(let r=0,k=0;r<=64;r++)for(let c=0;c<=64;c++,k++){
     const x=i*size+c*4,z=j*size+r*4,y=Math.fround(lift(x,z)),bed=sample(x,z,y)
     if(bed!==y)wet=true
     vertices[k*3]=c*4;vertices[k*3+1]=bed;vertices[k*3+2]=r*4
   }
   // The districts draw their own ground. Leave exact openings for them.
   const cuts=nearby((i+.5)*size,(j+.5)*size).filter(t=>Math.abs((i+.5)*size-t.x)<edge+size/2&&Math.abs((j+.5)*size-t.z)<edge+size/2)
   let faces=whole
   if(cuts.length){
     const scratch=new Uint32Array(whole.length)
     let length=0
     for(let n=0;n<4096;n++){
       const x=i*size+n%64*4+2,z=j*size+Math.floor(n/64)*4+2
       if(cuts.some(t=>Math.abs(x-t.x)<edge&&Math.abs(z-t.z)<edge))continue
       for(let a=n*6;a<n*6+6;a++)scratch[length++]=whole[a]
     }
     faces=scratch.slice(0,length)
   }
   return {vertices,uv,indices:faces,wet}
 }
 // Physics tile with vertices made on first use.
 function plate(i,j){
   let made
   const get=()=>made??=relief(i,j)
   return {i,j,ox:i*size-origin.x,oy:0,oz:j*size-origin.z,x:(i+.5)*size-origin.x,z:(j+.5)*size-origin.z,
     get vertices(){return get().vertices},get indices(){return get().indices},get uv(){return get().uv},get wet(){return get().wet}}
 }
 // A square wholly under one district has no ground of its own.
 const covered=(i,j)=>nearby((i+.5)*size,(j+.5)*size).some(t=>Math.abs((i+.5)*size-t.x)<=edge-size/2&&Math.abs((j+.5)*size-t.z)<=edge-size/2)
 const ground=(x,z)=>lift(x+origin.x,z+origin.z)
 // The islet of a sea castle and its causeway count as land: they are walked on, and a case waits there.
 const inside=(x,z)=>{
   const u=x+origin.x,v=z+origin.z
   return data.inside(u,v)||decks.some(r=>u>r.x0&&u<r.x1&&v>r.z0&&v<r.z1)
 }
 const half=1000,reach=half+40
 // Still water lies .65 m under the datum. Depth in metres over the
 // tapered seabed; zero on land, dry sand and beyond a match's square.
 const waterline=-base-.65
 const sea=(x,z)=>level.fixed&&Math.max(Math.abs(x),Math.abs(z))>reach?0:Math.max(0,waterline-sample(x+origin.x,z+origin.z))
 // People may leave the land mask over a gentle beach and wade knee
 // deep. Never down a cliff face they could not climb again, never
 // onto foreign ground, and not where the coast taper fades out.
 function ashore(x,z){
   if(inside(x,z))return true
   const u=x+origin.x,v=z+origin.z,y=Math.fround(lift(u,v))
   if(y+base>.001&&!(data.offshore(u,v)&&v<data.coastEnd-480))return false
   if(sample(u,v,y)<waterline-.6)return false
   return Math.hypot(sample(u+1,v)-sample(u-1,v),sample(u,v+1)-sample(u,v-1))<1.6
 }
 function roadIdsAround(x,z,r){
   const ids=new Set()
   for(let i=Math.floor((x-r)/size);i<=Math.floor((x+r)/size);i++)
     for(let j=Math.floor((z-r)/size);j<=Math.floor((z+r)/size);j++)for(const id of data.roadIds(i,j))ids.add(id)
   return Array.from(ids)
 }
 const site={place:{...home.place,name:home.place.name},origin:{x:0,z:0},base,ground,landmarks:[],link:0,region:data,where:()=>origin,
   get segments(){
     return roadIdsAround(home.x,home.z,reach).map(id=>{
       const s=data.segment(id)
       return {...s,a:{x:s.a.x-home.x,z:s.a.z-home.z},b:{x:s.b.x-home.x,z:s.b.z-home.z}}
     })
   }}
 function town(t){
   const shadingHeight=(x,z)=>sample(t.x+x,t.z+z)
   const borderTint=(x,z)=>terrainTint(t.x+x,t.z+z,shadingHeight(x,z)+base)
   const paintRoads=g=>{
     g.translate(-t.x,-t.z)
     // The tile buckets preserve source order. Restore it over their union.
     paintConnectedRoads(g,data,roadIdsAround(t.x,t.z,edge).sort((a,b)=>a-b))
   }
   const level=prepare(district(t.id,dusk,draw,{...t.site,shadingHeight,borderTint,paintRoads}),-1)
   const dx=t.x-origin.x,dy=t.site.base-base,dz=t.z-origin.z
   for(const b of level.solids){b[0]+=dx;b[1]+=dy;b[2]+=dz}
   for(const d of level.doors){d.shape[0]+=dx;d.shape[1]+=dy;d.shape[2]+=dz}
   for(const p of level.tiles)Object.assign(p,{ox:dx,oy:dy,oz:dz,x:p.x+dx,z:p.z+dz})
   for(const o of level.scene.children)o.position.add(new T.Vector3(dx,dy,dz))
   return level
 }
 const range=function*(p,r){
   for(let i=Math.floor((p.x+origin.x-r)/size);i<=Math.floor((p.x+origin.x+r)/size);i++)
     for(let j=Math.floor((p.z+origin.z-r)/size);j<=Math.floor((p.z+origin.z+r)/size);j++)yield [i,j]
 }
 function lots(i,j){
   const kit=collisionScenery();furnish(kit,i,j);monuments(kit,i,j)
   for(const b of kit.solids){b[0]+=i*size-origin.x;b[2]+=j*size-origin.z}
   return kit.solids
 }
 // The combined door list grows as towns stream in. Keep each town’s list
 // separate or a remote door will be shifted twice when the origin moves.
 const first=town(home),level={site,ground,inside,scene:first.scene,solids:[...first.solids],doors:[...first.doors],tiles:[],streaming:true,area:(spots.length===towns.length?connected:national)+start,
   bounds:{x:1e6,z:1e6},fall:-4000,half,cell:5,scale:4,count:100,crates:400,vehicles:24,boats:6,helis:4,quads:8,planes:2,long:true,home:true,sea,ashore,waterline,
   // The ground as it is drawn and collided with, seabed included.
   bed:(x,z)=>sample(x+origin.x,z+origin.z)}
 // Every wall of the match area, without drawing any of it.
 level.arena=()=>{const all=[...first.solids];for(const [i,j] of range({x:0,z:0},reach))all.push(...lots(i,j));return all}
 // Slide along the border instead of crossing it. Matches also end at the edge
 // of their area. Each walker needs its own guard, since it keeps a last position.
 // Candidate exits must not update the walker's last safe position.
 level.canExit=(x,z)=>inside(x,z)&&(!level.fixed||Math.max(Math.abs(x),Math.abs(z))<=reach)
 level.guard=()=>{
   let safe={x:0,z:8}
   function limit(p){
     if(level.fixed){p.x=Math.max(-reach,Math.min(reach,p.x));p.z=Math.max(-reach,Math.min(reach,p.z))}
     if(ashore(p.x,p.z)){safe={x:p.x,z:p.z};return p}
     // A drop or teleport can start a new stretch far from the last position.
     if(!ashore(safe.x,safe.z)||Math.hypot(safe.x-p.x,safe.z-p.z)>40)return p
     if(ashore(safe.x,p.z))p.x=safe.x
     else if(ashore(p.x,safe.z))p.z=safe.z
     else{p.x=safe.x;p.z=safe.z}
     return p
   }
   limit.shift=(dx,dz)=>{safe.x-=dx;safe.z-=dz}
   return limit
 }
 level.limit=level.guard()
 level.roof={dusk,solids:level.solids,wet:{value:0},district:true,base,travels:true,coverRevision:0,origin}
 // Two vehicles wait in every town, three at the start.
 level.garage=()=>[...[0,-3.5,3.65].map(x=>({x,y:0,z:14.2,yaw:Math.PI})),...spots.filter(t=>t!==home).flatMap(t=>[0,-3.6].map(x=>({x:x+t.x-origin.x,y:t.site.base-base,z:14.2+t.z-origin.z,yaw:Math.PI})))]
 // The monuments near a point of the current frame, for the radar, and the
 // one whose ground the point is on or beside, for the address.
 site.monuments=(p,r)=>sites.filter(s=>Math.abs(s.x-origin.x-p.x)<r&&Math.abs(s.z-origin.z-p.z)<r).map(s=>({x:s.x-origin.x,z:s.z-origin.z,name:s.name,ar:s.ar}))
 site.monument=p=>{
   const x=p.x+origin.x,z=p.z+origin.z
   return sites.find(s=>x>s.rect.x0-30&&x<s.rect.x1+30&&z>s.rect.z0-30&&z<s.rect.z1+30)||null
 }
 site.nearest=p=>{
   let best=null
   for(const t of spots){const dx=t.x-origin.x-p.x,dz=t.z-origin.z-p.z,d=Math.hypot(dx,dz);if(!best||d<best.d)best={place:t.place,d,dx,dz}}
   return best
 }
 // The room server keeps the match area only and never moves its origin.
 level.server=()=>{
   level.solids=level.arena();level.roof=null
   for(const [i,j] of range({x:0,z:0},reach+305))if(!covered(i,j))level.tiles.push(plate(i,j))
   level.tiles.push(...first.tiles)
   level.fixed=true
   return level
 }
 level.viewer=(sim,moved=()=>{})=>{
   const chunks=new Map(),pool=[],drifts=[],mats=new Set(),built=new Map([[home,{level:first,show:showcase(level.scene,first)}]]),shared=paintwork(dusk)
   const savedDoors=new Map()
   level.resetDoors=()=>{for(const doors of savedDoors.values())for(const d of doors){d.open=false;if(d.lift?.mid)d.lift.half=false}}
   let turn=0,last,x=Infinity,z=Infinity,wanted=new Set(),queue=[]
   level.roof.mat={set aoMapIntensity(v){for(const m of mats)m.aoMapIntensity=v},set roughness(v){for(const m of mats)m.roughness=v}}
   level.roof.grounds=mats
   function addGround(mat){
     level.roof.shade?.(mat)
     mats.add(mat)
   }
   addGround(first.roof.mat)
   // Shared across the pool. Sample the same vertex on either side of
   // a join, then interpolate between texel centres before painting roads.
   const tint=document.createElement('canvas'),grain=document.createElement('canvas')
   tint.width=tint.height=33
   grain.width=grain.height=256
   const tones=tint.getContext('2d'),dust=grain.getContext('2d')
   const palette=tones.createImageData(33,33),rgba=palette.data
   let seed=73
   const rand=()=>((seed=Math.imul(seed,16807)>>>0)/4294967296)
   for(let n=0;n<2250;n++){
     dust.fillStyle=n%2?'#fff4d51a':'#32150512'
     dust.fillRect(rand()*256,rand()*256,rand()*5,1.4)
   }
   const flecks=dust.createPattern(grain,'repeat')
   function paint(i,j,vertices){
     // Ochre soil, olive scrub along the contours and pale shoreline.
     let pixel=0,white=false
     for(let v=0;v<=32;v++)for(let u=0;u<=32;u++){
       const h=vertices[(v*65+u)*6+1]+base,x=i*size+u*8,z=j*size+v*8
       const color=terrainTint(x,z,h)
       white||=snowy(x,z,h)
       rgba[pixel++]=color>>16;rgba[pixel++]=color>>8&255;rgba[pixel++]=color&255;rgba[pixel++]=255
     }
     // Tiles that hold snow have a pool and a material of their own, so
     // only they pay for the second picture.
     const from=white?drifts:pool
     const slot=from.pop()||(()=>{
       const canvas=document.createElement('canvas');canvas.width=canvas.height=512
       const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
       const aoMap=groundExposureTexture(size/2)
       const mat=new T.MeshStandardNodeMaterial({map,aoMap,roughness:.96})
       if(white){
         // Where the paint is snow white, the snow photo gives it grain.
         // Nothing else on a tile is that pale, and on Low the photo is plain.
         const paint=texture(map).rgb,pale=smoothstep(.62,.74,paint.r.min(paint.g).min(paint.b))
         mat.colorNode=paint.mul(mix(vec3(1),snowGrain(),pale))
       }
       addGround(mat);return {canvas,map,mat,from}
     })()
     const g=slot.canvas.getContext('2d')
     g.setTransform(1,0,0,1,0,0);g.setLineDash([])
     tones.putImageData(palette,0,0)
     g.drawImage(tint,.5,.5,32,32,0,0,512,512)
     g.fillStyle=flecks
     g.fillRect(0,0,512,512)
     g.setTransform(2,0,0,2,-i*size*2,-j*size*2)
     paintConnectedRoads(g,data,data.roadIds(i,j))
     slot.map.needsUpdate=true
     return slot
   }
   // Central differences use the same four samples on both sides of
   // a seam, even before a neighbouring terrain tile has streamed in.
   function normals({i,j},vertices){
     const out=new Float32Array(vertices.length)
     for(let v=1;v<64;v++)for(let u=1,k=195*v+4;u<64;u++,k+=3){
       terrainNormal(out,k-1,vertices[k-3]-vertices[k+3],vertices[k-195]-vertices[k+195])
     }
     const h=(u,v)=>u<0||v<0||u>64||v>64?
       sample(i*size+4*u,j*size+4*v):vertices[(65*v+u)*3+1]
     function edge(u,v){
       terrainNormal(out,(65*v+u)*3,h(u-1,v)-h(u+1,v),h(u,v-1)-h(u,v+1))
     }
     for(let n=0;n<=64;n++){edge(n,0);edge(n,64)}
     for(let n=1;n<64;n++){edge(0,n);edge(64,n)}
     return out
   }
   function open(i,j){
     const tile=plate(i,j),bed=tile.vertices,slot=paint(i,j,bed),root=new T.Group(),kit=scenery(root,dusk,128,shared)
     furnish(kit,i,j);monuments(kit,i,j)
     // Merged batches drop their source shapes, so take the walls first.
     const solids=kit.solids
     // Bake in tile coordinates so shading follows the ground when the origin moves.
     bakeGroundExposure(slot.mat.aoMap,solids,(x,z)=>lift(i*size+x,j*size+z),0,size,size)
     kit.finish()
     const shading=normals(tile,bed)
     const mesh=new T.Mesh(new T.BufferGeometry(),slot.mat);mesh.receiveShadow=true;root.add(mesh)
     root.position.set(tile.ox,0,tile.oz);level.scene.add(root)
     for(const b of solids){b[0]+=tile.ox;b[2]+=tile.oz}
     const chunk={i,j,tile,slot,root,solids,mesh,bed,shading,coarse:null}
     chunks.set(i*4096+j,chunk)
   }
   function drawRelief(c,p,tier){
     const {tile,mesh,bed,shading}=c
     // Cutouts match the district mesh exactly. Leave all modified
     // seabed tiles at full detail as well, even beyond the LOD range.
     const coarse=tile.indices===whole&&!tile.wet&&farRelief(tile,p,tier,c.coarse)
     if(coarse&&!c.reduced){
       // Preserve the waterline even on unmodified dry/coastal samples.
       const reduced=bed.some((v,k)=>k%3===1&&v+base<.5)?whole:distantRelief(bed,shading)
       c.reduced=reduced.length<whole.length?reduced:whole
     }
     const use=coarse&&c.reduced!==whole
     if(c.coarse===use)return
     const g=c.coarse===null?mesh.geometry:new T.BufferGeometry()
     g.setAttribute('position',new T.BufferAttribute(bed,3));g.setAttribute('uv',new T.BufferAttribute(tile.uv,2))
     g.setIndex(new T.BufferAttribute(use?c.reduced:tile.indices,1));g.setAttribute('normal',new T.BufferAttribute(shading,3))
     if(mesh.geometry!==g){mesh.geometry.dispose();mesh.geometry=g}
     c.coarse=use
   }
   function drop(key,c){
     level.scene.remove(c.root);c.root.traverse(o=>o.geometry?.dispose());c.slot.from.push(c.slot)
     for(const b of c.solids)b.gone=true
     chunks.delete(key)
   }
   function retire(t,{level:l,show}){
     // Only the tiny interactive records survive eviction, not their meshes.
     savedDoors.set(t,l.doors)
     sim.removeDoors(l.doors)
     for(const d of l.doors)level.doors.splice(level.doors.indexOf(d),1)
     for(const b of l.solids)b.gone=true
     mats.delete(l.roof.mat);show.dispose();built.delete(t)
     for(const d of l.doors)d.mesh=null
   }
   function walls(){
     level.roof.coverRevision++
     level.solids.length=0
     for(const t of built.values())for(const b of t.level.solids)level.solids.push(b)
     for(const c of chunks.values())for(const b of c.solids)level.solids.push(b)
   }
   function shift(dx,dz){
     level.roof.coverRevision++
     origin.x+=dx;origin.z+=dz;level.limit.shift(dx,dz)
     for(const c of chunks.values()){c.tile.ox-=dx;c.tile.oz-=dz;c.tile.x-=dx;c.tile.z-=dz;c.root.position.x-=dx;c.root.position.z-=dz}
     for(const b of level.solids){b[0]-=dx;b[2]-=dz}
     for(const t of built.values()){
       for(const d of t.level.doors){d.shape[0]-=dx;d.shape[2]-=dz}
       for(const p of t.level.tiles){p.ox-=dx;p.oz-=dz;p.x-=dx;p.z-=dz}
       t.show.shift(dx,dz)
     }
     x-=dx;z-=dz;sim.shift(dx,dz);moved(dx,dz)
   }
   // Return to the starting town before a match or a restart.
   level.recenter=()=>{if(origin.x!==home.x||origin.z!==home.z)shift(home.x-origin.x,home.z-origin.z)}
   level.travels=true
   return (p,tier)=>{
     if(Math.hypot(p.x,p.z)>6000&&!level.fixed){
       const dx=256*Math.round(p.x/256),dz=256*Math.round(p.z/256)
       shift(dx,dz);p={x:p.x-dx,y:p.y,z:p.z-dz}
     }
     let changed=false
     if(Math.hypot(x-p.x,z-p.z)>=9){
       x=p.x;z=p.z;wanted=new Set();queue=[]
       for(const [i,j] of range(p,300)){
         if(covered(i,j))continue
         const key=i*4096+j;wanted.add(key)
         if(!chunks.has(key))queue.push([Math.hypot((i+.5)*size-origin.x-p.x,(j+.5)*size-origin.z-p.z),i,j])
       }
       queue.sort((a,b)=>b[0]-a[0])
       for(const [key,c] of chunks)if(!wanted.has(key)&&Math.max(Math.abs(c.tile.x-p.x),Math.abs(c.tile.z-p.z))>520){drop(key,c);changed=true}
       // Leave a generous margin beyond the load radius. The home
       // district and fixed-match door indices must remain stable.
       if(!level.fixed)for(const [t,l] of built)if(t!==home&&Math.max(Math.abs(t.x-origin.x-p.x),Math.abs(t.z-origin.z-p.z))>1000){
         retire(t,l);changed=true
       }
       for(const t of spots)if(!built.has(t)&&Math.max(Math.abs(t.x-origin.x-p.x),Math.abs(t.z-origin.z-p.z))<edge+340){
         const l=town(t),objects=l.scene.children.slice()
         const previous=savedDoors.get(t)
         if(previous){
           l.doors.forEach((d,i)=>Object.assign(previous[i],{shape:d.shape,mesh:d.mesh}))
           l.doors=previous;savedDoors.delete(t)
         }
         for(const o of objects)level.scene.add(o)
         built.set(t,{level:l,show:showcase(level.scene,l,objects)});addGround(l.roof.mat);level.doors.push(...l.doors);sim.addDoors(l.doors);changed=true
       }
     }else if(!queue.length&&last===tier)return chunks.size
     // Nearby ground must exist now. Distant squares arrive one at a time.
     while(queue.length&&(queue.at(-1)[0]<330||++turn%4===0)){
       const near=queue.at(-1)[0]<330,[,i,j]=queue.pop();open(i,j);changed=true
       if(!near)break
     }
     if(changed)walls()
     const tiles=new Set()
     for(const c of chunks.values()){
       drawRelief(c,p,tier)
       if(c.tile.indices.length&&Math.abs(c.tile.x-p.x)<=305&&Math.abs(c.tile.z-p.z)<=305)tiles.add(c.tile)
     }
     for(const t of built.values())for(const tile of t.show(p,tier))tiles.add(tile)
     last=tier;sim.stream(tiles,p)
     return chunks.size
   }
 }
 return level
}
