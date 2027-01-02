// Skirmish: a timed points match with respawns on a compact part of a
// district. Free for all sets everyone against everyone; Team deathmatch
// sets two sides against each other. These are the rules for offline play
// and the room server, on top of the district match in royale.js, which still
// owns movement, bots' aim, damage and grenades. Durations are 20 Hz ticks,
// distances are metres.
import {guns,order} from './arsenal.js'
const TICK=20
export const modes={FFA3D:{title:'Free for all',team:false},TDM3D:{title:'Team deathmatch',team:true}}
export const ids=Object.keys(modes),known=mode=>ids.includes(mode)
// Ten places. The match lasts `minutes[i]` minutes, five unless chosen.
// `ready` runs before the clock starts and nobody can be hurt in it. After a
// fall a player waits `wait`, then stands `guard` long without being hurt,
// or until they fire. A side level on points at the end plays up to `extra`
// more for the next point. A fall outside the area or to one's own grenade
// within `claim` of a rival's hit is that rival's point. A case is stocked
// again `cases` after it was taken from. Outside the area costs `hurt` a second.
export const rules={seats:10,minutes:[3,5,8],length:5,ready:TICK*3,wait:TICK*4,guard:TICK*3,extra:TICK*45,claim:TICK*10,cases:TICK*20,hurt:6,
 // A spawn point is safe when no rival stands within `far` of it or sees it:
 // faces it within `fov` to either side from within `view`, with nothing in
 // between. One with a rival within `near` is no better than one in sight.
 // One used in the last `reuse`, or with somebody within `clear` of it, comes last.
 far:26,near:12,view:90,fov:80*Math.PI/180,reuse:TICK*3,clear:3,
 // Bots make for the leader as if `bias` nearer, and whoever leads holds their ground for the last `late`.
 bias:18,late:TICK*20}
