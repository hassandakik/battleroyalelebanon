// The browser's side of an online district match. Every 60 Hz command is
// predicted here, sent, and compared with the server's answer for that command.
import {blankState,restore} from './duty.js'
import {limits} from './loadout.js'
// Timers and the weapon slots take the server's value as it is.
const own=['hp','armor','mag','reload','heal','cure','boost','cool','down','slot','g0','g1','spare','side','main','sg'],timers=['reload','heal','cure','boost','cool','down','slot','g0','g1','main','sg'],stock=Object.keys(limits)
const pick=m=>Object.fromEntries(own.map(k=>[k,m[k]??0]))
const r4=v=>Math.round(v*1e4)/1e4
export const load=s=>({...pick(s),...s.bag})
export function link(id,first){
 const state=blankState()
 restore(state,first,id)
 // Commands from before a page reload may still be queued on the server.
 let n=first.me.ack+1000,acts=[],aim=null,pending=[],history=[],latest=first.me,applied=first.me.hp>0,hits=first.me.hits,noted=first.me.notes.at(-1)?.[0]??0,door=0
 const [x,y,z]=first.me.at
 let offline=false,resync=false
 return {
   get offline(){return offline},
   connection(lost){
     offline=lost
     // Discard predictions made against the old connection but retain the
     // sequence so acknowledged commands cannot be sent again.
     if(lost){pending=[];history=[];acts=[];aim=null;door=0;resync=true}
   },
   id,state,start:{x,y,z},falling:first.me.falling,first:first.me,
   act(key){if(acts.length<6)acts.push(key);if(key==='door')door=n+1},
   fire(d){aim=[r4(d.x),r4(d.y),r4(d.z)]},
   record(c,firing,brake,after){
     const command={n:++n,a:c.a,b:c.b,y:c.yaw,f:(c.run?1:0)+(c.jump?2:0)+(firing?4:0)+(brake?8:0)+(c.use?16:0)}
     if(acts.length)command.k=acts
     if(aim)command.d=aim
     acts=[];aim=null
     pending.push(command);history.push({n,...after})
     if(pending.length>150)pending.shift()
     if(history.length>300)history.shift()
   },
   outgoing:()=>({commands:pending.slice(0,100),view:state.t,loot:state.lootVersion}),
   receive(s){
     if(s.t<state.t||latest&&s.me.ack<latest.ack)return
     restore(state,s,id);latest=s.me;applied=false
     // Elimination is final for this round, even if the command that
     // preceded it was lost. Never resend fire while watching a teammate.
     if(latest.hp<=0){pending=[];history=[];acts=[];aim=null;door=0}
     else pending=pending.filter(c=>c.n>latest.ack)
   },
   doorsSettled:()=>!latest||latest.ack>=door,
   // Bring the local prediction in line with the server's latest answer.
   reconcile({sim,cars,combat,fight,notify}){
     const m=latest
     if(applied)return
     applied=true
     for(const [k,text] of m.notes)if(k>noted){noted=k;notify(text)}
     if(m.hits>hits){hits=m.hits;combat.mark()}
     const s=combat.state
     if(m.hp<=0){fight.boarded=false;s.hp=0;s.eliminated=true;s.aim=false;fight.falling=false;if(cars.current)cars.release();return}
     // In Sabotage 3D a new round puts whoever fell back on their feet, and so does the wait in a match with respawns.
     if(s.eliminated&&(state.plant||state.bout))resync=true
     if(fight.boarded){
       if(m.boarded)return
       // The room owns the exit moment, even during pause or packet delay.
       history=[];fight.boarded=false;fight.falling=m.falling;fight.flags.chute=m.chute
       sim.teleport({x:m.at[0],y:m.at[1],z:m.at[2]})
       for(const k of own)s[k]=m[k]??s[k]
       Object.assign(s.bag,m.bag)
       return
     }
     while(history.length&&history[0].n<m.ack)history.shift()
     const known=history[0]?.n===m.ack
     if(!known&&history.length)return
     if(!known&&!resync&&m.ack<n&&n>first.me.ack+1000)return
     const now=()=>{const p=sim.position();return {x:p.x,y:p.y,z:p.z,lift:sim.aboard(),falling:fight.falling,duck:sim.crouched(),prone:sim.prone(),ride:cars.current?[cars.cars.indexOf(cars.current),cars.mine]:null,car:cars.current&&{...cars.current},load:load(s)}}
     const h=known?history[0]:now(),later=known?history:[]
     const server={...pick({...h.load,...m}),...m.bag}
     for(const k of Object.keys(server)){
       const d=server[k]-h.load[k]
       if(!d)continue
       const bag=stock.includes(k)?s.bag:s,timer=timers.includes(k)
       bag[k]=timer?server[k]:Math.max(0,bag[k]+d)
       for(const q of later)if(timer)q.load[k]=server[k];else q.load[k]+=d
     }
     if(s.zoom()<=1)s.aim=false
     s.eliminated=false
     if(s.down&&!sim.crouched())sim.crouch(true)
     const same=String(h.ride)===String(m.ride)&&h.falling===m.falling&&h.duck===m.duck&&!!h.prone===!!m.prone
     const at=m.car?{x:m.car[0],y:m.car[1],z:m.car[2]}:{x:m.at[0],y:m.at[1],z:m.at[2]},was=m.car&&h.car||h
     // A lift deck sets the height of whoever rides it. The room moves it
     // in coarser steps, so only the place on the deck is compared.
     const d={x:at.x-was.x,y:was.lift?0:at.y-was.y,z:at.z-was.z},error=Math.hypot(d.x,d.y,d.z)
     function snap(){
       history=[];resync=false
       fight.falling=m.falling;fight.flags.chute=m.chute
       cars.force(m.ride?m.ride[0]:-1,m.ride?.[1])
       if(m.car){const v=cars.current;[v.x,v.y,v.z,v.yaw,v.speed,v.steer]=m.car;if(v.fly)v.lift=m.car[6]??0;v.hp=state.vehicles[m.ride[0]].hp}
       sim.teleport({x:m.at[0],y:m.at[1],z:m.at[2]})
       const low=m.prone?2:+!!m.duck
       if((sim.prone()?2:+sim.crouched())!==low)sim.stance(low)
     }
     if(resync||!same||error>(m.car?4:1.5))return snap()
     if(m.car){
       if(m.ride[1])return
       const v=cars.current,turn=m.car[3]-h.car.yaw,speed=m.car[4]-h.car.speed
       if(error<.02&&Math.abs(turn)<.005)return
       v.x+=d.x;v.y+=d.y;v.z+=d.z;v.yaw+=turn;v.speed+=speed
       for(const q of later)if(q.car){q.car.x+=d.x;q.car.y+=d.y;q.car.z+=d.z;q.car.yaw+=turn;q.car.speed+=speed}
     }else if(error>.01){
       if(!sim.nudge(d))return snap()
       for(const q of later){q.x+=d.x;q.y+=d.y;q.z+=d.z}
     }
   }
 }
}
