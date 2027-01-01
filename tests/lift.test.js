import test from 'node:test'
import assert from 'node:assert/strict'
import {building} from '../src/building.js'
import {simulation,ready,step} from '../src/physics.js'
import {clientSimulation} from '../src/client-physics.js'
import {hoist,meets,calls,travel,pack,unpack,pace} from '../src/lift.js'
import {field} from '../src/field.js'
import {district} from '../src/district.js'
import {snapshot,blankState,restore} from '../src/duty.js'
await ready
// The furnished building on a flat yard, as the interior tests build it.
function yard(extra={},make=simulation){
 const solids=[],doors=[]
 building({doors,sign(){},box(x,y,z,w,h,d,c,solid){if(solid)solids.push([x,y,z,w,h,d])}},[1,2])
 const lift=doors.find(d=>d.lift),level={doors,...extra}
 return {solids,doors,lift,level,s:make([[0,-.5,0,60,1,60],...solids],null,level)}
}
const feet=s=>s.position().y-.885
function go(s,x,z,ticks=400){
 for(let i=0;i<ticks;i++){
   const p=s.position(),dx=x-p.x,dz=z-p.z,d=Math.hypot(dx,dz)
   if(d<.05)return true
   s.tick(3*dx/d,3*dz/d,false)
 }
 return false
}
const wait=(s,n)=>{for(let i=0;i<n;i++)s.tick(0,0,false)}
const start=(s,x,z,y=1)=>{s.teleport({x,y,z});wait(s,30)}

test('the building has one lift, from the yard to a gap in the roof parapet',()=>{
 const {solids,doors,lift}=yard()
 assert.equal(doors.filter(d=>d.lift).length,1);assert.equal(doors.indexOf(lift),2,'door indices 0 and 1 are unchanged')
 const [x,y,z,w,h,d]=lift.shape
 assert.deepEqual([x,z,w,d],[7.1,-3,2.16,2.16]);assert.ok(Math.abs(y+h/2-.05)<1e-9,'the deck lies flush with the yard')
 assert.equal(lift.lift.rise,6.4);assert.equal(lift.open,false);assert.equal(lift.lift.at,0)
 // Nothing solid stands in the shaft, at the yard side or in the gap above.
 const hits=(px,py,pz)=>solids.some(([u,v,t,a,b,c])=>Math.abs(px-u)<a/2+.33&&Math.abs(py-v)<b/2+.87&&Math.abs(pz-t)<c/2+.33)
 for(let py=1;py<=7.4;py+=.2)assert.ok(!hits(7.1,py,-3),'shaft '+py)
 for(let px=3.5;px<=9.5;px+=.25)assert.ok(!hits(px,6.4+.95,-3),'roof gap '+px)
 for(let px=7.1;px<=11;px+=.25)assert.ok(!hits(px,.95,-3),'yard side '+px)
 assert.ok(hits(5.9,7.3,-6)&&hits(5.9,7.3,0),'the rest of the east parapet stands')
})

test('the lift leaves the bot grid around the building exactly as it was',()=>{
 for(const area of [0,9]){
   const level=district(area,undefined,false),plain=level.solids.filter(b=>!(b[0]>6&&b[0]<8.5&&Math.abs(b[2]+3)<1.3&&b[3]<.2&&b[5]<.2))
   assert.equal(level.solids.length-plain.length,2,'two posts')
   const a=field(level.site.ground,level.solids,level.site.base),b=field(level.site.ground,plain,level.site.base)
   assert.deepEqual(a.open,b.open)
   // No walkable cell touches the shaft, so no bot can stand in it or under the deck.
   for(const k of a.open){const c=a.center(k);assert.ok(Math.abs(c.x-7.1)>2.4||Math.abs(c.z+3)>2.4)}
 }
})

test('a player rides from the yard to the roof at a steady pace, walks off, and comes back down',t=>{
 const {s,lift}=yard();t.after(()=>s.dispose())
 start(s,11,-3)
 assert.equal(s.nearby(),undefined,'no prompt while the deck waits at this stop')
 assert.ok(go(s,7.1,-3));wait(s,10)
 assert.ok(Math.abs(feet(s)-.05)<.03);assert.equal(s.aboard(),true)
 assert.equal(s.nearby(),lift);assert.equal(s.interact(),true);assert.equal(lift.open,true)
 let last=s.position().y,ticks=0
 while(lift.lift.at<lift.lift.rise&&ticks<400){
   s.tick(0,0,false);ticks++
   const y=s.position().y
   if(lift.lift.at<lift.lift.rise)assert.ok(Math.abs(y-last-pace*step)<.004,'steady at tick '+ticks+': '+(y-last))
   last=y
 }
 assert.equal(ticks,Math.ceil(6.4/(pace*step)));assert.equal(lift.lift.at,6.4)
 wait(s,20)
 assert.ok(Math.abs(feet(s)-6.45)<.03,'at roof level '+feet(s));assert.equal(s.aboard(),true)
 // Through the gap in the parapet onto the roof, and around it.
 assert.ok(go(s,4,-3));wait(s,10)
 assert.ok(Math.abs(feet(s)-6.4)<.03);assert.equal(s.aboard(),false)
 assert.ok(go(s,4,1));assert.ok(Math.abs(feet(s)-6.4)<.03)
 assert.equal(s.nearby(),undefined)
 // Back aboard and down again.
 assert.ok(go(s,4,-3));assert.ok(go(s,7.1,-3));wait(s,5)
 assert.equal(s.nearby(),lift);assert.equal(s.interact(),true);assert.equal(lift.open,false)
 wait(s,170)
 assert.equal(lift.lift.at,0);assert.ok(Math.abs(feet(s)-.05)<.03)
 assert.ok(go(s,11,-3));assert.ok(Math.abs(feet(s))<.03)
})

