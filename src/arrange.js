// Lets a touch player drag and resize the on-screen buttons. The result is
// kept on this device as fractions of the screen, so it survives a rotation.
const KEY='brl.touch-layout.1'
export const movable=['stick','jump','trigger','zoom','quickRide','actions']
export const sizes=[.7,1.5]
export function stored(store=globalThis.localStorage){
 try{
   const v=JSON.parse(store.getItem(KEY)),out={}
   if(v&&typeof v==='object')for(const id of movable){
     const e=v[id]
     if(Array.isArray(e)&&e.length===3&&e.every(Number.isFinite))out[id]=[Math.max(-1,Math.min(1,e[0])),Math.max(-1,Math.min(1,e[1])),Math.max(sizes[0],Math.min(sizes[1],e[2]))]
   }
   return out
 }catch{return {}}
}
// Keeps a box that rests at `r` on a w × h screen after moving it by dx, dy.
// `left` and `right` are strips at the screen edges the player wants kept free.
export function keep(r,dx,dy,w,h,left=0,right=0){
 return [r.width>=w-left-right?0:Math.max(left-r.left,Math.min(w-right-r.right,dx)),r.height>=h?0:Math.max(-r.top,Math.min(h-r.bottom,dy))]
}
// The free space asked for at one edge, in pixels: never more than 7% of the
// screen's width, 4% on a narrow one, and only the spare width of a short
// one, so both thumbs and the notices between them keep their room. The
// style sheet holds the same limits.
export const edge=(px,w,h=Infinity)=>Math.max(0,Math.min(+px||0,h<=540?Math.min((w-536)/4,w*.07):w*(w>480?.07:.04)))
// One editor for the page; each new game only replaces where its notes go.
let one=null
export function arranger(notify=()=>{}){
 one??=editor()
 one.notify=notify
 return one
}
function editor(){
 const $=id=>document.getElementById(id),notify=text=>self.notify?.(text)
 let layout=stored(),layer=null,picked=null,drag=null,probe=null
 // Free edge space from the settings. A display cutout counts toward it.
 function free(w){
   const l=edge($('edgeLeft')?.value,w,innerHeight),r=edge($('edgeRight')?.value,w,innerHeight)
   if(!l&&!r)return [0,0]
   if(!probe){
     probe=document.createElement('div')
     probe.style.cssText='position:fixed;visibility:hidden;pointer-events:none;padding:0 env(safe-area-inset-right,0px) 0 env(safe-area-inset-left,0px)'
     document.body.append(probe)
   }
   const s=getComputedStyle(probe)
   return [l&&Math.max(l,parseFloat(s.paddingLeft)||0),r&&Math.max(r,parseFloat(s.paddingRight)||0)]
 }
 function place(id,e=layout[id]){
   const el=$(id)
   if(!el)return
   if(!e){el.style.translate=el.style.scale='';return}
   el.style.translate='0px 0px';el.style.scale=String(e[2])
   const r=el.getBoundingClientRect(),w=innerWidth,h=innerHeight
   const [x,y]=r.width?keep(r,e[0]*w,e[1]*h,w,h,...free(w)):[e[0]*w,e[1]*h]
   el.style.translate=x+'px '+y+'px'
   return [x/w,y/h,e[2]]
 }
 const apply=()=>movable.forEach(id=>place(id))
 function save(){
   try{Object.keys(layout).length?localStorage.setItem(KEY,JSON.stringify(layout)):localStorage.removeItem(KEY)}catch{}
 }
 function pick(id){
   if(picked)$(picked)?.classList.remove('picked')
   picked=id
   if(id)$(id).classList.add('picked')
 }
 function at(x,y){
   let best=null,area=Infinity
   for(const id of movable){
     const r=$(id)?.getBoundingClientRect()
     if(r&&r.width&&x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom&&r.width*r.height<area){best=id;area=r.width*r.height}
   }
   return best
 }
 function resize(step){
   if(!picked)return notify('Tap a button first')
   const e=layout[picked]??=[0,0,1]
   e[2]=Math.round(Math.max(sizes[0],Math.min(sizes[1],e[2]+step))*10)/10
   place(picked);save()
 }
 function endDrag(commit=false){
   if(!drag)return
   const {id,pointer,preview}=drag
   drag=null
   if(commit&&preview){layout[id]=preview;save()}
   else if(preview)place(id)
   if(layer.hasPointerCapture(pointer))layer.releasePointerCapture(pointer)
 }
 function stop(){
   if(!layer)return
   endDrag();pick(null);layer.close();layer.remove();layer=null
   document.body.classList.remove('arranging')
 }
 function start(){
   if(layer)return
   layer=document.createElement('dialog');layer.id='arrange'
   layer.setAttribute('aria-label','Touch layout editor')
   layer.innerHTML='<div id="arrangeBar"><span>Drag a button</span><button data-a="smaller" aria-label="Smaller">−</button><button data-a="larger" aria-label="Larger">+</button><button data-a="reset">Reset</button><button data-a="done" class="primary" autofocus>Done</button></div>'
   document.body.append(layer);document.body.classList.add('arranging');layer.showModal();apply()
   // The game handles Escape as a pause. Keep native button activation inside the editor.
   layer.oncancel=e=>e.preventDefault()
   const buttons=[...layer.querySelectorAll('button')]
   layer.onkeydown=e=>{
     if(e.code!=='Escape')e.stopPropagation()
     if(e.repeat&&e.key==='Enter')e.preventDefault()
     if(e.key!=='Tab'||e.ctrlKey||e.altKey||e.metaKey)return
     e.preventDefault()
     const index=buttons.indexOf(document.activeElement)
     buttons[(index+(e.shiftKey?-1:1)+buttons.length)%buttons.length].focus()
   }
   layer.querySelector('#arrangeBar').onclick=e=>{
     const a=e.target.dataset?.a
     if(a==='done')stop()
     else if(drag)return
     else if(a==='reset'){layout={};save();apply();pick(null)}
     else if(a)resize(a==='larger'?.1:-.1)
   }
   layer.onpointerdown=e=>{
     if(e.button||drag||e.target.closest('#arrangeBar'))return
     const id=at(e.clientX,e.clientY)
     pick(id)
     if(!id)return
     // Start from the position visible after clamping to this orientation.
     const [fx,fy,s]=layout[id]?place(id):[0,0,1]
     drag={id,pointer:e.pointerId,x:e.clientX,y:e.clientY,fx,fy,s,preview:null}
     layer.setPointerCapture(e.pointerId);e.preventDefault()
   }
   layer.onpointermove=e=>{
     if(!drag||e.pointerId!==drag.pointer)return
     if((e.pointerType==='mouse'||e.pointerType==='pen')&&!(e.buttons&1)){endDrag();return}
     if(!innerWidth||!innerHeight)return
     drag.preview=place(drag.id,[drag.fx+(e.clientX-drag.x)/innerWidth,drag.fy+(e.clientY-drag.y)/innerHeight,drag.s])
   }
   layer.onpointerup=e=>{if(drag?.pointer===e.pointerId)endDrag(e.button===0)}
   layer.onpointercancel=layer.onlostpointercapture=e=>{
     if(drag?.pointer===e.pointerId)endDrag()
   }
 }
 addEventListener('resize',()=>{endDrag();apply()})
 apply()
 const self={start,stop,apply,active:()=>!!layer,notify:null}
 return self
}
