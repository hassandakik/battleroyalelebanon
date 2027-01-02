// The big map: the whole play area on one screen, north up. It opens over the
// game, which goes on underneath: keys still move the player. A click, a tap
// or Enter marks a spot for the squad, and the same on the marker removes it.
import {extent,fit,clampView,toScreen,toWorld,zoomAt,pan,toggle,tapReach,compass,markerColor} from './marker.js'
import {mapCanvas} from './land.js'
import {shortcut,plainEscape,gamepad} from './input.js'
import {actual} from './touchfix.js'
const $=id=>document.getElementById(id)
const turn=Math.PI*2
// The ground of the connected maps for one square window, as the radar
// colours it, drawn afresh for what is in view.
function survey(site,canvas,x,z,span){
 const c=canvas.getContext('2d'),r=site.region,n=canvas.width,cells=96,cell=span/cells,px=n/cells,left=x-span/2,top=z-span/2
 c.setTransform(1,0,0,1,0,0)
 for(let i=0;i<cells;i++)for(let j=0;j<cells;j++){
   const u=left+(i+.5)*cell,v=top+(j+.5)*cell,h=r.height(u,v),s=r.height(u+32,v+32)-h
   c.fillStyle=h<.4?'#1d4a63':r.inside(u,v)?'hsl(170 22% '+Math.min(58,Math.max(10,24+h*.02+s))+'%)':'#14181c'
   c.fillRect(Math.floor(i*px),Math.floor(j*px),Math.ceil(px),Math.ceil(px))
 }
 const k=n/span,seen=new Set()
 c.setTransform(k,0,0,k,-left*k,-top*k);c.lineCap='round'
 for(let i=Math.floor(left/256);i<=Math.floor((left+span)/256);i++)for(let j=Math.floor(top/256);j<=Math.floor((top+span)/256);j++)
   for(const id of r.roadIds(i,j))if(!seen.has(id)){
     seen.add(id)
     const s=r.segment(id)
     // Never thinner than a hair on the screen, never wider than the road.
     c.strokeStyle=s.type<3?'#f9b76b':'#cdddda';c.lineWidth=Math.max((s.type<3?2.2:s.type<5?1.5:1)/k,s.type<3?9:s.type<5?6:4)
     c.beginPath();c.moveTo(s.a.x,s.a.z);c.lineTo(s.b.x,s.b.z);c.stroke()
   }
 c.setTransform(1,0,0,1,0,0)
}
// A round length for the scale bar that is about `want` pixels long.
export function scaleBar(k,want=110){
 const metres=want/k
 for(const nice of [2000,1000,500,200,100,50,20,10,5])if(nice<=metres)return nice
 return 5
}
// site: the map; input: the controls, which hand over the mouse; view: the
// game's canvas; allowed: whether it may open now; middle: the middle of the
// play area; pin: the marker; set(point|null): place or remove it, false when
// refused; fix: the touch correction; spot: mark what the player looks at;
// relock: take the mouse back for looking.
export function bigMap({site,input,view,allowed,middle,origin,pin,set,fix=()=>[0,0],spot,relock,seated=()=>false}){
 const box=$('bigMap'),el=$('bigMapView'),note=$('bigMapNote'),radar=$('radar'),g=el.getContext('2d')
 const half=extent(!!site.region)
 let up=false,at={x:0,z:0,zoom:1},mid={x:0,z:0},from=null,cursor=null,w=1,h=1,ratio=1
 let frame=null,base=null,chart=null,stale=0,lostLock=false,escaped=0,held=0,coarse=false,bar={left:1e9,bottom:0}
 const scale=()=>fit(w,h,half)*at.zoom
 const say=text=>{if(note.textContent!==text)note.textContent=text}
 function help(){
   say(coarse?'Tap to mark for your squad · tap the marker to remove it · drag and pinch to look around':
     'Click or Enter marks for your squad · again on the marker removes it · arrows move the cursor · wheel or + − zooms · M closes')
 }
 function size(){
   const b=box.getBoundingClientRect()
   w=Math.max(1,Math.round(b.width));h=Math.max(1,Math.round(b.height));ratio=Math.min(2,globalThis.devicePixelRatio||1)
   if(el.width!==Math.round(w*ratio)||el.height!==Math.round(h*ratio)){el.width=Math.round(w*ratio);el.height=Math.round(h*ratio)}
   if(cursor){cursor.x=Math.min(w,cursor.x);cursor.y=Math.min(h,cursor.y)}
   const r=$('bigMapBar').getBoundingClientRect()
   bar={left:r.left-b.left,bottom:r.bottom-b.top}
 }
 const self=()=>frame?toScreen(at,w,h,half,frame.p):[w/2,h/2]
 const aim=()=>cursor??=(([x,y])=>({x:Math.max(0,Math.min(w,x)),y:Math.max(0,Math.min(h,y))}))(self())
 // Moving the cursor against an edge slides the map under it.
 function nudge(dx,dy){
   const c=aim(),x=c.x+dx,y=c.y+dy
   c.x=Math.max(0,Math.min(w,x));c.y=Math.max(0,Math.min(h,y))
   if(x!==c.x||y!==c.y)at=pan(at,w,h,half,c.x-x,c.y-y,mid)
 }
 function where(){
   if(!frame)return ''
   const p=toWorld(at,w,h,half,aim().x,aim().y),dx=p.x-frame.p.x,dz=p.z-frame.p.z,d=Math.round(Math.hypot(dx,dz))
   return d<3?'on you':d+' m '+compass(dx,dz)+' of you'
 }
 function place(px,py){
   const point=toWorld(at,w,h,half,px,py),next=toggle(pin(),point,tapReach(scale()),half,mid)
   const done=set(next)
   if(done===false)return say('Only the living can mark for the squad')
   if(!next)return say('Marker removed')
   const dx=next.x-(frame?.p.x??0),dz=next.z-(frame?.p.z??0)
   say('Marker set · '+Math.round(Math.hypot(dx,dz))+' m '+compass(dx,dz)+' of you')
 }
 function zoom(factor,px=cursor?.x??w/2,py=cursor?.y??h/2){at=zoomAt(at,w,h,half,px,py,factor,mid)}
 function open(){
   if(up||!allowed())return false
   up=true;box.hidden=false
   size()
   mid=middle();from={...origin()}
   at=clampView({x:mid.x,z:mid.z,zoom:1},half,mid)
   cursor=null;lostLock=false;chart=null;stale=0
   coarse=!document.pointerLockElement&&matchMedia('(pointer:coarse)').matches
   // A button held while the map opens is not a press on the map.
   held=bits(gamepad())
   input.divert((dx,dy,source)=>source==='pad'?nudge(dx*.3,dy*.45):nudge(dx,dy))
   help()
   el.focus({preventScroll:true})
   paint()
   return true
 }
 // True when it was open. After Escape the browser has let the mouse go:
 // take it back at once if it allows, or with the next click or key.
 function close(byEscape=false){
   if(!up)return false
   up=false;box.hidden=true;touches.clear()
   input.divert(null)
   if(byEscape)escaped=performance.now()
   view.focus({preventScroll:true})
   if(lostLock||byEscape){
     lostLock=false
     relock()
     const again=e=>{
       if(e.type==='keydown'&&e.code==='Escape')return
       removeEventListener('mousedown',again,true);removeEventListener('keydown',again,true)
       if(!up&&!document.pointerLockElement)relock()
     }
     addEventListener('mousedown',again,true);addEventListener('keydown',again,true)
   }
   return true
 }
 // The browser drops the mouse lock on Escape before or after the key
 // arrives. Either way that is the map closing, not a pause.
 function released(){
   if(up){lostLock=true;return true}
   return performance.now()-escaped<700
 }
 addEventListener('keydown',e=>{
   if(e.repeat||shortcut(e))return
   if(e.code==='KeyM'||e.code==='Comma'){
     if(e.target?.closest?.('input,select,textarea'))return
     if(up?close():open())e.preventDefault()
   }else if(up&&plainEscape(e)){e.preventDefault();close(true)}
 },true)
 // The map itself: arrows move a cursor, Enter marks under it.
 const steps={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}
 el.onkeydown=e=>{
   if(shortcut(e))return
   const d=steps[e.key]
   if(d){
     e.preventDefault()
     const n=e.shiftKey?96:24
     nudge(d[0]*n,d[1]*n);say('Cursor '+where())
   }else if(e.key==='Enter'){
     e.preventDefault()
     if(!e.repeat)place(aim().x,aim().y)
   }else if(e.code==='Equal'||e.code==='NumpadAdd'){e.preventDefault();zoom(1.3)}
   else if(e.code==='Minus'||e.code==='NumpadSubtract'){e.preventDefault();zoom(1/1.3)}
 }
 // Keep Tab inside the map while it is up.
 box.onkeydown=e=>{
   if(e.key!=='Tab'||shortcut(e))return
   const stops=[el,...box.querySelectorAll('button')],i=stops.indexOf(document.activeElement)
   e.preventDefault()
   stops[(i+(e.shiftKey?-1:1)+stops.length)%stops.length].focus()
 }
 $('bigMapIn').onclick=()=>zoom(1.5)
 $('bigMapOut').onclick=()=>zoom(1/1.5)
 $('bigMapMark').onclick=()=>place(aim().x,aim().y)
 $('bigMapClose').onclick=()=>close()
 // Fingers and an unlocked mouse: a tap marks, a drag slides, two fingers
 // enlarge. Touches have the screen's correction taken off.
 const touches=new Map()
 const local=e=>{const b=el.getBoundingClientRect(),[x,y]=actual(e,fix());return [x-b.left,y-b.top]}
 el.onpointerdown=e=>{
   if(e.button)return
   e.preventDefault()
   el.setPointerCapture(e.pointerId)
   const [x,y]=local(e)
   if(e.pointerType!=='mouse'){cursor=null;if(!coarse){coarse=true;help()}}
   touches.set(e.pointerId,{x,y,x0:x,y0:y,moved:touches.size>0})
   if(touches.size>1)for(const t of touches.values())t.moved=true
   el.focus({preventScroll:true})
 }
 el.onpointermove=e=>{
   const t=touches.get(e.pointerId)
   if(!t)return
   if((e.pointerType==='mouse'||e.pointerType==='pen')&&!(e.buttons&1)){touches.delete(e.pointerId);return}
   const [x,y]=local(e)
   if(touches.size===1){
     if(!t.moved&&Math.hypot(x-t.x0,y-t.y0)>9)t.moved=true
     if(t.moved)at=pan(at,w,h,half,x-t.x,y-t.y,mid)
   }else if(touches.size===2){
     const o=[...touches.values()].find(q=>q!==t),before=Math.hypot(t.x-o.x,t.y-o.y),after=Math.hypot(x-o.x,y-o.y)
     // The ground between the fingers stays between them.
     at=pan(at,w,h,half,(x-t.x)/2,(y-t.y)/2,mid)
     if(before>8&&after>8)at=zoomAt(at,w,h,half,(x+o.x)/2,(y+o.y)/2,after/before,mid)
   }
   t.x=x;t.y=y
 }
 el.onpointerup=e=>{
   const t=touches.get(e.pointerId)
   touches.delete(e.pointerId)
   if(t&&!t.moved&&!e.button)place(t.x,t.y)
 }
 el.onpointercancel=el.onlostpointercapture=e=>{touches.delete(e.pointerId)}
 el.oncontextmenu=e=>e.preventDefault()
 el.addEventListener('wheel',e=>{
   e.preventDefault()
   const [x,y]=local(e)
   if(e.deltaY)zoom(e.deltaY<0?1.25:.8,x,y)
 },{passive:false})
 // With the mouse held for looking, its events arrive at the game's canvas:
 // movement comes through the controls, a click marks under the cursor.
 addEventListener('mousedown',e=>{
   if(!up||document.pointerLockElement!==view||e.button)return
   e.preventDefault();place(aim().x,aim().y)
 },true)
 view.addEventListener('wheel',e=>{if(up&&document.pointerLockElement===view&&e.deltaY)zoom(e.deltaY<0?1.25:.8,aim().x,aim().y)},{passive:true})
 // The radar is the way in on a touch screen: a tap opens the map, a longer
 // press marks what the player is looking at.
 let press=0
 radar.onpointerdown=e=>{
   if(e.button||press)return
   press=setTimeout(()=>{press=0;spot()},450)
 }
 radar.onpointerup=e=>{
   if(!press||e.button)return
   clearTimeout(press);press=0;open()
 }
 radar.onpointercancel=radar.onpointerleave=()=>{clearTimeout(press);press=0}
 radar.oncontextmenu=e=>e.preventDefault()
 addEventListener('resize',()=>{if(up){size();at=clampView(at,half,mid)}})
 // Controller: the right stick moves the cursor through the controls; A
 // marks, B or the D-pad button that opened it closes, the triggers zoom.
 const bits=p=>{let n=0;if(p)for(let i=0;i<16;i++)if(p.buttons[i]?.pressed)n|=1<<i;return n}
 let polled=0
 function controller(){
   const p=gamepad(),now=bits(p),fresh=now&~held,time=performance.now()
   // A held trigger doubles or halves the map in about a second, at any frame rate.
   const step=2**(Math.min(.25,(time-polled)/1000)*1.1)
   held=now;polled=time
   if(!p)return
   if(fresh&1)place(aim().x,aim().y)
   if(now&64)zoom(1/step,aim().x,aim().y)
   if(now&128)zoom(step,aim().x,aim().y)
   if(fresh&2||fresh&(seated()?1<<12:1<<15))close()
 }
 function ground(k){
   if(!site.region){
     base??=mapCanvas(site,1024,true,false)
     const [x,y]=toScreen(at,w,h,half,{x:-256,z:-256})
     g.drawImage(base,x,y,512*k,512*k)
     return
   }
   // What is in view, redrawn once the view has been still for a moment.
   const o=origin(),span=Math.max(w,h)/k,x=at.x+o.x,z=at.z+o.z,now=performance.now()
   const same=chart&&chart.x===x&&chart.z===z&&chart.span===span
   if(!same&&!stale)stale=now
   if(!chart||!same&&now-stale>140){
     const canvas=chart?.canvas||Object.assign(document.createElement('canvas'),{width:1024,height:1024})
     survey(site,canvas,x,z,span)
     chart={canvas,x,z,span};stale=0
   }
   if(same)stale=0
   const [px,py]=toScreen(at,w,h,half,{x:chart.x-o.x-chart.span/2,z:chart.z-o.z-chart.span/2})
   g.drawImage(chart.canvas,px,py,chart.span*k,chart.span*k)
 }
 function paint(){
   const k=scale(),point=p=>toScreen(at,w,h,half,p),zoomed=at.zoom.toFixed(2)
   // For anything that reads the page rather than the picture.
   if(el.dataset.zoom!==zoomed)el.dataset.zoom=zoomed
   g.setTransform(ratio,0,0,ratio,0,0)
   g.fillStyle='#0b1a22';g.fillRect(0,0,w,h)
   ground(k)
   // The edge of the play area.
   const [ex,ey]=point({x:mid.x-half,z:mid.z-half})
   g.strokeStyle='#ffffff55';g.lineWidth=1;g.setLineDash([]);g.strokeRect(ex,ey,2*half*k,2*half*k)
   if(!frame){return}
   const {p,yaw,zone,marks,plane,halfView}=frame
   const ring=c=>{const [x,y]=point(c);g.moveTo(x+c.r*k,y);g.arc(x,y,c.r*k,0,turn)}
   if(zone){
     g.beginPath();g.rect(0,0,w,h);ring(zone)
     g.fillStyle='rgba(188,31,42,.3)';g.fill('evenodd')
     g.beginPath();ring(zone);g.strokeStyle='#35d3ff';g.lineWidth=3;g.stroke()
     if(zone.to){g.beginPath();ring(zone.to);g.strokeStyle='#fff';g.lineWidth=2;g.setLineDash([9,6]);g.stroke();g.setLineDash([])}
   }
   if(plane){
     const a=point(plane.start),b=point(plane.end)
     g.beginPath();g.moveTo(a[0],a[1]);g.lineTo(b[0],b[1]);g.lineWidth=3;g.strokeStyle='#ffd080';g.setLineDash([11,7]);g.stroke();g.setLineDash([])
   }
   let marker=null
   for(const m of marks){
     if(m.marker){marker=m;continue}
     const [x,y]=point(m)
     g.beginPath();g.arc(x,y,Math.max(5,(m.r||7)*.85),0,turn)
     g.fillStyle=m.color;g.strokeStyle='#06212b';g.lineWidth=2;g.fill();g.stroke()
     if(m.text){g.fillStyle='#06212b';g.font='700 12px Arial';g.textAlign='center';g.textBaseline='middle';g.fillText(m.text,x,y+.5)}
   }
   const [sx,sy]=point(p)
   if(marker){
     const [x,y]=point(marker),d=Math.round(Math.hypot(marker.x-p.x,marker.z-p.z))
     g.beginPath();g.moveTo(sx,sy);g.lineTo(x,y);g.strokeStyle=markerColor;g.lineWidth=2;g.setLineDash([6,5]);g.stroke();g.setLineDash([])
     g.beginPath();g.moveTo(x,y-13);g.lineTo(x+10,y);g.lineTo(x,y+13);g.lineTo(x-10,y);g.closePath()
     g.fillStyle=markerColor;g.strokeStyle='#fff';g.lineWidth=2.5;g.fill();g.stroke()
     g.font='700 13px monospace';g.textAlign='center';g.textBaseline='top'
     g.lineWidth=4;g.strokeStyle='#06141c';g.strokeText(d+' m',x,y+17);g.fillStyle='#fff';g.fillText(d+' m',x,y+17)
   }
   // You: the fan is the view, the arrow the heading.
   g.save();g.translate(sx,sy)
   const forward=-Math.PI/2-yaw
   g.beginPath();g.moveTo(0,0);g.arc(0,0,64,forward-halfView,forward+halfView);g.closePath()
   g.fillStyle='rgba(255,193,105,.26)';g.fill()
   g.rotate(-yaw);g.fillStyle='#ff7835';g.strokeStyle='#fff';g.lineWidth=2.5;g.beginPath()
   g.moveTo(0,-14);g.lineTo(9,11);g.lineTo(0,6);g.lineTo(-9,11);g.closePath();g.fill();g.stroke()
   g.restore()
   if(cursor){
     const {x,y}=cursor
     g.beginPath();g.moveTo(x-14,y);g.lineTo(x-4,y);g.moveTo(x+4,y);g.lineTo(x+14,y);g.moveTo(x,y-14);g.lineTo(x,y-4);g.moveTo(x,y+4);g.lineTo(x,y+14)
     g.lineWidth=4;g.strokeStyle='#06141c';g.stroke();g.lineWidth=2;g.strokeStyle='#fff';g.stroke()
   }
   // North, the place and a length to judge distances by.
   g.font='700 14px system-ui,sans-serif';g.textAlign='left';g.textBaseline='top'
   g.lineWidth=4;g.strokeStyle='#06141c';g.fillStyle='#fff'
   const title='N ↑  '+site.place.name+' · '+(2*half)+' m across'+(at.zoom>1?' · ×'+at.zoom.toFixed(1):'')
   // On a narrow screen the title goes under the buttons instead of behind them.
   const tx=frame.left+12,ty=tx+g.measureText(title).width>bar.left-8?bar.bottom+8:frame.top+10
   g.strokeText(title,tx,ty);g.fillText(title,tx,ty)
   const metres=scaleBar(k),bx=frame.left+12,by=h-frame.bottom-40
   g.beginPath();g.moveTo(bx,by-5);g.lineTo(bx,by);g.lineTo(bx+metres*k,by);g.lineTo(bx+metres*k,by-5)
   g.lineWidth=4;g.strokeStyle='#06141c';g.stroke();g.lineWidth=2;g.strokeStyle='#fff';g.stroke()
   g.font='700 12px monospace';g.textBaseline='bottom'
   g.lineWidth=4;g.strokeStyle='#06141c';g.strokeText(metres+' m',bx,by-7);g.fillText(metres+' m',bx,by-7)
 }
 return {
   open,close,released,opened:()=>up,toggle:()=>{up?close():open()},
   // Called for every frame of the game with what the radar is given.
   draw(p,yaw,zone,marks,plane,halfView,edges=[0,0,0,0]){
     if(!up)return
     // The play area may have lost the right to be shown: a pause, a result.
     if(!allowed()){close();return}
     // The ground of the connected maps can be moved under the player.
     const o=origin()
     if(o.x!==from.x||o.z!==from.z){
       const dx=from.x-o.x,dz=from.z-o.z
       mid={x:mid.x+dx,z:mid.z+dz};at={...at,x:at.x+dx,z:at.z+dz};from={...o}
     }
     frame={p:{x:p.x,z:p.z},yaw,zone,marks,plane,halfView,left:edges[0],top:edges[1],bottom:edges[3]}
     controller()
     if(up)paint()
   }
 }
}