test('the lift is called from either stop and reverses under its rider',t=>{
 const {s,lift}=yard();t.after(()=>s.dispose())
 // Sent up empty, then called back from the yard.
 lift.open=true;start(s,9.4,-3);wait(s,200)
 assert.equal(lift.lift.at,6.4)
 assert.equal(s.nearby(),lift);assert.equal(s.interact(),true)
 assert.equal(s.nearby(),undefined,'already on its way')
 wait(s,170);assert.equal(lift.lift.at,0)
 // Up the stairs is not needed: stand on the roof and call it.
 start(s,4.6,-3,7.4)
 assert.ok(Math.abs(feet(s)-6.4)<.03)
 assert.equal(s.nearby(),lift);assert.equal(s.interact(),true);assert.equal(lift.open,true)
 wait(s,170);assert.equal(lift.lift.at,6.4)
 assert.ok(go(s,7.1,-3));wait(s,5);assert.equal(s.aboard(),true)
 // Half way down the rider changes their mind.
 assert.equal(s.interact(),true);wait(s,60)
 assert.ok(lift.lift.at>3.5&&lift.lift.at<4.5)
 assert.equal(s.interact(),true);assert.equal(lift.open,true)
 const low=lift.lift.at;wait(s,10);assert.ok(lift.lift.at>low)
 wait(s,120);assert.equal(lift.lift.at,6.4);assert.ok(Math.abs(feet(s)-6.45)<.03)
 // A prompt is not offered from inside the building or from the floor between.
 for(const [x,z,y] of [[4.8,-3,1],[4.8,-3,4.2],[-2,-3,7.4]]){s.teleport({x,y,z});wait(s,30);assert.equal(s.nearby(),undefined,[x,z,y]+'')}
})

test('a descending deck waits above anyone underneath and never traps them',t=>{
 const {s,lift}=yard();t.after(()=>s.dispose())
 lift.open=true;start(s,11,-3);wait(s,200);assert.equal(lift.lift.at,6.4)
 for(const low of [0,1,2]){
   // Standing, crouched, then prone under the deck as it comes down.
   lift.open=true;wait(s,200)
   assert.ok(go(s,7.1,-3));assert.equal(s.aboard(),false)
   assert.ok(s.stance(low))
   lift.open=false;wait(s,400)
   const tall=[1.74,1.24,.7][low],under=lift.lift.at-.15
   assert.ok(under>=tall-.02&&under<tall+.12,'stops just above the head: '+under+' for '+tall)
   assert.ok(s.free(s.position())||low>0,'not pressed into the body')
   assert.ok(Math.abs(s.position().y-[.885,.635,.365][low])<.03,'still on the ground')
   // They can always walk or crawl out, and then it finishes its trip.
   assert.ok(go(s,10.5,-3,900),'walked out');assert.ok(s.stance(0))
   wait(s,200);assert.equal(lift.lift.at,0)
 }
})

