// The touch check. Some screens report every touch a little to one side of
// where the finger lands. The player taps a cross a few times; if the taps
// agree on one offset, the game takes it off wherever it reads a touch
// position itself: the movement pad and the big map. On a normal screen the
// correction is zero.
// Where the crosses stand, as fractions of the screen.
export const crosses=[[.5,.5],[.25,.3],[.75,.3],[.25,.7],[.75,.7]]
// A fingertip misses by a few pixels: less than `slight` is not an offset.
// Taps further than `spread` from the rest do not agree with them. No
// correction is ever larger than `most`.
export const slight=7,spread=14,most=48
const middle=v=>{const s=[...v].sort((a,b)=>a-b),n=s.length>>1;return s.length%2?s[n]:(s[n-1]+s[n])/2}
const bound=v=>Math.max(-most,Math.min(most,Math.round(v)))
// samples: [reported x − cross x, reported y − cross y] for each tap.
// Returns the constant offset they share, in whole pixels, or [0,0].
export function correction(samples){
 const taps=samples.filter(t=>Array.isArray(t)&&t.length===2&&t.every(Number.isFinite))
 if(taps.length<3)return [0,0]
 const x=middle(taps.map(t=>t[0])),y=middle(taps.map(t=>t[1]))
 // One stray tap is forgiven. More than that is a hand, not a screen.
 if(taps.filter(t=>Math.hypot(t[0]-x,t[1]-y)<=spread).length<taps.length-1)return [0,0]
 if(Math.hypot(x,y)<slight)return [0,0]
 return [bound(x),bound(y)]
}
// A saved correction read back: two whole numbers inside the limit.
export const saved=(x,y)=>[x,y].map(v=>Number.isFinite(+v)?bound(+v):0)
// Where a touch really is, given the correction. Other pointers are exact.
export const actual=(e,[x,y])=>e.pointerType==='touch'?[e.clientX-x,e.clientY-y]:[e.clientX,e.clientY]
// What the settings say about the correction in force.
export function wording([x,y]){
 if(!x&&!y)return 'No touch correction in use.'
 const part=(v,less,more)=>v?Math.abs(v)+' px '+(v<0?less:more):''
 // Touches were reported to one side, so they are moved back the other way.
 return 'Touches are moved '+[part(-x,'left','right'),part(-y,'up','down')].filter(Boolean).join(' and ')+'.'
}
// The check itself: a screen with one cross at a time. `fields` are the two
// saved inputs, `note` the line in the settings, `from` the button that
// opened it.
export function touchCheck({open,reset,note,fields:[fx,fy]}){
 const read=()=>saved(fx.value,fy.value)
 const paint=()=>{note.textContent=wording(read());reset.hidden=!read().some(Boolean)}
 function store([x,y]){
   fx.value=String(x);fy.value=String(y)
   // The settings save themselves when a field reports a change.
   fx.dispatchEvent(new Event('change'))
   paint()
 }
 let layer=null
 function close(){
   if(!layer)return
   layer.remove();layer=null
   removeEventListener('keydown',key,true)
   open.focus()
 }
 function key(e){
   if(e.key!=='Escape')return
   e.preventDefault();e.stopPropagation();close()
 }
 function start(){
   if(layer)return
   layer=document.createElement('div');layer.id='touchTest'
   layer.setAttribute('role','dialog');layer.setAttribute('aria-modal','true');layer.setAttribute('aria-label','Touch check')
   layer.innerHTML='<p id="touchTestText" role="status"></p><div id="touchCross" aria-hidden="true"></div><div id="touchTestBar"><button id="touchTestAgain" hidden>Again</button><button id="touchTestDone" class="primary">Cancel</button></div>'
   document.body.append(layer)
   const text=layer.querySelector('#touchTestText'),cross=layer.querySelector('#touchCross'),done=layer.querySelector('#touchTestDone'),again=layer.querySelector('#touchTestAgain')
   let taps=[],at=null
   function next(){
     const n=taps.length
     if(n===crosses.length){
       const fix=correction(taps)
       store(fix)
       cross.hidden=true;again.hidden=false;done.textContent='Done'
       text.textContent=fix.some(Boolean)?'Saved. '+wording(fix):'Your screen reports touches where they land. No correction is needed.'
       done.focus()
       return
     }
     at=[Math.round(layer.clientWidth*crosses[n][0]),Math.round(layer.clientHeight*crosses[n][1])]
     cross.hidden=false;cross.style.left=at[0]+'px';cross.style.top=at[1]+'px'
     text.textContent='Tap the middle of the cross · '+(n+1)+' of '+crosses.length
   }
   layer.onpointerdown=e=>{
     if(e.button||cross.hidden||e.target.closest('button'))return
     e.preventDefault()
     const b=layer.getBoundingClientRect(),dx=e.clientX-b.left-at[0],dy=e.clientY-b.top-at[1]
     // A tap nowhere near the cross was not meant for it.
     if(Math.hypot(dx,dy)>90){text.textContent='Tap the middle of the cross · '+(taps.length+1)+' of '+crosses.length+' · that was too far away';return}
     taps.push([dx,dy]);next()
   }
   again.onclick=()=>{taps=[];again.hidden=true;done.textContent='Cancel';next()}
   done.onclick=close
   addEventListener('keydown',key,true)
   next();done.focus()
 }
 open.onclick=start
 reset.onclick=()=>store([0,0])
 // "Restore defaults" and a saved setting both arrive through the fields.
 fx.addEventListener('change',paint);fy.addEventListener('change',paint)
 paint()
 return {read,paint,close}
}
