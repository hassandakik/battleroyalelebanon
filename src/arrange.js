// Lets a touch player drag and resize the on-screen buttons. The result is
// kept on this device as fractions of the screen, so it survives a rotation.
const KEY='brl.touch-layout.1'
const controlNames={stick:'Move stick',jump:'Jump',trigger:'Fire',zoom:'Optic',quickRide:'Ride',actions:'Action row'}
const directions={left:[-8,0],up:[0,-8],down:[0,8],right:[8,0]}
export const movable=Object.keys(controlNames)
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
export function keep(r,dx,dy,w,h){
 return [r.width>=w?0:Math.max(-r.left,Math.min(w-r.right,dx)),r.height>=h?0:Math.max(-r.top,Math.min(h-r.bottom,dy))]
}
// One editor for the page; each new game only replaces where its notes go.
let one=null
export function arranger(notify=()=>{}){
 one??=editor()
 one.notify=notify
 return one
}
function editor(){
 const $=id=>document.getElementById(id),notify=text=>self.notify?.(text)
 let layout=stored(),layer=null,picked=null,drag=null
 function place(id,e=layout[id]){
   const el=$(id)
   if(!el)return
   if(!e){el.style.translate=el.style.scale='';return}
   el.style.translate='0px 0px';el.style.scale=String(e[2])
   const r=el.getBoundingClientRect(),w=innerWidth,h=innerHeight
   const [x,y]=r.width?keep(r,e[0]*w,e[1]*h,w,h):[e[0]*w,e[1]*h]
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
   const choice=$('arrangeControl')
   if(choice){
     choice.value=id||''
     if(!$('arrangePosition').hidden)report(id&&place(id))
   }
 }
 function report(offset){
   const [x,y]=offset||[0,0]
   const distance=(value,negative,positive)=>{
     const pixels=Math.abs(Math.round(value))
     return pixels?`${value<0?negative:positive} ${pixels} ${pixels===1?'pixel':'pixels'}`:''
   }
   const status=$('arrangeOffset')
   const wording=[distance(x*innerWidth,'Left','Right'),distance(y*innerHeight,'Up','Down')].filter(Boolean).join(' · ')||'Default position'
   if(status.textContent!==wording)status.textContent=wording
 }
 function move(dx,dy){
   const w=innerWidth,h=innerHeight
   if(!picked||!w||!h)return
   const [x,y,size]=place(picked)||[0,0,1]
   const next=place(picked,[x+dx/w,y+dy/h,size])
   if(next[0]!==x||next[1]!==y){layout[picked]=next;save()}
   report(next)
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
   if(!picked)return notify('Choose a control or drag it first')
   const e=layout[picked]??=[0,0,1]
   e[2]=Math.round(Math.max(sizes[0],Math.min(sizes[1],e[2]+step))*10)/10
   const offset=place(picked);save()
   if(!$('arrangePosition').hidden)report(offset)
 }
 function endDrag(commit=false){
   if(!drag)return
   const {id,pointer,preview}=drag
   drag=null
   if(commit&&preview){layout[id]=preview;save()}
   else if(preview)place(id)
   if(!$('arrangePosition').hidden)report(place(id))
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
   layer.innerHTML=`<div id="arrangeBar">
     <button data-a="smaller" aria-label="Smaller">−</button>
     <button data-a="larger" aria-label="Larger">+</button>
     <button data-a="position" aria-expanded="false" aria-controls="arrangePosition">Position</button>
     <button data-a="reset">Reset</button>
     <button data-a="done" class="primary" autofocus>Done</button>
     <div id="arrangePosition" hidden>
       <select id="arrangeControl" aria-label="Touch control">${movable.map(id=>`<option value="${id}">${controlNames[id]}</option>`).join('')}</select>
       <button data-a="left" aria-label="Move left">←</button>
       <button data-a="up" aria-label="Move up">↑</button>
       <button data-a="down" aria-label="Move down">↓</button>
       <button data-a="right" aria-label="Move right">→</button>
       <p id="arrangeOffset" role="status"></p>
     </div>
   </div>`
   document.body.append(layer);document.body.classList.add('arranging');layer.showModal();apply()
   const position=$('arrangePosition'),choice=$('arrangeControl')
   choice.onchange=()=>{if(drag)choice.value=picked;else pick(choice.value)}
   // The game handles Escape as a pause. Keep native button activation inside the editor.
   layer.oncancel=e=>e.preventDefault()
   const controls=[...layer.querySelectorAll('button, select')]
   layer.onkeydown=e=>{
     if(e.code!=='Escape')e.stopPropagation()
     if(e.repeat&&e.key==='Enter')e.preventDefault()
     if(e.key!=='Tab'||e.ctrlKey||e.altKey||e.metaKey)return
     e.preventDefault()
     const tabs=controls.filter(el=>!el.closest('[hidden]'))
     const index=tabs.indexOf(document.activeElement)
     tabs[(index+(e.shiftKey?-1:1)+tabs.length)%tabs.length].focus()
   }
   layer.querySelector('#arrangeBar').onclick=e=>{
     const a=e.target.dataset?.a
     if(a==='done')stop()
     else if(drag)return
     else if(a==='position'){
       position.hidden=!position.hidden
       e.target.setAttribute('aria-expanded',String(!position.hidden))
       if(position.hidden)e.target.focus()
       else {pick(picked||movable[0]);choice.focus()}
     }
     else if(a==='reset'){layout={};save();apply();pick(position.hidden?null:picked)}
     else if(a==='larger'||a==='smaller')resize(a==='larger'?.1:-.1)
     else if(Object.hasOwn(directions,a))move(...directions[a])
   }
   layer.onpointerdown=e=>{
     if(e.button||drag||e.target.closest('#arrangeBar'))return
     const id=at(e.clientX,e.clientY)
     if(id||position.hidden)pick(id)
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
 addEventListener('resize',()=>{
   endDrag();apply()
   if(layer&&!$('arrangePosition').hidden)report(picked&&place(picked))
 })
 apply()
 const self={start,stop,apply,active:()=>!!layer,notify:null}
 return self
}
