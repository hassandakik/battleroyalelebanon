// Shared rooftop geometry, in metres. Server and offline client advance at 20 Hz.
export const cover=[[-5,0,2],[5,-6,2.4],[7,5,1.3],[-8,-12,3],[0,-9,.8],[-1,15,1]]
export const walls=[...cover.map(([x,z,h])=>[x,z,1.5,1,h]),[-13,5,3,4,6.2],[13,5,3,4,6.2]]
const dist=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z)
const clamp=(n,b)=>Math.max(-b,Math.min(b,n))
export function clear(p){
 return Math.abs(p.x)<=17.1&&Math.abs(p.z)<=21.1&&!walls.some(([x,z,w,d])=>Math.abs(p.x-x)<w+.4&&Math.abs(p.z-z)<d+.4)
}
// First cover intersection along a ray. For sight checks the ray is a
// segment parameterized from 0 to 1. Tracers and the guide use metres.
export function coverDistance(a,dx,dz,limit,pad=0){
 let nearest=Infinity
 for(let i=0;i<walls.length;i++){
   const w=walls[i]
   if(!pad&&w[4]<1.2)continue
   const x=w[0]-a.x,z=w[1]-a.z,rx=w[2]+pad,rz=w[3]+pad
   let lo=0,hi=limit
   if(dx){
     const t=x/dx,r=Math.abs(rx/dx)
     lo=Math.max(lo,t-r);hi=Math.min(hi,t+r)
   }else if(Math.abs(x)>rx)continue
   if(lo>hi)continue
   if(dz){
     const t=z/dz,r=Math.abs(rz/dz)
     lo=Math.max(lo,t-r);hi=Math.min(hi,t+r)
   }else if(Math.abs(z)>rz)continue
   if(lo<=hi)nearest=Math.min(nearest,lo)
 }
 return nearest
}
export function sight(a,b,pad=0){
 return coverDistance(a,b.x-a.x,b.z-a.z,1,pad)===Infinity
}
const nodes=[]
for(const [x,z,w,d] of walls)for(const i of [-1,1])for(const j of [-1,1]){
 const p={x:x+i*(w+.5),z:z+j*(d+.5)}
 if(clear(p))nodes.push(p)
}
const costs=nodes.map(a=>nodes.map(b=>sight(a,b,.399)?dist(a,b):Infinity))
for(let k=0;k<nodes.length;k++)for(const row of costs)for(let j=0;j<nodes.length;j++)
 row[j]=Math.min(row[j],row[k]+costs[k][j])
