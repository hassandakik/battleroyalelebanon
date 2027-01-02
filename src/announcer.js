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
// Free for all and Team deathmatch run on the clock: the start, the last
// minute, extra time and how it ended. {n} is whoever won.
export const timedLines={
 solo:{en:'Everyone for themselves. Go!',ar:'كل واحد لحالو. يلا!'},
 teams:{en:'Two sides, one clock. Go!',ar:'فريقين وساعة وحدة. يلا!'},
 minute:{en:'One minute left!',ar:'بعد في دقيقة وحدة!'},
 level:{en:'All level. Next point wins!',ar:'تعادل! النقطة الجاية بتحسمها!'},
 top:{en:'Time! You finish on top.',ar:'خلص الوقت! إنت الأول.'},
 ours:{en:'Time! Your side takes it.',ar:'خلص الوقت! فريقك ربح.'},
 theirs:{en:'Time! The other side takes it.',ar:'خلص الوقت! الفريق التاني ربح.'},
 beaten:{en:'Time! {n} takes the match.',ar:'خلص الوقت! {n} ربح الماتش.'}
}
export const phrase=(key,lang,n='')=>((announcements[key]||timedLines[key])?.[lang==='ar'?'ar':'en']||'').replace('{n}',n)
// Most important first, when two things happen in the same instant.
const order=['victory','out','mateDown','ring','drop','few']
export function announcer(){
 let before=null,gone=false
 // The one thing worth announcing since the last look: {key, n} or null.
 // A match on the clock: its start, its last minute, extra time and its end.
 function timed(state,self){
   const P=state.bout,now={t:state.t,phase:P.phase,clock:P.clock},was=before
   before=now
   if(!was||now.t<was.t)return P.phase==='ready'||state.t<60?{key:P.team?'teams':'solo'}:null
   if(now.phase==='over'){
     if(was.phase==='over')return null
     if(P.team)return {key:state.winner===self.team?'ours':'theirs'}
     return state.winner===self.team?{key:'top'}:{key:'beaten',n:state.players.find(p=>p.team===state.winner)?.id||''}
   }
   if(now.phase==='extra'&&was.phase!=='extra')return {key:'level'}
   return now.phase==='live'&&now.clock<=1200&&was.clock>1200?{key:'minute'}:null
 }
 function watch(state,self){
   if(state.bout)return timed(state,self)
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
