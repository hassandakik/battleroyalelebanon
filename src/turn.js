// Phones play sideways. Where the browser can hold the screen in landscape
// (Android, in full screen or as an installed app) the first tap does it.
// Where it cannot (iPhone), or when the hold is refused, the menu asks the
// player to turn the phone. Tablets, desktops and "Follow phone" are left alone.
export const phone=w=>w.matchMedia('(pointer:coarse)').matches&&Math.min(w.screen.width,w.screen.height)<600
const installed=w=>!!w.navigator.standalone||['standalone','fullscreen'].some(m=>w.matchMedia('(display-mode: '+m+')').matches)
// What the menu says: nothing, an offer to turn the screen, or a request to
// turn the phone by hand.
export const advice=({phone,want,upright,able,failed})=>!phone||!want||!upright?null:able&&!failed?'offer':'turn'
export function sideways(win,{wanted,note,text,go}){
 const doc=win.document,root=doc.documentElement,upright=win.matchMedia('(orientation: portrait)'),screen=win.screen
 let failed=false,tried=false,ours=false,busy=false,was=wanted()
 const able=()=>typeof screen.orientation?.lock==='function'&&(installed(win)||typeof root.requestFullscreen==='function')
 const leave=()=>{
   if(ours&&doc.fullscreenElement)Promise.resolve(doc.exitFullscreen?.()).catch(()=>{})
   ours=false
 }
 function paint(){
   const say=advice({phone:phone(win),want:wanted(),upright:upright.matches,able:able(),failed})
   note.hidden=!say;go.hidden=say!=='offer'
   text.textContent=say==='offer'?'Play with your phone sideways.':say?'Turn your phone sideways to play. If the screen stays upright, switch off rotation lock.':''
 }
 async function turn(){
   if(busy||!phone(win)||!wanted()||!able())return
   busy=tried=true
   try{
     // A browser tab may only hold an orientation while it is full screen.
     if(!installed(win)&&!doc.fullscreenElement){await root.requestFullscreen({navigationUI:'hide'});ours=true}
     await screen.orientation.lock('landscape')
     failed=false
   }catch{
     // Full screen without the turn is not what was offered.
     failed=true;leave()
   }
   busy=false;paint()
 }
 // The first tap, unless it opens a list or moves a slider: going full
 // screen would close the list under the finger. The note's own button
 // answers for itself.
 doc.addEventListener('pointerup',e=>{if(!tried&&e.pointerType!=='mouse'&&e.target!==go&&!e.target?.closest?.('select,input,summary,a'))turn()},true)
 go.onclick=()=>{failed=false;turn()}
 upright.addEventListener('change',paint)
 // Leaving full screen lets go of the screen; the menu offers it again.
 doc.addEventListener('fullscreenchange',()=>{if(!doc.fullscreenElement)ours=false;paint()})
 paint()
 return {
   turn,
   // The setting changed: let go at once, or take the next tap.
   refresh(){
     const want=wanted()
     if(want!==was){
       was=want;failed=false
       if(want)tried=false
       else{try{screen.orientation?.unlock?.()}catch{};leave()}
     }
     paint()
   }
 }
}
