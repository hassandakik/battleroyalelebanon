import * as T from 'three/webgpu'
import {distance} from './geo.js'
// Grass, shrubs and stones drawn around the camera. Visual only: nothing
// here collides, hides a player from a bot or enters the match state.
export const CELL=12,REACH=6,GRASS=24,SHRUBS=2,STONES=1
const side=REACH*2+1,slots=side*side
export function hash(x,z,n){
 let h=Math.imul(x,73856093)^Math.imul(z,19349663)^Math.imul(n,83492791)
 h=Math.imul(h^h>>>13,1274126177)
 return ((h^h>>>16)>>>0)/4294967296
}
// Where one cell puts its plants. Pure, so any two clients agree.
export function layout(cx,cz,lush,ok){
 const out=[]
 const place=(kind,n,chance)=>{
   const a=hash(cx,cz,n*4+kind),b=hash(cx,cz,n*4+kind+100),c=hash(cx,cz,n*4+kind+200),d=hash(cx,cz,n*4+kind+300)
   const x=(cx+a)*CELL,z=(cz+b)*CELL
   out.push(c<chance&&ok(x,z)?{kind,x,z,turn:d*Math.PI*2,size:.7+c/chance*.6,tint:d}:null)
 }
 // Grass grows in patches: a cell is either meadow or nearly bare.
 const patch=hash(cx>>1,cz>>1,7)<lush?1:.18
 for(let n=0;n<GRASS;n++)place(0,n,lush*patch)
 for(let n=0;n<SHRUBS;n++)place(1,n,lush*.55)
 for(let n=0;n<STONES;n++)place(2,n,.5-lush*.25)
 return out
}
function tuft(){
 const v=[],blade=(turn,lean,h)=>{
   const c=Math.cos(turn),s=Math.sin(turn)
   const a=[-.1*c,0,-.1*s],b=[.1*c,0,.1*s],tip=[lean*s,h,-lean*c]
   // Both windings, so each side is a front face with the same upward normal.
   v.push(...a,...b,...tip,...b,...a,...tip)
 }
 blade(0,.16,.52);blade(1.05,-.14,.66);blade(2.1,.2,.46);blade(2.6,-.22,.58);blade(.5,.3,.4);blade(1.6,-.3,.44)
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(v,3))
 // Lit like the ground beneath, whichever way a blade faces.
 g.setAttribute('normal',new T.Float32BufferAttribute(v.map((_,i)=>i%3===1?1:0),3))
 return g
}
export function cover(parent,{ground,walkable,road,origin=()=>({x:0,z:0}),lush=.6}){
 const make=(g,count,color,sideMode=T.FrontSide)=>{
   const m=new T.InstancedMesh(g,new T.MeshLambertMaterial({color,side:sideMode}),count)
   m.frustumCulled=false;m.count=count;m.instanceMatrix.setUsage(T.DynamicDrawUsage)
   m.setColorAt(0,new T.Color(1,1,1));parent.add(m)
   return m
 }
 const bush=new T.IcosahedronGeometry(.55,0);bush.scale(1,.62,1);bush.translate(0,.22,0)
 const rock=new T.DodecahedronGeometry(.3,0);rock.scale(1.3,.55,1);rock.translate(0,.06,0)
 const kinds=[
   {mesh:make(tuft(),slots*GRASS,0xffffff),per:GRASS,shades:[[.3,.27,.11],[.13,.22,.07]]},
   {mesh:make(bush,slots*SHRUBS,0xffffff),per:SHRUBS,shades:[[.17,.22,.09],[.09,.17,.07]]},
   {mesh:make(rock,slots*STONES,0xffffff),per:STONES,shades:[[.42,.39,.34],[.3,.29,.27]]}
 ]
 const none=new T.Matrix4().makeScale(0,0,0),m=new T.Matrix4(),q=new T.Quaternion(),up=new T.Vector3(0,1,0),at=new T.Vector3(),scale=new T.Vector3(),color=new T.Color()
 for(const k of kinds){for(let i=0;i<k.mesh.count;i++){k.mesh.setMatrixAt(i,none);k.mesh.setColorAt(i,color.setRGB(1,1,1))}}
 const held=new Map(),free=Array.from({length:slots},(_,i)=>slots-1-i)
 let queue=[],centre=null,base=null
 const ok=o=>(wx,wz)=>{const x=wx-o.x,z=wz-o.z;return walkable(x,z)&&!road(x,z)}
 function fill(cx,cz,slot,o){
   const plan=layout(cx,cz,lush,ok(o)),next=[0,0,0]
   for(const [n,p] of plan.entries()){
     const kind=n<GRASS?0:n<GRASS+SHRUBS?1:2,k=kinds[kind],i=slot*k.per+next[kind]++
     if(!p){k.mesh.setMatrixAt(i,none);continue}
     const x=p.x-o.x,z=p.z-o.z
     scale.setScalar(p.size*(kind===0?1.1:1))
     k.mesh.setMatrixAt(i,m.compose(at.set(x,ground(x,z)-.03,z),q.setFromAxisAngle(up,p.turn),scale))
     const [a,b]=k.shades,t=p.tint
     k.mesh.setColorAt(i,color.setRGB(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t))
   }
 }
 function wipe(slot){for(const k of kinds)for(let n=0;n<k.per;n++)k.mesh.setMatrixAt(slot*k.per+n,none)}
 const touch=()=>{for(const k of kinds){k.mesh.instanceMatrix.needsUpdate=true;k.mesh.instanceColor.needsUpdate=true}}
 return {
   kinds,held,
   // Lay a few cells a frame so a fast vehicle never causes a hitch.
   update(p,budget=3){
     const o=origin()
     if(base&&(base.x!==o.x||base.z!==o.z)){
       for(const slot of held.values()){wipe(slot);free.push(slot)}
       held.clear();centre=null
     }
     base={x:o.x,z:o.z}
     const cx=Math.floor((p.x+o.x)/CELL),cz=Math.floor((p.z+o.z)/CELL)
     let changed=false
     if(!centre||centre.x!==cx||centre.z!==cz){
       centre={x:cx,z:cz}
       for(const [key,slot] of held){
         const [x,z]=key.split(',').map(Number)
         if(Math.max(Math.abs(x-cx),Math.abs(z-cz))>REACH){held.delete(key);wipe(slot);free.push(slot);changed=true}
       }
       queue=[]
       for(let x=cx-REACH;x<=cx+REACH;x++)for(let z=cz-REACH;z<=cz+REACH;z++)if(!held.has(x+','+z))queue.push([x,z])
       queue.sort((a,b)=>Math.hypot(b[0]-cx,b[1]-cz)-Math.hypot(a[0]-cx,a[1]-cz))
     }
     for(let n=0;n<budget&&queue.length;n++){
       const [x,z]=queue.pop(),slot=free.pop()
       held.set(x+','+z,slot);fill(x,z,slot,o);changed=true
     }
     if(changed)touch()
     return queue.length
   },
   dispose(){for(const k of kinds){parent.remove(k.mesh);k.mesh.geometry.dispose();k.mesh.material.dispose();k.mesh.dispose()}}
 }
}
// A road test for a single town or for the streamed regional map.
export function paved(site){
 if(!site.region){
   const {origin,clear}=site
   return (x,z)=>Math.hypot(x,z)<24||Math.abs(x)<14&&z>=8&&z<55||!clear(x+origin.x,z+origin.z,1)
 }
 const tiles=new Map(),r=site.region
 const near=(i,j)=>{
   const key=i+','+j
   let list=tiles.get(key)
   if(!list){
     const ids=new Set()
     for(const p of [-1,0,1])for(const q of [-1,0,1])for(const id of r.roadIds(i+p,j+q))ids.add(id)
     tiles.set(key,list=Array.from(ids,r.segment))
     if(tiles.size>64)tiles.delete(tiles.keys().next().value)
   }
   return list
 }
 return (x,z)=>{
   const o=site.where(),wx=x+o.x,wz=z+o.z
   for(const s of near(Math.floor(wx/256),Math.floor(wz/256)))if(distance(wx,wz,s)<s.width/2+1.2)return true
   return false
 }
}
