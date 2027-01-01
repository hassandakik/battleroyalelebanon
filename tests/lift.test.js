import test from 'node:test'
import assert from 'node:assert/strict'
import {building} from '../src/building.js'
import {simulation,ready,step} from '../src/physics.js'
import {clientSimulation} from '../src/client-physics.js'
import {hoist,meets,calls,travel,pack,unpack,pace,send,target,stops,prompt} from '../src/lift.js'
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
 // The stop between is a doorway in the east wall at the apartment floor; the wall stands under, over and beside it.
 assert.deepEqual(stops(lift).map(s=>s.at),[0,3.2,6.4]);assert.deepEqual(lift.lift.names,['yard','apartment','roof'])
 for(let px=5.2;px<=6.4;px+=.1)assert.ok(!hits(px,3.2+.9,-3),'doorway '+px)
 assert.ok(hits(5.9,1.6,-3)&&hits(5.9,6,-3)&&hits(5.9,4.2,-4.6)&&hits(5.9,4.2,-1.4),'the wall around the doorway')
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
 // Two presses pick the roof: the apartment first, then the stop above it.
 assert.equal(s.nearby(),lift);assert.equal(s.interact(),true);assert.equal(target(lift),3.2)
 assert.equal(s.interact(),true);assert.equal(target(lift),6.4);assert.equal(lift.open,true)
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
 // Half way down the rider changes their mind. The next press picks the
 // apartment, which is still below, and one more the roof they left.
 assert.equal(s.interact(),true);assert.equal(target(lift),0);wait(s,60)
 assert.ok(lift.lift.at>3.5&&lift.lift.at<4.5)
 assert.equal(s.interact(),true);assert.equal(target(lift),3.2);assert.equal(lift.open,false)
 assert.equal(s.interact(),true);assert.equal(lift.open,true)
 const low=lift.lift.at;wait(s,10);assert.ok(lift.lift.at>low)
 wait(s,120);assert.equal(lift.lift.at,6.4);assert.ok(Math.abs(feet(s)-6.45)<.03)
 // A prompt is not offered from inside the building, or on the apartment floor away from its doorway.
 for(const [x,z,y] of [[4.8,-3,1],[5.4,-6.6,4.2],[5.4,.6,4.2],[-3,-3,4.2],[-2,-3,7.4]]){s.teleport({x,y,z});wait(s,30);assert.equal(s.nearby(),undefined,[x,z,y]+'')}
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
 assert.ok(go(s,7.1,-3));assert.equal(s.interact(),true);assert.equal(s.interact(),true)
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
 lift.open=false;assert.equal(a.interact(),true);assert.equal(a.interact(),true)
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

test('the lift stops at the apartment floor, where a rider steps through the doorway and walks to the apartment door',t=>{
 const {s,lift}=yard();t.after(()=>s.dispose())
 start(s,11,-3);assert.ok(go(s,7.1,-3));wait(s,10)
 assert.equal(prompt(lift,s.aboard()),'Lift to apartment')
 assert.equal(s.interact(),true);assert.equal(lift.lift.half,true);assert.equal(lift.open,true)
 assert.equal(prompt(lift,true),'Lift to roof')
 let last=s.position().y,ticks=0
 while(lift.lift.at<3.2&&ticks<200){
   s.tick(0,0,false);ticks++
   const y=s.position().y
   if(lift.lift.at<3.2)assert.ok(Math.abs(y-last-pace*step)<.004,'steady at tick '+ticks)
   last=y
 }
 assert.equal(ticks,Math.ceil(3.2/(pace*step)));assert.equal(lift.lift.at,3.2)
 // It rests there. Nothing is offered to someone standing on a deck that has arrived, except the next stop.
 wait(s,120);assert.equal(lift.lift.at,3.2);assert.ok(Math.abs(feet(s)-3.25)<.03);assert.equal(s.aboard(),true)
 // Through the doorway onto the gallery beside the stairwell, along it to the landing and the apartment door.
 for(const [x,z] of [[5.4,-3],[5.4,-6.6],[3.8,-6.9],[1.9,-7]]){
   assert.ok(go(s,x,z),'walked to '+[x,z]);assert.ok(Math.abs(feet(s)-3.2)<.03,'on the apartment floor at '+[x,z]+': '+feet(s))
 }
 assert.equal(s.aboard(),false);assert.equal(s.nearby()?.lift,undefined,'the apartment door, not the lift')
 // Sent away, it is called back from the gallery and from nowhere else on that floor.
 lift.open=true;lift.lift.half=false;wait(s,200);assert.equal(lift.lift.at,6.4)
 assert.ok(go(s,3.8,-6.9));assert.ok(go(s,5.4,-6.6));assert.equal(s.nearby()?.lift,undefined)
 assert.ok(go(s,5.4,-3.4));assert.equal(s.nearby(),lift);assert.equal(prompt(lift,s.aboard()),'Call lift')
 assert.equal(s.interact(),true);assert.equal(target(lift),3.2);assert.equal(lift.open,false,'it comes down to this floor')
 assert.equal(s.nearby(),undefined,'already on its way')
 wait(s,120);assert.equal(lift.lift.at,3.2)
 // Aboard again: one press for the roof, or two for the yard.
 assert.ok(go(s,7.1,-3));wait(s,5);assert.equal(s.aboard(),true)
 assert.equal(s.interact(),true);assert.equal(s.interact(),true);assert.equal(target(lift),0)
 wait(s,120);assert.equal(lift.lift.at,0);assert.ok(Math.abs(feet(s)-.05)<.03)
 // A fall outside the world sends it home whatever it was bound for.
 assert.equal(s.interact(),true);wait(s,30);s.reset()
 assert.equal(lift.lift.at,0);assert.equal(lift.open,false);assert.equal(lift.lift.half,false)
})

