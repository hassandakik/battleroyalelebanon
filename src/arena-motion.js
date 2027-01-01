// Interpolate presentation only. Offline matches mutate their players in
// place, so retain a compact pose before the final 50 ms step. Room replies
// already provide independent snapshots.
export function arenaMotion(){
 const previous=[],players=[]
 const scene={players}
 function remember(state){
   previous.length=state.players.length
   for(const [i,p] of state.players.entries()){
     const pose=previous[i]??={}
     pose.id=p.id;pose.hp=p.hp;pose.x=p.x;pose.y=p.y;pose.z=p.z;pose.yaw=p.yaw
   }
 }
 function sample(state,me,fraction,from=previous){
   if(!from?.length||fraction>=1||state.winner!=null)return state
   const t=Math.max(0,fraction)
   scene.t=state.t;scene.mode=state.mode;scene.radius=state.radius;scene.objective=state.objective;scene.sabotage=state.sabotage
   players.length=state.players.length
   for(let i=0;i<players.length;i++){
     const p=state.players[i],a=from[i]
     const out=Object.assign(players[i]??={},p)
     if(!a||p.id!==a.id||!p.hp||!a.hp)continue
     const dx=p.x-a.x,dz=p.z-a.z,dy=p.y-a.y
     if(dx*dx+dz*dz>4||Math.abs(dy)>2)continue
     out.x=a.x+t*dx;out.z=a.z+t*dz
     // Ground contact, local aim and a new shot always take effect now.
     if(p.y)out.y=a.y+t*dy
     if(p!==me&&p.shot?.t!==state.t){
       const delta=p.yaw-a.yaw
       out.yaw=a.yaw+t*Math.atan2(Math.sin(delta),Math.cos(delta))
     }
   }
   return scene
 }
 return {remember,sample,reset(){previous.length=players.length=0}}
}
