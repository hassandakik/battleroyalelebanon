// District battle royale at 20 Hz. People move in the 60 Hz physics simulation
// and are mirrored here with sync(). Rules, bots, loot, damage and the ring are
// owned here, both offline and on the room server.
import {chain,doorAt,lootNodes,nodes} from './indoors.js'
import {flightAt,exitAt} from './insertion.js'
import {guns,damage,fill,knife,unheard,muzzles,slots as places,mounts,choked,trim} from './arsenal.js'
import {limits,bounty,goods} from './loadout.js'
import {calls,callTicks} from './calls.js'
import {fuelling,refuel} from './fuel.js'
const TICK=20
export const rings=[
 {wait:50,shrink:35,r:165,damage:1},{wait:35,shrink:30,r:95,damage:2},{wait:28,shrink:25,r:50,damage:4},
 {wait:20,shrink:20,r:22,damage:7},{wait:15,shrink:25,r:0,damage:12}
]
// Large maps run eight stages over about a quarter of an hour.
export const longRings=[
 {wait:60,shrink:45,r:215,damage:1},{wait:45,shrink:38,r:150,damage:1},{wait:38,shrink:32,r:100,damage:2},{wait:32,shrink:28,r:62,damage:3},
 {wait:26,shrink:24,r:36,damage:5},{wait:20,shrink:20,r:18,damage:8},{wait:15,shrink:18,r:7,damage:11},{wait:12,shrink:20,r:0,damage:14}
]
export const smokeRadius=5.5,smokeTicks=20*15,flashRadius=14
// A fire grenade leaves a patch that burns whoever stands in it twice a second.
export const burnRadius=3.2,burnTicks=TICK*9,burnEvery=TICK/2,burnDamage=6
// A scan shows rivals this near to where it was bought, for this long.
export const scanRadius=90,scanTicks=TICK*12
// A called crate starts this far up and sinks like any supply drop.
export const callHeight=96
// The rivals a squad's scan shows now: where it was bought, when it ends and
// where each rival within its radius stands. Null without a scan.
export function scanned(state,team){
 const s=state.scans?.find(s=>s.team===team)
 if(!s||state.t>=s.until)return null
 return {x:s.x,z:s.z,until:s.until,seen:state.players.filter(q=>q.team!==team&&q.hp>0&&!q.air&&Math.hypot(q.x-s.x,q.z-s.z)<=scanRadius).map(q=>({x:q.x,z:q.z}))}
}
export const names=['Rami','Nour','Karim','Yara','Ziad','Maya','Fadi','Rana','Tarek','Lama','Jad','Hala','Samir','Dana','Walid','Rita','Omar','Joelle','Hadi','Carla','Bilal','Mira','Elie','Sara','Nabil','Tala','Marwan','Zeina','Ghassan']
const levels=[{think:14,range:48,aim:.22,wait:22,react:24},{think:10,range:62,aim:.32,wait:16,react:15},{think:7,range:78,aim:.44,wait:12,react:9}]
export const total=c=>Object.values(c.stock).reduce((a,b)=>a+b,0)
const flat=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
// Somebody in a helicopter is as far away as they are high.
const span=(a,b)=>b.ride?.fly?Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z):flat(a,b)
// What the cases and the bots carry besides the carbine everybody starts with.
const finds=['smg','smg','shotgun','shotgun','dmr','dmr','lmg','sniper'],rank={carbine:1,smg:1,shotgun:1,dmr:2,lmg:2,sniper:3,pdw:1,assault:2,auto12:2,battle:2,scout:2,bolt:3}
const pace={carbine:1,smg:.8,shotgun:1.7,dmr:1.35,sniper:2.6,lmg:.85,pdw:.7,assault:.85,auto12:1.2,battle:1.1,scout:2.1,bolt:2.9}
// Later weapons: what cases hold, what some bots start with, and what a bot buys.
const recent=['assault','assault','pdw','pdw','auto12','battle','scout','burst','burst','hush','revolver','bolt'],issue=['assault','assault','pdw','auto12','battle','scout'],upgrades=['assault','battle','dmr','lmg']
// Later fittings as the cases hold them: the common ones are listed twice.
const parts=['holo','holo','scope3','scope3','scope8','comp','comp','choke','angled','angled','stop','stop','quick','quick','quickext','pad','pad','lite','lite']
// A team mate who hurt the fallen within this long shares in the elimination.
const assistTicks=TICK*15
// The sidearm, for a mode that starts its bots without a main weapon, and
// whether a bot knows how to use a weapon at all.
pace.pistol=1.1;rank.pistol=0 // read in a sabotage round only
export const fits=id=>id in pace&&id in rank
// humans: [{id,team}] in squad order. Bots fill every other place.
export function royale({field,count=20,size=1,skill=1,seed=961,crates=70,humans=[{id:'You'}],vehicles=[],pumps=[],doors=[],home=true,scale=1,plane=null,long=false,extras=true,
 see=()=>false,hurt=(p,n)=>Math.max(0,p.hp-n),knock=()=>{},rise=()=>{},out=()=>{}}){
 let serial=seed,crateId=0,other=seed^0x9e3779b9,bombId=0
 // A second sequence for newer rules, so the first keeps its old course.
 const extra=()=>((other=Math.imul(other,1664525)+1013904223>>>0)/4294967296)
 // Later additions roll on their own sequence too, so earlier loot keeps its place.
 let third=(seed^0x51ed270b)>>>0
 const more=()=>((third=Math.imul(third,1664525)+1013904223>>>0)/4294967296)
 let fourth=(seed^0x2f6b1c35)>>>0
 const later=()=>((fourth=Math.imul(fourth,1664525)+1013904223>>>0)/4294967296)
 let fifth=(seed^0x7a1c9e55)>>>0
 const wear=()=>((fifth=Math.imul(fifth,1664525)+1013904223>>>0)/4294967296),tier=()=>{const r=wear();return r<.55?1:r<.88?2:3}
 let sixth=(seed^0x3c6ef372)>>>0
 const fresh=()=>((sixth=Math.imul(sixth,1664525)+1013904223>>>0)/4294967296)
 const random=()=>((serial=Math.imul(serial,1664525)+1013904223>>>0)/4294967296)
 // The later fittings, fire grenades and called crates have a sequence as well.
 // `extras` off leaves them out of the cases and away from the bots, which is
 // the match as it was before them.
 let eighth=(seed^0x27d4eb2f)>>>0
 const newer=()=>((eighth=Math.imul(eighth,1664525)+1013904223>>>0)/4294967296),part=()=>parts[Math.floor(newer()*parts.length)]
 // Whether somebody carries a self-revive kit. A mode with rounds has none.
 let kits=true
 const kitted=q=>kits&&(q.bot?!!q.revive:!!q.bag?.revive)
 // A mode with rounds (sabotage3d.js) can take over what an elimination means, what bots do and when nobody can be hurt.
 let sabotage=null
 // Such a mode pays its own bots for an elimination.
 let bounties=true
 const level=levels[skill],pick=list=>list[Math.floor(random()*list.length)]
 const anywhere=()=>field.center(pick(field.open))
 const loot=[],players=[],stages=(long?longRings:rings).map(s=>({...s,r:s.r*scale,wait:s.wait*Math.sqrt(scale),shrink:s.shrink*Math.sqrt(scale)}))
 function crate(x,z,stock,y=field.ground(x,z),node){loot.push({id:++crateId,x,y,z,stock,...(node?{node}:{})});state.lootVersion++}
 function supplies(){
   const stock={ammo:24+24*Math.floor(random()*3)}
   if(random()<.55)stock.plate=1+Math.floor(random()*2)
   if(random()<.5)stock.med=1+Math.floor(random()*2)
   if(random()<.24)stock.optic=1
   if(random()<.24)stock.grip=1
   if(extra()<.4){
     const id=finds[Math.floor(extra()*finds.length)],kind=guns[id].ammo
     stock[id]=1
     if(kind!=='ammo')stock[kind]=fill[kind]
   }
   if(extra()<.16)stock.heavy=(stock.heavy||0)+10
   if(extra()<.16)stock.shell=(stock.shell||0)+8
   if(extra()<.22)stock.helmet=1
   if(extra()<.28)stock.frag=1+Math.floor(extra()*2)
   if(extra()<.1)stock.scope=1
   if(more()<.5)stock.bandage=1+Math.floor(more()*3)
   if(more()<.22)stock.drink=1
   if(later()<.16)stock.clip=1
   if(wear()<.15)stock.vest=tier()
   if(wear()<.15)stock.pack=tier()
   if(wear()<.16)stock.smoke=1
   if(wear()<.13)stock.flash=1
   if(wear()<.4)stock.cash=50*(1+Math.floor(wear()*4))
   if(fresh()<.26){
     const id=recent[Math.floor(fresh()*recent.length)],kind=guns[id].ammo
     stock[id]=1
     if(kind!=='ammo')stock[kind]=(stock[kind]||0)+fill[kind]
   }
   if(fresh()<.1)stock.light=(stock.light||0)+40
   if(fresh()<.05)stock.magnum=(stock.magnum||0)+8
   if(fresh()<.12)stock.pills=1
   if(fresh()<.05)stock.kit=1
   if(fresh()<.12)stock.dot=1
   if(fresh()<.08)stock.hider=1
   if(fresh()<.05)stock.silencer=1
   if(fresh()<.03)stock.scope6=1
   if(extras){
     if(newer()<.34)stock[part()]=1
     if(newer()<.1)stock[part()]=1
     if(newer()<.1)stock.burn=1
   }
   return stock
 }
 function within(c,r){
   for(let i=0;i<60;i++){
     const p=anywhere()
     if(flat(p,c)<=r)return p
   }
   return field.center(field.closest(c.x,c.z))
 }
 const zone={x:0,z:0,r:310*scale,phase:0,moving:false,until:TICK*stages[0].wait+(plane?.until||0),from:null,to:null}
 const state={mode:'District',t:0,players,loot,lootVersion:0,vehicles,doors,zone,bombs:[],blasts:[],clouds:[],drops:[],burns:[],scans:[],alive:count,teams:Math.ceil(count/size),places:{},winner:null,events:[],stages,...(plane?{plane}:{})}
 // The latest quick call of each squad, by team.
 state.calls={}
 for(let tries=0;loot.length<crates&&tries<4000;tries++){
   const p=anywhere(),gap=tries<2000?20:8
   if(loot.some(c=>flat(c,p)<gap))continue
   crate(p.x,p.z,supplies())
 }
 if(home)for(const id of lootNodes){
   const n=nodes[id],stock=supplies()
   stock.plate??=1
   crate(n.x+(id==='S'?-1:0),n.z,stock,n.y,id)
 }
 const slots=new Map()
 humans.forEach((h,i)=>{
   const team=h.team??Math.floor(i/size)
   slots.set(team,(slots.get(team)||0)+1)
   players.push({id:h.id,n:i,team,bot:false,x:0,y:1000,z:0,hp:100,armor:0,kills:0,air:true,chute:false,speed:0,yaw:0,duck:false,ride:null,shot:null})
 })
 let team=0
 for(let i=humans.length;i<count;i++){
   while((slots.get(team)||0)>=size)team++
   slots.set(team,(slots.get(team)||0)+1)
   const mate=players.find(p=>p.team===team)
   // Squads land together. A person's squad follows them down instead.
   const land=mate?.land?within(mate.land,24):random()<.6&&loot.length?pick(loot):anywhere()
   const spot=field.center(field.closest(land.x,land.z))
   const angle=random()*Math.PI*2,top=field.ground(spot.x,spot.z)+150+random()*45,k=i-humans.length
   players.push({id:names[k%names.length]+(k<names.length?'':' '+(1+Math.floor(k/names.length))),n:i,team,bot:true,...spot,y:top,top,land:spot,
     follow:mate&&!mate.bot?mate:null,lean:{x:60*Math.cos(angle),z:60*Math.sin(angle)},
     hp:100,armor:0,med:1,air:true,chute:false,kills:0,yaw:angle,speed:0,shot:null,wait:30,route:[],next:i%level.think,heal:0,target:null,since:0,ride:null,node:null,
     gun:extra()<.5?'carbine':finds[Math.floor(extra()*finds.length)],helmet:extra()<.3,frag:extra()<.3?1:0})
 }
 // Some bots carry a later weapon. Rolled after everything above.
 for(const p of players)if(p.bot&&fresh()<.3)p.gun=issue[Math.floor(fresh()*issue.length)]
 // Each small house holds a richer case. They are added last and rolled on
 // the newest sequence, so earlier loot and every landing keep their course.
 for(const h of (field.houses||[]).slice(0,40)){
   const id=finds[Math.floor(wear()*finds.length)],stock={ammo:48,[id]:1,cash:100+50*Math.floor(wear()*5)}
   if(guns[id].ammo!=='ammo')stock[guns[id].ammo]=fill[guns[id].ammo]
   if(wear()<.6)stock.med=1
   if(wear()<.6)stock.plate=1+Math.floor(wear()*2)
   if(wear()<.45)stock.vest=tier()
   if(wear()<.45)stock.pack=tier()
   if(wear()<.4)stock.helmet=1
   if(wear()<.35)stock[wear()<.5?'smoke':'flash']=1
   if(fresh()<.45){
     const extra=recent[Math.floor(fresh()*recent.length)]
     stock[extra]=1
     if(guns[extra].ammo!=='ammo')stock[guns[extra].ammo]=(stock[guns[extra].ammo]||0)+fill[guns[extra].ammo]
   }
   if(fresh()<.3)stock.kit=1
   if(fresh()<.35)stock.pills=1+Math.floor(fresh()*2)
   if(fresh()<.3)stock[fresh()<.5?'dot':'hider']=1
   if(fresh()<.12)stock.silencer=1
   if(extras){
     if(newer()<.5)stock[part()]=1
     if(newer()<.25)stock.burn=1
   }
   loot.push({id:++crateId,x:h.x,y:h.y,z:h.z,stock,house:true,...(h.gate?{den:h}:{})})
 }
 // Buy stations stand on open ground, well apart, inside the first circle.
 state.shops=[]
 for(let tries=0;state.shops.length<Math.max(2,Math.round(4*scale))&&tries<600;tries++){
   const p=field.center(field.open[Math.floor(wear()*field.open.length)]),far=Math.hypot(p.x,p.z)
   if(far>30&&far<240*scale&&!state.shops.some(s=>flat(s,p)<80*Math.sqrt(scale)))state.shops.push({x:p.x,y:field.ground(p.x,p.z),z:p.z})
 }
 // Petrol stations and what each tank holds. Bots drive without burning any.
 state.pumps=pumps
 fuelling(vehicles,seed)
 // A case waits at the top of each landmark that can be climbed. These come
 // after everything else and roll on a sequence of their own, so all of the
 // above keeps its course. Bots do not climb, and leave them alone.
 let seventh=(seed^0x1b873593)>>>0
 const crown=()=>((seventh=Math.imul(seventh,1664525)+1013904223>>>0)/4294967296)
 for(const h of (field.perches||[]).slice(0,8)){
   const id=finds[Math.floor(crown()*finds.length)],stock={ammo:60,[id]:1,cash:150+50*Math.floor(crown()*5),plate:1+Math.floor(crown()*2)}
   if(guns[id].ammo!=='ammo')stock[guns[id].ammo]=fill[guns[id].ammo]
   if(crown()<.7)stock.med=1
   if(crown()<.5)stock.scope=1
   if(crown()<.5)stock[crown()<.5?'smoke':'frag']=1
   // A high place suits the longest glass.
   if(extras)stock[newer()<.45?'scope8':part()]=1
   loot.push({id:++crateId,x:h.x,y:h.y,z:h.z,stock,perch:true})
 }
 function plan(){
   const r=stages[zone.phase].r
   let to=null
   // Every new circle sits wholly inside the current one, on open ground.
   for(let i=0;i<200&&!to;i++){
     const p=anywhere()
     if(flat(p,zone)<=Math.max(0,Math.min(zone.r-r,190*scale-Math.min(r,120*scale))))to=p
   }
   to??={x:zone.x,z:zone.z}
   zone.from={x:zone.x,z:zone.z,r:zone.r};zone.to={x:to.x,z:to.z,r}
   // From the second circle on, a supply drop comes down inside the next one.
   if(zone.phase&&r>=20*scale){
     let at=null
     for(let i=0;i<80&&!at;i++){
       const p=field.center(field.open[Math.floor(extra()*field.open.length)])
       if(flat(p,zone.to)<=r*.75)at=p
     }
     at??=field.center(field.closest(to.x,to.z))
     const land=field.ground(at.x,at.z)
     state.drops.push({id:++crateId,x:at.x,z:at.z,y:land+150,land,t:state.t,done:0})
   }
 }
 if(plane){
   const at=flightAt(plane,0)
   for(const p of players)Object.assign(p,at,{boarded:true})
   // Human-led squads follow their leader. Other squads use seeded departure slots.
   const slots=new Map()
   for(const p of players)if(p.bot){
     if(!slots.has(p.team))slots.set(p.team,24+Math.floor(random()*(plane.until-48)))
     p.exit=slots.get(p.team)
   }
 }
 plan()
 const event=(by,id)=>{state.events.unshift({by,id,t:state.t});state.events.length=Math.min(6,state.events.length)}
 function leave(p){
   const v=p.ride
   if(!v)return
   v.crew=v.crew.map(id=>id===p.id?null:id);p.ride=null
   if(!v.crew[0])v.speed=0
 }
 function fall(q,by){
   q.hp=0;q.shot=null
   if(by)by.kills++
   // An elimination pays whoever made it, and counts for the mates who helped.
   if(by?.bag&&by!==q)by.bag.cash=Math.min(limits.cash,(by.bag.cash||0)+bounty)
   else if(by?.bot&&by!==q&&bounties)by.cash=(by.cash||0)+bounty
   if(by&&by!==q&&q.marks)for(const m of players)if(m!==by&&m.team===by.team&&state.t-(q.marks[m.n]??-1e9)<=assistTicks)m.assists=(m.assists||0)+1
   q.marks=null;q.deaths=(q.deaths||0)+1
   state.alive--;event(by?.id||'Zone',q.id)
   // Gear lost from a boat sinks where no bot could fetch it. From a
   // helicopter it falls to the nearest open ground.
   const sunk=!!q.ride?.float,aloft=!!q.ride?.fly
   leave(q)
   if(aloft){const spot=field.center(field.closest(q.x,q.z));Object.assign(q,spot,{y:field.ground(spot.x,spot.z)})}
   if(!q.air&&!sunk){
     const gear=q.bag?{...q.bag}:{ammo:48,med:q.med,plate:q.armor>20?1:0,helmet:+!!q.helmet,frag:q.frag,burn:q.burn||0,revive:q.revive||0}
     // A bot leaves the fittings it took.
     if(!q.bag)for(const k of Object.values(q.fit||{}))gear[k]=1
     // Weapons other than the common carbine stay where their owner fell.
     for(const id of q.guns||[q.gun])if(guns[id]&&id!=='carbine'){
       gear[id]=1
       if(q.bot&&guns[id].ammo!=='ammo')gear[guns[id].ammo]=fill[guns[id].ammo]
     }
     for(const k of Object.keys(gear))if(!gear[k])delete gear[k]
     if(Object.keys(gear).length){
       crate(q.x,q.z,gear,q.y,q.node||undefined)
       // Gear left inside a small building is out of a bot's reach from the street.
       if(indoors(q))loot.at(-1).house=true
     }
   }
   if(q.bot)q.route=[]
   else out(q)
   q.down=0;q.rescue=0
   if(sabotage?.fell(q,by))return
   // Nobody is left standing to help: the squad's downed members are out too.
   // Somebody down with a self-revive kit can still get the squad up again.
   if(!players.some(p=>p.team===q.team&&p.hp>0&&(!p.down||kitted(p))))for(const m of players)if(m.team===q.team&&m.hp>0)return fall(m,get(m.downBy)||by)
   if(players.some(p=>p.team===q.team&&p.hp>0))return
   state.places[q.team]=state.teams--
   if(state.teams===1){
     const last=players.find(p=>p.hp>0)
     state.places[last.team]=1;state.winner=last.team
   }else if(!players.some(p=>!p.bot&&players.some(m=>m.team===p.team&&m.hp>0)))state.winner=humans.length?-1:null
 }
 // In a squad the first fall is a knockdown while a mate still stands.
 function drop(q,by){
   if(q.down)return fall(q,by&&by!==q?by:get(q.downBy)||by)
   // A self-revive kit, one's own or a fallen mate's, does for a mate who stands.
   if(!kitted(q)&&(size<2||!players.some(m=>m!==q&&m.team===q.team&&m.hp>0&&(!m.down||kitted(m)))))return fall(q,by)
   // Someone knocked down in a helicopter stays in their seat while it comes down.
   if(!q.ride?.fly)leave(q)
   Object.assign(q,{down:1,downBy:by&&by!==q?by.id:null,rescue:0,hp:100,shot:null,heal:0,route:[],target:null,want:null,speed:0})
   if(by&&by!==q)by.downs=(by.downs||0)+1
   if(!q.bot)knock(q,by)
 }
 function wound(q,n,by,cause){
   if(sabotage?.spare(q,by))return false
   if(q.hp<=0||q.air||state.winner!==null||by&&by!==q&&by.team===q.team)return false
   const before=q.hp
   // What was taken counts for the one who took it.
   const tally=()=>{if(by&&by!==q){by.dealt=(by.dealt||0)+Math.max(0,before-q.hp);(q.marks??={})[by.n]=state.t}}
   if(!q.bot){
     q.hp=hurt(q,n,by,cause)
     tally()
     if(q.hp<=0)drop(q,by)
     return true
   }
   const shield=by&&!q.down?Math.min(q.armor,Math.ceil(n*.65)):0
   q.armor-=shield;q.hp=Math.max(0,q.hp-n+shield)
   tally()
   // A muzzle device keeps a distant shooter's place from whoever is hit.
   if(by){q.heal=0;if(by!==q.target&&!(by.muzzle&&span(q,by)>unheard[by.muzzle])){q.alert=by;q.next=Math.min(q.next,state.t+4)}}
   if(!q.hp)drop(q,by)
   return true
 }
 // A downed player bleeds, and gets up when a mate stays close for six seconds.
 function tend(){
   for(const q of players){
     if(!q.down||q.hp<=0)continue
     const mate=players.find(m=>m!==q&&m.team===q.team&&m.hp>0&&!m.down&&!m.air&&!m.ride&&flat(m,q)<2.4&&Math.abs(m.y-q.y)<2&&(m.speed||0)<1.5&&!(m.shot&&state.t-m.shot.t<12))
     // Alone, a self-revive kit does the same once, while Use is held. A bot uses its kit at once.
     const self=!mate&&kitted(q)&&(q.bot||!!q.use)
     q.rescue=mate||self?q.rescue+1:0
     if(q.rescue>=TICK*6){
       if(self){if(q.bot)q.revive=0;else q.bag.revive=0}
       Object.assign(q,{down:0,rescue:0,hp:30,downBy:null,next:state.t+10})
       if(!q.bot)rise(q)
     }else if(!mate&&!self&&state.t%TICK===0)wound(q,4,null,'bleed')
     if(state.winner!==null)return
   }
 }
 const eye=p=>({x:p.x,y:p.y+(p.prone?.4:p.duck?1.05:1.5),z:p.z})
 // Smoke hides whoever is behind or inside it from a bot.
 const veiled=(p,q)=>state.clouds.some(c=>{
   const ax=q.x-p.x,az=q.z-p.z,n=ax*ax+az*az,k=n?Math.max(0,Math.min(1,((c.x-p.x)*ax+(c.z-p.z)*az)/n)):0
   return Math.hypot(p.x+ax*k-c.x,p.z+az*k-c.z)<smokeRadius
 })
 function visible(p,q){
   if(q.hp<=0||q.air||q.team===p.team)return false
   if(state.clouds.length&&veiled(p,q))return false
   // A person who runs is noticed from farther away than one who treads softly.
   const range=level.range*(q.prone?.45:q.duck?.6:q.ride?1.4:1)*(q.bot?1:q.speed>5.5?1.25:q.speed>2.8?1.1:1)
   if(span(p,q)>range)return false
   return q.bot?field.sight(eye(p),eye(q),doors):see(p,q)
 }
 const inside=(p,c,margin=0)=>c.r>0&&flat(p,c)<=c.r-margin
 let budget=0
 // Join outdoor paths with the fixed route through the furnished building.
 // The way through a small building's doorway: its open cell outside (-1),
 // the foot of the steps (0), the sill and on to the case. A bot keeps the
 // building in `den` and the stretch it is on in `hop` until it is out again.
 const stride=(h,i,out)=>({...(i<0?h.gate:h.way[i]),den:h,hop:i,...(out?{out}:{})})
 const goIn=(h,from)=>{const list=[];for(let i=from+1;i<h.way.length;i++)list.push(stride(h,i));return list}
 const goOut=p=>{const list=[];for(let i=p.hop;i>=-1;i--)list.push(stride(p.den,i,true));return list}
 const indoors=q=>(field.houses||[]).some(h=>h.floor&&Math.abs(q.x-h.floor.x)<h.floor.w/2+.25&&Math.abs(q.z-h.floor.z)<h.floor.d/2+.25)
 function travel(p,goal){
   if(!goal||!budget)return
   budget--;p.goal=goal;p.want=null
   // A bot inside a small building leaves as it came before it goes anywhere.
   const exit=p.den?goOut(p):[],here=p.den?p.den.gate:p
   if(goal.node){
     p.route=p.node?chain(p.node,goal.node):[...exit,...field.path(here,nodes.O),...chain('O',goal.node)]
     return
   }
   if(goal.den&&(goal.house||goal.hop>0)){
     // To a case or a squad mate indoors: as far as the cell before the doorway, then in.
     const den=goal.den
     p.route=p.den===den?goIn(den,p.hop):[...(p.node?chain(p.node,'O'):exit),...field.path(p.node?nodes.O:here,den.gate),...goIn(den,-2)]
     return
   }
   const start=p.node?nodes.O:here,out=p.node?chain(p.node,'O'):exit
   if(p.ride){p.route=field.path(p,goal,true);if(!p.route.length)hop(p);return}
   if(!p.node&&!p.den&&flat(p,goal)>95){
     let car=null,gap=45
     for(const v of vehicles){
       const d=flat(p,v)
       // Bots take cars, bikes, trucks and pickups, and leave the rest alone.
       if(v.hp>0&&!v.float&&!v.fly&&v.kind!=='Quad'&&d<gap&&!v.crew.some(Boolean)){car=v;gap=d}
     }
     if(car){p.want=car;p.route=field.path(p,car);if(!p.route.length||flat(p.route.at(-1),car)>4.5)p.want=null;else return}
   }
   p.route=[...out,...field.path(start,goal)]
 }
 function hop(p){
   const v=p.ride
   if(!v)return
   leave(p);p.route=[]
   for(const side of [1,-1,1.6,-1.6]){
     const q={x:v.x+Math.cos(v.yaw)*side*(v.w/2+.9),z:v.z-Math.sin(v.yaw)*side*(v.w/2+.9)}
     if(field.walkable(q.x,q.z)){Object.assign(p,q);return}
   }
   // Nobody is left standing in the sea beside a boat.
   if(v.float)Object.assign(p,field.center(field.closest(v.x,v.z)))
 }
 function board(p){
   const v=p.want
   p.want=null
   if(!v||v.crew.some(Boolean)||v.hp<=0||flat(p,v)>5)return
   v.crew[0]=p.id;p.ride=v;p.route=field.path(v,p.goal,true)
   if(!p.route.length)hop(p)
 }
 // The call this bot answers to, if any: the latest one from a living person
 // on its team. None of this runs, and no sequence is drawn from, in a match
 // where nobody calls.
 function bidding(p){
   const c=state.calls[p.team]
   if(!c||state.t>=c.until)return null
   const by=players.find(q=>q.id===c.by)
   return by&&by!==p&&!by.bot&&by.hp>0&&by.team===p.team?c:null
 }
 // Move as the call asks. True when the call decided this turn; false leaves
 // the bot to its usual judgement. `safe` keeps every order inside the ring.
 function obey(p,c,fighting,safe){
   const by=players.find(q=>q.id===c.by),dest=c.kind==='hold'||c.kind==='attack'||c.kind==='go'?c:by
   if(by.air||!safe(dest))return false
   const d=flat(p,dest)
   // The squad marker is walked to like a spot to attack.
   if(c.kind==='attack'||c.kind==='go'){
     // Go there, then fight as usual; anybody met on the way is fought first.
     if(fighting||d<=6)return false
     if(!p.route.length||p.goal!==c)travel(p,c)
     return true
   }
   if(c.kind==='hold'){
     // Stand at the spot and shoot from it: no closing in, no sidestep.
     if(d>2.5){if(!p.route.length||p.goal!==c)travel(p,c)}
     else if(!p.node)p.route=[]
     return true
   }
   const close=c.kind==='follow'?7:4
   // Near enough to the caller, a fight is fought as usual.
   if(fighting&&d<close*2)return false
   if(d>close){
     // Each bot keeps its own side of the caller.
     if(!p.route.length||!p.goal||flat(p.goal,by)>close)travel(p,{x:by.x+Math.sin(p.n*2.4)*2.5,z:by.z+Math.cos(p.n*2.4)*2.5})
     return true
   }
   if(c.kind==='regroup'&&!fighting){if(!p.node)p.route=[];return true}
   return false
 }
 // The fire a bot stands in, if any. Indoors a bot keeps to its fixed way.
 const alight=p=>p.node||p.den?null:state.burns.find(f=>flat(p,f)<burnRadius+.6&&Math.abs(p.y-f.y)<3)
 // Leave a fire by the shortest way that can be walked. True while in one.
 function flee(p){
   const f=alight(p)
   if(!f)return false
   if(p.route[0]?.flee===f)return true
   const d=flat(p,f),a=d>.05?Math.atan2(p.x-f.x,p.z-f.z):p.yaw,far=burnRadius+2.6
   for(const turn of [0,.7,-.7,1.4,-1.4,2.2,-2.2,Math.PI]){
     const to={x:f.x+Math.sin(a+turn)*far,z:f.z+Math.cos(a+turn)*far,flee:f}
     if(field.walkable(to.x,to.z)&&field.direct(p,to)){p.route=[to];p.heal=0;p.want=null;return true}
   }
   return true
 }
 // A fire across the next stretch of a bot's way: go round it, or wait for
 // it when the way ends inside. False when the bot should stand where it is.
 function skirt(p){
   const q=p.route[0],reach=burnRadius+.9
   if(!q||q.id||q.den||q.flee||q.round||p.node||p.den)return true
   for(const f of state.burns){
     if(Math.abs(p.y-f.y)>3||flat(p,f)<reach)continue
     const ax=q.x-p.x,az=q.z-p.z,n=Math.hypot(ax,az)
     if(n<.01)continue
     const k=Math.max(0,Math.min(1,((f.x-p.x)*ax+(f.z-p.z)*az)/(n*n))),cx=p.x+ax*k,cz=p.z+az*k
     if(Math.hypot(cx-f.x,cz-f.z)>=reach||k*n-reach>10)continue
     // Where the way ends in the fire there is nothing to go round to.
     if(flat(q,f)<reach){if(p.route.length>1){p.route.shift();return skirt(p)}return k*n-reach>1.5}
     const ux=-az/n,uz=ax/n,lean=(cx-f.x)*ux+(cz-f.z)*uz>=0?1:-1
     for(const side of [lean,-lean]){
       const w={x:f.x+ux*side*(reach+1.3),z:f.z+uz*side*(reach+1.3),round:true}
       if(field.walkable(w.x,w.z)&&field.direct(p,w)){p.route.unshift(w);return true}
     }
     return k*n-reach>1.5
   }
   return true
 }
 function think(p){
   const nearby=[]
   for(const q of players)if(q.team!==p.team&&q.hp>0&&!q.air){
     const d=flat(p,q)
     // Somebody already down can wait until the standing rivals are dealt with.
     if(d<level.range*1.4)nearby.push([d+(q.down?45:0),q])
   }
   nearby.sort((a,b)=>a[0]-b[0])
   const seen=p.alert&&visible(p,p.alert)?p.alert:nearby.slice(0,3).find(([,q])=>visible(p,q))?.[1]||null
   if(p.alert&&!seen&&p.alert.hp>0&&!p.ride)p.yaw=Math.atan2(p.alert.x-p.x,p.alert.z-p.z)
   p.alert=null
   if(seen!==p.target){p.target=seen;p.since=state.t}
   // Out of a fire before anything else.
   if(state.burns.length&&flee(p))return
   if(sabotage?.think(p,travel))return
   const {to}=zone,late=zone.moving||zone.until-state.t<TICK*18
   const outside=!inside(p,zone,2)||late&&!inside(p,to,Math.min(4,to.r/2))
   if(p.ride&&p.ride.crew[0]!==p.id)return
   if(p.ride){
     // Step out to fight, or when the destination is close.
     if(p.target&&!outside&&flat(p,p.target)<level.range*.8||!p.route.length)hop(p)
     if(p.ride)return
   }
   // Take a free seat when the squad leader waits in a vehicle. Bots keep out of helicopters.
   const lift=!p.target&&!p.node&&!p.den&&players.find(q=>q!==p&&q.team===p.team&&q.hp>0&&q.ride&&!q.ride.fly&&q.ride.crew[0]===q.id&&Math.abs(q.speed)<1.5&&flat(p,q)<9)?.ride
   if(lift){
     const n=lift.crew.indexOf(null)
     if(n>0&&lift.hp>0){lift.crew[n]=p.id;p.ride=lift;p.route=[];p.want=null;p.heal=0;return}
   }
   if(outside){
     // Refresh when the old destination misses the new circle.
     if(!p.route.length&&flat(p,to)>.1||p.goal&&flat(p.goal,to)>Math.max(2,to.r)){
       // Human-led squads rotate toward the safe edge nearest their leader
       // rather than scattering to random destinations when the ring calls.
       const leader=players.find(q=>!q.bot&&q.team===p.team&&q.hp>0&&!q.air)
       let goal
       if(leader&&to.r>=8){
         const f=Math.min(1,(to.r-6)/Math.max(.01,flat(leader,to)))
         const near=field.center(field.closest(to.x+(leader.x-to.x)*f,to.z+(leader.z-to.z)*f))
         if(inside(near,to,2))goal=near
       }
       travel(p,goal||(to.r<4?to:within(to,to.r*.8)))
     }
     return
   }
   const bid=size>1?bidding(p):null,safe=q=>inside(q,zone,2)&&(!late||inside(q,to,Math.min(4,to.r/2)))
   if(p.target){
     p.heal=0;p.want=null
     if(bid&&obey(p,bid,true,safe))return
     const d=flat(p,p.target)
     // Close in, hold, then sidestep so a still player can still lose sight.
     if(d>level.range*.55){if(!p.route.length)travel(p,p.target)}
     else if(p.route.length&&!p.node&&random()<.5)p.route=[]
     else if(!p.route.length&&!p.node&&random()<.45){
       const a=p.yaw+(random()<.5?1:-1)*Math.PI/2,s={x:p.x+Math.sin(a)*5,z:p.z+Math.cos(a)*5}
       if(field.direct(p,s))p.route=[s]
     }
     return
   }
   // Help a downed squad mate before anything else that can wait.
   // "Regroup" from somebody who is down brings help from any distance.
   const hurtMate=size>1&&players.find(q=>q.team===p.team&&q.down&&q.hp>0&&(flat(p,q)<60||bid?.kind==='regroup'&&q.id===bid.by&&safe(q)))
   if(hurtMate){
     if(flat(p,hurtMate)>1.8){if(!p.route.length||p.goal!==hurtMate)travel(p,hurtMate)}
     else p.route=[]
     return
   }
   if(p.hp<60&&p.med&&!p.heal&&!p.want){p.heal=TICK*3;if(!p.node)p.route=[];return}
   if(p.heal)return
   if(bid&&obey(p,bid,false,safe))return
   // Stay with the squad. People lead when they are alive.
   const chief=players.find(q=>q.team===p.team&&q.hp>0&&!q.bot&&!q.air)||players.find(q=>q.team===p.team&&q.hp>0&&!q.air)
   if(chief&&chief!==p&&flat(p,chief)>16){
     if(!p.route.length||p.goal&&flat(p.goal,chief)>14)travel(p,{x:chief.x+(random()-.5)*9,z:chief.z+(random()-.5)*9})
     return
   }
   // Spend at a buy station that is close by: armor first, then first aid,
   // a better weapon and a helmet.
   if(p.cash>=300&&!p.stocked&&!p.node){
     const s=state.shops.find(s=>s!==p.avoid&&flat(p,s)<70&&inside(s,zone,2))
     if(s){
       if(flat(p,s)>3){
         if(!p.route.length||p.goal!==s){travel(p,s);if(p.goal===s&&!p.route.length)p.avoid=s}
         return
       }
       p.route=[]
       if(p.armor<=50){p.armor+=100;p.cash-=300}
       else if(p.med<2){p.med+=2;p.cash-=300}
       else if((rank[p.gun]||1)<2&&p.cash>=450){p.gun=upgrades[Math.floor(fresh()*upgrades.length)];p.cash-=450}
       else if(!p.helmet){p.helmet=true;p.cash-=250}
       // With money to spare, a kit to get up alone once.
       else if(extras&&kits&&!p.revive&&p.cash>=goods.revive[2]+300){p.revive=1;p.cash-=goods.revive[2]}
       else p.stocked=true
       return
     }
   }
   if(p.route.length)return
   let best=null,gap=chief===p||!chief?70:20
   if(p.armor<50||p.med<2)for(const c of loot){
     const d=flat(p,c)
     if(d<gap&&(!c.house||c.den)&&!c.perch&&(c.stock.plate||c.stock.med)&&inside(c,zone)){best=c;gap=d}
   }
   if(best)travel(p,best)
   else if(!chief||chief===p||p.node||p.den)travel(p,to.r<4?within(zone,Math.max(6,zone.r)):within(to,to.r))
 }
 function search(p){
   for(let i=loot.length-1;i>=0;i--){
     const c=loot[i]
     // A case indoors is for a bot that came in by the doorway.
     if(c.house&&(!p.den||c.den!==p.den)||flat(p,c)>2.6||Math.abs(c.y-p.y)>1.2)continue
     const before=total(c)
     if(c.stock.plate&&p.armor<=50){c.stock.plate--;p.armor+=50}
     if(c.stock.med&&p.med<4){c.stock.med--;p.med++}
     if(c.stock.helmet&&!p.helmet){c.stock.helmet--;p.helmet=true}
     if(c.stock.frag&&p.frag<2){c.stock.frag--;p.frag++}
     if(c.stock.cash){p.cash=(p.cash||0)+c.stock.cash;c.stock.cash=0}
     if(extras){
       // One fitting for each bare place on the weapon, and a fire grenade.
       for(const place in places)if(!p.fit?.[place]){
         const k=places[place].find(k=>c.stock[k]&&mounts(k,p.gun))
         if(k){c.stock[k]--;(p.fit??={})[place]=k}
       }
       if(c.stock.burn&&!p.burn){c.stock.burn--;p.burn=1}
     }
     const better=Object.keys(c.stock).find(k=>c.stock[k]&&rank[k]>(rank[p.gun]||1))
     if(better){c.stock[better]--;c.stock[p.gun]=(c.stock[p.gun]||0)+1;p.gun=better}
     for(const k of Object.keys(c.stock))if(!c.stock[k])delete c.stock[k]
     if(!total(c))loot.splice(i,1)
     if(total(c)!==before)state.lootVersion++
   }
 }
 function shoot(p){
   const q=p.target
   if(!q||p.heal||p.wait||p.ride||state.t-p.since<level.react||!visible(p,q))return
   // What the bot's fittings do for the weapon it holds now.
   let sure=1,brisk=1,device=0
   if(p.fit){
     for(const place in p.fit){
       const k=p.fit[place]
       if(!mounts(k,p.gun))continue
       sure*=trim[k][0];brisk*=trim[k][1]
       if(place==='muzzle')device=muzzles.indexOf(k)
     }
     p.muzzle=device
   }
   const g=device===4?choked(guns[p.gun]):guns[p.gun],d=span(p,q)
   if(d>g.far)return
   // Lob a grenade at somebody who holds still behind something.
   if(p.frag&&d>9&&d<27&&!p.node&&extra()<.05){
     p.frag--;p.wait=level.wait*2
     const n=Math.hypot(q.x-p.x,q.z-p.z)||1,k=.55+d/60
     toss(p,{x:p.x,y:p.y+1.5,z:p.z},{x:(q.x-p.x)/n*k,y:.62,z:(q.z-p.z)/n*k})
     return
   }
   // Or set fire to the ground under them.
   if(p.burn&&d>8&&d<24&&!p.node&&newer()<.04){
     p.burn--;p.wait=level.wait*2
     const n=Math.hypot(q.x-p.x,q.z-p.z)||1,k=.5+d/60
     toss(p,{x:p.x,y:p.y+1.5,z:p.z},{x:(q.x-p.x)/n*k,y:.5,z:(q.z-p.z)/n*k},'burn')
     return
   }
   p.wait=Math.round((level.wait+Math.floor(random()*level.wait*.6))*(pace[p.gun]||1)*brisk)
   // A light stock keeps most of the aim a bot loses on the move.
   const chance=level.aim*Math.max(.18,1.2-d/(85*Math.max(.6,g.far/110)))*(q.speed>5?.6:q.speed>1?.8:1)*(q.prone?.6:q.duck?.8:1)*(p.speed>1?p.fit?.stock==='lite'?.9:.75:1)*sure
   const hit=random()<chance,off=hit?0:1.1
   p.shot={x:q.x+off*(random()-.5)*2,y:q.y+(q.prone?.25:q.duck?.7:1.1)+(hit?0:.4+random()*.5),z:q.z+off*(random()-.5)*2,t:state.t,hit,...(device?{m:device}:{})}
   if(!hit)return
   // Bots land a share of what the weapon does in a person's hands.
   const dealt=Math.max(1,Math.round((10+Math.floor(random()*7))*damage(g,d)/34))
   wound(q,q.ride?Math.ceil(dealt/2):dealt,p)
 }
 function steer(p){
   const v=p.ride
   if(v.hp<=0||!v.crew[0]){hop(p);return}
   if(v.crew[0]!==p.id){Object.assign(p,{x:v.x,y:v.y,z:v.z,yaw:v.yaw+Math.PI,speed:Math.abs(v.speed)});return}
   const q=p.route[0]
   let left=0
   if(q){
     const d=flat(v,q),yaw=Math.atan2(v.x-q.x,v.z-q.z),turn=Math.atan2(Math.sin(yaw-v.yaw),Math.cos(yaw-v.yaw))
     // Stop short of another vehicle rather than driving through it.
     // A helicopter overhead is not in the way.
     if(vehicles.some(w=>w!==v&&flat(v,w)<5.5&&(!w.fly||Math.abs(w.y-v.y)<4)&&(w.x-v.x)*-Math.sin(yaw)+(w.z-v.z)*-Math.cos(yaw)>0)){hop(p);return}
     v.yaw+=Math.max(-.16,Math.min(.16,turn))
     const wish=Math.abs(turn)>.5?4:p.route.length===1&&d<14?5:13
     v.speed+=Math.max(-.9,Math.min(.45,wish-v.speed))
     left=v.speed/TICK
   }
   while(left>0&&p.route.length){
     const n=p.route[0],d=flat(v,n)
     if(d<=left){v.x=n.x;v.z=n.z;left-=d;p.route.shift()}
     else {v.x+=(n.x-v.x)*left/d;v.z+=(n.z-v.z)*left/d;left=0}
   }
   v.y=field.ground(v.x,v.z);v.wheel=(v.wheel||0)+v.speed/TICK/.35
   Object.assign(p,{x:v.x,y:v.y,z:v.z,yaw:v.yaw+Math.PI,speed:v.speed})
   if(!p.route.length)hop(p)
 }
 function move(p){
   if(p.boarded){
     const leader=players.find(q=>q.team===p.team&&!q.bot&&q.hp>0)
     if(state.t<plane.until&&(leader?leader.boarded:state.t<(p.exit??plane.until))){
       Object.assign(p,flightAt(plane,state.t));return
     }
     const at=exitAt(plane,state.t,field),land=field.center(field.closest(at.x+(p.n%3-1)*8,at.z+5))
     Object.assign(p,at,{boarded:false,top:at.y,land,lean:{x:at.x-land.x,z:at.z-land.z}})
     return
   }
   if(p.air){
     // Squad mates steer for the ground under the person leading them.
     const f=p.follow
     if(f&&f.hp>0&&p.y-field.ground(p.land.x,p.land.z)>60&&state.t%20===0){
       const spot=field.center(field.closest(f.x+(p.n%3-1)*6,f.z+5))
       p.lean.x+=p.land.x-spot.x;p.lean.z+=p.land.z-spot.z;p.land=spot
     }
     const base=field.ground(p.land.x,p.land.z),height=p.y-base
     p.chute=height<48
     p.y-=(p.chute?7:25)/TICK
     const t=Math.max(0,(height-2)/(p.top-base))
     p.x=p.land.x+p.lean.x*t;p.z=p.land.z+p.lean.z*t
     if(height<=.5)Object.assign(p,p.land,{y:base,air:false,chute:false})
     return
   }
   if(p.ride){steer(p);return}
   p.speed=0
   if(!p.node&&!(p.den&&p.hop>=0))p.y=field.ground(p.x,p.z)
   if(p.heal&&!--p.heal){p.med--;p.hp=Math.min(100,p.hp+45)}
   if(!p.heal){
     let left=(p.target?3.2:5.4+.4*skill)/TICK
     // Round a fire, or stand until it is out.
     if(state.burns.length&&!skirt(p))left=0
     p.speed=p.route.length?left*TICK:0
     while(left>0&&p.route.length){
       const q=p.route[0],d=flat(p,q),gate=q.id&&p.node&&doorAt[p.node+'-'+q.id]
       if(gate!==undefined&&gate!==null&&doors[gate]&&!doors[gate].open)doors[gate].open=true
       if(!p.target&&d>.01)p.yaw=Math.atan2(q.x-p.x,q.z-p.z)
       if(d<=left){
         p.x=q.x;p.z=q.z;left-=d;p.route.shift()
         if(q.id){p.node=q.id==='O'?null:q.id;p.y=q.y}
         else p.node=null
         if(q.den){p.den=q.out&&q.hop<0?null:q.den;p.hop=q.out?q.hop-1:q.hop;if(q.hop>=0)p.y=q.y}
       }else{
         p.x+=(q.x-p.x)*left/d;p.z+=(q.z-p.z)*left/d
         if(q.id||q.hop>=0)p.y+=(q.y-p.y)*left/d
         left=0
       }
     }
     if(p.want&&!p.route.length)board(p)
   }
   if(p.target&&!p.ride)p.yaw=Math.atan2(p.target.x-p.x,p.target.z-p.z)
 }
 function impacts(){
   for(const v of vehicles){
     if(!v.crew[0]||Math.abs(v.speed)<5)continue
     const by=players.find(p=>p.id===v.crew[0]),c=Math.cos(v.yaw),s=Math.sin(v.yaw)
     for(const q of players){
       if(q.hp<=0||q.air||q.ride||q.team===by?.team||Math.abs(q.y-v.y)>1.8||state.t-(q.rammed??-99)<20)continue
       const dx=q.x-v.x,dz=q.z-v.z
       if(Math.abs(dx*c-dz*s)<v.w/2+.35&&Math.abs(dx*s+dz*c)<v.l/2+.35){q.rammed=state.t;wound(q,Math.ceil(Math.abs(v.speed)*12),by)}
     }
   }
 }
 function shrink(){
   const ring=stages[zone.phase]
   if(!ring)return
   if(zone.moving){
     const t=Math.min(1,1-(zone.until-state.t)/(ring.shrink*TICK)),{from,to}=zone
     for(const k of ['x','z','r'])zone[k]=from[k]+(to[k]-from[k])*t
   }
   if(state.t<zone.until)return
   if(!zone.moving){zone.moving=true;zone.until=state.t+Math.round(ring.shrink*TICK);return}
   zone.moving=false
   if(zone.phase===stages.length-1){zone.until=Infinity;return}
   zone.phase++;zone.until=state.t+Math.round(stages[zone.phase].wait*TICK);plan()
 }
 // A drop sinks under its canopy and opens as the best case of the match.
 function deliver(){
   for(let i=state.drops.length-1;i>=0;i--){
     const d=state.drops[i]
     if(d.done){if(state.t-d.done>TICK*90)state.drops.splice(i,1);continue}
     d.y=Math.max(d.land,d.y-6/TICK)
     if(d.y>d.land)continue
     d.done=state.t
     if(d.called){
       // A called crate is a good one, not the best: one strong weapon, armor, healing and rounds.
       const arm=upgrades[Math.floor(newer()*upgrades.length)]
       loot.push({id:d.id,x:d.x,y:d.land,z:d.z,drop:true,stock:{[arm]:1,ammo:96,heavy:30,plate:3,med:2,kit:1,helmet:1,vest:2,scope:1,comp:1,quickext:1,frag:1,burn:1}})
       state.lootVersion++;continue
     }
     const prize=extra()<.5?'sniper':'lmg'
     const second=fresh()<.5?'bolt':'battle'
     loot.push({id:d.id,x:d.x,y:d.land,z:d.z,drop:true,stock:{[prize]:1,cash:500,heavy:30,ammo:96,plate:3,med:2,helmet:1,scope:1,frag:2,bandage:3,drink:2,clip:1,vest:3,pack:3,smoke:1,flash:1,[second]:1,magnum:16,kit:1,pills:2,silencer:1,scope6:1,...(extras?{scope8:1,quickext:1,pad:1,comp:1,burn:1}:{})}})
     state.lootVersion++
   }
 }
 // Grenades fly at the match rate: gravity, a dull bounce, then the blast.
 // A squad mate who is out comes back under a canopy beside the one who
 // paid. Only bots return this way.
 function recall(p){
   if(sabotage)return null
   const q=players.find(q=>q!==p&&q.team===p.team&&q.hp<=0&&q.bot)
   if(!q||p.hp<=0||p.down||p.air||state.winner!==null)return null
   const spot=field.center(field.closest(p.x+3,p.z+3)),base=field.ground(spot.x,spot.z)
   Object.assign(q,{hp:100,armor:0,med:1,down:0,rescue:0,air:true,chute:true,boarded:false,...spot,y:base+40,top:base+40,land:spot,lean:{x:0,z:0},route:[],target:null,since:state.t,wait:30,heal:0,ride:null,node:null,den:null,shot:null,gun:'carbine',helmet:false,frag:0,fit:null,burn:0,revive:0,muzzle:0,follow:p.bot?null:p})
   state.alive++
   return q
 }
 // The nearest rival within a knife's reach, in front of `p` along `d`.
 function slash(p,d){
   const n=Math.hypot(d.x,d.z)||1
   let best=null,near=knife.reach
   for(const q of players){
     if(q===p||q.team===p.team||q.hp<=0||q.air||Math.abs(q.y-p.y)>1.6)continue
     const x=q.x-p.x,z=q.z-p.z,h=Math.hypot(x,z)
     if(h<near&&(h<.5||(x*d.x+z*d.z)/(h*n)>.6)){best=q;near=h}
   }
   if(best)wound(best,knife.dmg,p,'knife')
   return best
 }
 function toss(p,o,d,kind='frag'){
   // A fire grenade breaks where it first lands, or after two seconds in the air.
   state.bombs.push({id:++bombId,x:o.x,y:o.y,z:o.z,vx:d.x*17,vy:d.y*17+3,vz:d.z*17,fuse:kind==='frag'?TICK*3:kind==='burn'?TICK*2:TICK*1.6,by:p.id,...(kind==='frag'?{}:{kind})})
 }
 function burst(b){
   const by=get(b.by),at={x:b.x,y:b.y+.4,z:b.z}
   if(b.kind==='smoke'){
     // A cloud stands for a quarter of a minute. At most six at once.
     state.clouds.push({x:b.x,y:b.y,z:b.z,t:state.t,until:state.t+smokeTicks})
     if(state.clouds.length>6)state.clouds.shift()
     return
   }
   state.blasts.unshift({x:b.x,y:b.y,z:b.z,t:state.t,...(b.kind?{kind:b.kind}:{})});state.blasts.length=Math.min(4,state.blasts.length)
   if(b.kind==='flash'){
     // Bots that can see the flash hold their fire for three seconds. People
     // are dazzled on their own screens.
     for(const q of players)if(q.bot&&q.hp>0&&!q.air&&Math.hypot(q.x-b.x,q.z-b.z)<flashRadius&&field.sight(at,eye(q),doors))q.wait=Math.max(q.wait||0,TICK*3)
     return
   }
   if(b.kind==='burn'){
     // The patch burns on the ground for nine seconds and nothing puts it
     // out: one that breaks in the air rains down. At most six at once.
     state.burns.push({x:b.x,y:field.ground(b.x,b.z),z:b.z,t:state.t,until:state.t+burnTicks,by:b.by})
     if(state.burns.length>6)state.burns.shift()
     return
   }
   for(const q of players){
     if(q.hp<=0||q.air)continue
     const d=Math.hypot(q.x-b.x,q.y+1-b.y,q.z-b.z)
     if(d<9&&(d<2||field.sight(at,eye(q),doors)))wound(q,Math.round(120*(1-d/9)**1.1),by)
     if(state.winner!==null)return
   }
 }
 function bombs(){
   for(let i=state.bombs.length-1;i>=0;i--){
     const b=state.bombs[i]
     b.vy-=15/TICK
     const x=b.x+b.vx/TICK,z=b.z+b.vz/TICK
     // Walls send it back. It cannot be thrown over a building.
     if(field.walkable(x,z)||b.y>field.ground(x,z)+14){b.x=x;b.z=z}
     else{b.vx*=-.35;b.vz*=-.35}
     b.y+=b.vy/TICK
     const floor=field.ground(b.x,b.z)+.12
     if(b.y<=floor){b.y=floor;b.vy=b.vy<-2?-b.vy*.3:0;b.vx*=.55;b.vz*=.55;if(b.kind==='burn')b.fuse=1}
     if(--b.fuse>0)continue
     state.bombs.splice(i,1);burst(b)
   }
 }
 // Fire hurts whoever stands in it, by the rules of any grenade: rivals and
 // the thrower, never the thrower's squad. Riders pass over it.
 function scorch(){
   for(let i=state.burns.length-1;i>=0;i--)if(state.burns[i].until<=state.t)state.burns.splice(i,1)
   if(state.t%burnEvery)return
   for(const f of state.burns){
     const by=get(f.by)
     for(const q of players){
       if(q.hp<=0||q.air||q.ride||flat(q,f)>burnRadius||Math.abs(q.y-f.y)>2.5)continue
       wound(q,burnDamage,by,'burn')
       if(state.winner!==null)return
     }
   }
 }
 const trail=[]
 function step(){
   if(state.winner!==null)return
   state.t++;budget=2;shrink()
   for(let i=0;i<players.length&&state.winner===null;i++){
     // Rotate the order so no bot always plans or fires first.
     const p=players[(i+state.t)%players.length]
     if(!p.bot||p.hp<=0||p.down)continue
     if(p.wait)p.wait--
     if(state.burns.length&&!p.ride&&!p.air)flee(p)
     move(p)
     if(p.air)continue
     if(state.t>=p.next){p.next=state.t+level.think;if(!p.ride)search(p);think(p)}
     shoot(p)
   }
   impacts()
   if((size>1||kits&&players.some(p=>p.down&&p.hp>0))&&state.winner===null)tend()
   if(state.bombs.length&&state.winner===null)bombs()
   if(state.burns.length&&state.winner===null)scorch()
   if(state.scans.length&&state.scans[0].until<=state.t)state.scans.shift()
   if(state.clouds.length&&state.clouds[0].until<=state.t)state.clouds.shift()
   if(state.drops.length)deliver()
   refuel(vehicles,pumps)
   if(state.t%TICK===0&&state.winner===null){
     const n=stages[zone.phase].damage
     // The ring ignores armor.
     for(const p of players)if(p.hp>0&&!p.air&&!inside(p,zone))wound(p,n,null)
   }
   if(state.winner===null)sabotage?.step()
   // Two seconds of positions, so the server can judge a shot as its shooter saw it.
   trail.push({t:state.t,at:players.map(p=>[p.x,p.y,p.z])})
   if(trail.length>40)trail.shift()
 }
 const get=id=>players.find(p=>p.id===id)
 return {state,step,random,get,leave,toss,slash,recall,
   // A scan bought at a station: for a short time the buyer's squad sees every
   // rival within its radius of where it was bought. A new one replaces the old.
   scan(p){
     if(!p||p.hp<=0||p.down||p.air||state.winner!==null)return false
     state.scans=state.scans.filter(s=>s.team!==p.team)
     state.scans.push({team:p.team,x:p.x,z:p.z,t:state.t,until:state.t+scanTicks})
     return true
   },
   // A supply crate called to the buyer: it comes down on open ground a few
   // steps away, like any supply drop. No more than three are in the air or
   // on the map at once.
   summon(p){
     if(!p||p.hp<=0||p.down||p.air||state.winner!==null||state.drops.length>=3)return false
     let at=null
     for(let i=0;i<40&&!at;i++){
       const a=newer()*Math.PI*2,r=7+newer()*9,c=field.center(field.closest(p.x+Math.sin(a)*r,p.z+Math.cos(a)*r))
       if(flat(c,p)>=4&&flat(c,p)<=22)at=c
     }
     at??=field.center(field.closest(p.x,p.z))
     const land=field.ground(at.x,at.z)
     state.drops.push({id:++crateId,x:at.x,z:at.z,y:land+callHeight,land,t:state.t,done:0,called:1})
     return true
   },
   // A person's quick call to their squad. `point` is where they look, for
   // "attack". Refused for bots, the dead, solo matches and a call repeated
   // inside a second.
   call(p,kind,point=null){
     if(!p||p.bot||p.hp<=0||size<2||state.winner!==null||!calls.includes(kind))return false
     const last=state.calls[p.team]
     const aimed=(kind==='attack'||kind==='go')&&point&&Number.isFinite(point.x)&&Number.isFinite(point.z)
     // The squad marker: "go" with a spot sends the bots there, and without
     // one takes a standing "go" back. Neither waits on the last call.
     if(kind==='go'){
       if(!aimed){if(last?.kind!=='go')return false;delete state.calls[p.team];return true}
     }else if(last&&last.by===p.id&&state.t-last.t<TICK)return false
     state.calls[p.team]={by:p.id,kind,t:state.t,until:state.t+callTicks[kind],x:aimed?point.x:p.x,z:aimed?point.z:p.z}
     return true
   },
   // Living rivals, optionally moved back to where they stood at tick t.
   rivals(p,t=state.t){
     const past=t<state.t&&trail.find(f=>f.t>=t)
     return players.flatMap((q,i)=>q.team===p.team||q.hp<=0||q.air?[]:past?[{q,air:false,hp:q.hp,duck:q.duck,prone:q.prone,yaw:q.yaw,x:past.at[i][0],y:past.at[i][1],z:past.at[i][2]}]:[{q,air:false,hp:q.hp,duck:q.duck,prone:q.prone,yaw:q.yaw,x:q.x,y:q.y,z:q.z}])
   },
   sync(id,data){const p=get(id);if(p.hp>0)Object.assign(p,data)},
   down(id,by=null){const p=get(id);if(p?.hp>0&&state.winner===null)drop(p,by)},
   // A person who leaves hands their place to a bot.
   release(id){
     const p=get(id)
     if(!p||p.bot)return
     leave(p)
     Object.assign(p,{bot:true,med:0,wait:20,route:[],next:state.t+5,heal:0,target:null,since:state.t,node:null,den:null,want:null,duck:false,
       gun:p.guns?.find(id=>guns[id]&&!guns[id].side)||'carbine',helmet:!!p.bag?.helmet,frag:0})
     // The bot that takes over keeps what was fitted, and the kit.
     if(extras&&p.bag){
       p.fit={};p.revive=+!!p.bag.revive
       for(const place in places){const k=places[place].find(k=>p.bag[k]);if(k)p.fit[place]=k}
     }
     const spot=field.center(field.closest(p.x,p.z))
     if(p.air)Object.assign(p,{top:Math.max(p.y,field.ground(spot.x,spot.z)+3),land:spot,lean:{x:0,z:0}})
     else if(p.hp>0)Object.assign(p,spot,{y:field.ground(spot.x,spot.z)})
   },
   hit:(q,n,by)=>wound(q,n,by),
   govern(rules){sabotage=rules;bounties=!rules;kits=!rules},
   outside:p=>!p.air&&!inside(p,zone)
 }
}
// Three spheres approximate the figure. The head takes double damage.
const upright=[[1.66,.2,true],[1.15,.36,false],[.45,.34,false]],low=[[1.12,.2,true],[.7,.36,false],[.35,.34,false]]
// Lying down: height, radius, head, and distance along the way the player faces.
const lying=[[.32,.2,true,.78],[.27,.32,false,.3],[.24,.3,false,-.2],[.2,.26,false,-.65]]
export function strikeZone(players,o,d,limit,cone=0){
 let best=null
 for(const p of players){
   if(p.hp<=0||p.air)continue
   const sx=p.prone?Math.sin(p.yaw||0):0,sz=p.prone?Math.cos(p.yaw||0):0
   for(const [h,r,head,along=0] of p.prone?lying:p.duck?low:upright){
     const x=p.x+sx*along-o.x,y=p.y+h-o.y,z=p.z+sz*along-o.z,t=x*d.x+y*d.y+z*d.z
     // A spreading pattern is a cone: the figure grows with distance.
     const miss=x*x+y*y+z*z-t*t,w=r+Math.max(0,t)*cone
     if(t<=0||miss>w*w)continue
     const at=t-Math.sqrt(w*w-miss)
     if(at>0&&at<limit){limit=at;best={p,distance:at,head}}
   }
 }
 return best
}
