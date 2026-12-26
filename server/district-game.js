// Runs one online district match. The hub calls step() twenty times a second.
import {prepare} from '../src/stream.js'
import {district} from '../src/district.js'
import {places} from '../src/geo.js'
import {ready,simulation} from '../src/physics.js'
import {field} from '../src/field.js'
import {royale} from '../src/royale.js'
import {crewed} from '../src/fleet.js'
import {soldier} from '../src/soldier.js'
import {check} from '../src/orders.js'
import {parking} from '../src/parking.js'
import {drop} from '../src/drill.js'
import {snapshot} from '../src/duty.js'
await ready
// District building draws a few textures. The server needs only the shapes.
if(!globalThis.document){
 const noop=()=>{}
 globalThis.document={createElement:()=>({getContext:()=>new Proxy({},{get:(o,k)=>o[k]??noop})})}
}
const cache=new Map()
export const areas=places.length
export function terrain(area){
 let entry=cache.get(area)
 if(!entry){
   const level=prepare(district(area),area)
   const grid=field(level.site.ground,level.solids.filter(b=>Math.abs(b[0])<240&&Math.abs(b[2])<240),level.site.base)
   // Drawing resources are never used here.
   level.scene.traverse(o=>{o.geometry?.dispose();o.material?.dispose?.()});level.scene=null
   entry={level:{...level,half:grid.half},grid}
   if(cache.size>=6)cache.delete(cache.keys().next().value)
 }
 cache.delete(area);cache.set(area,entry)
 return entry
}
export function districtGame({ids,teams,size,area,skill=1,seed,count=20}){
 const {level:base,grid}=terrain(area)
 const level={...base,doors:base.doors.map(d=>({shape:d.shape,axis:d.axis,open:false}))}
 let s=seed;const random=()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296)
 const vehicles=parking(level.site,grid,random,6).map((p,i)=>crewed(['Car','Bike','Truck'][i%3],p.x,p.y,p.z,p.yaw))
 const people=new Map()
 const match=royale({field:grid,count,size,skill,seed,vehicles,doors:level.doors,humans:ids.map((id,i)=>({id,team:teams[i]})),
   see:(p,q)=>people.get(q.id)?.seen(p)??false,hurt:(q,n,by)=>people.get(q.id).hurt(n,by)})
 const turn=random()*Math.PI*2
 for(const p of match.state.players)if(!p.bot){
   // Squads start side by side. Rival squads are spread around the first circle.
   const a=turn+p.team*Math.PI*2/Math.ceil(ids.length/size),mates=ids.filter(id=>match.get(id).team===p.team).indexOf(p.id)
   const x=130*Math.sin(a)+mates*4,z=130*Math.cos(a)
   people.set(p.id,soldier({level,sim:simulation(level.solids,level.bounds,level),match,id:p.id,vehicles,start:{x,y:grid.ground(x,z)+drop.height,z}}))
 }
 return {
   state:match.state,area,people,
   step(){
     if(match.state.winner!==null)return
     for(const p of people.values())p.tick()
     match.step()
   },
   receive(id,data){
     const p=people.get(id)
     if(!p||data===undefined)return
     check(data)
     p.receive(data.commands,data.view)
   },
   report(id,loot){return people.has(id)?snapshot(match.state,id,people.get(id).report(),loot):undefined},
   release(id){match.release(id);people.get(id)?.close();people.delete(id)},
   close(){for(const p of people.values())p.close();people.clear()}
 }
}
