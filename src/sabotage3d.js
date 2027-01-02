// Sabotage 3D: two teams of five plant and defuse one charge on a compact part
// of a district, over rounds with a buy time. These are the rules for offline
// play and the room server, on top of the district match in royale.js, which
// still owns movement, bots' aim, damage and grenades. Durations are 20 Hz
// ticks, distances are metres. Rooftop Sabotage (round.js) has its own rules.
import {guns,fill} from './arsenal.js'
import {goods,limits,bounty} from './loadout.js'
import {nodes,covers} from './indoors.js'
import {fits} from './royale.js'
const TICK=20,REACH=60
export const mode='Sabotage3D',title='Sabotage 3D'
// First to `wins`; the sides trade roles and ends after `swap` rounds.
export const rules={team:5,wins:4,swap:3,buy:TICK*15,round:TICK*100,plant:TICK*3,defuse:TICK*5,fuse:TICK*35,pause:TICK*5,reach:2.5,pickup:1.6,spawn:5,radius:70,hurt:6}
// Money: the sum each half starts with, what a round pays its winners and its
// losers, what each lost round in a row adds, and what the deeds pay.
export const pay={start:500,win:900,loss:500,streak:150,most:3,plant:200,defuse:200,kill:bounty}
export const phases=['buy','live','planted','over'],ends=['eliminated','detonated','defused','time']
// What royale() is asked for: ten people on two teams set below, no cases, no
// aircraft, and a first fall that is final until the next round.
export const setup={count:rules.team*2,size:1,crates:0,home:false,plane:null}
const flat=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const near=(p,c,r)=>flat(p,c)<=r&&Math.abs(p.y-c.y)<1.8
// The mode's own sequences. Seeds of one evening follow one another, and the
// first numbers of neighbouring seeds lie close together: two are passed over.
const sequence=seed=>{let s=seed>>>0;const next=()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296);next();next();return next}
const side=(P,p)=>P.spawns[p.team===P.attackers?0:1]
// Where the play area, both sites and both ends are in one district, for one
// seed. Site A is the shop floor of the furnished building. Site B is open
// ground 36 to 52 m from its door. The defenders start between the sites and
// a little behind them, the attackers farther off on the other side, and a
// fixed circle of 140 m holds all of it. Of 48 seeded tries the first is kept
// whose routes are short, inside the circle and shorter for the defenders.
export function layout(field,seed){
 const random=sequence(seed^0x3c6ef372),door=nodes.O,R=rules.radius,S=nodes.S
 const open=(x,z,drive)=>field.center(field.closest(x,z,drive))
 const length=(a,route)=>{let n=0;for(const q of route){n+=flat(a,q);a=q}return n}
 let best=null,least=Infinity
 for(let i=0;i<48&&least>0;i++){
   const angle=random()*Math.PI*2,far=36+random()*16,turn=random()<.5?1:-1,close=16+random()*8,back=46+random()*10
   const want={x:door.x+Math.sin(angle)*far,z:door.z+Math.cos(angle)*far},b=open(want.x,want.z,field.lanes.length>0),d=flat(b,door)||1
   const ux=(b.x-door.x)/d,uz=(b.z-door.z)/d,nx=-uz*turn,nz=ux*turn,mid={x:(door.x+b.x)/2,z:(door.z+b.z)/2}
   const wantT={x:mid.x+nx*back,z:mid.z+nz*back},wantD={x:mid.x-nx*close,z:mid.z-nz*close}
   const T=open(wantT.x,wantT.z),D=open(wantD.x,wantD.z),C={x:mid.x+nx*(back-close)/2,z:mid.z+nz*(back-close)/2}
   let fault=Math.max(0,flat(b,want)-6)+Math.max(0,flat(T,wantT)-8)+Math.max(0,flat(D,wantD)-8)+(covers(b)||d<28?60:0)
   const walks=[[T,door],[T,b],[D,door],[D,b],[door,b]].map(([from,to])=>{
     const route=field.path(from,to),n=length(from,route)
     fault+=Math.max(0,n-flat(from,to)*1.9-12)
     // Nobody should have to leave the circle to get there.
     let p=from
     for(const q of route){
       for(let k=1,steps=Math.ceil(flat(p,q)/3);k<=steps;k++)if(Math.hypot(p.x+(q.x-p.x)*k/steps-C.x,p.z+(q.z-p.z)*k/steps-C.z)>R-5)fault+=4
       p=q
     }
     return n
   })
   fault+=Math.max(0,walks[2]+8-walks[0])+Math.max(0,walks[3]+8-walks[1])
   if(fault<least){
     least=fault
     best={zone:{x:C.x,z:C.z,r:R},sites:[{x:S.x,y:S.y,z:S.z,r:2.4,node:'S'},{x:b.x,y:field.ground(b.x,b.z),z:b.z,r:4}],spawns:[{x:T.x,z:T.z},{x:D.x,z:D.z}],fault}
   }
 }
 return best
}
// A person's gear for a new round. Whoever fell, and everyone at the start of
// a half, is down to the pistol and the knife. Cash is kept unless `cash` says
// what the half starts with.
export function refit(s,fresh,cash){
 const b=s.bag
 Object.assign(s,{hp:100,eliminated:false,down:0,heal:0,cure:0,boost:0,reload:0,cool:0,kick:0,aim:false})
 if(fresh){
   for(const k of Object.keys(b))if(k!=='cash')b[k]=0
   b.ammo=guns.pistol.mag*3
   Object.assign(s,{armor:0,g0:0,g1:0,slot:2,main:0,mag:guns.pistol.mag,side:0,spare:0})
 }
 if(cash!==undefined)b.cash=cash
}
// During buy time everybody buys anywhere at their own end, and stays there.
export const buying=(P,p,at=p)=>P.phase==='buy'&&p.hp>0&&flat(at,side(P,p))<=rules.spawn+1
export function leash(P,p,at=p){
 if(P.phase!=='buy')return null
 const home=side(P,p),d=flat(at,home),k=(rules.spawn-.3)/d
 return d>rules.spawn?{x:home.x+(at.x-home.x)*k,z:home.z+(at.z-home.z)*k}:null
}
// The site a person stands in, or -1.
export const siteAt=(P,p)=>P.sites.findIndex(q=>near(p,q,q.r))
// What holding Use would do for this person now: 'plant', 'defuse' or ''.
export function usable(P,p){
 const c=P.charge
 if(p.hp<=0||p.air||!c||c.hidden)return ''
 if(P.phase==='planted')return p.team!==P.attackers&&near(p,c,rules.reach)?'defuse':''
 return P.phase==='live'&&c.carrier===p.id&&siteAt(P,p)>=0?'plant':''
}
// A bot's money is a number of its own. A person's is the cash in their bag.
export const purse=p=>(p.bot?p.cash:p.bag?.cash)||0
function credit(p,n){
 if(p.bot)p.cash=Math.min(limits.cash,(p.cash||0)+n)
 else if(p.bag)p.bag.cash=Math.min(limits.cash,(p.bag.cash||0)+n)
}
const cm=n=>Math.round(n*100)
// The part of a room snapshot this mode adds, for one viewer. Only the
// attackers know where the charge is before it is planted, which site their
// side has chosen and what each of their own team has to spend.
export function wire(state,me){
 const P=state.plant,c=P.charge,ours=me.team===P.attackers
 return [P.round,phases.indexOf(P.phase),P.clock,P.score,P.attackers,P.progress,P.by,P.last?[P.last.team,ends.indexOf(P.last.how)]:0,
   P.sites.map(s=>[cm(s.x),cm(s.y),cm(s.z),cm(s.r)]),P.spawns.map(s=>[cm(s.x),cm(s.z)]),
   c.planted||ours?[cm(c.x),cm(c.y),cm(c.z),c.planted?1:0,c.site,c.carrier]:0,
   state.players.map(p=>p.team===me.team?purse(p):-1),ours?P.want:-1]
}
export function unwire([round,phase,clock,score,attackers,progress,by,last,sites,spawns,c,cash,want]){
 return {round,phase:phases[phase],clock,score,attackers,progress,by,last:last?{team:last[0],how:ends[last[1]]}:null,
   sites:sites.map(([x,y,z,r])=>({x:x/100,y:y/100,z:z/100,r:r/100})),spawns:spawns.map(([x,z])=>({x:x/100,z:z/100})),
   charge:c?{x:c[0]/100,y:c[1]/100,z:c[2]/100,planted:!!c[3],site:c[4],carrier:c[5]}:{hidden:true,planted:false,site:-1,carrier:null},cash,want}
}
// Start the rounds on a match made with `setup`. `muster(p,at,fresh,cash)`
// puts a person on their feet at `at` for a new round, with refit().
// `hold(p,at)` keeps a person at their end during buy time.
export function sabotage3d(match,plan,{field,seed=961,muster=()=>{},hold=()=>{}}={}){
 const {state}=match,{players,zone}=state,random=sequence(seed^0x6d2b79f5),door=nodes.O
 // People keep the team they came with. Bots fill both to five.
 const size=[0,0]
 for(const p of players)if(!p.bot){p.team&=1;size[p.team]++}
 for(const p of players)if(p.bot){p.team=size[0]<rules.team?0:1;size[p.team]++}
 // The ring neither moves nor closes. Outside it hurts.
 Object.assign(zone,plan.zone,{phase:0,moving:false,until:Infinity,from:null,to:{...plan.zone}})
 state.stages[0].damage=rules.hurt
 state.teams=2;state.shops=[]
 const P=state.plant={round:0,phase:'over',clock:0,score:[0,0],attackers:random()<.5?0:1,streak:[0,0],sites:plan.sites,spawns:plan.spawns,
   charge:{x:0,y:0,z:0,carrier:null,planted:false,site:-1,node:null},progress:0,by:null,last:null,want:0,seen:-1,smoked:[false,false],final:null}
 let carrier=null,lying=null
 // Places to stand, made once so a bot can tell that its errand is the same.
 const spots=new Map()
 const cell=(x,z)=>{const q=field.center(field.closest(x,z));return {x:q.x,z:q.z}}
 const inside=id=>({...nodes[id],node:id})
 const keep=(key,make)=>{if(!spots.has(key))spots.set(key,make());return spots.get(key)}
 const around=(c,k,r)=>cell(c.x+Math.sin(k*2.4+1.1)*r,c.z+Math.cos(k*2.4+1.1)*r)
 // Where the k-th member of a side stands at site i. 0 is the site itself.
 const post=(i,k)=>keep(i+':'+k,()=>{
   const site=P.sites[i]
   return site.node?(k===0?inside(site.node):k===1?inside('G'):k===4?inside('D'):around(door,k,4+k)):k?around(site,k,4+k):{x:site.x,z:site.z}
 })
 // Where a bot goes for the charge: the node it lies at indoors, or its cell.
 const fetch=()=>lying??=(P.charge.node?inside(P.charge.node):cell(P.charge.x,P.charge.z))
 const nearest=p=>flat(p,P.sites[0])<=flat(p,P.sites[1])?0:1
 // Five places around each end, on clear ground.
 function spot(home,n){
   const a=n*Math.PI*.4,q={x:home.x+Math.sin(a)*2.4,z:home.z+Math.cos(a)*2.4}
   return field.walkable(q.x,q.z)&&field.direct(home,q)?q:{x:home.x,z:home.z}
 }
 // What a bot can carry into a fight, cheapest first, from the buy list.
 const wares=Object.values(goods).filter(([item])=>guns[item]&&!guns[item].side&&fits(item)).map(([item,,price])=>({item,price})).sort((a,b)=>a.price-b.price)
 const price=k=>goods[k]?.[2]??Infinity,worth=id=>wares.find(w=>w.item===id)?.price||0
 // A bot spends on a better weapon first, one that reaches across a site
 // when it can pay for it, keeping the price of a plate back when it can,
 // then on armor, a helmet and now and then something to throw.
 function shop(p){
   const all=wares.filter(w=>w.price<=p.cash&&w.price>=worth(p.gun)+100),long=all.filter(w=>guns[w.item].far>=REACH)
   const better=long.length?long:all,spare=better.filter(w=>p.cash-w.price>=price('plate'))
   const pool=(spare.length?spare:better).slice(-2),pick=pool[Math.floor(random()*pool.length)]
   if(pick){p.cash-=pick.price;p.gun=pick.item}
   while(p.armor<100&&p.cash>=price('plate')){p.cash-=price('plate');p.armor=Math.min(100,p.armor+50)}
   if(!p.helmet&&p.cash>=price('helmet')+100){p.cash-=price('helmet');p.helmet=true}
   for(const k of ['smoke','flash','frag'])if(!p[k]&&p.cash>=price(k)+250&&random()<.6){p.cash-=price(k);p[k]=1}
   if(!p.med&&p.cash>=price('med')+300){p.cash-=price('med');p.med=1}
 }
 // Somebody who left hands their place, and their money, to a bot.
 const enlist=p=>Object.assign(p,{cash:p.bag?.cash||0,smoke:0,flash:0,use:false})
 function gather(){
   const swap=P.round===rules.swap,fresh=!P.round||swap
   if(swap){P.attackers=1-P.attackers;P.streak=[0,0]}
   Object.assign(P,{round:P.round+1,phase:'buy',clock:rules.buy,progress:0,by:null,want:random()<.5?0:1,guess:random()<.5?0:1,seen:-1,smoked:[false,false]})
   state.loot.length=0;state.lootVersion++;state.bombs.length=0;state.clouds.length=0;state.blasts.length=0;state.burns.length=0
   state.alive=players.length
   const slot=[0,0],squad=[]
   for(const p of players){
     const attacking=p.team===P.attackers,n=slot[+attacking]++,at=spot(P.spawns[attacking?0:1],n),dead=p.hp<=0||fresh
     const here={x:at.x,y:field.ground(at.x,at.z),z:at.z,yaw:Math.atan2(zone.x-at.x,zone.z-at.z)}
     Object.assign(p,here,{hp:100,air:false,chute:false,boarded:false,speed:0,shot:null,down:0,duck:false,prone:false,use:false,struck:-99,slot:n})
     if(p.bot){
       Object.assign(p,{route:[],target:null,alert:null,goal:null,want:null,node:null,heal:0,wait:20,since:state.t,next:state.t+2+n,ride:null,trail:null})
       if(dead)Object.assign(p,{gun:'pistol',armor:0,helmet:false,frag:0,med:0,smoke:0,flash:0})
       if(fresh)p.cash=pay.start
       shop(p)
     }else muster(p,here,dead,fresh?pay.start:undefined)
     if(attacking)squad.push(p)
   }
   // The charge passes to the next attacker in turn.
   carrier=squad[(P.round-1)%squad.length]||null;lying=null
   P.charge={x:carrier?.x||0,y:carrier?.y||0,z:carrier?.z||0,carrier:carrier?.id??null,planted:false,site:-1,node:null}
 }
 // Every weapon in hand is issued one spare load as the round goes live.
 function issue(){
   for(const p of players)if(!p.bot&&p.bag&&p.hp>0){
     p.bag.ammo=Math.max(p.bag.ammo||0,guns.pistol.mag*3)
     for(const id of p.guns||[])if(guns[id]){const k=guns[id].ammo;p.bag[k]=Math.max(p.bag[k]||0,fill[k]||0)}
   }
 }
 function award(team,how){
   P.score[team]++
   for(const p of players){
     credit(p,p.team===team?pay.win:pay.loss+pay.streak*Math.min(pay.most,P.streak[p.team]))
     if(p.bot)Object.assign(p,{route:[],target:null,use:false})
   }
   P.streak[team]=0;P.streak[1-team]++
   Object.assign(P,{last:{team,how},progress:0,by:null,phase:'over',clock:rules.pause,final:P.score[team]>=rules.wins?team:null})
 }
 // The charge comes to rest where a bot can fetch it: at the nearest point of
 // the route through the furnished building, or in the middle of a clear cell.
 function rest(q){
   const c=P.charge
   carrier=null;lying=null;c.carrier=null
   let id=q.bot?q.node:null
   if(!id&&covers(q))for(const n of Object.values(nodes))if(n.id!=='O'&&(!id||Math.hypot(n.x-q.x,n.y-q.y,n.z-q.z)<Math.hypot(nodes[id].x-q.x,nodes[id].y-q.y,nodes[id].z-q.z)))id=n.id
   if(id)Object.assign(c,{x:nodes[id].x,y:nodes[id].y,z:nodes[id].z,node:id})
   else{const at=cell(q.x,q.z);Object.assign(c,{x:at.x,y:field.ground(at.x,at.z),z:at.z,node:null})}
 }
 const lob=(p,q,kind)=>{
   const n=flat(p,q)||1,k=.55+n/60
   match.toss(p,{x:p.x,y:p.y+1.5,z:p.z},{x:(q.x-p.x)/n*k,y:.62,z:(q.z-p.z)/n*k},kind)
 }
 // What a bot is about, before the fight in front of it. The carrier takes
 // the charge to the site its side chose and plants when nobody is in view,
 // when it has not been hit for a moment or when time is short. The other
 // attackers go with it, follow a person who carries, fetch a dropped charge
 // and guard a planted one. Four defenders hold the site their side guessed
 // and one watches the other; they turn to the one where rivals are seen and
 // converge on a planted charge, where the nearest two go in to defuse. True
 // means the decision is made here.
 function think(p,travel){
   p.use=false
   if(P.phase!=='live'&&P.phase!=='planted'){p.target=null;p.route=[];return true}
   const c=P.charge,t=p.target,attacking=p.team===P.attackers,k=p.slot||0,wing=1+k%4
   let goal,act=false,press=false
   if(attacking){
     if(c.planted)goal=post(c.site,wing)
     else if(carrier===p){
       const site=P.sites[P.want]
       goal=post(P.want,0)
       act=(site.node?p.node===site.node:flat(p,site)<1)&&(!t||state.t-p.struck>30||P.clock<rules.plant+80)
       press=P.clock<rules.plant+TICK*(flat(p,site)/3+4)
     }else if(!carrier){
       let first=p
       for(const q of players)if(q.bot&&q.hp>0&&q.team===p.team&&flat(q,c)<flat(first,c))first=q
       goal=first===p?fetch():post(P.want,wing)
       // A charge a few steps away is picked up before the fight goes on.
       press=first===p&&flat(p,c)<8
     }else if(!carrier.bot&&flat(carrier,P.sites[nearest(carrier)])>30){
       // Keep within a few metres of the person who carries.
       if(!p.trail||flat(p.trail,carrier)>10)p.trail=cell(carrier.x+(random()-.5)*8,carrier.z+(random()-.5)*8)
       goal=p.trail
     }else goal=post(P.want,wing)
   }else if(c.planted){
     let ahead=0
     for(const q of players)if(q!==p&&q.bot&&q.hp>0&&q.team===p.team&&flat(q,c)<flat(p,c))ahead++
     if(ahead<2){
       goal=fetch()
       act=(goal.node?p.node===goal.node:flat(p,goal)<1||near(p,c,rules.reach))&&(!P.by||P.by===p.id)&&(!t||P.clock<rules.defuse+60)
       press=P.clock<rules.defuse+40+TICK*flat(p,c)/3
     }else goal=post(c.site,wing)
   }else{
     // The first rival seen, the charge carried or a rival close to a site calls the others over.
     if(t&&(P.seen<0||t===carrier||flat(t,P.sites[nearest(t)])<26))P.seen=nearest(t)
     const site=P.seen>=0?(k===4?1-P.seen:P.seen):k===4?1-P.guess:P.guess
     goal=post(site,k===4?1:k)
   }
   if(act){p.use=true;p.route=[];p.wait=Math.max(p.wait||0,4);return true}
   // Something to throw, now and then: a flash at a rival in view, and one
   // smoke a side and round onto the site or the planted charge.
   if(!p.node&&p.flash&&t&&flat(p,t)>9&&flat(p,t)<24&&random()<.1){p.flash--;p.wait=Math.max(p.wait||0,12);lob(p,t,'flash')}
   if(!p.node&&p.smoke&&!P.smoked[p.team]&&(attacking?!c.planted&&carrier:c.planted)){
     const at=attacking?P.sites[P.want].node?door:P.sites[P.want]:c.node?door:c,d=flat(p,at)
     if(d>10&&d<26&&random()<.3){p.smoke--;P.smoked[p.team]=true;lob(p,at,'smoke')}
   }
   // A rival close by comes first, and so does any rival for a bot at its post. One farther off is fought on the way.
   const there=goal.node?p.node===goal.node:flat(p,goal)<1.5
   if(t&&!press&&(there||flat(p,t)<16))return false
   if(!t&&p.hp<60&&p.med&&!p.heal){p.heal=TICK*3;if(!p.node)p.route=[];return true}
   if(p.heal)return true
   if(goal.node?p.node===goal.node:flat(p,goal)<1){
     p.route=[]
     // Face the way the other side comes from.
     const from=P.spawns[attacking?1:0]
     if(!t&&!p.node)p.yaw=Math.atan2(from.x-p.x,from.z-p.z)
   }else if(!p.route.length||p.goal!==goal)travel(p,goal)
   return true
 }
 function step(){
   for(const p of players)if(p.bot&&p.cash===undefined)enlist(p)
   // The pistol is nobody's to take, and an empty case is no case.
   for(let i=state.loot.length-1;i>=0;i--){
     const c=state.loot[i]
     if(c.stock.pistol){delete c.stock.pistol;state.lootVersion++}
     if(!Object.keys(c.stock).length){state.loot.splice(i,1);state.lootVersion++}
   }
   if(P.phase==='over'){
     if(--P.clock>0)return
     if(P.final===null)return gather()
     state.places[P.final]=1;state.places[1-P.final]=2;state.winner=P.final
     return
   }
   if(P.phase==='buy'){
     for(const p of players)if(!p.bot&&p.hp>0){const at=leash(P,p);if(at)hold(p,at)}
     if(--P.clock<=0){P.phase='live';P.clock=rules.round;issue()}
     return
   }
   const c=P.charge,alive=[0,0]
   for(const p of players)if(p.hp>0)alive[+(p.team===P.attackers)]++
   if(!c.planted){
     // Any attacker who walks over a dropped charge takes it.
     if(!carrier)for(const p of players)if(p.hp>0&&p.team===P.attackers&&!p.air&&(p.bot&&c.node?p.node===c.node:near(p,c,rules.pickup))){carrier=p;lying=null;break}
     if(carrier)Object.assign(c,{x:carrier.x,y:carrier.y,z:carrier.z,node:null})
     c.carrier=carrier?carrier.id:null
     // Bots make for the site a person carries the charge toward.
     if(carrier&&!carrier.bot&&flat(carrier,P.sites[nearest(carrier)])<=30)P.want=nearest(carrier)
   }
   // A bot decides in think(). A person holds Use, nearly still, where it counts.
   // Whoever already holds the action keeps it. A new hand starts from zero.
   const able=p=>p.hp>0&&p.use&&(p.bot||!p.air&&!p.ride&&(p.speed||0)<2.2&&!!usable(P,p))
   const actor=players.find(p=>p.id===P.by&&able(p))||players.find(able)
   if(actor){
     if(P.by!==actor.id){P.by=actor.id;P.progress=0}
     if(++P.progress>=(c.planted?rules.defuse:rules.plant)){
       if(c.planted){credit(actor,pay.defuse);return award(1-P.attackers,'defused')}
       const site=Math.max(0,actor.bot?P.want:siteAt(P,actor))
       Object.assign(c,{planted:true,carrier:null,x:actor.x,y:actor.y,z:actor.z,site,node:P.sites[site].node||null})
       carrier=null;lying=null
       Object.assign(P,{phase:'planted',clock:rules.fuse+1,progress:0,by:null})
       credit(actor,pay.plant)
     }
   }else{P.progress=0;P.by=null}
   if(c.planted){
     // Eliminating the attackers is not enough once the fuse is running.
     if(!--P.clock){state.blasts.unshift({x:c.x,y:c.y,z:c.z,t:state.t});state.blasts.length=Math.min(4,state.blasts.length);award(P.attackers,'detonated')}
     else if(!alive[0])award(P.attackers,'eliminated')
   }else if(!alive[1])award(1-P.attackers,'eliminated')
   else if(!alive[0])award(P.attackers,'eliminated')
   else if(!--P.clock)award(1-P.attackers,'time')
 }
 match.govern({
   think,step,
   // Nobody is hurt during buy time or between rounds. A hit interrupts planting. Defusing continues under fire.
   spare(q,by){
     if(P.phase==='buy'||P.phase==='over')return true
     if(by&&by!==q&&by.team!==q.team&&q.hp>0){
       q.struck=state.t
       if(P.by===q.id&&!P.charge.planted)P.progress=0
     }
     return false
   },
   // A fall is final for the round and never ends the match. Money stays with its owner, and the charge stays where its carrier fell.
   fell(q,by){
     const c=state.loot.at(-1)
     if(c&&c.x===q.x&&c.z===q.z&&c.stock.cash){delete c.stock.cash;state.lootVersion++}
     if(by&&by.bot&&by!==q&&by.team!==q.team)credit(by,pay.kill)
     q.use=false
     if(carrier===q)rest(q)
     return true
   }
 })
 gather()
 return {plan:P,carrier:()=>carrier}
}
