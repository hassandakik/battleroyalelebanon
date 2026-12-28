// One district match per thread. Building terrain never delays other rooms.
import {parentPort,workerData} from 'node:worker_threads'
import {districtGame} from './district-game.js'
const game=districtGame(workerData),loot={}
const publish=start=>{
 const frame={winner:game.state.winner,t:game.state.t,
   players:workerData.ids.map(id=>{const p=game.state.players.find(q=>q.id===id);return {id,team:p.team,x:p.x,z:p.z,hp:p.hp,kills:p.kills,bot:p.bot}}),
   reports:Object.fromEntries([...game.people.keys()].map(id=>[id,game.report(id,loot[id])]))}
 if(start!==undefined){
   const at=performance.now()
   frame.profile={at,cost:at-start,t:frame.t}
 }
 parentPort.postMessage(frame)
}
publish()
parentPort.on('message',([op,id,data])=>{
 if(op==='step'){const start=workerData.profile?performance.now():undefined;game.step();publish(start)}
 else if(op==='release')game.release(id)
 else{loot[id]=data.loot;game.receive(id,data)}
})
