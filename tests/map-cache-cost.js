// Isolated host startup/cache footprint, not a browser or room clock test.
// Use node --expose-gc tests/map-cache-cost.js after building.
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {local} from '../server/local.js'
assert.ok(global.gc,'run with --expose-gc')
const memory=()=>{
 for(let i=0;i<3;i++)global.gc()
 return process.memoryUsage()
}
const before=memory(),start=performance.now(),server=local()
try{
 await once(server,'listening')
 const startupMs=performance.now()-start,after=memory()
 console.log(JSON.stringify({startupMs,retained:Object.fromEntries(['rss','heapUsed','external','arrayBuffers'].map(k=>[k,after[k]-before[k]]))}))
}finally{
 await new Promise(resolve=>server.close(resolve))
 server.closeAllConnections()
}
