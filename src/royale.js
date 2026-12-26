// District battle royale at 20 Hz. The player moves in the 60 Hz physics
// simulation and is mirrored here with sync(). Everything else is owned here.
const TICK=20
export const rings=[
 {wait:50,shrink:35,r:165,damage:1},{wait:35,shrink:30,r:95,damage:2},{wait:28,shrink:25,r:50,damage:4},
 {wait:20,shrink:20,r:22,damage:7},{wait:15,shrink:25,r:0,damage:12}
]
export const names=['Rami','Nour','Karim','Yara','Ziad','Maya','Fadi','Rana','Tarek','Lama','Jad','Hala','Samir','Dana','Walid','Rita','Omar','Joelle','Hadi','Carla','Bilal','Mira','Elie','Sara','Nabil','Tala','Marwan','Zeina','Ghassan']
const levels=[{think:14,range:48,aim:.22,wait:22,react:24},{think:10,range:62,aim:.32,wait:16,react:15},{think:7,range:78,aim:.44,wait:12,react:9}]
export const kit={size:c=>Object.values(c.stock).reduce((a,b)=>a+b,0)}
const flat=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
export function royale({field,count=20,skill=1,seed=961,crates=70,see=()=>false,hurt=()=>{}}){
 let serial=seed
 const random=()=>((serial=Math.imul(serial,1664525)+1013904223>>>0)/4294967296)
 const level=levels[skill],pick=list=>list[Math.floor(random()*list.length)]
 const anywhere=()=>field.center(pick(field.open))
 const loot=[],players=[]
 function crate(x,z,stock){loot.push({x,y:field.ground(x,z),z,stock})}
 for(let tries=0;loot.length<crates&&tries<4000;tries++){
   const p=anywhere(),gap=tries<2000?20:8
   if(loot.some(c=>flat(c,p)<gap))continue
   const stock={ammo:24+24*Math.floor(random()*3)}
   if(random()<.55)stock.plate=1+Math.floor(random()*2)
   if(random()<.5)stock.med=1+Math.floor(random()*2)
   if(random()<.24)stock.optic=1
   if(random()<.24)stock.grip=1
   crate(p.x,p.z,stock)
 }
 function within(c,r){
   for(let i=0;i<60;i++){
     const p=anywhere()
     if(flat(p,c)<=r)return p
   }
   return field.center(field.closest(c.x,c.z))
 }
 const you={id:'You',x:0,y:0,z:0,hp:100,kills:0,air:true,speed:0,yaw:0,duck:false,ride:false}
 for(let i=0;i<count-1;i++){
   const land=random()<.6&&loot.length?pick(loot):anywhere()
   const spot=field.center(field.closest(land.x,land.z))
   const angle=random()*Math.PI*2,top=field.ground(spot.x,spot.z)+150+random()*45
   players.push({id:names[i%names.length],n:i,...spot,y:top,top,land:spot,lean:{x:60*Math.cos(angle),z:60*Math.sin(angle)},
     hp:100,armor:0,med:1,air:true,chute:false,kills:0,yaw:angle,speed:0,shot:null,wait:30,route:[],next:i%level.think,heal:0,target:null,since:0})
 }
 const zone={x:0,z:0,r:310,phase:0,moving:false,until:TICK*rings[0].wait,from:null,to:null}
 function plan(){
   const r=rings[zone.phase].r
   let to=null
   // Every new circle sits wholly inside the current one, on open ground.
   for(let i=0;i<200&&!to;i++){
     const p=anywhere()
     if(flat(p,zone)<=Math.max(0,Math.min(zone.r-r,190-Math.min(r,120))))to=p
   }
   to??={x:zone.x,z:zone.z}
   zone.from={x:zone.x,z:zone.z,r:zone.r};zone.to={x:to.x,z:to.z,r}
 }
 plan()
 const state={t:0,you,players,loot,zone,alive:count,place:null,events:[]}
 const event=(by,id)=>{state.events.unshift({by,id,t:state.t});state.events.length=Math.min(5,state.events.length)}
 function fall(q,by){
   q.hp=0;q.route=[];q.shot=null
   if(by)by.kills++
   state.alive--;event(by?.id||'Zone',q.id)
   if(!q.air)crate(q.x,q.z,{ammo:48,...(q.med?{med:q.med}:{}),...(q.armor>20?{plate:1}:{})})
   if(state.alive===1&&you.hp>0)state.place=1
 }
 function wound(q,n,by){
   if(q.hp<=0||q.air||state.place)return false
   const shield=Math.min(q.armor,Math.ceil(n*.65))
   q.armor-=shield;q.hp=Math.max(0,q.hp-n+shield);q.heal=0
   if(by&&by!==q.target){q.alert=by;q.next=Math.min(q.next,state.t+4)}
   if(!q.hp)fall(q,by)
   return true
 }
 function strike(n,by){
   if(you.hp<=0||state.place)return
   you.hp=hurt(n,by)
   if(you.hp<=0)lose(by)
 }
 function lose(by){
   you.hp=0;state.place=state.alive;state.alive--;event(by?.id||'Zone','You')
   if(by)by.kills++
 }
 const eye=p=>({x:p.x,y:p.y+1.5,z:p.z})
 function visible(p,q){
   if(q.hp<=0||q.air)return false
   const range=level.range*(q.duck?.6:q.ride?1.4:1)
   if(flat(p,q)>range)return false
   return q===you?see(p):field.sight(eye(p),eye(q))
 }
 // A closed ring has no safe point, even at its exact center.
 const inside=(p,c,margin=0)=>c.r>0&&flat(p,c)<=c.r-margin
 let budget=0
 function travel(p,goal){
   if(!goal||!budget)return
   budget--;p.route=field.path(p,goal);p.goal=goal
 }
 function think(p){
   const nearby=[]
   for(const q of [you,...players])if(q!==p&&q.hp>0&&!q.air){
     const d=flat(p,q)
     if(d<level.range*1.4)nearby.push([d,q])
   }
   nearby.sort((a,b)=>a[0]-b[0])
   const seen=p.alert&&visible(p,p.alert)?p.alert:nearby.slice(0,3).find(([,q])=>visible(p,q))?.[1]||null
   if(p.alert&&!seen&&p.alert.hp>0){p.yaw=Math.atan2(p.alert.x-p.x,p.alert.z-p.z)}
   p.alert=null
   if(seen!==p.target){p.target=seen;p.since=state.t}
   const {to}=zone,late=zone.moving||zone.until-state.t<TICK*18
   const outside=!inside(p,zone,2)||late&&!inside(p,to,Math.min(4,to.r/2))
   if(outside){
     // Refresh when the old destination misses the new circle.
     if(!p.route.length&&flat(p,to)>.1||p.goal&&flat(p.goal,to)>Math.max(2,to.r))travel(p,to.r<4?to:within(to,to.r*.8))
     return
   }
   if(p.target){
     p.heal=0
     const d=flat(p,p.target)
     // Close in, hold, then sidestep so a still player can still lose sight.
     if(d>level.range*.55){if(!p.route.length)travel(p,p.target)}
     else if(p.route.length&&random()<.5)p.route=[]
     else if(!p.route.length&&random()<.45){
       const a=p.yaw+(random()<.5?1:-1)*Math.PI/2,s={x:p.x+Math.sin(a)*5,z:p.z+Math.cos(a)*5}
       if(field.direct(p,s))p.route=[s]
     }
     return
   }
   if(p.hp<60&&p.med&&!p.heal){p.heal=TICK*3;p.route=[];return}
   if(p.heal||p.route.length)return
   let best=null,gap=70
   if(p.armor<50||p.med<2)for(const c of loot){
     const d=flat(p,c)
     if(d<gap&&(c.stock.plate||c.stock.med)&&inside(c,zone)){best=c;gap=d}
   }
   travel(p,best||(to.r<4?within(zone,Math.max(6,zone.r)):within(to,to.r)))
 }
 function search(p){
   for(let i=loot.length-1;i>=0;i--){
     const c=loot[i]
     if(flat(p,c)>2.6)continue
     if(c.stock.plate&&p.armor<=50){c.stock.plate--;p.armor+=50}
     if(c.stock.med&&p.med<4){c.stock.med--;p.med++}
     if(!kit.size(c))loot.splice(i,1)
   }
 }
 function shoot(p){
   const q=p.target
   if(!q||p.heal||p.wait||state.t-p.since<level.react||!visible(p,q))return
   p.wait=level.wait+Math.floor(random()*level.wait*.6)
   const d=flat(p,q)
   const chance=level.aim*Math.max(.18,1.2-d/85)*(q.speed>5?.6:q.speed>1?.8:1)*(q.duck?.8:1)*(p.speed>1?.75:1)
   const hit=random()<chance,off=hit?0:1.1
   p.shot={x:q.x+off*(random()-.5)*2,y:(q===you?q.y:q.y+1.1)+(hit?0:.4+random()*.5),z:q.z+off*(random()-.5)*2,t:state.t,hit}
   if(!hit)return
   const damage=10+Math.floor(random()*7)
   if(q===you)strike(q.ride?Math.ceil(damage/2):damage,p)
   else wound(q,damage,p)
 }
 function move(p){
   if(p.air){
     const height=p.y-field.ground(p.land.x,p.land.z)
     p.chute=height<48
     p.y-=(p.chute?7:25)/TICK
     const t=Math.max(0,(height-2)/(p.top-field.ground(p.land.x,p.land.z)))
     p.x=p.land.x+p.lean.x*t;p.z=p.land.z+p.lean.z*t
     if(height<=.5){Object.assign(p,p.land,{y:field.ground(p.land.x,p.land.z),air:false,chute:false})}
     return
   }
   p.y=field.ground(p.x,p.z);p.speed=0
   if(p.heal&&!--p.heal){p.med--;p.hp=Math.min(100,p.hp+45)}
   if(!p.heal){
     let left=(p.target?3.2:5.4+.4*skill)/TICK
     p.speed=p.route.length?left*TICK:0
     while(left>0&&p.route.length){
       const q=p.route[0],d=flat(p,q)
       if(!p.target&&d>.01)p.yaw=Math.atan2(q.x-p.x,q.z-p.z)
       if(d<=left){p.x=q.x;p.z=q.z;left-=d;p.route.shift()}
       else {p.x+=(q.x-p.x)*left/d;p.z+=(q.z-p.z)*left/d;left=0}
     }
   }
   if(p.target)p.yaw=Math.atan2(p.target.x-p.x,p.target.z-p.z)
 }
 function shrink(){
   const ring=rings[zone.phase]
   if(!ring)return
   if(zone.moving){
     const t=Math.min(1,1-(zone.until-state.t)/(ring.shrink*TICK)),{from,to}=zone
     for(const k of ['x','z','r'])zone[k]=from[k]+(to[k]-from[k])*t
   }
   if(state.t<zone.until)return
   if(!zone.moving){zone.moving=true;zone.until=state.t+ring.shrink*TICK;return}
   zone.moving=false
   if(zone.phase===rings.length-1){zone.until=Infinity;return}
   zone.phase++;zone.until=state.t+rings[zone.phase].wait*TICK;plan()
 }
 function step(){
   if(state.place)return
   state.t++;budget=2;shrink()
   for(let i=0;i<players.length&&!state.place;i++){
     // Rotate the order so no bot always plans or fires first.
     const p=players[(i+state.t)%players.length]
     if(p.hp<=0)continue
     if(p.wait)p.wait--
     move(p)
     if(p.air)continue
     if(state.t>=p.next){p.next=state.t+level.think;search(p);think(p)}
     shoot(p)
   }
   if(state.t%TICK===0&&!state.place){
     const n=rings[zone.phase].damage
     for(const p of players)if(p.hp>0&&!p.air&&!inside(p,zone)){
       // The ring ignores armor.
       p.hp=Math.max(0,p.hp-n)
       if(!p.hp)fall(p)
       if(state.place)return
     }
     if(!you.air&&!inside(you,zone))strike(n,null)
   }
 }
 return {state,step,random,
   sync(p){Object.assign(you,p);if(you.hp<=0&&!state.place)lose(null)},
   hit:(p,n)=>wound(p,n,you),
   outside:()=>!you.air&&!inside(you,zone)
 }
}
// Three spheres approximate the standing figure. The head takes double damage.
export function strikeZone(players,o,d,limit){
 let best=null
 for(const p of players){
   if(p.hp<=0||p.air)continue
   for(const [h,r,head] of [[1.66,.2,true],[1.15,.36,false],[.45,.34,false]]){
     const x=p.x-o.x,y=p.y+h-o.y,z=p.z-o.z,t=x*d.x+y*d.y+z*d.z
     const miss=x*x+y*y+z*z-t*t
     if(t<=0||miss>r*r)continue
     const at=t-Math.sqrt(r*r-miss)
     if(at>0&&at<limit){limit=at;best={p,distance:at,head}}
   }
 }
 return best
}