test('a body over the edge holds a rising deck until it steps on or off; a rider may jump, crouch or leave',t=>{
 const {s,lift}=yard();t.after(()=>s.dispose())
 // Half on the deck: it will not start.
 start(s,11,-3);assert.ok(go(s,8.4,-3));wait(s,5)
 assert.equal(s.aboard(),false)
 lift.open=true;wait(s,120)
 assert.ok(lift.lift.at<.1,'held at '+lift.lift.at);assert.ok(Math.abs(feet(s))<.06)
 // Stepping off lets it go; it is called back and boarded properly.
 assert.ok(go(s,10,-3));wait(s,200);assert.equal(lift.lift.at,6.4)
 assert.equal(s.interact(),true);wait(s,200);assert.equal(lift.lift.at,0)
 assert.ok(go(s,7.1,-3));assert.equal(s.interact(),true)
 // Jumping and crouching on the way up keeps the rider aboard.
 for(let i=0;i<150;i++)s.tick(0,0,i===20||i===70)
 assert.ok(s.crouch(true));wait(s,40)
 assert.equal(lift.lift.at,6.4);assert.ok(s.aboard());assert.ok(Math.abs(s.position().y-.635-6.45)<.03)
 assert.ok(s.crouch(false))
 // Walking off the open side in mid-air is allowed: the rider drops to the yard, unhurt by the deck.
 assert.equal(s.interact(),true);wait(s,60)
 assert.ok(go(s,10.5,-3));wait(s,120)
 assert.ok(Math.abs(feet(s))<.03);assert.equal(lift.lift.at,0)
 // A fall outside the world resets the lift with the doors.
 lift.open=true;wait(s,50);s.reset()
 assert.equal(lift.open,false);assert.equal(lift.lift.at,0)
})

test('on the room server one shared lift carries its rider and spares the others',t=>{
 const solids=[],doors=[]
 building({doors,sign(){},box(x,y,z,w,h,d,c,solid){if(solid)solids.push([x,y,z,w,h,d])}},[1,2])
 const level={doors,hosted:true},boxes=[[0,-.5,0,60,1,60],...solids],lift=doors[2]
 const a=simulation(boxes,null,level),b=simulation(boxes,null,level);t.after(()=>{a.dispose();b.dispose()})
 const people=()=>[a,b].map(s=>{const p=s.position();return {x:p.x,y:p.y-.885,z:p.z,hp:100}})
 // One room tick: the lift moves once, then each person takes three steps.
 const tick=(move=()=>{})=>{travel(lift,.05,people());for(const s of [a,b]){s.doors();for(let i=0;i<3;i++)move(s)||s.tick(0,0,false)}}
 a.teleport({x:7.1,y:1,z:-3});b.teleport({x:11,y:1,z:-3});for(let i=0;i<10;i++)tick()
 // A person's own steps never move a hosted lift.
 lift.open=true;for(let i=0;i<30;i++)a.tick(0,0,false)
 assert.equal(lift.lift.at,0)
 lift.open=false;assert.equal(a.interact(),true)
 for(let i=0;i<20;i++)tick()
 assert.ok(Math.abs(lift.lift.at-20*.05*pace)<1e-9)
 assert.ok(Math.abs(a.position().y-.885-.05-lift.lift.at)<.03,'rider follows');assert.ok(Math.abs(b.position().y-.885)<.03)
 for(let i=0;i<40;i++)tick()
 assert.equal(lift.lift.at,6.4);assert.ok(Math.abs(a.position().y-.885-6.45)<.03)
 // The rider steps onto the roof; the other walks under the deck before it is sent down.
 for(let i=0;i<40;i++)tick(s=>s===a?(go(a,4,-3,1),true):(go(b,7.1,-3,1),true))
 assert.equal(b.nearby(),undefined);assert.equal(a.nearby(),undefined)
 lift.open=false
 for(let i=0;i<80;i++)tick()
 assert.ok(lift.lift.at-.15>=1.78&&lift.lift.at<2.1,'waits above the person underneath: '+lift.lift.at)
 assert.ok(b.free(b.position()));assert.ok(Math.abs(b.position().y-.885)<.03)
 for(let i=0;i<60;i++)tick(s=>s===b&&(go(b,10.5,-3,1),true))
 assert.equal(lift.lift.at,0)
 // Dead or mounted people do not hold it, as the room filters them out.
 lift.open=true;assert.equal(travel(lift,.05,[]),true)
})

