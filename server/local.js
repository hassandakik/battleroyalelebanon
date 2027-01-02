import {schedule} from './scheduling.js'
import {createServer} from 'node:http'
import {createHash} from 'node:crypto'
import {gzipSync} from 'node:zlib'
import {readFileSync,mkdirSync} from 'node:fs'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {accounts} from './accounts.js'
import {hub} from './hub.js'
import {pack} from '../src/wire.js'
import {districts} from './district-host.js'
import {googleFromEnv} from './google.js'
// origin is the public https address when a trusted proxy fronts this server.
// google is a verifier from server/google.js, or null: Google sign-in is off.
export function local(port=0,measure=()=>{},file=':memory:',{origin=null,bind='127.0.0.1',matches=6,measureDistrict=null,measureReplay=null,now=Date.now,clientHeader=null,google=null,googlePepper=''}={}){
 const ledger=accounts(file,undefined,{googlePepper}),district=districts(matches,undefined,measureDistrict,measureReplay),game=hub(ledger,district,now,google),cache=new WeakMap(),encodedDuty=new WeakMap()
 const reuseDuty=process.env.BRL_ENCODE_DUTY==='1'
 let planner,extras
 try{planner=readFileSync(new URL('../dist/drop-planner.js',import.meta.url))}catch{}
 // The lobby's server list and ranked standing, asked for after its first screen.
 try{extras=readFileSync(new URL('../dist/lobby-online.js',import.meta.url))}catch{}
 const page=name=>readFileSync(new URL('../dist/'+name,import.meta.url),'utf8').replace('name="rooms" content="off"','name="rooms" content="on"').replace('</body>',planner&&name.startsWith('Lebanon-')?'<script type="module" src="./drop-planner.js"></script></body>':'</body>')
 const pages=Object.fromEntries(['Lebanon-Training.html','Lebanon-South.html'].map(name=>{const text=page(name);return ['/'+name,{text,packed:gzipSync(text)}]}))
 // Offline recovery may restore just the game pair; refuse a mismatched
 // front page and keep the restored game accessible at the traditional URL.
 const training=pages['/Lebanon-Training.html'].text,build=text=>text.match(/name="build" content="([a-f0-9]{16})"/)?.[1]
 let front=training
 try{const candidate=page('index.html');if(build(candidate)===build(training))front=candidate}catch{}
 pages['/']={text:front,packed:gzipSync(front)}
 pages['/index.html']=pages['/']
 // Keep the immutable map with the HTML for this server's lifetime. Avoid
 // synchronous multi-megabyte file reads on the live match clock, and let
 // returning browsers revalidate the unchanged public asset without a body.
 let national
 try{
   const bytes=readFileSync(new URL('../public/lebanon.bin',import.meta.url))
   national={bytes,tag:'"'+createHash('sha256').update(bytes).digest('hex')+'"'}
 }catch{delete district.featured} // Training and the embedded South map remain available.

 const site=origin&&new URL(origin)
 if(site&&(site.protocol!=='https:'||site.origin!==origin))throw Error('BRL_ORIGIN must be a plain https address')
 if(!site&&bind!=='127.0.0.1')throw Error('Set BRL_ORIGIN before accepting outside connections')
 const allowedLocalHosts=new Set()
 const server=createServer(async(req,res)=>{
   res.setHeader('Cache-Control','no-store')
   res.setHeader('X-Content-Type-Options','nosniff')
   res.setHeader('Content-Security-Policy',"frame-ancestors 'none'")
   const host=req.headers.host
   if(req.method==='GET'&&req.url==='/health')return res.end('ok')
   const own=site&&host===site.host
   if(!own&&!allowedLocalHosts.has(host)||
     req.headers.origin&&req.headers.origin!==(own?origin:'http://'+host))return res.writeHead(403).end()
   const path=req.url.split('?')[0]
   if(req.method==='GET'&&path==='/drop-planner.js'&&planner)return res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8','Content-Length':planner.length}).end(planner)
   if(req.method==='GET'&&path==='/lobby-online.js'&&extras)return res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8','Content-Length':extras.length}).end(extras)
   if(req.method==='GET'&&path==='/lobby-status'){
     // The client ID is public by design. It is only named when configured.
     return res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(google?{...game.presence(),google:google.clientId}:game.presence()))
   }
   if(req.method==='GET'&&path==='/'&&new URL(req.url,'http://localhost').searchParams.has('area')){
     return res.writeHead(302,{Location:'/Lebanon-Training.html'+new URL(req.url,'http://localhost').search}).end()
   }
   if(req.method==='GET'&&path==='/featured'){
     if(!national)return res.writeHead(503).end()
     return res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(game.featured()))
   }
   if(req.method==='GET'&&path==='/lebanon.bin'){
     if(!national)return res.writeHead(503).end()
     const {bytes,tag}=national
     const validators=(req.headers['if-none-match']||'').split(',').map(v=>v.trim())
     res.setHeader('Cache-Control','public, no-cache')
     res.setHeader('ETag',tag)
     if(validators.some(v=>v==='*'||v===tag||v==='W/'+tag))return res.writeHead(304).end()
     return res.writeHead(200,{'Content-Type':'application/octet-stream','Content-Length':bytes.length}).end(bytes)
   }
   if(req.method==='GET'&&Object.hasOwn(pages,path)){
     const packed=/\bgzip\b/.test(req.headers['accept-encoding']||'')
     res.setHeader('Vary','Accept-Encoding')
     return res.writeHead(200,{'Content-Type':'text/html; charset=utf-8',...(packed?{'Content-Encoding':'gzip'}:{})}).end(packed?pages[path].packed:pages[path].text)
   }
   if(req.method!=='POST'||req.url!=='/match'||req.headers['content-type']!=='application/json')return res.writeHead(404).end()
   res.setHeader('Content-Type','application/json')
   try{
     const chunks=[]
     let bytes=0
     for await(const chunk of req){
       bytes+=chunk.length
       if(bytes>16000)return res.writeHead(413).end()
       chunks.push(chunk)
     }
     const command=JSON.parse((chunks.length===1?chunks[0]:Buffer.concat(chunks)).toString('utf8'))
     // A Google token may be signed by a key not seen yet. Fetch it before the
     // request is served; the check itself then needs no waiting.
     if(google&&(command?.op==='googleLink'||command?.op==='googleRestore'))await google.ready(command.credential).catch(()=>{})
     // Service a due tick before applying new inputs from an HTTP burst.
     // A late packet must never steer an earlier simulation step.
     const received=performance.now()
     // Drain only the deadlines already due at receipt, in arrival order.
     // step bounds suspended-process debt to ten additional ticks.
     while(received>=deadline){cancel();step()}
     // Only the operator's named proxy header is trusted, never a default one.
     const source=own&&clientHeader?String(req.headers[clientHeader]||'unknown').slice(0,64):null
     const result=game.request(command,source)
     let frameData,field='game'
     if(result.game){
       const s=result.game
       // A late admission changes the roster before the next simulation step.
       if(command.op==='live')cache.delete(s)
       let frame=cache.get(s)
       if(!frame||frame.t!==s.t){
         const data=pack(s)
         frame={t:s.t,value:JSON.stringify(data)}
         cache.set(s,frame)
       }
       frameData=frame.value;result.game=undefined
     }else if(reuseDuty&&result.duty){
       // Each report is an immutable snapshot for one viewer and loot variant.
       // Keep the response's live metadata fresh even when that report repeats.
       const duty=result.duty
       frameData=encodedDuty.get(duty)
       if(frameData===undefined){frameData=JSON.stringify(duty);encodedDuty.set(duty,frameData)}
       field='duty';result.duty=undefined
     }
     const meta=JSON.stringify(result)
     res.end(frameData?meta.slice(0,-1)+',"'+field+'":'+frameData+'}':meta)
   }catch(e){res.statusCode=400;res.end(JSON.stringify({error:e instanceof SyntaxError?'Invalid JSON':e.code?'Request unavailable':e.message}))}
 })
 let last=performance.now(),deadline=last+50
 // A Windows timeout can wake a full timer quantum late. During a
 // match, yield to socket I/O while approaching the last 16 ms.
 let timer,immediate
 function cancel(){clearTimeout(timer);clearImmediate(immediate)}
 function arm(left){
   const lead=process.platform==='win32'&&game.rooms.size?16:0
   if(lead&&left<=lead)immediate=setImmediate(step)
   else timer=setTimeout(step,Math.max(0,Math.ceil(left-lead)))
 }
 function step(){
   const begin=performance.now()
   if(begin<deadline){
     arm(deadline-begin)
     return
   }
   game.advance()
   const now=performance.now()
   measure(now-last,now-begin,begin-deadline);last=now
   // Keep the original tick schedule through short stalls. Yield to I/O
   // between catch-up steps and bound backlog after a suspended process.
   deadline=Math.max(now-450,deadline+50)
   arm(deadline-now)
 }
 arm(50)
 server.requestTimeout=10000
 server.headersTimeout=5000
 server.maxConnections=384
 server.once('close',()=>{cancel();ledger.close()})
 server.once('close',()=>{for(const r of game.rooms.values())r.game?.close?.()})
 server.once('listening',()=>{
   const {port}=server.address()
   allowedLocalHosts.add('localhost:'+port);allowedLocalHosts.add('127.0.0.1:'+port)
 })
 return server.listen(port,bind)
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 schedule()
 const home=process.env.BRL_DATA||join(homedir(),'.brl'),port=+(process.env.PORT||8080),origin=process.env.BRL_ORIGIN||null
 mkdirSync(home,{mode:0o700,recursive:true})
 // Google sign-in stays off, and Google is never contacted, unless GOOGLE_CLIENT_ID is set.
 local(port,undefined,join(home,'rooftop.sqlite'),{origin,bind:process.env.BRL_BIND||'127.0.0.1',matches:+(process.env.BRL_MATCHES||6),clientHeader:process.env.BRL_CLIENT_HEADER?.toLowerCase()||null,
   google:googleFromEnv(process.env),googlePepper:process.env.BRL_GOOGLE_PEPPER||''})
   .once('listening',()=>console.log(origin?'Rooms for '+origin+' on port '+port:'Local rooftop rooms at http://127.0.0.1:'+port+'/'))
}
