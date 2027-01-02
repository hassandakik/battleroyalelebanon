import {order,stowed,guns} from './arsenal.js'
import {throws} from './loadout.js'
import {scanned} from './royale.js'
import {pack} from './lift.js'
import {calls} from './calls.js'
import {wire,unwire} from './sabotage3d.js'
import {wire as boutWire,unwire as boutUnwire} from './skirmish.js'
// Snapshot format shared by the room server and the browser.
const cm=n=>Math.round(n*100),far=240
function tail(v){
 const mark=Math.max(0,craft.indexOf(v.kind))||(v.float?1:v.fly?2:0)
 if(v.body)return [mark,v.fuel===undefined?null:Math.ceil(v.fuel),v.body]
 return v.fuel===undefined?mark?[mark]:[]:[mark,Math.ceil(v.fuel)]
}
// The eighth element of a vehicle's row names what is not a road vehicle.
// The ninth is what is left in its tank, in whole per cent, rounded up so
// that only an empty tank reads empty. A tenth names the body of a car that
// is not the plain saloon.
const craft=[,'Boat','Helicopter','Quad','Plane']
// Capture one synchronous publication. Shared values and rows are wire
// data, never live player records. Do not cache across match ticks.
export function snapshotBatch(state){
 const {t,alive,teams,winner,events,lootVersion}=state,z=state.zone
 const zone={x:z.x,z:z.z,r:z.r,phase:z.phase,moving:z.moving,until:Number.isFinite(z.until)?z.until:null,to:z.to}
 const vehicles=state.vehicles.map(v=>[cm(v.x),cm(v.y),cm(v.z),Math.round(v.yaw*1e3),cm(v.speed),v.hp,v.crew,...tail(v)])
 const doors=state.doors.map(pack)
 const code=b=>Math.max(0,throws.indexOf(b.kind))
 const bombs=(state.bombs||[]).map(b=>[cm(b.x),cm(b.y),cm(b.z),...(b.kind?[code(b)]:[])]),blasts=(state.blasts||[]).map(b=>[cm(b.x),cm(b.y),cm(b.z),b.t,...(b.kind?[code(b)]:[])])
 const clouds=(state.clouds||[]).map(c=>[cm(c.x),cm(c.y),cm(c.z),c.t,c.until])
 // A fifth element marks a crate somebody called.
 const drops=(state.drops||[]).map(d=>[cm(d.x),cm(d.y),cm(d.z),d.done,...(d.called?[1]:[])])
 // Patches of fire: where, since when and until when.
 const burns=(state.burns||[]).map(f=>[cm(f.x),cm(f.y),cm(f.z),f.t,f.until])
 // A squad's scan goes to its own members only: the centre, when it ends and
 // each rival it shows, to the metre.
 const scans=new Map()
 const scan=team=>{
   if(!scans.has(team)){const s=scanned(state,team);scans.set(team,s&&[Math.round(s.x),Math.round(s.z),s.until,s.seen.map(q=>[Math.round(q.x),Math.round(q.z)])])}
   return scans.get(team)
 }
 let loot
 // Once a second: assists, damage dealt, knockdowns and times out for the
 // scoreboard, and each squad's cash for its own members.
 // A skipped tick only delays them: the match remembers when they last went out.
 // Every publication of that tick carries them.
 // A match on the clock also sends them once it is over, so that the final table is the same for everybody.
 const due=state.statsAt===t||!(t-state.statsAt<20)||state.bout?.phase==='over'
 if(due)state.statsAt=t
 const stats=due?state.players.map(p=>[p.assists||0,p.dealt||0,p.downs||0,p.deaths||0]):null,purses=new Map()
 const purse=team=>{
   if(!purses.has(team))purses.set(team,state.players.flatMap(p=>p.team===team?[[p.n,p.bag?.cash??p.cash??0]]:[]))
   return purses.get(team)
 }
 const rows=state.players.map(p=>{
   let hidden,rival,mate
   const pack=hp=>{
     // Weapons past the seventh put their upper bits above the old fields.
     const held=Math.max(0,order.indexOf(p.gun)),slung=Math.max(0,order.indexOf(stowed(p)))
     const bits=(p.hp>0?1:0)+(p.air?2:0)+(p.chute?4:0)+(p.duck?8:0)+(p.heal||p.healing?16:0)+(p.ride?32:0)+(p.bot?64:0)+(p.boarded?128:0)+(p.down?256:0)+(held&7)*512+(p.prone?4096:0)+(slung&7)*8192+(held>>3)*65536+(slung>>3)*262144
     // A fifth element names a muzzle device.
     const shot=p.shot&&t-p.shot.t<=3?[cm(p.shot.x),cm(p.shot.y),cm(p.shot.z),p.shot.t,...(p.shot.m?[p.shot.m]:[])]:0
     return [p.id,p.team,bits,p.kills,cm(p.x),cm(p.y),cm(p.z),cm(p.yaw),cm(p.speed),hp,shot,...(p.rescue?[p.rescue]:[])]
   }
   return (me,eyes)=>{
     if(p.team===me.team)return mate??=pack(p.hp)
     // Do not reuse a team row for a rival, or a known row for a hidden rival.
     // A long rifle sees as far as it reaches.
     if(!(p.hp<=0||Math.hypot(p.x-eyes.x,p.z-eyes.z)<Math.max(far,(guns[me.gun]?.far||0)+20)))return hidden??=[p.id,p.team,-1,p.kills]
     return rival??=pack(0)
   }
 })
 return (viewer,extra,seenLoot)=>{
   const me=state.players.find(p=>p.id===viewer),eyes=me.hp>0?me:state.players.find(p=>p.team===me.team&&p.hp>0)||me
   // The squad's standing quick call goes to its own members only.
   const bid=state.calls?.[me.team],call=bid&&t<bid.until?{call:[bid.by,calls.indexOf(bid.kind),bid.t,cm(bid.x),cm(bid.z)]}:{}
   return {t,alive,teams,winner,...(state.plane?{plane:state.plane}:{}),place:state.places[me.team]??null,events,zone,players:rows.map(row=>row(me,eyes)),vehicles,doors,...(bombs.length?{bombs}:{}),...(blasts.length?{blasts}:{}),...(clouds.length?{clouds}:{}),...(drops.length?{drops}:{}),...(burns.length?{burns}:{}),...(state.scans?.length&&scan(me.team)?{scan:scan(me.team)}:{}),lootVersion,
     loot:seenLoot===lootVersion?undefined:loot??=state.loot.map(c=>[c.id,cm(c.x),cm(c.y),cm(c.z)]),
     // Buy stations never move; they go out with the loot list.
     ...(seenLoot!==lootVersion&&state.shops?.length?{shops:state.shops.map(s=>[cm(s.x),cm(s.y),cm(s.z)])}:{}),
     // So do petrol stations.
     ...(seenLoot!==lootVersion&&state.pumps?.length?{pumps:state.pumps.map(s=>[cm(s.x),cm(s.y),cm(s.z),Math.round(s.yaw*1e3)])}:{}),
     ...(stats?{stats,purse:purse(me.team)}:{}),
     // Sabotage 3D appends its sites, charge, round and score.
     ...(state.plant?{plant:wire(state,me)}:{}),
     // Free for all and Team deathmatch append the clock, the points and who waits or is protected.
     ...(state.bout?{bout:boutWire(state,me)}:{}),me:extra,...call}
 }
}
export function snapshot(state,viewer,extra,lootVersion){
 return snapshotBatch(state)(viewer,extra,lootVersion)
}
export function blankState(){
 return {mode:'District',t:0,players:[],loot:[],lootVersion:-1,vehicles:[],doors:[],bombs:[],blasts:[],clouds:[],drops:[],burns:[],scan:null,shops:[],pumps:[],zone:{x:0,z:0,r:310,phase:0,moving:false,until:1000,to:null},alive:0,teams:0,places:{},winner:null,events:[]}
}
// Merge into one long-lived state so view objects survive between snapshots.
export function restore(state,s,id){
 if(s.plane)state.plane=s.plane;else delete state.plane
 state.t=s.t;state.alive=s.alive;state.teams=s.teams;state.winner=s.winner;state.events=s.events
 Object.assign(state.zone,s.zone,{until:s.zone.until??Infinity})
 for(const [n,row] of s.players.entries()){
   const [who,team,bits,kills,x,y,z,yaw,speed,hp,shot,rescue]=row
   const p=state.players[n]??={id:who,n,x:0,y:-1000,z:0}
   Object.assign(p,{id:who,team,kills})
   if(bits<0){Object.assign(p,{hidden:true,hp:1,shot:null});continue}
   if(p.hidden){p.hidden=false;delete p.view}
   Object.assign(p,{hp:bits&1?(hp||1):0,air:!!(bits&2),chute:!!(bits&4),duck:!!(bits&8),heal:+!!(bits&16),ride:!!(bits&32),bot:!!(bits&64),boarded:!!(bits&128),down:+!!(bits&256),prone:!!(bits&4096),back:order[bits>>13&7|(bits>>18&3)<<3]||null,rescue:rescue||0,gun:order[bits>>9&7|(bits>>16&3)<<3]||'carbine',
     x:x/100,y:y/100,z:z/100,yaw:yaw/100,speed:speed/100})
   if(shot&&p.shot?.t!==shot[3])p.shot={x:shot[0]/100,y:shot[1]/100,z:shot[2]/100,t:shot[3],...(shot[4]?{m:shot[4]}:{})}
   else if(!shot)p.shot=null
 }
 state.doors=s.doors
 state.bombs=(s.bombs||[]).map(([x,y,z,k])=>({x:x/100,y:y/100,z:z/100,...(k?{kind:throws[k]}:{})}))
 state.blasts=(s.blasts||[]).map(([x,y,z,t,k])=>({x:x/100,y:y/100,z:z/100,t,...(k?{kind:throws[k]}:{})}))
 state.clouds=(s.clouds||[]).map(([x,y,z,t,until])=>({x:x/100,y:y/100,z:z/100,t,until}))
 state.drops=(s.drops||[]).map(([x,y,z,done,called])=>({x:x/100,y:y/100,z:z/100,done,...(called?{called}:{})}))
 state.burns=(s.burns||[]).map(([x,y,z,t,until])=>({x:x/100,y:y/100,z:z/100,t,until}))
 state.scan=s.scan?{x:s.scan[0],z:s.scan[1],until:s.scan[2],seen:s.scan[3].map(([x,z])=>({x,z}))}:null
 state.vehicles=s.vehicles.map(([x,y,z,yaw,speed,hp,crew,mark,fuel,body])=>({x:x/100,y:y/100,z:z/100,yaw:yaw/1e3,speed:speed/100,hp,crew,...(craft[mark]?{kind:craft[mark]}:{}),...(fuel==null?{}:{fuel}),...(body?{body}:{})}))
 const me=state.players.find(p=>p.id===id)
 if(s.place)state.places[me.team]=s.place
 if(s.call&&calls[s.call[1]])(state.calls??={})[me.team]={by:s.call[0],kind:calls[s.call[1]],t:s.call[2],x:s.call[3]/100,z:s.call[4]/100,until:Infinity}
 else if(state.calls)delete state.calls[me.team]
 if(s.plant)state.plant=unwire(s.plant)
 if(s.bout)state.bout=boutUnwire(s.bout,s.t)
 if(s.shops)state.shops=s.shops.map(([x,y,z])=>({x:x/100,y:y/100,z:z/100}))
 if(s.stats)for(const [n,[assists,dealt,downs,deaths]] of s.stats.entries())if(state.players[n])Object.assign(state.players[n],{assists,dealt,downs,deaths})
 if(s.purse)for(const [n,cash] of s.purse)if(state.players[n])state.players[n].cash=cash
 if(s.pumps)state.pumps=s.pumps.map(([x,y,z,yaw])=>({x:x/100,y:y/100,z:z/100,yaw:yaw/1e3}))
 if(s.loot){
   const old=new Map(state.loot.map(c=>[c.id,c]))
   state.loot=s.loot.map(([key,x,y,z])=>old.get(key)||{id:key,x:x/100,y:y/100,z:z/100,stock:{ammo:1}})
   state.lootVersion=s.lootVersion
 }
}
