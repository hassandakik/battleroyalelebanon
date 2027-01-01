// Short voice lines for bots, worked out from what each player visibly does
// between two frames, so the same lines play offline and in a room without
// anything extra on the wire. Squad mates are heard anywhere; rivals only
// close by. Text only here: the caller shows and, if asked, speaks it.
export const hearing=28
const lines={
 landed:['On the ground.','Landed. Yalla!','Boots down.'],
 down:['I\'m down! Over here!','Man down, I need help!','I can\'t get up!'],
 up:['Back on my feet. Thanks!','I owe you one.','Good as new.'],
 hit:['I\'m hit!','Taking fire!','They see me!'],
 kill:['Got one!','Target down.','One less.'],
 heal:['Patching up, cover me.','Healing!','Give me a second.'],
 ride:['I\'m in.','Let\'s ride.','Yalla, drive!'],
 lost:['We lost {name}.','{name} is gone!','{name} didn\'t make it.'],
 foeHit:['Argh, I\'m hit!','Somebody\'s shooting at me!','Where is that coming from?'],
 foeKill:['Enemy down!','Got them!','That\'s one.'],
 foeDown:['I\'m down!','Help me up!'],
 foeHeal:['Cover me, healing!','Hold them off!'],
 foeFire:['Contact!','There! Open fire!','I see one!'],
}
// Most urgent first.
const rank=['down','lost','up','foeDown','kill','hit','foeFire','foeHit','foeKill','heal','foeHeal','ride','landed']
export function chatter(){
 let before=new Map(),quiet=0,turn=0
 const spoke=new Map()
 // Called every frame with the visible players, the listener and their
 // position. Returns {id,text,d,mate} for the one line worth saying, or null.
 function hear(players,self,at,t){
   const found=[]
   const say=(kind,p,d,name)=>{if(t-(spoke.get(p.id)??-1e9)>=80)found.push({kind,p,d,name})}
   for(const p of players){
     const was=before.get(p.id)
     if(!was||p===self||!p.bot||p.hidden||was.hidden)continue
     const mate=p.team===self.team,d=Math.hypot(p.x-at.x,p.z-at.z)
     if(!mate&&d>hearing)continue
     if(was.hp>0&&p.hp<=0){
       // Somebody who is out says nothing; a squad mate reports it.
       const other=mate&&players.find(q=>q!==p&&q!==self&&q.bot&&q.team===self.team&&q.hp>0&&!q.down)
       if(other)say('lost',other,Math.hypot(other.x-at.x,other.z-at.z),p.id)
       continue
     }
     if(p.hp<=0)continue
     if(p.down&&!was.down)say(mate?'down':'foeDown',p,d)
     else if(!p.down&&was.down)mate&&say('up',p,d)
     else if(p.down)continue
     else if(p.kills>was.kills)say(mate?'kill':'foeKill',p,d)
     else if(was.hp-p.hp>=12)say(mate?'hit':'foeHit',p,d)
     else if(p.heal&&!was.heal)say(mate?'heal':'foeHeal',p,d)
     else if(!mate&&p.shot&&!was.shot&&t-(spoke.get(p.id)??-1e9)>=300)say('foeFire',p,d)
     else if(mate&&was.air&&!p.air)say('landed',p,d)
     else if(mate&&p.ride&&!was.ride&&!p.air)say('ride',p,d)
   }
   before=new Map(players.map(p=>[p.id,{hp:p.hp,down:p.down,kills:p.kills,heal:p.heal,shot:!!p.shot,ride:!!p.ride,air:!!p.air,hidden:!!p.hidden}]))
   if(!found.length||t<quiet)return null
   found.sort((a,b)=>rank.indexOf(a.kind)-rank.indexOf(b.kind)||a.d-b.d)
   const {kind,p,d,name}=found[0],set=lines[kind]
   spoke.set(p.id,t);quiet=t+36
   return {id:p.id,text:set[turn++%set.length].replace('{name}',name),d,mate:p.team===self.team,kind}
 }
 return {hear,clear(){before=new Map();spoke.clear();quiet=0}}
}
// Speak a line with a voice that lives on the device, never a remote one.
// Each bot keeps its own pitch, and a far voice is quieter. A line in Arabic
// (`lang:'ar'`) needs an Arabic voice on the device, a Lebanese one first.
export function speaker(speech=globalThis.speechSynthesis,Utterance=globalThis.SpeechSynthesisUtterance){
 const voice=lang=>{
   const local=(speech?.getVoices()||[]).filter(v=>v.localService)
   return lang==='ar'?local.find(v=>/^ar[-_]LB$/i.test(v.lang))||local.find(v=>/^ar\b/i.test(v.lang)):local.find(v=>/^en\b/i.test(v.lang))
 }
 return {
   ready:lang=>!!(Utterance&&voice(lang)),
   say(line,volume=1){
     const v=Utterance&&voice(line.lang)
     if(!v||volume<=0)return false
     try{
       const m=new Utterance(line.text)
       let h=0
       for(const c of line.id)h=h*31+c.charCodeAt(0)>>>0
       m.voice=v;m.lang=v.lang;m.rate=line.rate??1.15;m.pitch=line.pitch??.7+h%7*.1
       m.volume=Math.min(1,volume*(line.mate?1:Math.max(.25,1-line.d/hearing)))
       speech.cancel();speech.speak(m)
       return true
     }catch{return false}
   },
   stop(){try{speech?.cancel()}catch{}}
 }
}
