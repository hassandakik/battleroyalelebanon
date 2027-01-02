// The server list: what the lobby shows for one room the room server named,
// and the one-time note that carries a choice from the lobby to the game page.
// Nothing here talks to a server, and nothing unchecked is shown or acted on.
import {modes,areaScope,roomCode} from './lobby-routes.js'
export const enterKey='brl.enter.1'
// The district matches with respawns, and how each fills its ten places.
const bouts={FFA3D:['Free for all','Ten players'],TDM3D:['Team deathmatch','5 v 5']}
const caps=[8,10,16,32,50,100],whole=(n,lo,hi)=>Number.isInteger(n)&&n>=lo&&n<=hi
// A row exactly as it may be used, or null.
export function listRow(v){
 if(!v||typeof v!=='object'||!['queue','room','live'].includes(v.kind)||!whole(v.size,1,5)||!caps.includes(v.cap))return null
 const district=v.mode==='District',row={kind:v.kind,mode:v.mode,size:v.size,cap:v.cap}
 if(district){
   if(v.kind==='live'||!whole(v.area,0,226)||!areaScope(v.area)||!whole(v.skill,0,2))return null
   Object.assign(row,{area:v.area,skill:v.skill,transport:v.transport===true})
   if(v.plant===true)row.plant=true
   // Free for all or Team deathmatch on the clock, and how many minutes it runs.
   if(Object.hasOwn(bouts,v.bout)&&!row.plant&&[3,5,8].includes(v.minutes))Object.assign(row,{bout:v.bout,minutes:v.minutes})
   if(v.ladder===true&&v.kind==='queue'&&!row.plant&&!row.bout)row.ladder=true
 }else if(!modes.includes(v.mode))return null
 if(v.kind==='room'){
   row.code=roomCode(String(v.code??''))
   if(!row.code)return null
 }
 return row
}
// The same row with what only a listing carries: people, state and age.
export function listed(v){
 const row=listRow(v)
 if(!row||!whole(v.people,0,v.cap)||!['lobby','running','over'].includes(v.state)||!whole(v.age,0,1e7))return null
 return {...row,people:v.people,state:v.state,age:v.age,open:v.open===true}
}
const titles={Royale:'Rooftop battle royale',TDM:'Team deathmatch',FFA:'Free for all'}
const squads=['Solo','Duo','Trio','Squad of 4','Squad of 5']
export const modeName=row=>row.mode==='District'?row.plant?'Sabotage 3D':row.bout?bouts[row.bout][0]:row.ladder?'Ranked battle royale':'Battle royale':titles[row.mode]||row.mode
export function rowText(row,place){
 const age=row.age<60?'under a minute':Math.floor(row.age/60)+' min'
 return place+' · '+modeName(row)+' · '+(row.plant?'5 v 5':row.bout?bouts[row.bout][1]+' · '+row.minutes+' min':squads[row.size-1])+' · '+row.people+' of '+row.cap+' people · '+
   (row.state==='running'?'Match running':row.state==='over'?'Match over':row.kind==='room'?'Open room':'Waiting in queue')+' · '+age
}
// What the game page sends for a stored choice. area is the page's own map,
// -1 for the rooftops: a note for another map is dropped, never redirected.
export function entry(text,area){
 let row
 try{row=listRow(JSON.parse(text))}catch{}
 if(!row||(row.mode==='District'?row.area!==area:area>=0))return null
 const {kind,mode,size,cap}=row
 if(kind==='room')return {op:'join',data:{code:row.code,party:false,transport:true,plant:true,bout:true}}
 if(mode!=='District')return {op:kind==='live'?'live':'queue',data:{mode,size,cap}}
 return {op:'queue',data:{mode,size,cap,area,skill:row.skill,...(row.plant?{plant:true}:row.bout?{bout:row.bout,minutes:row.minutes}:row.transport?{transport:true}:{}),...(row.ladder?{ladder:true}:{})}}
}
