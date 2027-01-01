// A goods lift is a door record whose shape is the deck at its lowest stop.
// `open` sends it up and `lift.at` is how far it has risen, so every list
// that already moves, streams or publishes doors carries lifts as well.
export const pace=2.4
// The deck of a lift from the ground at `floor` to a landing `rise` higher.
// `low` and `high` are the waiting spots beside each stop, from the centre.
export const hoist=(x,floor,z,w,d,rise,low,high)=>({shape:[x,floor-.05,z,w,.2,d],axis:'y',open:false,lift:{rise,at:0,low,high}})
// What a body with its feet at p means to a deck `at` high that is about to
// move by dy: it rides, it is in the way, or neither. A body that overhangs
// the edge is in the way of a rising deck until it steps on or off.
export function meets(d,at,p,dy=0){
 const [x,y,z,w,h,depth]=d.shape,top=y+at+h/2,low=top-h
 const out=Math.max(Math.abs(p.x-x)-w/2,Math.abs(p.z-z)-depth/2)
 if(out>.34)return null
 if(out<.12&&p.y>top-.12&&p.y<top+.3)return 'ride'
 const head=p.y+(p.tall||1.8)
 return (dy>0?head>low&&p.y+.02<top+dy:dy<0&&head>low+dy&&p.y<top-.1)?'block':null
}
// Who may send the deck: a rider, or someone at the stop it has left.
export function calls(d,p){
 if(meets(d,d.lift.at,p)==='ride')return true
 const [x,y,z,,h]=d.shape,[u,v]=d.open?d.lift.low:d.lift.high
 return Math.abs(p.y-y-h/2-(d.open?0:d.lift.rise))<.8&&Math.hypot(p.x-x-u,p.z-z-v)<1.7
}
// One step at a steady pace toward the stop it was sent to. It waits, and
// reports false, while any body is in its way.
export function travel(d,dt,bodies){
 const l=d.lift,goal=d.open?l.rise:0,gap=goal-l.at
 if(!gap||l.held)return false
 const dy=Math.sign(gap)*Math.min(Math.abs(gap),pace*dt)
 for(const p of bodies)if(meets(d,l.at,p,dy)==='block')return false
 l.at=Math.abs(gap-dy)<1e-6?goal:l.at+dy
 return true
}
// Snapshot form: the direction in the low bit, the height in centimetres above it.
export const pack=d=>d.lift?+!!d.open+2*Math.round(d.lift.at*100):+!!d.open
// t is the snapshot's match time, so a repeated snapshot is not read twice.
export function unpack(d,v,t){
 const open=!!(v&1),l=d.lift
 d.open=open
 if(!l)return
 const at=Math.min(l.rise,(v>>1)/100)
 // Two snapshots at one height short of its stop: the room is holding the
 // deck for somebody this browser may not see. Stay with it.
 if(t!==l.t){l.held=at===l.seen&&open===l.way&&at!==(open?l.rise:0);l.seen=at;l.way=open;l.t=t}
 // Otherwise a deck this browser is moving itself keeps its height, which
 // leads the room's by the connection delay, unless it has drifted a metre.
 if(l.held||!l.led||Math.abs(at-l.at)>1)l.at=at
 l.led=false
}
