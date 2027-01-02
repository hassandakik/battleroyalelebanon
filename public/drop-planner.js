// Optional web tactical planner. Uses the same map projection and only the
// local player, public zone/flight and already disclosed squad map markers.
export const projection=(half,size=512)=>({
 point:({x,z})=>[(x+half)*size/(2*half),(z+half)*size/(2*half)],
 world:(u,v)=>({x:(u/size*2-1)*half,z:(v/size*2-1)*half})
})
export function clampPin(p,half){
 const bound=v=>Math.round(Math.max(-half,Math.min(half,v)))
 return {x:bound(p.x),z:bound(p.z)}
}
export function routeLine(g,points,style,width,dash=[]){
 g.beginPath();g.strokeStyle=style;g.lineWidth=width;g.setLineDash(dash)
 points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.stroke();g.setLineDash([])
}
function terrain(g,site,base){
 if(!site.region){g.drawImage(base,0,0,512,512);return}
 const r=site.region,o=site.where(),left=o.x-1024,top=o.z-1024
 for(let i=0;i<64;i++)for(let j=0;j<64;j++){
  const x=left+i*32+16,z=top+j*32+16,h=r.height(x,z)
  g.fillStyle=h<.4?'#214b65':r.inside(x,z)?'hsl(164 20% '+Math.min(55,Math.max(12,24+h*.02))+'%)':'#14181c'
  g.fillRect(i*8,j*8,8,8)
 }
 const seen=new Set()
 for(let i=Math.floor(left/256);i<=Math.floor((left+2048)/256);i++)for(let j=Math.floor(top/256);j<=Math.floor((top+2048)/256);j++)
  for(const id of r.roadIds(i,j))if(!seen.has(id)){
   seen.add(id);const s=r.segment(id)
   routeLine(g,[[(s.a.x-left)/4,(s.a.z-top)/4],[(s.b.x-left)/4,(s.b.z-top)/4]],s.type<3?'#e7b77a':'#b4c3b5',s.type<3?2:1)
  }
}
export function installPlanner(doc=document){
 const $=id=>doc.getElementById(id),panel=$('panel'),pause=$('pause'),reset=$('reset')
 if(!panel||!pause||!reset)return
 let view,pin,previousTick=-1,lastOrigin
 const button=doc.createElement('button');button.id='dropPlanner';button.textContent='Tactical map · M';button.hidden=true
 reset.before(button)
 const resume=$('continue'),roomButton=button.cloneNode(true);roomButton.id='roomDropPlanner';resume.before(roomButton)
 const dialog=doc.createElement('dialog');dialog.id='tacticalPlanner';dialog.setAttribute('aria-label','Tactical deployment map')
 dialog.innerHTML='<div class="plan-top"><strong>TACTICAL MAP</strong><button id="closePlan">Close</button></div><p id="planStatus" role="status"></p><canvas id="planCanvas" width="512" height="512" tabindex="0" aria-label="North-up map. Tap a landing point or use arrow keys to move your waypoint."></canvas><div class="plan-bottom"><output id="planDistance">Choose a waypoint</output><button id="clearPlan">Clear waypoint</button></div><p class="plan-note">Gold: flight or waypoint · Blue: current ring · White: next ring · Mint: squad. Map is a pause snapshot; online matches continue.</p>'
 doc.body.append(dialog)
 const css=doc.createElement('style');css.textContent='#tacticalPlanner{color:#fff;background:#102129;border:1px solid #6a8589;border-radius:12px;width:min(590px,94vw);max-height:94vh;overflow:auto;padding:12px}#tacticalPlanner::backdrop{background:#050c12c9}.plan-top,.plan-bottom{display:flex;align-items:center;justify-content:space-between;gap:12px}.plan-top button,.plan-bottom button{width:auto;margin:0;min-height:44px;font-size:13px}.plan-top strong{color:#ffbf81}#planCanvas{display:block;position:static;width:min(100%,60vh);height:auto;margin:auto;border:1px solid #a1b9b5;cursor:crosshair;touch-action:none}#tacticalPlanner p{font-size:12px;margin:6px 0}#tacticalPlanner output{position:static;font-size:12px;letter-spacing:0;background:none;padding:0}.plan-bottom{margin-top:8px}@media(max-height:450px){#tacticalPlanner{width:min(760px,96vw)}#planCanvas{width:48vh}}'
 doc.head.append(css)
 const canvas=$('planCanvas'),g=canvas.getContext('2d')
 const image=doc.createElement('canvas');image.width=image.height=512
 function render(){
  if(!view)return
  const {p,zone,plane,marks,half}=view,{point}=projection(half)
  g.clearRect(0,0,512,512);g.drawImage(image,0,0)
  g.strokeStyle='#c3d6c44a';g.lineWidth=1
  for(let i=1;i<8;i++){g.beginPath();g.moveTo(i*64,0);g.lineTo(i*64,512);g.moveTo(0,i*64);g.lineTo(512,i*64);g.stroke()}
  function ring(z,color,dash=[]){const [x,y]=point(z);g.beginPath();g.arc(x,y,z.r*256/half,0,Math.PI*2);g.strokeStyle=color;g.lineWidth=3;g.setLineDash(dash);g.stroke();g.setLineDash([])}
  if(zone){ring(zone,'#42dbff');if(zone.to)ring(zone.to,'#fff',[7,5])}
  if(plane)routeLine(g,[point(plane.start),point(plane.end)],'#ffcd81',4,[9,6])
  function dot(at,r,color){const [x,y]=point(at);g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fillStyle=color;g.fill();g.lineWidth=2;g.strokeStyle='#112129';g.stroke()}
  for(const m of marks)if(m.color!=='#ffdf73')dot(m,5,m.color)
  dot(p,7,'#ff7843')
  if(pin){routeLine(g,[point(p),point(pin)],'#ffdb77',2,[5,4]);dot(pin,8,'#ffdf73')}
  g.fillStyle='#fff';g.font='bold 16px system-ui';g.fillText('N ↑',12,22)
  $('planDistance').textContent=pin?Math.round(Math.hypot(pin.x-p.x,pin.z-p.z))+' m to waypoint':'Choose a waypoint'
 }
 function show(){
  if(!view||!view.zone||dialog.open||!panel.hidden&&reset.hidden&&resume.hidden)return
  if(panel.hidden)pause.click()
  if(panel.hidden)return
  terrain(image.getContext('2d'),view.site,view.base)
  $('planStatus').textContent=view.site.place.name+' · '+(2*view.half)+' m across'
  dialog.showModal();render();canvas.focus()
 }
 const shortcut=e=>e.altKey||e.ctrlKey||e.metaKey
 function choose(p){pin=clampPin(p,view.half);render()}
 canvas.addEventListener('pointerdown',e=>{if(!view||e.button!==0)return;const b=canvas.getBoundingClientRect();choose(projection(view.half).world((e.clientX-b.left)*512/b.width,(e.clientY-b.top)*512/b.height))})
 canvas.addEventListener('keydown',e=>{
  const dirs={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]},d=dirs[e.key]
  if(!view||!d||shortcut(e))return
  e.preventDefault();e.stopPropagation()
  const p=pin||view.p,step=view.half/32;choose({x:p.x+d[0]*step,z:p.z+d[1]*step})
 })
 $('clearPlan').onclick=()=>{pin=null;render()}
 $('closePlan').onclick=()=>dialog.close()
 button.onclick=roomButton.onclick=show
 doc.addEventListener('keydown',e=>{
  // During play M belongs to the game's own big map; this one is for the pause menu.
  if(e.code!=='KeyM'||e.repeat||shortcut(e)||e.target?.matches('input,select,textarea')||$('pack')?.open||!view?.zone||panel.hidden&&$('bigMap')||!panel.hidden&&reset.hidden&&resume.hidden)return
  e.preventDefault();e.stopImmediatePropagation()
  if(dialog.open)dialog.close();else show()
 },true)
 for(const id of ['reset','exit','royale','start','continue'])$(id)?.addEventListener('click',()=>{if(id!=='continue'&&id!=='start'){pin=null;view=null;button.hidden=roomButton.hidden=true}if(dialog.open)dialog.close()})
 const watch=new MutationObserver(()=>{button.hidden=reset.hidden||!view?.zone;roomButton.hidden=resume.hidden||!view?.zone;if(dialog.open&&panel.hidden)dialog.close()})
 watch.observe(resume,{attributes:true,attributeFilter:['hidden']});watch.observe(reset,{attributes:true,attributeFilter:['hidden']});watch.observe(panel,{attributes:true,attributeFilter:['hidden']})
 return (base,site,p,zone,marks,plane,t)=>{
  if(!zone||t<previousTick){pin=null}
  previousTick=t
  if(!zone){view=null;button.hidden=roomButton.hidden=true;return}
  const origin=site.where?.(),key=origin?origin.x+':'+origin.z:site.place.name
  if(lastOrigin!==key){pin=null;lastOrigin=key}
  // No terrain work or canvas redraw in the normal hot path.
  view={base,site,p,zone,marks,plane,half:site.region?1024:256}
  button.hidden=reset.hidden;roomButton.hidden=resume.hidden
  if(pin)return {...pin,color:'#ffdf73',r:9}
 }
}
if(typeof document!=='undefined')window.brlPlan=installPlanner()
