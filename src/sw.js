// Service worker for the hosted site, built to /sw.js with the build id in
// its cache name. Pages and unfingerprinted files always come from the
// network while it answers, so a new deployment is never hidden by an old
// copy; the cache is only the offline fallback. See offline-cache.js.
import {prefix,cacheName,strategy,key,keep,fallbacks} from './offline-cache.js'
const name=cacheName(__BUILD__),scope=self.registration.scope
const kind=r=>({status:r.status,type:r.type,redirected:r.redirected,contentType:r.headers.get('content-type')})
const save=async(url,response)=>(await caches.open(name)).put(key(url),response)
self.addEventListener('install',e=>{
 self.skipWaiting()
 // Keep the menu for an offline start. A failed download must not block the update.
 e.waitUntil(fetch(scope,{cache:'no-store'}).then(r=>keep(kind(r),scope,scope)&&save(scope,r)).catch(()=>{}))
})
self.addEventListener('activate',e=>e.waitUntil(caches.keys()
 .then(all=>Promise.all(all.filter(k=>k.startsWith(prefix)&&k!==name).map(k=>caches.delete(k))))
 .then(()=>self.clients.claim())))
self.addEventListener('fetch',e=>{
 const r=e.request,plan=strategy({method:r.method,url:r.url,mode:r.mode,range:r.headers.has('range')},scope)
 if(plan!=='pass')e.respondWith(answer(r,plan==='cache'))
})
async function answer(request,fixed){
 const url=request.url
 if(fixed){const hit=await (await caches.open(name)).match(key(url));if(hit)return hit}
 let response
 try{response=await fetch(request)}catch(error){
   if(!fixed)for(const entry of fallbacks(url,scope)){
     const hit=await (await caches.open(name)).match(entry)
     if(hit)return hit
   }
   throw error
 }
 if(response.body&&keep(kind(response),url,scope))shadow(request,response.clone())
 return response
}
// The page always reads the real answer. The worker reads a copy beside it
// and stores it only once it is complete. It lets go when the page gives up
// or after four silent seconds, before the lobby's own six-second retry, so
// a stalled download is never held open behind that retry. Deliberately no
// waitUntil: the browser ends an event after five minutes, and a map on a
// slow connection takes longer.
function shadow(request,copy){
 const reader=copy.body.getReader(),parts=[],headers=new Headers(copy.headers)
 // The stored body is already unpacked, whatever the transfer looked like.
 headers.delete('content-encoding');headers.delete('content-length')
 let whole=true,timer
 const drop=()=>{whole=false;reader.cancel().catch(()=>{})}
 const next=()=>{
   clearTimeout(timer);timer=setTimeout(drop,4000)
   return reader.read().then(({done,value})=>done?whole&&save(request.url,new Response(new Blob(parts),{headers})):(parts.push(value),next()))
 }
 request.signal?.addEventListener('abort',drop)
 next().catch(()=>{}).then(()=>clearTimeout(timer))
}
