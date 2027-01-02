// A person in an online match, simulated by the room server from their commands.
import {walk,crawl,glide,residency,reachable,posture,feet,muzzles,chests} from './drill.js'
import {flightAt,exitAt} from './insertion.js'
import {fleet} from './fleet.js'
import {loadout,throws,goods,services,buyBack,shopReach} from './loadout.js'
import {strikeZone} from './royale.js'
import {damage,guns,order} from './arsenal.js'
import {called} from './calls.js'
import {buying,refit} from './sabotage3d.js'
import {kit} from './skirmish.js'
export function soldier({level,sim,match,id,vehicles,start,plane,field}){
 const state=loadout(),flags={chute:false},notes=[]
 let boarded=!!plane,falling=true,hits=0,noted=0,ack=0,queue=[],credit=0,idle=0,view=0,yaw=0,silent=false,using=false
 const note=text=>{notes.push([++noted,text]);if(notes.length>4)notes.shift()}
 const mate=other=>{const p=match.get(other);return p&&p.team===match.get(id).team}
 const cars=fleet(level,sim,note,{shared:vehicles,me:id,ally:mate}),stream=residency(level,sim),{ground}=level.site
 sim.teleport(start);stream(start)
 function take(){
   const loot=match.state.loot,c=reachable(sim,loot)
   if(!c)return note('Move closer to a supply case')
   const before=state.held(),count=state.collect(c.stock)
   for(const k of Object.keys(c.stock))if(!c.stock[k])delete c.stock[k]
   if(!Object.keys(c.stock).length)loot.splice(loot.indexOf(c),1)
   if(count)match.state.lootVersion++
   const offer=Object.keys(c.stock).find(k=>guns[k])
   note(state.held()!==before?guns[state.held()].name+' equipped':count?'Supplies collected'+(offer?' · '+guns[offer].name+' left':''):'Pack full')
 }
 function put(item){
   if(!state.bag[item]||!sim.grounded())return
   const loot=match.state.loot,p=sim.position()
   let c=reachable(sim,loot)
   if(!c){
     if(loot.length>=160)return
     c={id:1e6+(match.state.lootVersion+1)*50+match.get(id).n,x:p.x,y:sim.support()?.height??p.y-.88,z:p.z,stock:{}};loot.push(c)
   }
   if(state.drop(c.stock,item,item==='ammo'?12:item==='cash'?100:1))match.state.lootVersion++
 }
 function shed(n){
   if(!state['g'+n]||!sim.grounded())return
   const loot=match.state.loot,p=sim.position()
   let c=reachable(sim,loot)
   if(!c){
     if(loot.length>=160)return
     c={id:1e6+(match.state.lootVersion+1)*50+match.get(id).n,x:p.x,y:sim.support()?.height??p.y-.88,z:p.z,stock:{}};loot.push(c)
   }
   if(state.shed(c.stock,n))match.state.lootVersion++
 }
 // One purchase at a buy station. Exchanged gear is left at the feet.
 function purchase(what){
   const p=sim.position(),me=match.get(id)
   // Sabotage 3D sells at one's own end while the buy clock runs, and needs no station.
   if(match.state.plant){if(!buying(match.state.plant,me,p))return note('Buy at your end during buy time')}
   else if(!sim.grounded()||!(match.state.shops||[]).some(s=>Math.hypot(s.x-p.x,s.z-p.z)<shopReach))return note('Move to a buy station')
   if(what==='mate'){
     if(state.bag.cash<buyBack)return note('Not enough cash')
     const back=match.recall(me)
     if(!back)return note('Nobody to bring back')
     state.bag.cash-=buyBack
     return note(back.id+' is coming back')
   }
   if(services[what]){
     // A scan for the squad's radar, or a crate brought by air. Neither is sold in a mode with rounds.
     if(match.state.plant)return note('Not sold here')
     if(state.bag.cash<services[what][0])return note('Not enough cash')
     if(!(what==='scan'?match.scan(me):match.summon(me)))return note(what==='scan'?'No scan now':'The sky is busy')
     state.bag.cash-=services[what][0]
     return note(what==='scan'?'Scanning · rivals show on the radar':'Crate on its way · violet smoke')
   }
   if(!goods[what]||what==='revive'&&match.state.plant)return
   if(state.bag.cash<goods[what][2])return note('Not enough cash')
   const spill={}
   if(!state.buy(what,spill))return note('No room for that')
   note('Bought')
   if(!Object.keys(spill).length)return
   const loot=match.state.loot
   let c=reachable(sim,loot)
   if(!c){c={id:1e6+(match.state.lootVersion+1)*50+me.n,x:p.x,y:sim.support()?.height??p.y-.88,z:p.z,stock:{}};loot.push(c)}
   for(const k of Object.keys(spill))c.stock[k]=(c.stock[k]||0)+spill[k]
   match.state.lootVersion++
 }
 // A quick call to the squad. "Attack" points where the person looks.
 function call(kind,c){
   let point=null
   if(kind==='attack'&&!falling){
     const o=sim.position(),d=c.d?{x:c.d[0],y:c.d[1],z:c.d[2]}:{x:-Math.sin(yaw),y:0,z:-Math.cos(yaw)}
     o.y+=.5
     const reach=Math.min(120,sim.ray(o,d,120))
     point={x:o.x+d.x*reach,z:o.z+d.z*reach}
   }
   match.call(match.get(id),kind,point)
 }
 function act(key,c){
   // Somebody who is down may still call for help.
   if(called(key))return call(called(key),c)
   if(falling||state.down)return
   if(key==='ride'){
     // Out of a helicopter in the air the rider falls and may open the canopy.
     if(!cars.current)cars.enter()
     else if(cars.exit(true)==='jump'){falling=true;flags.chute=false;flags.wait=0}
     return
   }
   if(key==='recover')return cars.recover()
   if(cars.current){if(key==='seat')cars.change();return}
   if(key==='take')return take()
   if(key==='door'){sim.interact();return}
   if(key==='crouch'){sim.prone()?sim.stance(1):sim.crouch(!sim.crouched(),true);return}
   if(key==='prone'){sim.lie(!sim.prone());return}
   if(key==='vault'){sim.vault(yaw);return}
   if(key.startsWith('drop:'))return put(key.slice(5))
   if(key.startsWith('buy:'))return purchase(key.slice(4))
   if(key==='shed:0'||key==='shed:1')return shed(+key[5])
   if(key==='knife'){
     if(state.slash())match.slash(match.get(id),c.d?{x:c.d[0],y:0,z:c.d[2]}:{x:-Math.sin(yaw),y:0,z:-Math.cos(yaw)})
     return
   }
   if(throws.includes(key)){
     // Without an aim the grenade leaves along the facing, a little upward.
     const o=sim.position(),d=c.d?{x:c.d[0],y:c.d[1],z:c.d[2]}:{x:-Math.sin(yaw)*.94,y:.34,z:-Math.cos(yaw)*.94}
     if(state.toss(key))match.toss(match.get(id),{x:o.x,y:o.y+.5,z:o.z},d,key)
     return
   }
   state.action(key)
 }
 function eject(){
   boarded=false
   sim.teleport(exitAt(plane,match.state.t+1,field));stream(sim.position())
 }
 function apply(c){
   yaw=c.y;using=!!(c.f&16)
   if(state.eliminated||match.state.winner!==null)return
   if(boarded){
     if(c.f&2)eject()
     return
   }
   for(const k of c.k||[])act(k,c)
   const move={a:c.a,b:c.b,run:!!(c.f&1),jump:!!(c.f&2),yaw}
   if(falling)falling=!glide(sim,ground,level.half-4,level.inside,move,flags)
   else if(cars.current)cars.tick(-c.b,c.a,!!(c.f&8)&&!silent,state,!!(c.f&1)||silent)
   else walk(sim,state.down?crawl(move):move)
   stream(sim.position())
   // A light stock steadies whoever is on the move.
   state.moving=Math.hypot(c.a,c.b)>.2
   state.tick()
   if(!(c.f&4)||falling||cars.current||sim.vaulting()||state.eliminated)return
   const gun=state.spec(),device=state.muzzle()
   if(!state.fire()||!c.d)return
   const o=sim.position(),d={x:c.d[0],y:c.d[1],z:c.d[2]},me=match.get(id)
   o.y+=muzzles[posture(sim)]
   const limit=Math.min(gun.far,sim.ray(o,d,gun.far)),hit=strikeZone(match.rivals(me,Math.max(match.state.t-10,Math.min(match.state.t,view))),o,d,limit,gun.cone)
   const reach=hit?hit.distance:limit
   me.shot={x:o.x+d.x*reach,y:o.y+d.y*reach,z:o.z+d.z*reach,t:match.state.t+1,hit:!!hit,...(device?{m:device}:{})}
   if(!hit)return
   const {q}=hit.p
   if(!match.hit(q,damage(gun,hit.distance,hit.head,q.helmet||q.bag?.helmet),me))return
   hits++;note(q.hp<=0?'Eliminated '+q.id+' · '+me.kills:hit.head?'Headshot':'Hit')
 }
 function publish(){
   const person=match.get(id)
   if(person.hp<=0)return
   const p=sim.position()
   match.sync(id,{chute:falling&&flags.chute,...(plane?{boarded}:{})})
   if(match.state.plant)match.sync(id,{use:using&&!falling&&!cars.current})
   // Somebody who is down holds Use to get up with a self-revive kit.
   else if(state.down||person.use)match.sync(id,{use:using&&!!state.down})
   match.sync(id,{x:p.x,y:p.y-feet[posture(sim)],z:p.z,air:falling,duck:sim.crouched(),prone:sim.prone(),yaw:yaw+Math.PI,ride:cars.current,armor:state.armor,bag:state.bag,guns:[order[state.g0],order[state.g1],...(order[state.sg]!=='pistol'?[order[state.sg]]:[])],gun:state.held(),muzzle:state.muzzle(),healing:!!state.heal})
   // Vehicle impacts and first aid update the loadout outside match.hit.
   // Leave the last positive HP intact until down records the elimination.
   if(state.eliminated){
     match.down(id)
     if(cars.current&&(state.eliminated||!cars.current.fly))cars.release()
   }else person.hp=state.hp
 }
 let last=null
 return {state,sim,note,
   get ack(){return ack},
   receive(list,seen){
     if(Number.isSafeInteger(seen))view=seen
     for(const c of list)if(c.n>(queue.at(-1)?.n??ack)&&queue.length<150)queue.push(c)
   },
   // Three commands per 50 ms, with a short allowance for late packets.
   tick(measure=false){
     if(!state.eliminated){sim.doors();cars.refresh()}
     credit=Math.min(30,credit+3);idle=queue.length?0:idle+1
     const budget=credit
     while(credit>0&&queue.length){const c=queue.shift();ack=c.n;apply(c);credit--}
     // A silent client cannot hover above the match or freeze a vehicle.
     // Its helicopter is brought down instead of braked.
     if(boarded){
       if(match.state.t+1>=plane.until)eject()
       else sim.teleport(flightAt(plane,match.state.t+1))
     }else if(idle>20){
       silent=!!cars.current?.fly
       for(let i=0;i<3;i++)apply({a:0,b:0,f:8,y:yaw})
       silent=false
     }
     const p=sim.position()
     if(last)match.sync(id,{speed:Math.min(40,20*Math.hypot(p.x-last.x,p.z-last.z))})
     last={x:p.x,z:p.z};publish()
     if(measure)return budget-credit+(idle>20?3:0)
   },
   // Sight from a rival to this person through the real collision shapes.
   seen(p){
     const a={x:p.x,y:p.y+1.5,z:p.z},q=sim.position(),d={x:q.x-a.x,y:q.y+chests[posture(sim)]-a.y,z:q.z-a.z},n=Math.hypot(d.x,d.y,d.z)
     return sim.ray(a,{x:d.x/n,y:d.y/n,z:d.z/n},n)>=n-.5
   },
   knock(){
     state.knock();sim.crouch(true)
     if(cars.current&&!cars.current.float&&!cars.current.fly)cars.release()
     note(state.bag.revive&&!match.state.plant?'You are down · hold Use to get up':'You are down · stay near a squad mate')
   },
   rise(){state.rise(30);note('Back on your feet')},
   // Eliminated for good: clear the private seat before the room publishes it.
   out(){if(cars.current)cars.release()},
   // Sabotage 3D: on their feet at their end for a new round, and kept there during buy time.
   muster(at,fresh,cash){
     refit(state,fresh,cash);falling=boarded=using=false;flags.chute=false
     sim.stance(0);sim.teleport({x:at.x,y:at.y+feet[0]+.05,z:at.z});stream(sim.position())
   },
   hold(at){sim.teleport({x:at.x,y:sim.position().y,z:at.z})},
   // Free for all and Team deathmatch: on their feet at a spawn point with the starting kit.
   revive(at){
     kit(state);falling=boarded=using=false;flags.chute=false
     sim.stance(0);sim.teleport({x:at.x,y:at.y+feet[0]+.05,z:at.z});stream(sim.position())
   },
   hurt(n,by,cause){
     const hp=state.hp
     if(by)state.hurt(n)
     else{state.hp=Math.max(0,state.hp-n);if(!state.hp)state.eliminated=true}
     // External damage runs between input ticks. A boat or a helicopter keeps
     // its crew until the match has told a knockdown from an elimination: see out().
     if(state.eliminated&&cars.current&&!cars.current.float&&!cars.current.fly)cars.release()
     if(cause!=='bleed')note((cause==='burn'?'Burning':by?by.id+' hit you':'Outside the ring')+' · −'+(hp-state.hp)+' HP')
     return state.hp
   },
   report(){
     const p=sim.position(),v=cars.current
     return {ack,...(plane?{boarded}:{}),at:[p.x,p.y,p.z],falling,chute:flags.chute,duck:sim.crouched(),prone:sim.prone(),ride:v?[vehicles.indexOf(v),cars.mine]:null,
       car:v?[v.x,v.y,v.z,v.yaw,v.speed,v.steer,...(v.fly?[v.lift]:[])]:undefined,
       hp:state.hp,armor:state.armor,mag:state.mag,reload:state.reload,heal:state.heal,cure:state.cure,boost:state.boost,cool:state.cool,down:state.down,slot:state.slot,g0:state.g0,g1:state.g1,spare:state.spare,side:state.side,main:state.main,sg:state.sg,bag:state.bag,hits,notes}
   },
   close(){if(cars.current)cars.release();sim.dispose()}
 }
}