test('each press picks the next stop up and the yard after the roof; the prompt names it',()=>{
 const d=hoist(0,0,0,2,2,6,[1.9,0],[-1.9,0],{at:3,spot:[0,1.9]},['yard','apartment','roof']),rider={x:0,y:.05,z:0}
 const ride=()=>({...rider,y:d.lift.at+.05}),arrive=()=>{let n=0;while(travel(d,1/60,[ride()]))n++;return n}
 assert.deepEqual(stops(d).map(s=>s.at),[0,3,6]);assert.equal(target(d),0)
 const seen=[]
 for(let i=0;i<6;i++){seen.push(prompt(d,true));assert.equal(send(d,ride()),true);arrive();seen.push(d.lift.at)}
 assert.deepEqual(seen,['Lift to apartment',3,'Lift to roof',6,'Lift to yard',0,'Lift to apartment',3,'Lift to roof',6,'Lift to yard',0])
 // Travel is exact at every stop whatever the step.
 send(d,ride());assert.equal(arrive(),75);assert.equal(d.lift.at,3);assert.equal(travel(d,1/60,[]),false)
 send(d,ride());let n=0;while(travel(d,.05,[ride()]))n++
 assert.equal(n,25);assert.equal(d.lift.at,6)
 // From the roof two presses pick the apartment. The deck never goes past it.
 send(d,ride());assert.equal(target(d),0);for(let i=0;i<30;i++)travel(d,1/60,[ride()])
 send(d,ride());assert.equal(target(d),3);assert.equal(d.open,false)
 arrive();assert.equal(d.lift.at,3)
 // Someone at a stop calls it there. Nobody calls it to where it is already bound.
 const at=(x,y,z)=>({x,y,z})
 assert.equal(calls(d,at(1.9,0,0)),true);assert.equal(calls(d,at(-1.9,6,0)),true);assert.equal(calls(d,at(0,3,1.9)),false)
 assert.equal(send(d,at(0,3,1.9)),false);assert.equal(send(d,at(5,0,5)),false);assert.equal(target(d),3)
 assert.equal(prompt(d,false),'Call lift')
 assert.equal(send(d,at(-1.9,6,0)),true);assert.equal(target(d),6);assert.equal(d.open,true);assert.equal(d.lift.half,false)
 assert.equal(calls(d,at(0,3,1.9)),true);assert.equal(send(d,at(0,3,1.9)),true);assert.equal(target(d),3)
 assert.equal(send(d,at(1.9,0,0)),true);assert.equal(target(d),0);assert.equal(d.open,false)
 // A lift without a stop between still answers one press with the other end.
 const two=hoist(0,0,0,2,2,6,[1.9,0],[-1.9,0])
 assert.equal(send(two,rider),true);assert.equal(two.open,true);assert.equal(prompt(two,true),'Lift to ground')
 assert.equal(send(two,rider),true);assert.equal(two.open,false);assert.equal(two.lift.half,undefined)
})

