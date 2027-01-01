// Caching rules for the installed-app service worker. No browser objects
// here, so Node can test exactly what the worker will decide.
// 'pass': the worker stays out of the way. 'network': the network answers
// and the cache is used only when it fails. 'cache': a fingerprinted build
// file, whose name changes whenever its content does.
export const prefix='last961-',cacheName=build=>prefix+build
const file=/^[\w-]+\.(?:html|js|css|bin|png|webmanifest)$/,hashed=/^assets\/[\w.-]+-[\w-]{8}\.(?:js|css)$/
const within=(url,scope)=>{
 const u=new URL(url),s=new URL(scope)
 return u.origin===s.origin&&u.pathname.startsWith(s.pathname)?u.pathname.slice(s.pathname.length):null
}
// Pages are the scope root, its .html files and their extensionless names.
const isPage=path=>/^(?:[\w-]+(?:\.html)?)?$/.test(path)
export function strategy({method,url,mode,range},scope){
 let path
 try{path=within(url,scope)}catch{}
 if(method!=='GET'||range||path==null)return 'pass'
 if(hashed.test(path))return 'cache'
 return file.test(path)||mode==='navigate'&&isPage(path)?'network':'pass'
}
// One entry per file: launch parameters never change what the host sends.
export const key=url=>{const u=new URL(url);return u.origin+u.pathname}
// Store only complete same-origin answers of the expected kind. A host that
// answers a missing script with its home page must not poison the cache.
export function keep({status,type,redirected,contentType},url,scope){
 let path
 try{path=within(url,scope)}catch{}
 return path!=null&&status===200&&type==='basic'&&!redirected&&isPage(path)===/^text\/html\b/i.test(contentType||'')
}
// Cache entries to try when the network fails. Static hosts serve game.html
// as /game as well, and index.html as the root.
export function fallbacks(url,scope){
 const at=key(url),path=within(url,scope)
 if(path==='index.html'||path==='index')return [at,key(scope)]
 if(path.endsWith('.html'))return [at,at.slice(0,-5)]
 return path&&isPage(path)?[at,at+'.html']:[at]
}