// What everybody stands up with: the carbine, the pistol and the knife, one
// plate on, two bandages and a grenade. Bots get the same as they can carry it.
export const issue={gun:'carbine',ammo:96,armor:50,bandage:2,frag:1}
export const phases=['ready','live','extra','over']
// What royale() is asked for: every place alone on its team until the sides
// are set below, no cases, no aircraft, and a fall that is never a knockdown.
export const setup=(count=rules.seats)=>({count,size:1,crates:0,home:false,plane:null})
// What lies on the map and comes back: a weapon with a load for it, or armor and first aid.
export const stocks=[{assault:1,ammo:48},{plate:2,med:1},{dmr:1,heavy:15},{smg:1,ammo:48,bandage:2},{lmg:1,ammo:96},{frag:1,smoke:1,plate:1},{shotgun:1,shell:12},{battle:1,heavy:20},{plate:2,bandage:2},{scout:1,heavy:10}]
// How a bot values a weapon, as royale.js does for the ones above.
const worth={carbine:1,smg:1,shotgun:1,assault:2,dmr:2,lmg:2,battle:2,scout:2}
const flat=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
// The mode's own sequences. Seeds of one evening follow one another, and the
// first numbers of neighbouring seeds lie close together: two are passed over.
const sequence=seed=>{let s=seed>>>0;const next=()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296);next();next();return next}
// The play area grows with the number of players.
export const radius=count=>Math.min(96,Math.max(46,34+4*count))
// Where the play area, the spawn points and the cases are in one district,
// for one seed and number of players. Of sixteen seeded centres the one is
// kept whose circle is nearest to three fifths open ground. Every point lies
// on ground that can be walked to from the centre without leaving the circle.
export function layout(field,seed,count=rules.seats){
 const random=sequence(seed^0x27d4eb2f),r=radius(count),span=2*field.half/field.size,limit=Math.min(80,field.half-r-24)
 const cells=Math.PI*(r-6)**2/field.size**2
 function reach(c){
   const start=field.closest(c.x,c.z),seen=new Set([start]),list=[field.center(start)]
   for(let n=0;n<list.length;n++){
     const at=list[n]
     for(const [u,v] of [[1,0],[-1,0],[0,1],[0,-1]]){
       const p={x:at.x+u*field.size,z:at.z+v*field.size},k=Math.round((p.x+field.half)/field.size-.5)+Math.round((p.z+field.half)/field.size-.5)*span
       if(seen.has(k)||flat(p,c)>r-6||!field.walkable(p.x,p.z))continue
       seen.add(k);list.push(p)
     }
   }
   return list
 }
 let best=null,least=Infinity
 for(let i=0;i<16;i++){
   let c=null
   for(let k=0;k<40&&!c;k++){const p=field.center(field.open[Math.floor(random()*field.open.length)]);if(Math.hypot(p.x,p.z)<=limit)c=p}
   c??=field.center(field.closest(0,0))
   const ground=reach(c),fault=Math.abs(ground.length/cells-.6)
   if(fault<least){least=fault;best={c,ground}}
 }
 const {c,ground}=best
 // Points spread as far from one another as the ground allows.
 function spread(pool,n,first,gap){
   const list=[first],near=pool.map(p=>flat(p,first))
   while(list.length<n){
     let far=-1,at=-1
     for(let i=0;i<pool.length;i++)if(near[i]>far){far=near[i];at=i}
     if(far<gap)break
     const p=pool[at];list.push(p)
     for(let i=0;i<pool.length;i++)near[i]=Math.min(near[i],flat(pool[i],p))
   }
   return list
 }
 // A spawn point has clear ground on every side.
 const roomy=p=>[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]].every(([u,v])=>field.walkable(p.x+u*field.size,p.z+v*field.size))
 const inner=ground.filter(p=>flat(p,c)<=r-10&&roomy(p))
 // And it is sheltered: of twelve lines of 40 m around it, few are clear. The more open two thirds are passed over.
 const eye=p=>({x:p.x,y:field.ground(p.x,p.z)+1.5,z:p.z})
 const clear=p=>{let n=0;for(let k=0;k<12;k++){const a=k*Math.PI/6,q={x:p.x+Math.sin(a)*40,z:p.z+Math.cos(a)*40};if(field.sight(eye(p),eye(q)))n++}return n}
 const shelter=inner.map(p=>[clear(p),p]).sort((a,b)=>a[0]-b[0]).slice(0,Math.max(count*4,Math.ceil(inner.length/3))).map(v=>v[1])
 const pool=shelter.length>=count?shelter:ground
 const spawns=spread(pool,Math.max(12,count+6),pool[Math.floor(random()*pool.length)],8)
 const middle=ground.filter(p=>flat(p,c)<=r-14&&spawns.every(s=>flat(s,p)>=7)),open=middle.length?middle:ground
 const pads=spread(open,Math.min(10,Math.max(4,Math.round(count*.7))),open.reduce((a,b)=>flat(b,c)<flat(a,c)?b:a),9)
 // Two sides start at opposite ends of one line through the centre.
 return {zone:{x:c.x,z:c.z,r},spawns:spawns.map(p=>({x:p.x,z:p.z})),pads:pads.map(p=>({x:p.x,z:p.z})),turn:random()*Math.PI*2}
}
// A person's gear each time they stand up.
export function kit(s){
 const b=s.bag
 for(const k of Object.keys(b))b[k]=0
 Object.assign(b,{ammo:issue.ammo,bandage:issue.bandage,frag:issue.frag})
 Object.assign(s,{hp:100,armor:issue.armor,eliminated:false,down:0,heal:0,cure:0,boost:0,reload:0,cool:0,kick:0,aim:false,
   slot:0,g0:order.indexOf(issue.gun),g1:0,main:0,mag:guns[issue.gun].mag,spare:0,side:guns.pistol.mag,sg:order.indexOf('pistol')})
}
// Everybody, best first: more points, then whoever reached them first, then
// more damage dealt, then the earlier seat. The numbers are seats.
export const table=(P,players)=>players.map(p=>p.n).sort((a,b)=>P.points[b]-P.points[a]||P.stamp[a]-P.stamp[b]||(players[b].dealt||0)-(players[a].dealt||0)||a-b)
// Both sides' points, and the side ahead by the same rule.
export function sides(P,players){
 const score=[0,0],last=[0,0],dealt=[0,0]
 for(const p of players){score[p.team]+=P.points[p.n];last[p.team]=Math.max(last[p.team],P.stamp[p.n]);dealt[p.team]+=p.dealt||0}
 return {score,first:score[0]!==score[1]?+(score[1]>score[0]):last[0]!==last[1]?+(last[1]<last[0]):+(dealt[1]>dealt[0])}
}
// True while the best two, or the two sides, are level on points.
export function level(P,players){
 if(P.team){const {score}=sides(P,players);return score[0]===score[1]}
 const [a,b]=table(P,players)
 return b!==undefined&&P.points[a]===P.points[b]
}
// True when `q` faces the point `s`: it lies within `fov` of where they look.
export const faces=(q,s)=>{const x=s.x-q.x,z=s.z-q.z,d=Math.hypot(x,z);return d<1||(x*Math.sin(q.yaw||0)+z*Math.cos(q.yaw||0))/d>=Math.cos(rules.fov)}
// Which spawn point `p` comes back at: one no living rival sees and none
// stands within `far` of, where there is such a point. A team then takes the
// one nearest a team mate, and anyone alone one of them by lot. Failing that,
// an unseen point with nobody within `near`, the farthest from any rival;
// and where every point is seen or has a rival beside it, the farthest from
// any rival. `sight(point,rival)` tells whether the rival can see the point.
export function choose(spawns,p,players,{sight=()=>false,t=0,used=[],random=()=>0,team=false}={}){
 const rivals=players.filter(q=>q!==p&&q.hp>0&&q.team!==p.team),mates=team?players.filter(q=>q!==p&&q.hp>0&&q.team===p.team):[]
 let best=-1,grade=Infinity,value=-Infinity,ties=0
 for(const [i,s] of spawns.entries()){
   let near=Infinity,seen=false
   for(const q of rivals){
     const d=flat(s,q)
     if(d<near)near=d
     if(!seen&&d<=rules.view&&sight(s,q))seen=true
   }
   const busy=t-(used[i]??-1e9)<rules.reuse||players.some(q=>q!==p&&q.hp>0&&flat(s,q)<rules.clear)
   const g=busy?3:seen||near<rules.near?2:near<rules.far?1:0,v=g?near:mates.length?-Math.min(...mates.map(q=>flat(s,q))):0
   if(g<grade||g===grade&&v>value){best=i;grade=g;value=v;ties=1}
   else if(g===grade&&v===value&&random()<1/++ties)best=i
 }
 return best
}
// The part of a room snapshot this mode adds, for one viewer: the clock, and
// for every seat its points, when they were reached, and how long its wait or
// its protection still runs. The last number is who eliminated the viewer.
export function wire(state,me){
 const P=state.bout,t=state.t,left=list=>list.map(v=>v>t?v-t:0)
 return [ids.indexOf(P.mode),phases.indexOf(P.phase),P.clock,P.length,[...P.points],[...P.stamp],left(P.back),left(P.guard),P.by[me.n]]
}
export function unwire([mode,phase,clock,length,points,stamp,back,guard,by],t=0){
 const at=list=>list.map(v=>v?v+t:0)
 return {mode:ids[mode],team:modes[ids[mode]].team,phase:phases[phase],clock,length,points,stamp,back:at(back),guard:at(guard),watch:by}
}
// Start the match on one made with `setup`. `muster(p,at)` puts a person on
// their feet at `at`, with kit().
export function skirmish(match,plan,{field,seed=961,mode=ids[0],minutes=rules.length,muster=()=>{}}={}){
 const {state}=match,{players,zone}=state,random=sequence(seed^0x165667b1),team=modes[mode].team,count=players.length
 if(team){
   // People keep the side they came with. Bots fill both evenly.
   const size=[0,0],half=Math.ceil(count/2)
   for(const p of players)if(!p.bot){p.team&=1;size[p.team]++}
   for(const p of players)if(p.bot){p.team=size[0]<half?0:1;size[p.team]++}
 }else for(const p of players)p.team=p.n
 // The circle neither moves nor closes. Outside it hurts.
 Object.assign(zone,plan.zone,{phase:0,moving:false,until:Infinity,from:null,to:{...plan.zone}})
 state.stages[0].damage=rules.hurt
 state.teams=team?2:count;state.shops=[];state.loot.length=0;state.lootVersion++
 const none=v=>Array(count).fill(v)
 const P=state.bout={mode,team,phase:'ready',clock:rules.ready,length:Math.round(minutes*60*TICK),points:none(0),stamp:none(0),back:none(0),guard:none(0),by:none(-1),serial:0}
 const born=none(0),hitBy=none(-1),hitAt=none(-1e9),used=[],home={x:zone.x,z:zone.z}
 const spawns=plan.spawns.map(s=>({x:s.x,y:field.ground(s.x,s.z),z:s.z}))
 const sight=(s,q)=>faces(q,s)&&field.sight({x:s.x,y:s.y+1.5,z:s.z},{x:q.x,y:q.y+1.5,z:q.z},state.doors)
 // On their feet at a spawn point, with the kit.
 function stand(p,i,safe){
   const at=spawns[i]
   used[i]=state.t
   if(p.hp<=0)state.alive++
   const here={x:at.x,y:at.y,z:at.z,yaw:Math.atan2(zone.x-at.x,zone.z-at.z)}
   Object.assign(p,here,{hp:100,air:false,chute:false,boarded:false,speed:0,shot:null,down:0,duck:false,prone:false})
   if(p.bot)Object.assign(p,{route:[],target:null,alert:null,goal:null,want:null,node:null,den:null,heal:0,wait:20,since:state.t,next:state.t+2+p.n%7,ride:null,hunt:null,passed:-1,
     gun:issue.gun,armor:issue.armor,helmet:false,frag:issue.frag,med:1})
   else muster(p,here)
   P.back[p.n]=0;born[p.n]=state.t;P.guard[p.n]=safe?state.t+rules.guard:0
 }
 const revive=p=>stand(p,choose(spawns,p,players,{sight,t:state.t,used,random,team}),true)
 // The start: two sides at opposite ends of one line, or everybody as far apart as the ground allows.
 {
   const rank=spawns.map((s,i)=>i),ux=Math.sin(plan.turn),uz=Math.cos(plan.turn),along=i=>(spawns[i].x-zone.x)*ux+(spawns[i].z-zone.z)*uz
   if(team)rank.sort((a,b)=>along(a)-along(b))
   else for(let i=Math.min(count,rank.length)-1;i>0;i--){const k=Math.floor(random()*(i+1));[rank[i],rank[k]]=[rank[k],rank[i]]}
   const next=[0,0]
   for(const p of players){
     const k=(team?next[p.team]++:next[0]++)%rank.length
     stand(p,rank[team&&p.team?rank.length-1-k:k],false)
   }
   used.length=0
 }
 // Cases on the map. One that was taken from is stocked again after a while.
 let caseId=0
 const pads=plan.pads.map((at,i)=>({x:at.x,y:field.ground(at.x,at.z),z:at.z,stock:stocks[i%stocks.length],box:null,due:0,full:false}))
 const same=(a,b)=>{const keys=Object.keys(a);return keys.length===Object.keys(b).length&&keys.every(k=>a[k]===b[k])}
 function restock(){
   for(const [i,pad] of pads.entries()){
     pad.full=!!pad.box&&state.loot.includes(pad.box)&&same(pad.box.stock,pad.stock)
     if(pad.full)continue
     if(!pad.due&&pad.box){pad.due=state.t+rules.cases;continue}
     if(state.t<pad.due)continue
     const old=state.loot.indexOf(pad.box)
     if(old>=0)state.loot.splice(old,1)
     pad.box={id:5e5+ ++caseId,x:pad.x,y:pad.y,z:pad.z,stock:{...pad.stock},pad:i+1};pad.due=0;pad.full=true
     state.loot.push(pad.box);state.lootVersion++
   }
 }
 restock()
 function score(p,d){
   const next=Math.max(0,P.points[p.n]+d)
   if(next!==P.points[p.n]){P.points[p.n]=next;P.stamp[p.n]=++P.serial}
 }
 const fired=p=>{if(p)P.guard[p.n]=0}
 // Throwing and a knife stroke end the protection like a shot does.
 const {toss,slash}=match
 match.toss=(p,...rest)=>{fired(p);return toss(p,...rest)}
 match.slash=(p,...rest)=>{fired(p);return slash(p,...rest)}
 function finish(){
   Object.assign(P,{phase:'over',clock:0})
   if(team){const {first}=sides(P,players);state.places[first]=1;state.places[1-first]=2;state.winner=first;return}
   const list=table(P,players)
   for(const [i,n] of list.entries())state.places[players[n].team]=i+1
   state.winner=players[list[0]].team
 }
 // What a bot is about when nobody is in front of it. It heals, fetches a
 // case close by that it can use, and otherwise goes for the nearest rival,
 // the leader a little sooner than the others. On a team it first closes up
 // with a team mate. Whoever leads as the clock runs out holds their ground.
 // True means the decision is made here; the fight in view is royale's.
 function think(p,travel){
   if(P.phase==='ready'||P.phase==='over'){p.target=null;p.route=[];return true}
   if(flat(p,zone)>zone.r-3){if(!p.route.length||p.goal!==home)travel(p,home);return true}
   if(p.target)return false
   if(p.hp<60&&p.med&&!p.heal){p.heal=TICK*3;p.route=[];return true}
   if(p.heal)return true
   const go=goal=>{if(!p.route.length||p.goal!==goal)travel(p,goal)}
   let pad=null,gap=36
   for(const [i,c] of pads.entries()){
     const d=flat(p,c)
     if(!c.full||i===p.passed||d>=gap||!(p.armor<=50&&c.stock.plate||p.med<2&&c.stock.med||Object.keys(c.stock).some(k=>worth[k]>(worth[p.gun]||1))))continue
     // Standing on it and still wanting: it has nothing this bot takes.
     if(d<1.5){p.passed=i;continue}
     pad=c;gap=d
   }
   if(pad){go(pad);return true}
   const lead=table(P,players)[0],ahead=team?(s=>s.score[p.team]>s.score[1-p.team])(sides(P,players)):lead===p.n&&P.points[lead]>0
   if(P.phase==='live'&&P.clock<rules.late&&ahead){p.route=[];return true}
   let foe=null,least=Infinity,mate=null,close=Infinity
   for(const q of players){
     if(q===p||q.hp<=0)continue
     const d=flat(p,q)
     if(q.team===p.team){if(d<close){close=d;mate=q}}
     else if(P.guard[q.n]<=state.t&&d-(!team&&q.n===lead&&P.points[lead]>0?rules.bias:0)<least){least=d-(!team&&q.n===lead&&P.points[lead]>0?rules.bias:0);foe=q}
   }
   const to=mate&&close>30?mate:foe
   if(!to){p.route=[];return true}
   // A way that cannot be found is not asked for again at once.
   if(p.hunt&&p.goal===p.hunt&&!p.route.length&&flat(p,p.hunt)>6&&state.t<p.hunt.until)return true
   if(!p.hunt||p.hunt.q!==to||flat(p.hunt,to)>10||!p.route.length){
     p.hunt={x:to.x,z:to.z,q:to,until:state.t+TICK*3}
     travel(p,p.hunt)
   }
   return true
 }
 function step(){
   // Nothing is bought here: what an elimination pays is not kept.
   for(const p of players){if(p.bag?.cash)p.bag.cash=0;if(p.bot&&p.cash)p.cash=0}
   if(P.phase==='ready'){
     if(--P.clock<=0)Object.assign(P,{phase:'live',clock:P.length})
     return
   }
   for(const p of players){
     if(p.hp<=0){
       // Somebody who left while they were out comes back as a bot.
       if(!P.back[p.n])P.back[p.n]=state.t+rules.wait
       if(state.t>=P.back[p.n])revive(p)
     }else if(P.guard[p.n]>state.t&&p.shot&&p.shot.t>born[p.n])P.guard[p.n]=0
   }
   restock()
   if(P.phase==='live'){
     if(--P.clock>0)return
     if(level(P,players))Object.assign(P,{phase:'extra',clock:rules.extra})
     else finish()
   }else if(!level(P,players)||--P.clock<=0)finish()
 }
 match.govern({
   think,step,
   // Nobody is hurt before the clock starts or while their protection runs. Hurting somebody ends one's own.
   spare(q,by){
     if(P.phase==='ready'||P.phase==='over')return true
     if(by&&by!==q)fired(by)
     if(P.guard[q.n]>state.t)return true
     if(by&&by!==q&&by.team!==q.team&&q.hp>0){hitBy[q.n]=by.n;hitAt[q.n]=state.t}
     return false
   },
   // A fall is a point for whoever made it and never ends the match. Nothing is left where somebody fell.
   fell(q,by){
     const c=state.loot.at(-1)
     if(c&&!c.pad&&c.x===q.x&&c.z===q.z){state.loot.pop();state.lootVersion++}
     let scorer=by&&by!==q?by:null
     // royale.js counted a fall to one's own grenade as an elimination.
     if(by===q)q.kills--
     if(!scorer){
       const r=players[hitBy[q.n]]
       if(r&&r!==q&&r.team!==q.team&&state.t-hitAt[q.n]<=rules.claim){scorer=r;r.kills++}
     }
     if(scorer)score(scorer,1);else score(q,-1)
     hitBy[q.n]=-1
     Object.assign(q,{hunt:null})
     P.back[q.n]=state.t+rules.wait;P.guard[q.n]=0;P.by[q.n]=scorer?scorer.n:-1
     return true
   }
 })
 return {plan:P,pads,fired,
   // A bot's place for a person who arrives late: the one they left, else on
   // the side with fewer people the bot with the fewest points.
   seat(id){
     let best=null,least=Infinity
     for(const p of players)if(p.bot){
       if(p.id===id)return p
       const value=(team?players.filter(q=>!q.bot&&q.team===p.team).length:0)*1e6+P.points[p.n]
       if(value<least){least=value;best=p}
     }
     return best
   },
   // The person takes the place, its points included, and stands up at a spawn point.
   admit(p,id){
     if(!p?.bot||state.winner!==null)return false
     for(const k of ['route','target','alert','goal','want','hunt','follow','land','lean'])delete p[k]
     Object.assign(p,{id,bot:false,ride:null,node:null,den:null})
     revive(p)
     return true
   }
 }
}