test('the snapshot carries a lift in the door list, and a browser follows it',t=>{
 const {doors,lift}=yard();const shop=doors[1]
 assert.deepEqual(doors.map(pack),[0,0,0])
 shop.open=true;lift.open=true;lift.lift.at=3.217
 assert.deepEqual(doors.map(pack),[0,1,1+2*322])
 const state={...blankState(),doors,players:[{id:'A',team:0,n:0,x:0,y:0,z:0,hp:100,kills:0,yaw:0}],places:{}}
 const shot=JSON.parse(JSON.stringify(snapshot(state,'A',{ack:0,at:[0,0,0],notes:[],bag:{}})))
 assert.deepEqual(shot.doors,[0,1,645])
 const mine=yard(),view=blankState();restore(view,shot,'A')
 view.doors.forEach((v,i)=>unpack(mine.doors[i],v))
 assert.deepEqual(mine.doors.map(d=>d.open),[false,true,true]);assert.equal(mine.lift.lift.at,3.22)
 // A deck the browser is moving itself is only pulled back when it has drifted.
 mine.lift.lift.led=true;mine.lift.lift.at=3.5;unpack(mine.lift,645)
 assert.equal(mine.lift.lift.at,3.5);assert.equal(mine.lift.lift.led,false)
 mine.lift.lift.led=true;mine.lift.lift.at=4.3;unpack(mine.lift,645);assert.equal(mine.lift.lift.at,3.22)
 unpack(mine.lift,2*640);assert.equal(mine.lift.open,false);assert.equal(mine.lift.lift.at,6.4)
 // Two snapshots at one height short of the stop mean the room is holding the deck. The browser stops with it.
 const l=mine.lift.lift
 unpack(mine.lift,2*300,10);unpack(mine.lift,2*288,11);unpack(mine.lift,2*288,11);assert.ok(!l.held)
 l.led=true;l.at=2.6;unpack(mine.lift,2*288,12)
 assert.equal(l.held,true);assert.equal(l.at,2.88);assert.equal(travel(mine.lift,1/60,[]),false);assert.equal(l.at,2.88)
 unpack(mine.lift,2*276,13);assert.equal(l.held,false);assert.equal(travel(mine.lift,1/60,[]),true)
 // Resting at a stop, or just turned round, is not a hold.
 unpack(mine.lift,0,14);unpack(mine.lift,0,15);assert.equal(l.held,false)
 unpack(mine.lift,1,16);assert.equal(l.held,false);unpack(mine.lift,1,17);assert.equal(l.held,true)
 mine.s.dispose()
 // The browser's door cache also notices a lift that moved while the player did not.
 const c=yard({},clientSimulation);t.after(()=>c.s.dispose())
 c.s.teleport({x:7.1,y:1,z:-3});for(let i=0;i<30;i++)c.s.tick(0,0,false)
 c.s.doors();c.lift.lift.at=2;c.s.doors()
 assert.ok(Math.abs(c.s.position().y-.885-2.05)<.03,'carried by a server correction')
})

test('a correction from the room while riding re-seats the rider on the deck instead of trapping them in it',t=>{
 const {s,lift}=yard();t.after(()=>s.dispose())
 start(s,11,-3);assert.ok(go(s,7.1,-3));assert.equal(s.interact(),true);wait(s,75)
 assert.ok(Math.abs(lift.lift.at-3)<1e-9);assert.ok(lift.lift.led)
 // The room says deck and rider are half a metre lower. The browser snaps the rider there.
 const p=s.position();s.teleport({x:p.x,y:p.y-.5,z:p.z});unpack(lift,1+2*250)
 assert.equal(lift.lift.at,2.5)
 s.tick(0,0,false)
 assert.ok(Math.abs(feet(s)-.05-lift.lift.at)<.03,'standing on the deck at '+feet(s));assert.ok(s.aboard())
 assert.ok(s.free(s.position()));wait(s,30)
 assert.ok(Math.abs(feet(s)-.05-lift.lift.at)<.03);assert.ok(Math.abs(lift.lift.at-2.5-31*pace*step)<1e-9)
 assert.ok(go(s,7.8,-3.6));assert.ok(s.aboard())
})

test('the shared rules: who rides, who is in the way, who may call',()=>{
 const d=hoist(0,0,0,2,2,6,[1.9,0],[-1.9,0])
 assert.equal(meets(d,0,{x:0,y:.05,z:0}),'ride');assert.equal(meets(d,0,{x:1.1,y:.05,z:0}),'ride')
 assert.equal(meets(d,0,{x:1.2,y:0,z:0},.04),'block');assert.equal(meets(d,0,{x:1.4,y:0,z:0},.04),null)
 assert.equal(meets(d,3,{x:0,y:0,z:0},-.04),null);assert.equal(meets(d,1.9,{x:0,y:0,z:0},-.04),'block')
 assert.equal(meets(d,1.9,{x:0,y:0,z:0,tall:.7},-.04),null);assert.equal(meets(d,3,{x:0,y:0,z:0},.04),null)
 assert.equal(meets(d,3,{x:0,y:4,z:0},.04),null,'a jumping rider is not in the way')
 assert.equal(meets(d,6,{x:-1.2,y:6,z:0},-.04),null,'someone at the roof edge does not hold a descending deck')
 assert.equal(calls(d,{x:1.9,y:0,z:0}),false);d.open=true;assert.equal(calls(d,{x:1.9,y:0,z:0}),true)
 assert.equal(calls(d,{x:-1.9,y:6,z:0}),false);d.open=false;assert.equal(calls(d,{x:-1.9,y:6,z:0}),true)
 assert.equal(calls(d,{x:-1.9,y:3,z:0}),false)
 // Travel is exact at both stops whatever the step.
 d.open=true;let n=0;while(travel(d,1/60,[]))n++
 assert.equal(d.lift.at,6);assert.equal(n,150)
 d.open=false;n=0;while(travel(d,.05,[]))n++
 assert.equal(d.lift.at,0);assert.equal(n,50)
})
