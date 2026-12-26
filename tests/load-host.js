import {schedule} from '../server/scheduling.js'
schedule()
import {local} from '../server/local.js'
const times=[],costs=[],delays=[]
const server=local(0,(dt,cost,delay)=>{times.push(dt);costs.push(cost);delays.push(delay)})
server.on('listening',()=>process.send(server.address().port))
process.on('message',m=>{
 if(m==='start'){times.length=costs.length=delays.length=0;process.send('ready')}
 if(m==='end'){
   process.send({times,costs,delays})
   server.close();server.closeAllConnections();process.disconnect()
 }
})
process.on('disconnect',()=>{if(server.listening)server.close()})