test('a rider who leans through the apartment doorway holds the deck, and nobody is carried into the wall',t=>{
 const {s,lift}=yard();t.after(()=>s.dispose())
 // The shared rule: on the deck but past the line of the wall.
 const on=x=>({x,y:3.25,z:-3})
 assert.equal(meets(lift,4,{...on(7.1),y:4.05},.04),'ride');assert.equal(meets(lift,4,{...on(6.32),y:4.05},.04),'ride')
 // In the doorway the deck may move while the rider clears the sill and the lintel, and no further.
 const lean=(at,dy)=>meets(lift,at,{x:6.2,y:at+.05,z:-3},dy)
 assert.equal(lean(3.2,.04),'ride');assert.equal(lean(3.6,.04),'ride');assert.equal(lean(3.68,.04),'block');assert.equal(lean(4.4,.04),'block')
 assert.equal(lean(3.6,-.04),'ride');assert.equal(lean(3.2,-.04),'ride');assert.equal(lean(3.18,-.04),'block');assert.equal(lean(2.4,-.04),'block')
 assert.equal(lean(3.68),'ride','still aboard, and may press Use')
 // A rider against the wall anywhere else is not in the doorway, and neither is one at the roof edge.
 assert.equal(meets(lift,0,{x:6.32,y:.05,z:-3},.04),'ride');assert.equal(meets(lift,6.4,{x:6.1,y:6.45,z:-3},-.04),'ride')
 // At the apartment stop, half through the doorway: the deck stops before the wall over or under it reaches them.
 start(s,11,-3);assert.ok(go(s,7.1,-3));assert.equal(s.interact(),true);wait(s,100);assert.equal(lift.lift.at,3.2)
 assert.ok(go(s,6.1,-3));assert.equal(s.aboard(),true)
 assert.equal(s.interact(),true);wait(s,90)
 assert.ok(lift.lift.at>3.6&&lift.lift.at<3.72,'held below the lintel: '+lift.lift.at);assert.ok(s.free(s.position()));assert.equal(s.aboard(),true)
 assert.equal(s.interact(),true);wait(s,90)
 assert.ok(lift.lift.at>3.14&&lift.lift.at<3.2,'held at the sill: '+lift.lift.at);assert.ok(s.free(s.position()));assert.equal(s.aboard(),true)
 // Back on the deck it goes; off it altogether it goes without them.
 assert.ok(go(s,7.1,-3));wait(s,100);assert.equal(lift.lift.at,0);assert.ok(Math.abs(feet(s)-.05)<.03)
 // Pushing against the building all the way up: the rider can only get through at the doorway,
 // where the deck waits while they step off onto the apartment floor.
 for(const [from,presses,key] of [[0,2,'up'],[6.4,1,'down']]){
   lift.open=from>0;lift.lift.half=false;start(s,11,-3);wait(s,200);assert.equal(lift.lift.at,from)
   s.teleport({x:7.1,y:from+1,z:-3});wait(s,30);assert.equal(s.aboard(),true)
   for(let i=0;i<presses;i++)assert.equal(s.interact(),true)
   assert.equal(target(lift),6.4-from)
   let through=false
   for(let i=0;i<500;i++){
     // From the roof the push starts once the deck is under the parapet gap.
     if(from&&lift.lift.at>5.8)s.tick(0,0,false);else s.tick(-3,0,false)
     const p=s.position()
     assert.ok(s.free(p),key+': in a wall at '+[p.x,p.y,p.z]+' with the deck at '+lift.lift.at)
     if(p.x<5.6)through=true
   }
   assert.ok(through,key+': stepped through the doorway')
   assert.equal(lift.lift.at,6.4-from,key+': the deck went on without them')
 }
})

