// Whole snapshots let the next response repair a missed update without a replay.
const mm=n=>Math.round(n*1000)
export function pack(s){
 return {...s,packed:true,players:s.players.map(p=>[p.id,p.team,+p.bot,p.kills,p.hp,mm(p.x),mm(p.y),mm(p.z),mm(p.yaw),+p.chute,p.ammo,p.reload,mm(p.speed),p.shot&&s.t-p.shot.t<=3?[mm(p.shot.x),mm(p.shot.z),p.shot.t,+p.shot.hit]:null,...(p.outfit&&p.outfit!=='Cedar'?[p.outfit]:[])])}
}
export function unpack(s){
 if(!s?.packed)return s
 return {...s,packed:false,players:s.players.map(([id,team,bot,kills,hp,x,y,z,yaw,chute,ammo,reload,speed,shot,outfit])=>
   ({id,team,bot,kills,hp,...(outfit?{outfit}:{}),x:x/1000,y:y/1000,z:z/1000,yaw:yaw/1000,chute,ammo,reload,speed:speed/1000,shot:shot&&{x:shot[0]/1000,z:shot[1]/1000,t:shot[2],hit:!!shot[3]}}))}
}
