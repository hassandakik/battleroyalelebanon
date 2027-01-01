// Installed-app support for the hosted lobby, loaded after the first screen.
// The saved offline pages opened from disk never load this file.
export const secure=l=>l.protocol==='https:'||l.protocol==='http:'&&/^(?:localhost|127\.0\.0\.1|\[::1\])$/.test(l.hostname)
// iPhone and iPad browsers have no install prompt, only Share → Add to Home Screen.
export const ios=n=>/iPad|iPhone|iPod/.test(n.userAgent)||n.platform==='MacIntel'&&n.maxTouchPoints>1
export const standalone=w=>!!w.navigator.standalone||w.matchMedia('(display-mode: standalone)').matches
export function install(win=window){
 const doc=win.document,nav=win.navigator,button=doc.getElementById('install'),hint=doc.getElementById('installHint')
 if(secure(win.location)&&nav.serviceWorker)nav.serviceWorker.register('sw.js').catch(()=>{})
 if(!button||!hint)return
 // The lobby keeps the browser's offer on the button until this file arrives.
 const offer=()=>{button.hidden=!button.offer}
 win.addEventListener('beforeinstallprompt',offer)
 win.addEventListener('appinstalled',()=>{button.offer=null;button.hidden=hint.hidden=true})
 button.onclick=()=>{
   const ask=button.offer
   button.offer=null;offer()
   try{ask?.prompt()?.catch?.(()=>{})}catch{}
 }
 offer()
 if(ios(nav)&&!standalone(win)){
   hint.textContent='To install on iPhone or iPad: tap Share, then “Add to Home Screen”.'
   hint.hidden=false
 }
}
if(typeof window!=='undefined')install()
