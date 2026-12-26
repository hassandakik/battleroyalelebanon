import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {hub} from './hub.js'
import {pack} from '../src/wire.js'
export function local(port=0,measure=()=>{}){
 const game=hub(),cache=new WeakMap()
 const html=readFileSync(new URL('../dist/Lebanon-Training.html',import.meta.url))
 const server=createServer(async(req,res)=>{
   res.setHeader('Cache-Control','no-store')
   res.setHeader('X-Content-Type-Options','nosniff')
   res.setHeader('Content-Security-Policy',"frame-ancestors 'none'")
   const host=req.headers.host
   if(!['localhost','127.0.0.1'].some(h=>host===h+':'+server.address().port)||
     req.headers.origin&&req.headers.origin!=='http://'+host)return res.writeHead(403).end()
   if(req.method==='GET'&&req.url.split('?')[0]==='/')return res.writeHead(200,{'Content-Type':'text/html'}).end(html)
   if(req.method!=='POST'||req.url!=='/match'||req.headers['content-type']!=='application/json')return res.writeHead(404).end()
   res.setHeader('Content-Type','application/json')
   try{
     let body=''
     req.setEncoding('utf8')
     for await(const chunk of req){
       body+=chunk
       if(body.length>16000)return res.writeHead(413).end()
     }
     const command=JSON.parse(body),result=game.request(command)
     let frameData
     if(result.game){
       const s=result.game
       let frame=cache.get(s)
       if(!frame||frame.t!==s.t){
         const data=pack(s)
         frame={t:s.t,value:JSON.stringify(data)}
         cache.set(s,frame)
       }
       frameData=frame.value;result.game=null
     }
     const output=result.game===null?JSON.stringify(result).replace('"game":null',()=>'"game":'+frameData):JSON.stringify(result)
     res.end(output)
   }catch(e){res.statusCode=400;res.end(JSON.stringify({error:e instanceof SyntaxError?'Invalid JSON':e.message}))}
 })
 let last=performance.now(),deadline=last+50
 function step(){
   game.advance()
   const now=performance.now()
   measure(now-last);last=now
   // Keep the original tick schedule through short stalls. Yield to I/O
   // between catch-up steps and bound backlog after a suspended process.
   deadline=Math.max(now-450,deadline+50)
   timer=setTimeout(step,Math.max(0,deadline-now))
 }
 let timer=setTimeout(step,50)
 server.on('close',()=>clearTimeout(timer))
 return server.listen(port,'127.0.0.1')
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 local(8080);console.log('Local rooftop rooms at http://127.0.0.1:8080/')
}
