// The small handling settings: look speed through a sight, looking with the
// arrow keys, the movement pad that comes to the thumb, the touch correction
// and letting go of the parachute.
import test from 'node:test'
import assert from 'node:assert/strict'
import {lookSpeed,lookScale,normalFov,opticFov,lenses} from '../src/sight.js'
import {controls,arrowLook} from '../src/input.js'
import {stickModes,follows,thumbPad} from '../src/stick.js'
import {crosses,correction,saved,actual,wording,slight,spread,most} from '../src/touchfix.js'
import {simulation,ready} from '../src/physics.js'
import {glide,canCut,drop} from '../src/drill.js'
await ready

test('look speed through a sight is a share of the look speed, and changes nothing until it is moved',()=>{
 // At the default the view turns exactly as it always did.
 for(const speed of [1,5,10])for(const base of [60,70,100]){
   const lens=lenses(base)
   assert.equal(lookSpeed(speed,100,lens.normal,lens.normal),speed)
   for(const fov of [lens.dot,lens.optic,lens.scope,lens.long])assert.equal(lookSpeed(speed,100,fov,lens.normal),speed*lookScale(fov,lens.normal))
 }
 // Slower or faster through glass only; the open view keeps the look speed.
 assert.equal(lookSpeed(5,50,opticFov),2.5*lookScale(opticFov))
 assert.equal(lookSpeed(5,200,opticFov),10*lookScale(opticFov))
 assert.equal(lookSpeed(5,50,normalFov),5)
 assert.equal(lookSpeed(5,NaN,opticFov),5*lookScale(opticFov),'an unreadable setting is the default')
})
test('arrow keys turn the view slowly at first and at full speed after four tenths of a second',()=>{
 const keys=list=>new Set(list)
 assert.equal(arrowLook(keys(['KeyW','Space']),0),null)
 assert.deepEqual(arrowLook(keys(['ArrowRight']),0),[10,0])
 assert.deepEqual(arrowLook(keys(['ArrowLeft']),24),[-40,0])
 assert.deepEqual(arrowLook(keys(['ArrowLeft']),500),[-40,0])
 assert.deepEqual(arrowLook(keys(['ArrowUp']),24),[0,-26])
 assert.deepEqual(arrowLook(keys(['ArrowDown','ArrowRight']),12),[25,16.25])
 assert.equal(arrowLook(keys(['ArrowLeft','ArrowRight']),9),null,'opposite keys cancel')
})
// The controls on a page of stand-in elements.
function page(t,extra){
 const surface=()=>Object.assign(new EventTarget(),{firstElementChild:{style:{}},style:{},setPointerCapture(){}})
 const events={}
 globalThis.document={querySelector:surface}
 globalThis.addEventListener=(name,fn)=>{(events[name]??=[]).push(fn)}
 t.after(()=>{delete globalThis.document;delete globalThis.addEventListener})
 const canvas={setPointerCapture(){}},camera={rotation:{set(x,y){this.x=x;this.y=y}}}
 const input=controls(canvas,()=>true,()=>5,()=>false,extra)
 const key=(type,code)=>{let stopped=false;for(const fn of events[type])fn({code,preventDefault(){stopped=true}});return stopped}
 const view=()=>{input.orient(camera);return [camera.rotation.x,camera.rotation.y]}
 return {input,key,view,events,canvas}
}
test('with trackpad play off the arrow keys do nothing; with it on they look and keep every other key',t=>{
 let on=false
 const {input,key,view}=page(t,{keyLook:()=>on})
 assert.equal(key('keydown','ArrowLeft'),false,'the key is left to the browser')
 for(let i=0;i<30;i++)input.sample()
 assert.deepEqual(view(),[0,0])
 key('keyup','ArrowLeft')
 on=true
 assert.equal(key('keydown','ArrowLeft'),true,'the page does not scroll')
 key('keydown','KeyW');key('keydown','ShiftLeft')
 const c=input.sample()
 assert.deepEqual([c.a,c.b,c.run],[0,-1,true],'W and Shift still walk and run')
 const [,first]=view()
 assert.ok(first>0,'left turns left')
 for(let i=0;i<30;i++)input.sample()
 const [,held]=view()
 assert.ok((held-first)/30>first*2,'and faster once held')
 key('keyup','ArrowLeft');key('keydown','ArrowUp')
 input.sample()
 assert.ok(view()[0]>0,'up looks up')
 key('keyup','ArrowUp')
 const still=view();input.sample();assert.deepEqual(view(),still)
})
test('while the big map is open, what would turn the view goes to the map instead',t=>{
 const {input,view,events,canvas}=page(t,{keyLook:()=>true})
 const got=[]
 input.divert((dx,dy,source)=>got.push([dx,dy,source]))
 document.pointerLockElement=canvas
 for(const move of events.mousemove)move({movementX:30,movementY:-12,buttons:0})
 assert.deepEqual(got,[[30,-12,undefined]])
 assert.deepEqual(view(),[0,0],'the view stays where it was')
 // The arrow keys belong to the map's own cursor while it is up.
 for(const fn of events.keydown)fn({code:'ArrowRight',preventDefault(){}})
 input.sample();assert.equal(got.length,1)
 input.divert(null)
 for(const move of events.mousemove)move({movementX:30,movementY:0,buttons:0})
 assert.ok(view()[1]<0,'and turns again once the map is closed')
})
test('the movement pad stays in place or comes to the thumb, in the left half and clear of everything',()=>{
 assert.deepEqual(stickModes,['Stays in place','Follows the thumb'])
 assert.equal(follows('Stays in place'),false);assert.equal(follows('Follows the thumb'),true);assert.equal(follows(undefined),false)
 for(const [w,h,size] of [[844,390,120],[568,320,96],[390,760,120],[1100,620,120]]){
   const r={left:60,top:h-200,right:60+size,bottom:h-200+size,width:size,height:size}
   const box=([dx,dy])=>({left:r.left+dx,right:r.right+dx,top:r.top+dy,bottom:r.bottom+dy})
   // In open space the middle of the pad lands under the thumb.
   const x=w*.3,y=h*.45,free=box(thumbPad(r,x,y,w,h))
   assert.ok(Math.abs((free.left+free.right)/2-x)<1e-9&&Math.abs((free.top+free.bottom)/2-y)<1e-9)
   // The right half of the screen is for looking.
   assert.equal(thumbPad(r,w/2,y,w,h),null);assert.equal(thumbPad(r,w*.8,y,w,h),null)
   // Near the middle line and the edges it stays whole, in the left half, inside the safe edges.
   const insets=[44,10,44,21]
   for(const [tx,ty] of [[w/2-1,h/2],[1,1],[1,h-1],[w/2-1,h-1],[50,h/2]]){
     const b=box(thumbPad(r,tx,ty,w,h,insets))
     assert.ok(b.left>=insets[0]-1e-9&&b.right<=w/2+1e-9&&b.top>=insets[1]-1e-9&&b.bottom<=h-insets[3]+1e-9,[w,h,tx,ty,JSON.stringify(b)].join())
   }
   // It never covers another control: the radar at the top left, a button below.
   const radar={left:16,top:16,right:96,bottom:96},button={left:20,top:h-70,right:120,bottom:h-24}
   for(const [tx,ty] of [[60,60],[100,100],[70,h-50],[30,h/2]]){
     const offset=thumbPad(r,tx,ty,w,h,[0,0,0,0],[radar,button])
     if(!offset)continue
     const b=box(offset)
     for(const o of [radar,button])assert.ok(b.right<=o.left||b.left>=o.right||b.bottom<=o.top||b.top>=o.bottom,'clear of the other controls')
     assert.ok(b.right<=w/2+1e-9)
   }
 }
 // With no room at all the thumb looks around as before.
 assert.equal(thumbPad({left:0,top:0,right:120,bottom:120},50,50,200,120,[0,0,0,0],[{left:0,top:0,right:100,bottom:120}]),null)
})
test('a thumb on the left half brings the pad, and where it landed is the middle even when the pad cannot sit there',t=>{
 // A pad 120 px across at the bottom left of a phone held sideways, a row of buttons under it.
 const home={left:40,top:230,right:160,bottom:350},shift={x:0,y:0}
 const stick=Object.assign(new EventTarget(),{firstElementChild:{style:{}},offsetWidth:120,setPointerCapture(){},
   style:{set transform(v){const m=/translate\((-?[\d.]+)px,(-?[\d.]+)px\)/.exec(v);shift.x=m?+m[1]:0;shift.y=m?+m[2]:0}},
   getBoundingClientRect(){return {left:home.left+shift.x,top:home.top+shift.y,right:home.right+shift.x,bottom:home.bottom+shift.y,x:home.left+shift.x,y:home.top+shift.y,width:120,height:120}}})
 const other=()=>Object.assign(new EventTarget(),{firstElementChild:{style:{}},style:{},setPointerCapture(){}})
 globalThis.document={querySelector:id=>id==='#stick'?stick:other(),documentElement:{clientWidth:844,clientHeight:390}}
 globalThis.addEventListener=()=>{}
 t.after(()=>{delete globalThis.document;delete globalThis.addEventListener})
 let follow=true,fix=[0,0]
 const buttons={left:0,top:330,right:420,bottom:390},looks=[]
 const canvas={setPointerCapture(id){looks.push(id)}}
 const input=controls(canvas,()=>true,()=>5,()=>false,{follow:()=>follow,fix:()=>fix,boxes:()=>[buttons]})
 const touch=(x,y,id=1)=>({pointerId:id,pointerType:'touch',button:0,clientX:x,clientY:y,currentTarget:canvas,preventDefault(){}})
 const moving=()=>{const c=input.sample();return [c.a,c.b]}
 // Open ground: the pad's middle comes under the thumb and nothing moves.
 canvas.onpointerdown(touch(300,150))
 assert.deepEqual([shift.x,shift.y],[200,-140])
 assert.deepEqual(moving(),[0,0])
 stick.onpointermove(touch(340,150))
 assert.ok(moving()[0]>.9,'pushed right')
 stick.onpointercancel(touch(340,150))
 assert.deepEqual([shift.x,shift.y],[0,0],'home again when the thumb lifts')
 assert.deepEqual(moving(),[0,0])
 // Just above the buttons the pad stops short of them; the thumb is still the middle.
 canvas.onpointerdown(touch(300,300))
 assert.equal(shift.x,200);assert.equal(home.bottom+shift.y,buttons.top-1,'clear of the buttons')
 assert.deepEqual(moving(),[0,0],'no walking before the thumb moves')
 stick.onpointermove(touch(300,270))
 const [side,ahead]=moving()
 assert.ok(side===0&&ahead<-.7,'pushed away from the player: forward')
 stick.onpointercancel(touch(300,270))
 // A screen that reports touches 12 px right and 8 px low is allowed for.
 fix=[12,8]
 canvas.onpointerdown(touch(312,158))
 assert.deepEqual([shift.x,shift.y],[200,-140])
 stick.onpointercancel(touch(312,158));fix=[0,0]
 // The right half looks around, and so does the whole view with the pad left in place.
 assert.deepEqual(looks,[])
 canvas.onpointerdown(touch(600,150,2))
 assert.deepEqual([shift.x,shift.y,looks.length],[0,0,1])
 canvas.onpointercancel(touch(600,150,2))
 follow=false
 canvas.onpointerdown(touch(300,150,3))
 assert.deepEqual([shift.x,shift.y,looks.length],[0,0,2],'"Stays in place" is as it was')
})
test('the touch check finds a constant offset and nothing else',()=>{
 assert.equal(crosses.length,5)
 for(const [x,y] of crosses)assert.ok(x>.15&&x<.85&&y>.2&&y<.8,'every cross is clear of the edges')
 // A normal screen: small misses around the cross, no correction.
 assert.deepEqual(correction([[1,-2],[-3,1],[2,2],[0,-1],[-1,3]]),[0,0])
 assert.deepEqual(correction([[0,0],[0,0],[0,0],[0,0],[0,0]]),[0,0])
 // Every tap reported 16 px right and 9 px low: that is the screen.
 assert.deepEqual(correction([[16,9],[17,8],[15,10],[16,9],[18,11]]),[16,9])
 assert.deepEqual(correction([[-20,0],[-21,1],[-19,-1],[-20,0],[-22,2]]),[-20,0])
 // One stray tap is forgiven.
 assert.deepEqual(correction([[16,9],[17,8],[70,-40],[16,9],[15,10]]),[16,9])
 // Taps that do not agree are a hand, not a screen.
 assert.deepEqual(correction([[30,0],[-30,0],[0,30],[0,-30],[25,25]]),[0,0])
 assert.deepEqual(correction([[16,9],[40,30],[-20,9],[16,-30],[15,10]]),[0,0])
 // Just under a fingertip's own error is nothing; just over is an offset.
 assert.deepEqual(correction(Array(5).fill([slight-1,0])),[0,0])
 assert.deepEqual(correction(Array(5).fill([slight,0])),[slight,0])
 // Never more than the limit, never from too few taps or bad numbers.
 assert.deepEqual(correction(Array(5).fill([300,-300])),[most,-most])
 assert.deepEqual(correction([[20,20],[20,20]]),[0,0])
 assert.deepEqual(correction([[20,20],[NaN,1],'x',[20,20]]),[0,0])
 assert.ok(spread>slight)
})
test('the correction is taken off touches only, is bounded when read back and resets to nothing',()=>{
 assert.deepEqual(actual({pointerType:'touch',clientX:100,clientY:200},[16,-9]),[84,209])
 assert.deepEqual(actual({pointerType:'mouse',clientX:100,clientY:200},[16,-9]),[100,200])
 assert.deepEqual(actual({pointerType:'pen',clientX:100,clientY:200},[16,-9]),[100,200])
 assert.deepEqual(actual({pointerType:'touch',clientX:100,clientY:200},[0,0]),[100,200],'harmless at zero')
 assert.deepEqual(saved('16','-9'),[16,-9])
 assert.deepEqual(saved('0','0'),[0,0])
 assert.deepEqual(saved('junk',undefined),[0,0])
 assert.deepEqual(saved('900','-900'),[most,-most])
 assert.equal(wording([0,0]),'No touch correction in use.')
 assert.equal(wording([16,-9]),'Touches are moved 16 px left and 9 px down.')
 assert.equal(wording([-4,0]),'Touches are moved 4 px right.')
})
test('the canopy can be let go only under it, above the height where it opens by itself',t=>{
 const sim=simulation([[0,-.5,0,200,1,200]])
 t.after(()=>sim.dispose())
 const ground=()=>0,flags={chute:false}
 const fall=(n,c={})=>{let down=false;for(let i=0;i<n&&!down;i++)down=glide(sim,ground,90,null,{a:0,b:0,yaw:0,jump:false,run:false,...c},flags);return down}
 sim.teleport({x:0,y:300,z:0})
 assert.equal(canCut(sim,ground,flags),false,'nothing to let go of in free fall')
 fall(1,{jump:true});assert.equal(flags.chute,true)
 assert.equal(canCut(sim,ground,flags),false,'not in the moment after the press')
 fall(44);assert.equal(canCut(sim,ground,flags),false)
 fall(1);assert.equal(canCut(sim,ground,flags),true)
 // What the hint promises is what a press does.
 fall(1,{jump:true});assert.equal(flags.chute,false,'let go')
 const y=sim.position().y
 fall(60);assert.ok(Math.abs(y-sim.position().y-25)<.01,'falling freely again')
 fall(1,{jump:true});assert.equal(flags.chute,true,'a new canopy')
 // Below the opening height it stays on.
 sim.teleport({x:0,y:drop.open-2,z:0});flags.wait=0
 fall(1);assert.equal(flags.chute,true)
 assert.equal(canCut(sim,ground,flags),false)
 fall(1,{jump:true});assert.equal(flags.chute,true,'and a press does nothing')
 assert.equal(fall(2000),true,'down safely')
})
