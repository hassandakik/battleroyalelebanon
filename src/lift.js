// A goods lift is a door record whose shape is the deck at its lowest stop.
// `open` sends it up and `lift.at` is how far it has risen, so every list
// that already moves, streams or publishes doors carries lifts as well.
// A lift with a stop between has `lift.mid`, and `lift.half` sends it there.
export const pace=2.4
// The deck at a stop stands this far proud of the floor there.
const lip=.05
// The deck of a lift from the ground at `floor` to a landing `rise` higher.
// `low` and `high` are the waiting spots beside each stop, from the centre.
// `mid` is a stop between: {at, spot, face}. The doorway there is in the
// shaft wall, and `face` is [axis, line, side, sill, lintel]: a body whose
// centre is not on the deck's side of that line, measured from the deck's
// centre, leans through the doorway, which is open from `sill` to `lintel`
// above `floor`.
export const hoist=(x,floor,z,w,d,rise,low,high,mid=null,names=['ground','top'])=>({shape:[x,floor+lip-.1,z,w,.2,d],axis:'y',open:false,lift:{rise,at:0,low,high,names,...(mid?{mid,half:false}:{})}})
// Every stop from the lowest up: its height above the lowest and its waiting spot.
export const stops=({lift:l})=>[{at:0,spot:l.low},...(l.mid?[l.mid]:[]),{at:l.rise,spot:l.high}]
// The height the deck is sent to.
export const target=({open,lift:l})=>l.half&&l.mid?l.mid.at:open?l.rise:0
const aim=(d,i,list=stops(d))=>{
 const l=d.lift,between=i>0&&i<list.length-1
 // For the stop between, `open` keeps the way the deck travels to reach it.
 d.open=between?l.at<list[i].at:i>0
 if(l.mid)l.half=between
}
// What a body with its feet at p means to a deck `at` high that is about to
// move by dy: it rides, it is in the way, or neither. A body that overhangs
// the edge is in the way of a rising deck until it steps on or off.
export function meets(d,at,p,dy=0){
 const [x,y,z,w,h,depth]=d.shape,top=y+at+h/2,low=top-h
 const out=Math.max(Math.abs(p.x-x)-w/2,Math.abs(p.z-z)-depth/2)
 if(out>.34)return null
 if(out<.12&&p.y>top-.12&&p.y<top+.3){
   // A rider who leans through the doorway of the stop between would be
   // carried into the wall over or under it. The deck waits short of that.
   const face=dy&&d.lift.mid?.face
   if(face&&((face[0]?p.z-z:p.x-x)-face[1])*face[2]<0){
     const floor=y+h/2-lip,sill=floor+face[3],lintel=floor+face[4],head=p.y+(p.tall||1.8)
     if(dy>0?p.y<lintel&&head+dy>lintel:head>sill&&p.y+dy<sill)return 'block'
   }
   return 'ride'
 }
 const head=p.y+(p.tall||1.8)
 return (dy>0?head>low&&p.y+.02<top+dy:dy<0&&head>low+dy&&p.y<top-.1)?'block':null
}
// The stop a body waits beside, or -1.
function beside(d,p,list=stops(d)){
 const [x,y,z,,h]=d.shape
 return list.findIndex(({at,spot:[u,v]})=>Math.abs(p.y-y-h/2-at)<.8&&Math.hypot(p.x-x-u,p.z-z-v)<1.7)
}
// Who may send the deck: a rider, or someone at a stop it is not bound for.
export function calls(d,p){
 if(meets(d,d.lift.at,p)==='ride')return true
 const list=stops(d),i=beside(d,p,list)
 return i>=0&&list[i].at!==target(d)
}
// One press of Use. A rider picks the next stop up, and from the top the
// lowest again, so any stop is two presses away at most. Someone waiting
// beside a stop calls the deck there. Returns whether anything was sent.
export function send(d,p){
 const list=stops(d),goal=target(d)
 if(meets(d,d.lift.at,p)==='ride'){aim(d,(list.findIndex(s=>s.at===goal)+1)%list.length,list);return true}
 const i=beside(d,p,list)
 if(i<0||list[i].at===goal)return false
 aim(d,i,list);return true
}
// What the next press of Use does, for the prompt.
export function prompt(d,riding){
 if(!riding)return 'Call lift'
 const list=stops(d),names=d.lift.names
 return 'Lift to '+(names[(list.findIndex(s=>s.at===target(d))+1)%list.length]||'next stop')
}
// One step at a steady pace toward the stop it was sent to. It waits, and
// reports false, while any body is in its way.
export function travel(d,dt,bodies){
 const l=d.lift,goal=target(d),gap=goal-l.at
 if(!gap||l.held)return false
 const dy=Math.sign(gap)*Math.min(Math.abs(gap),pace*dt)
 for(const p of bodies)if(meets(d,l.at,p,dy)==='block')return false
 l.at=Math.abs(gap-dy)<1e-6?goal:l.at+dy
 return true
}
// Snapshot form: the direction in the low bit, the height in centimetres above it.
// A deck bound for the stop between adds a half. An older page reads the
// number with bit operations, which drop the half: it sees the direction and
// the height as before, and takes a deck resting between for one that is held.
export const pack=d=>d.lift?+!!d.open+2*Math.round(d.lift.at*100)+(d.lift.half?.5:0):+!!d.open
// t is the snapshot's match time, so a repeated snapshot is not read twice.
export function unpack(d,v,t){
 const open=!!(v&1),l=d.lift
 d.open=open
 if(!l)return
 if(l.mid)l.half=v%1!==0
 const at=Math.min(l.rise,(v>>1)/100)
 // Two snapshots at one height short of its stop: the room is holding the
 // deck for somebody this browser may not see. Stay with it.
 if(t!==l.t){l.held=at===l.seen&&open===l.way&&at!==target(d);l.seen=at;l.way=open;l.t=t}
 // Otherwise a deck this browser is moving itself keeps its height, which
 // leads the room's by the connection delay, unless it has drifted a metre.
 if(l.held||!l.led||Math.abs(at-l.at)>1)l.at=at
 l.led=false
}