test('the stop between travels as a half on the door number, which an older page reads as before',t=>{
 const {doors,lift}=yard()
 lift.open=true;lift.lift.half=true;lift.lift.at=2.5
 assert.equal(pack(lift),1+2*250+.5)
 lift.lift.at=3.2;assert.equal(pack(lift),1+2*320+.5)
 const state={...blankState(),doors,players:[{id:'A',team:0,n:0,x:0,y:0,z:0,hp:100,kills:0,yaw:0}],places:{}}
 const shot=JSON.parse(JSON.stringify(snapshot(state,'A',{ack:0,at:[0,0,0],notes:[],bag:{}})))
 assert.deepEqual(shot.doors,[0,0,641.5])
 // This page: bound for the apartment, and resting there is not a hold.
 const mine=yard(),view=blankState();restore(view,shot,'A');t.after(()=>mine.s.dispose())
 view.doors.forEach((v,i)=>unpack(mine.doors[i],v,1));view.doors.forEach((v,i)=>unpack(mine.doors[i],v,2))
 assert.equal(mine.lift.lift.at,3.2);assert.equal(mine.lift.lift.half,true);assert.equal(mine.lift.open,true)
 assert.equal(target(mine.lift),3.2);assert.ok(!mine.lift.lift.held)
 // Held short of it is still a hold.
 unpack(mine.lift,1+2*200+.5,3);unpack(mine.lift,1+2*200+.5,4);assert.equal(mine.lift.lift.held,true)
 // Sent on to the roof, or down again.
 unpack(mine.lift,1+2*400,5);assert.equal(mine.lift.lift.half,false);assert.equal(target(mine.lift),6.4)
 unpack(mine.lift,2*300,6);assert.equal(target(mine.lift),0)
 // The reader a page had before the stop between existed, word for word.
 function older(d,v,t){
   const open=!!(v&1),l=d.lift
   d.open=open
   if(!l)return
   const at=Math.min(l.rise,(v>>1)/100)
   if(t!==l.t){l.held=at===l.seen&&open===l.way&&at!==(open?l.rise:0);l.seen=at;l.way=open;l.t=t}
   if(l.held||!l.led||Math.abs(at-l.at)>1)l.at=at
   l.led=false
 }
 const old={shape:lift.shape,axis:'y',open:false,lift:{rise:6.4,at:0,low:[1.9,0],high:[-1.9,0]}}
 // Rising to the apartment it sees a deck going up, at the right height.
 older(old,1+2*250+.5,1);assert.equal(old.open,true);assert.equal(old.lift.at,2.5);assert.ok(!old.lift.held)
 // Resting there it sees a deck that the room is holding, and stays with it.
 older(old,1+2*320+.5,2);older(old,1+2*320+.5,3)
 assert.equal(old.lift.at,3.2);assert.equal(old.lift.held,true)
 const before=old.lift.at
 // Its own travel rule (the goal is an end stop) does not move a held deck.
 const oldTravel=(d,dt)=>{const l=d.lift,goal=d.open?l.rise:0,gap=goal-l.at;if(!gap||l.held)return false;l.at+=Math.sign(gap)*Math.min(Math.abs(gap),pace*dt);return true}
 assert.equal(oldTravel(old,1/60),false);assert.equal(old.lift.at,before)
 // And on to the roof when it is sent there.
 older(old,1+2*400,4);assert.equal(old.lift.held,false);assert.equal(old.lift.at,4);assert.equal(oldTravel(old,1/60),true)
 // A door that is not a lift never carries a half.
 assert.deepEqual(doors.slice(0,2).map(pack),[0,0])
})

test('on the room server the shared lift stops between for its rider and waits for one in the doorway',t=>{
 const solids=[],doors=[]
 building({doors,sign(){},box(x,y,z,w,h,d,c,solid){if(solid)solids.push([x,y,z,w,h,d])}},[1,2])
 const level={doors,hosted:true},boxes=[[0,-.5,0,60,1,60],...solids],lift=doors[2]
 const a=simulation(boxes,null,level),b=simulation(boxes,null,level);t.after(()=>{a.dispose();b.dispose()})
 const people=()=>[a,b].map(s=>{const p=s.position();return {x:p.x,y:p.y-.885,z:p.z,hp:100}})
 const tick=(move=()=>{})=>{if(lift.lift.at!==target(lift))travel(lift,.05,people());for(const s of [a,b]){s.doors();for(let i=0;i<3;i++)move(s)||s.tick(0,0,false)}}
 a.teleport({x:7.1,y:1,z:-3});b.teleport({x:11,y:1,z:-3});for(let i=0;i<10;i++)tick()
 assert.equal(a.interact(),true);assert.equal(target(lift),3.2)
 for(let i=0;i<40;i++)tick()
 assert.equal(lift.lift.at,3.2);assert.ok(Math.abs(a.position().y-.885-3.25)<.03);assert.ok(Math.abs(b.position().y-.885)<.03)
 // The other person cannot call it to the yard while it is bound there already, only once it has left.
 assert.equal(b.interact(),false)
 // The rider walks into the doorway and stops there. A call from the yard is held by the room until they are through.
 for(let i=0;i<14;i++)tick(s=>s===a&&(go(a,6.1,-3,1),true))
 lift.open=false;lift.lift.half=false
 for(let i=0;i<40;i++)tick()
 assert.equal(lift.lift.at,3.2,'held for the person in the doorway')
 for(let i=0;i<30;i++)tick(s=>s===a&&(go(a,5.4,-3,1),true))
 for(let i=0;i<40;i++)tick()
 assert.equal(lift.lift.at,0);assert.ok(Math.abs(a.position().y-.885-3.2)<.03);assert.ok(a.free(a.position()))
})
