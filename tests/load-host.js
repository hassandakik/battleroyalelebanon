import {local} from '../server/local.js'
const times=[]
const server=local(0,dt=>times.push(dt))
server.on('listening',()=>process.send(server.address().port))
process.on('message',m=>{
 if(m==='start'){times.length=0;process.send('ready')}
 if(m==='end'){
   process.send(times)
   server.close();server.closeAllConnections();process.disconnect()
 }
})
process.on('disconnect',()=>server.close())
