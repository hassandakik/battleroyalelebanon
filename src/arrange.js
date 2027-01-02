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
// Center oversized controls on the usable axis, where both edges cannot fit.
function fit(delta,min,max){
 return min<=max?Math.max(min,Math.min(max,delta)):(min+max)/2
}
export function keep(r,dx,dy,w,h,[left,top,right,bottom]=[0,0,0,0]){
 return [fit(dx,left-r.left,w-right-r.right),fit(dy,top-r.top,h-bottom-r.bottom)]
}
// The free space asked for at one edge, in pixels: never more than 7% of the
// screen's width, 4% on a narrow one, and only the spare width of a short
// one, so both thumbs and the notices between them keep their room. The
// style sheet holds the same limits.
export const edge=(px,w,h=Infinity)=>Math.max(0,Math.min(+px||0,h<=540?Math.min((w-536)/4,w*.07):w*(w>480?.07:.04)))
export function clearOffset(r,dx,dy,w,h,insets,occupied){
 const [x,y]=keep(r,dx,dy,w,h,insets)
 const clear=(a,b)=>!occupied.some(box=>r.left+a<box.right&&r.right+a>box.left&&r.top+b<box.bottom&&r.bottom+b>box.top)
 if(clear(x,y))return [x,y]
 // The nearest free point lies beside an obstacle on at least one axis.
 const xs=[x],ys=[y]
 for(const box of occupied){
   xs.push(box.left-r.right-1,box.right-r.left+1)
   ys.push(box.top-r.bottom-1,box.bottom-r.top+1)
 }
 let best=null,score=Infinity
 for(const a of xs)for(const b of ys){
   const [cx,cy]=keep(r,a,b,w,h,insets)
   const distance=(cx-x)**2+(cy-y)**2
   if(distance<score&&clear(cx,cy)){best=[cx,cy];score=distance}
 }
 return best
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
 const root=document.documentElement
 const elements=Object.fromEntries(movable.map(id=>[id,$(id)]))
 const fixed=['pause','use','mark','bail','watchNext'].map($)
 const priority=['actions',...movable.filter(id=>id!=='actions')]
 // Measure opposing inset pairs separately so a cutout can switch sides
 // while the viewport and the total safe width stay the same.
 const insetProbes=[...$('touchInsets').children]
 const measure=()=>{
   const found=insetProbes.flatMap(el=>{
     const {width,height}=el.getBoundingClientRect()
     return [width,height]
   })
   // Free edge space from the settings. A display cutout counts toward it.
   const w=root.clientWidth,h=root.clientHeight
   const left=edge($('edgeLeft')?.value,w,h),right=edge($('edgeRight')?.value,w,h)
   if(left)found[0]=Math.max(found[0],left)
   if(right)found[2]=Math.max(found[2],right)
   return found
 }
 let insets=measure(),layout=stored(),positions={},layer=null,picked=null,drag=null
 const boxes=els=>els.map(el=>el.getBoundingClientRect()).filter(r=>r.width&&r.height)
 function place(id,e,occupied=boxes([...fixed,...movable.filter(key=>key!==id).map(key=>elements[key])])){
   const el=elements[id]
   const w=root.clientWidth,h=root.clientHeight
   if(!w||!h||!el.offsetWidth)return
   const {style}=el
   const {translate,scale}=style
   style.translate='0px 0px';style.scale=String(e[2])
   let r=el.getBoundingClientRect()
   const [left,top,right,bottom]=insets
   const fitScale=Math.min((w-left-right)/r.width,(h-top-bottom)/r.height)
   if(fitScale>0&&fitScale<1){
     style.scale=String(e[2]*fitScale)
     r=el.getBoundingClientRect()
   }
   const offset=clearOffset(r,e[0]*w,e[1]*h,w,h,insets,occupied)
   if(!offset){style.translate=translate;style.scale=scale;return}
   const [x,y]=offset
   style.translate=x+'px '+y+'px'
   return positions[id]=[x/w,y/h,e[2]]
 }
 function defaults(){
   positions={}
   for(const el of Object.values(elements))el.style.translate=el.style.scale=''
 }
 function apply(){
   defaults()
   const occupied=boxes([...fixed,...movable.filter(id=>!layout[id]).map(id=>elements[id])])
   for(const id of priority){
     const el=elements[id]
     if(!layout[id]||!el.offsetWidth)continue
     if(!place(id,layout[id],occupied)){defaults();return}
     occupied.push(el.getBoundingClientRect())
   }
 }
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
     if(!$('arrangePosition').hidden)report(positions[id])
   }
 }
 function report(offset){
   const [x,y]=offset||[0,0]
   const distance=(value,negative,positive)=>{
     const pixels=Math.abs(Math.round(value))
     return pixels?`${value<0?negative:positive} ${pixels} ${pixels===1?'pixel':'pixels'}`:''
   }
   const status=$('arrangeOffset')
   const wording=[distance(x*root.clientWidth,'Left','Right'),distance(y*root.clientHeight,'Up','Down')].filter(Boolean).join(' · ')||'Default position'
   if(status.textContent!==wording)status.textContent=wording
 }
 function move(dx,dy){
   const w=root.clientWidth,h=root.clientHeight
   if(!picked||!w||!h)return
   const [x,y,size]=positions[picked]||[0,0,1]
   const next=place(picked,[x+dx/w,y+dy/h,size])
   if(!next)return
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
   const [x,y,size]=positions[picked]||[0,0,1]
   const scale=Math.round(Math.max(sizes[0],Math.min(sizes[1],size+step))*10)/10
   const offset=place(picked,[x,y,scale])
   if(!offset)return
   layout[picked]=offset;save()
   if(!$('arrangePosition').hidden)report(offset)
 }
 function endDrag(commit=false){
   if(!drag)return
   const {id,pointer,preview}=drag
   drag=null
   if(commit&&preview){layout[id]=preview;save()}
   else if(preview)apply()
   if(!$('arrangePosition').hidden)report(positions[id])
   if(layer.hasPointerCapture(pointer))layer.releasePointerCapture(pointer)
 }
 function stop(){
   if(!layer)return
   endDrag();pick(null);layer.close();layer.remove();layer=null
   document.body.classList.remove('arranging')
   apply()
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
     const [fx,fy,s]=positions[id]||[0,0,1]
     drag={id,pointer:e.pointerId,x:e.clientX,y:e.clientY,fx,fy,s,preview:null}
     layer.setPointerCapture(e.pointerId);e.preventDefault()
   }
   layer.onpointermove=e=>{
     if(!drag||e.pointerId!==drag.pointer)return
     if((e.pointerType==='mouse'||e.pointerType==='pen')&&!(e.buttons&1)){endDrag();return}
     const w=root.clientWidth,h=root.clientHeight
     if(!w||!h)return
     const next=place(drag.id,[drag.fx+(e.clientX-drag.x)/w,drag.fy+(e.clientY-drag.y)/h,drag.s])
     if(next)drag.preview=next
   }
   layer.onpointerup=e=>{if(drag?.pointer===e.pointerId)endDrag(e.button===0)}
   layer.onpointercancel=layer.onlostpointercapture=e=>{
     if(drag?.pointer===e.pointerId)endDrag()
   }
 }
 function reflow(next){
   insets=next
   endDrag();apply()
   if(layer&&!$('arrangePosition').hidden)report(positions[picked])
 }
 addEventListener('resize',()=>reflow(measure()))
 const observer=new ResizeObserver(()=>{
   const next=measure()
   if(next.some((value,i)=>value!==insets[i]))reflow(next)
   else if(!drag&&Object.keys(layout).length)apply()
 })
 for(const el of [...insetProbes,...fixed,...Object.values(elements)])observer.observe(el)
 apply()
 // A setting may have changed the free edge space since the last look.
 // For a pad that comes to the thumb: the safe edges, and the boxes of every
 // other control on the screen.
 const self={start,stop,apply(){insets=measure();apply()},active:()=>!!layer,notify:null,
   insets:()=>insets,around:id=>boxes([...fixed,...movable.filter(key=>key!==id).map(key=>elements[key])])}
 return self
}