export function waypoint(a,b){
 if(sight(a,b,.399))return b
 let best=Infinity,goal=a
 const starts=nodes.map(p=>sight(a,p,.399)?dist(a,p):Infinity)
 for(const [j,q] of nodes.entries()){
   if(!sight(q,b,.399))continue
   const tail=dist(q,b)
   for(let i=0;i<nodes.length;i++){
     const total=starts[i]+costs[i][j]+tail
     if(starts[i]>.0001&&total<best){best=total;goal=nodes[i]}
   }
 }
 return goal
}
export function match({ids=[],count=10,size=1,skill=1,mode='Royale',seed=961,teams=[]}={}){
 let serial=seed
 const random=()=>((serial=Math.imul(serial,1664525)+1013904223>>>0)/4294967296)
 const players=[],royale=mode==='Royale'
 const scores={},center={x:0,z:0}
 function place(p){
   let spot,best=-1
   for(let i=0;i<24;i++){
     const q={x:random()*32-16,z:random()*40-20}
     if(!clear(q))continue
     const gap=Math.min(60,...players.filter(a=>a!==p&&a.hp>0).map(a=>dist(q,a)))
     if(gap>best){best=gap;spot=q}
   }
   Object.assign(p,spot||center,{hp:100,y:royale?26:0,chute:false,ammo:24,wait:0,reload:0,shield:royale?0:30,shot:null})
 }
 for(let i=0;i<count;i++){
   const team=mode==='FFA'?i:teams[i]??(mode==='TDM'?i%2:Math.floor(i/size))
   const p={id:ids[i]??'bot'+i,team,bot:i>=ids.length,kills:0,yaw:0,speed:0}
   place(p);players.push(p);scores[team]=0
 }
 const state={players,mode,scores,t:0,radius:29,winner:null,events:[]}
 const brains=new Map()
 function think(p){
   if(p.y)return {}
   let brain=brains.get(p)
   if(brain&&brain.next>state.t&&(!brain.corner||dist(p,brain.corner)>.001))return brain.command
   const enemies=players.filter(q=>q.team!==p.team&&q.hp>0&&!q.y)
   const leader=players.find(q=>q.team===p.team&&q.hp>0)
   const visible=enemies.filter(q=>sight(p,q)).sort((a,b)=>dist(p,a)-dist(p,b))
   const target=visible[0]
   let goal=target||enemies.sort((a,b)=>dist(p,a)-dist(p,b))[0]||center
   if(leader!==p&&dist(p,leader)>6)goal=leader
   if(royale&&dist(p,center)>state.radius-2)goal=center
   const next=waypoint(p,goal),len=dist(p,next)
   const move=len>.0001&&!(target===goal&&len<5)
   const yaw=Math.atan2(goal.x-p.x,goal.z-p.z)
   let dx=move?(next.x-p.x)/len:0,dz=move?(next.z-p.z)/len:0
   for(const other of players){
     if(other===p||!other.hp)continue
     const gap=dist(p,other)
     if(gap>.001&&gap<1.4){dx+=(p.x-other.x)/gap;dz+=(p.z-other.z)/gap}
   }
   const command={dx,dz,
     yaw:target?Math.atan2(target.x-p.x,target.z-p.z)+(random()-.5)*[.55,.25,.11][skill]:yaw,
     fire:!!target&&random()<[.35,.58,.85][skill]}
   if(move&&next!==goal)command.corner=next
   brains.set(p,{corner:command.corner,next:state.t+[10,6,4][skill],command})
   return command
 }
 function damage(q,n,by){
   if(q.hp<=0||q.shield)return
   q.hp=Math.max(0,q.hp-n)
   if(q.hp)return
   if(by){by.kills++;scores[by.team]++}
   q.respawn=state.t+50
   state.events.unshift({id:q.id,by:by?.id||'Zone',t:state.t})
   state.events.length=Math.min(state.events.length,4)
 }
 function shoot(p){
   if(p.wait||p.reload)return
   p.wait=p.bot?[24,18,13][skill]:4
   p.shield=0
   if(!--p.ammo)p.reload=34
   const x=Math.sin(p.yaw),z=Math.cos(p.yaw)
   let range=50,target
   for(const q of players){
     if(q.team===p.team||q.hp<=0||q.y||q.shield)continue
     const u=q.x-p.x,v=q.z-p.z,d=u*x+v*z
     if(d>0&&d<range&&Math.abs(u*z-v*x)<.54&&sight(p,q)){target=q;range=d}
   }
   if(target)damage(target,p.bot?12:26,p)
   const hi=target?range:Math.min(range,coverDistance(p,x,z,range))
   p.shot={x:p.x+x*hi,z:p.z+z*hi,t:state.t,hit:!!target}
 }
 function step(commands={}){
   if(state.winner!==null)return
   const t=++state.t
   if(royale)state.radius=Math.max(0,29-Math.max(0,t-120)/34)
   for(let i=0;i<players.length;i++){
     const p=players[(i+t)%players.length]
     if(!p.hp){if(!royale&&p.respawn<=t)place(p);continue}
     const c=p.bot?think(p):commands[p.id]||{}
     if(p.shield)p.shield--
     if(p.wait)p.wait--
     if(p.reload&&!--p.reload)p.ammo=24
     if(Number.isFinite(c.yaw))p.yaw=clamp(c.yaw,Math.PI)
     if(p.y){
       if(p.y<=11||c.open)p.chute=true
       p.y=Math.max(0,p.y-(p.chute?.19:.58))
       if(!p.y)p.chute=false
     }
     const dx=Number.isFinite(c.dx)?clamp(c.dx,1):0,dz=Number.isFinite(c.dz)?clamp(c.dz,1):0
     const speed=(p.y?4:p.bot?3+skill*.7:5.5)/Math.max(1,Math.hypot(dx,dz))
     let mx=dx*speed/20,mz=dz*speed/20
     if(p.bot&&c.corner){
       const left=dist(p,c.corner)
       if(left<=speed/20+.001){mx=c.corner.x-p.x;mz=c.corner.z-p.z}
     }
     const prev={x:p.x,z:p.z}
     if(clear({x:p.x+mx,z:p.z}))p.x+=mx
     if(clear({x:p.x,z:p.z+mz}))p.z+=mz
     p.speed=20*dist(prev,p)
     if(p.y)continue
     if(c.reload&&p.ammo<24&&!p.reload)p.reload=34
     if(c.fire)shoot(p)
     if(royale&&(dist(p,center)>state.radius||!state.radius)&&t%10===0)damage(p,state.radius?8:25)
     if(royale&&t%10===0&&new Set(players.filter(q=>q.hp).map(q=>q.team)).size<=1)break
   }
   const alive=new Set(players.filter(q=>q.hp).map(q=>q.team))
   if(royale&&alive.size<=1)state.winner=alive.values().next().value??-1
   if(!royale&&(t>=2400||Math.max(...Object.values(scores))>=12)){
     const leaders=Object.keys(scores).sort((a,b)=>scores[b]-scores[a])
     state.winner=scores[leaders[0]]===scores[leaders[1]]?-1:+leaders[0]
   }
 }
 return {state,step}
}
