// The squad marker and the arithmetic of the big map. Nothing here touches the
// page: the map, the radar, the room server and the tests share it.
export const markerColor='#ff62d2'
// Half the width of the ground the map shows at its widest: a district is
// 512 m across, a battle on the connected maps 2 km around its start.
export const extent=region=>region?1024:256
// How far the map may be enlarged.
export const deepest=half=>half>256?16:6
// Pixels to a metre when the whole square fits a screen of w by h pixels.
export const fit=(w,h,half)=>Math.min(w,h)/(2*half)
const bound=(v,low,high)=>Math.max(low,Math.min(high,v))
// A view is {x,z,zoom}: the ground under the middle of the screen, north up,
// and how much it is enlarged. `mid` is the middle of the play area.
export function clampView(view,half,mid={x:0,z:0}){
 const zoom=bound(+view.zoom||1,1,deepest(half))
 return {x:bound(+view.x||0,mid.x-half,mid.x+half),z:bound(+view.z||0,mid.z-half,mid.z+half),zoom}
}
export function toScreen(view,w,h,half,p){
 const k=fit(w,h,half)*view.zoom
 return [w/2+(p.x-view.x)*k,h/2+(p.z-view.z)*k]
}
export function toWorld(view,w,h,half,px,py){
 const k=fit(w,h,half)*view.zoom
 return {x:view.x+(px-w/2)/k,z:view.z+(py-h/2)/k}
}
// Enlarge or reduce about a point of the screen: the ground under it stays put.
export function zoomAt(view,w,h,half,px,py,factor,mid){
 const at=toWorld(view,w,h,half,px,py),zoom=bound(view.zoom*factor,1,deepest(half)),k=fit(w,h,half)*zoom
 return clampView({x:at.x-(px-w/2)/k,z:at.z-(py-h/2)/k,zoom},half,mid)
}
// Slide the map by a distance on the screen.
export function pan(view,w,h,half,dx,dy,mid){
 const k=fit(w,h,half)*view.zoom
 return clampView({x:view.x-dx/k,z:view.z-dy/k,zoom:view.zoom},half,mid)
}
// A marker is a whole metre inside the play area.
export function clampPoint(p,half,mid={x:0,z:0}){
 return {x:Math.round(bound(p.x,mid.x-half,mid.x+half)),z:Math.round(bound(p.z,mid.z-half,mid.z+half))}
}
// Marking a spot sets the marker there. Marking on the marker again, within
// `reach` metres of it, takes it away.
export function toggle(current,point,reach,half,mid){
 if(!point||![point.x,point.z].every(Number.isFinite))return current||null
 // Beyond the edge the marker goes on the edge, and marking there again
 // takes it away like anywhere else.
 const next=clampPoint(point,half,mid)
 if(current&&Math.min(Math.hypot(current.x-point.x,current.z-point.z),Math.hypot(current.x-next.x,current.z-next.z))<=reach)return null
 return next
}
// How near a tap must be to count as on the marker: a fingertip on the screen,
// whatever the enlargement.
export const tapReach=(scale,px=22)=>px/scale
// Looking at a marker from far away is less exact than pointing at the map.
export const lookReach=d=>Math.max(6,d*.06)
// The spot somebody looks at: the first wall on the line, or where the line
// meets open ground. `ray` is the physics query, `ground` the terrain height.
export function sight(o,d,far,ray,ground,step=2){
 let reach=ray(o,d,far)
 if(!(reach<far)){
   if(d.y>-.01)return null
   reach=0
   for(let t=step;t<=far&&!reach;t+=step)if(o.y+d.y*t<=ground(o.x+d.x*t,o.z+d.z*t))reach=t
   if(!reach)return null
 }
 return {x:o.x+d.x*reach,z:o.z+d.z*reach,d:reach}
}
// The eight winds, clockwise from north, for a spoken position.
export function compass(dx,dz){
 return ['north','north-east','east','south-east','south','south-west','west','north-west'][(Math.round(Math.atan2(dx,-dz)/(Math.PI/4))+8)%8]
}
// What a browser adds to a room ping to place the marker or take it away.
export const order=point=>point?{at:[Math.round(point.x*10)/10,Math.round(point.z*10)/10]}:{off:true}
// The room server's reading of that: null for an ordinary ping, false for
// something that is neither, else what to append to the ping it sends on.
export function ordered(data,limit=4096){
 if(data?.off===true)return {off:1}
 if(data?.at===undefined)return null
 const at=data.at
 if(!Array.isArray(at)||at.length!==2||!at.every(v=>Number.isFinite(v)&&Math.abs(v)<=limit))return false
 return {mark:1,x:Math.round(at[0]*10)/10,z:Math.round(at[1]*10)/10}
}
// What a ping from the room means to a browser: a marker, its removal, or
// the short flash of an ordinary ping.
export const heard=m=>m?.off?{marker:null}:m?.mark&&Number.isFinite(m.x)&&Number.isFinite(m.z)?{marker:{x:m.x,z:m.z}}:{ping:true}
