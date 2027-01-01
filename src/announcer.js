// The match announcer: a few lines for the moments everybody should notice,
// in English and in Lebanese Arabic. Each is worked out from the match as it
// is shown, so it is the same offline and in a room. Captions always work;
// speech uses only a voice that lives on the device.
// Each is short enough for the notice line of the smallest screen.
export const announcements={
 start:{en:'Last one standing wins. Jump!',ar:'آخر واحد واقف بيربح. نطّوا!'},
 ring:{en:'The ring is closing. Move!',ar:'الدايرة عم تضيق، تحرّكوا!'},
 drop:{en:'Supply drop! Red mark on the map.',ar:'صندوق إمدادات! علامة حمرا عالخريطة.'},
 mateDown:{en:'{n} is down. Get to them!',ar:'{n} وقع، الحقوه!'},
 few:{en:'Only {n} left alive.',ar:'بعد في {n} بس عايشين.'},
 victory:{en:'Victory! The district is yours.',ar:'مبروك النصر! المنطقة إلكن.'},
 out:{en:'You are out of the match.',ar:'خلصت المعركة عندك.'}
}
export const phrase=(key,lang,n='')=>(announcements[key]?.[lang==='ar'?'ar':'en']||'').replace('{n}',n)
// Most important first, when two things happen in the same instant.
const order=['victory','out','mateDown','ring','drop','few']
export function announcer(){
 let before=null,gone=false
 // The one thing worth announcing since the last look: {key, n} or null.
 function watch(state,self){
   const place=state.places?.[self.team]||0
   const fallen=state.players.filter(p=>p!==self&&p.team===self.team&&p.down&&p.hp>0)
   const now={t:state.t,moving:!!state.zone?.moving,drops:(state.drops||[]).filter(d=>!d.done).length,alive:state.alive,place,out:!(self.hp>0),mates:fallen.length}
   const was=before
   before=now
   // A first look at a match already under way says nothing.
   if(!was||now.t<was.t){gone=now.out;return state.t<60&&!place?{key:'start'}:null}
   const found=[]
   if(place===1&&was.place!==1)found.push('victory')
   else if(!gone&&(now.out&&!was.out||place>1&&!was.place))found.push('out')
   if(now.out||place)gone=true
   if(now.mates>was.mates)found.push('mateDown')
   if(now.moving&&!was.moving)found.push('ring')
   if(now.drops>was.drops)found.push('drop')
   if(now.alive<=5&&was.alive>5&&now.alive>1)found.push('few')
   if(!found.length||place&&!found.includes('victory')&&!found.includes('out'))return null
   const key=order.find(k=>found.includes(k))
   return key==='mateDown'?{key,n:fallen.at(-1).id}:key==='few'?{key,n:now.alive}:{key}
 }
 return {watch,clear(){before=null;gone=false}}
}
// Gives each announcement to `show(text, arabic, final)` as a caption and,
// when asked, speaks it. `mode` is off, text or voice; `lang` is en or ar.
// `final` marks the line that ends the match for this player.
export function herald(show,mouth,clock=()=>Date.now()){
 const voice=announcer()
 let saidAt=-1e9
 return {
   update(state,self,mode,lang,volume=0){
     const found=voice.watch(state,self)
     if(!found||mode==='off')return null
     const ar=lang==='ar',text=phrase(found.key,lang,found.n)
     show(text,ar,!!state.places?.[self.team])
     if(mode==='voice'&&mouth.say({id:'announcer',text,lang:ar?'ar':'en',mate:true,d:0,rate:1,pitch:.9},volume))saidAt=clock()
     return found.key
   },
   // True while a spoken announcement may still be heard, so it is left to finish.
   recent:()=>clock()-saidAt<5000,
   clear(){voice.clear()}
 }
}
