// Short voice lines for bots, worked out from what each player visibly does
// between two frames, so the same lines play offline and in a room without
// anything extra on the wire. Squad mates are heard anywhere; rivals only
// close by. Text only here: the caller shows and, if asked, speaks it.
// Every line is original and has an English and a Lebanese Arabic wording.
export const hearing=28
export const lines={
 landed:[['On the ground.','صرت عالأرض.'],['Landed. Yalla!','نزلت. يلا!'],['Boots down.','وصلت تحت.']],
 down:[['I\'m down! Over here!','وقعت! أنا هون!'],['Man down, I need help!','انصبت، بدي مساعدة!'],['I can\'t get up!','مش قادر قوم!']],
 up:[['Back on my feet. Thanks!','رجعت وقفت. يسلمو!'],['I owe you one.','إلك عندي وحدة.'],['Good as new.','رجعت متل الجديد.']],
 hit:[['I\'m hit!','انصبت!'],['Taking fire!','عم يقوّصوا عليّي!'],['They see me!','شايفيني!']],
 kill:[['Got one!','جبت واحد!'],['Target down.','وقع الهدف.'],['One less.','نقصوا واحد.']],
 heal:[['Patching up, cover me.','عم ضمّد حالي، غطّوني.'],['Healing!','عم داوي حالي!'],['Give me a second.','عطوني ثانية.']],
 ride:[['I\'m in.','طلعت.'],['Let\'s ride.','يلا نمشي.'],['Yalla, drive!','يلا، سوق!']],
 lost:[['We lost {name}.','خسرنا {name}.'],['{name} is gone!','{name} راح!'],['{name} didn\'t make it.','{name} ما زمط.']],
 foeHit:[['Argh, I\'m hit!','آخ، انصبت!'],['Somebody\'s shooting at me!','في حدا عم يقوّص عليّي!'],['Where is that coming from?','من وين عم تجي هاي؟']],
 foeKill:[['Enemy down!','وقع العدو!'],['Got them!','جبتو!'],['That\'s one.','هيدا واحد.']],
 foeDown:[['I\'m down!','وقعت!'],['Help me up!','قوّموني!']],
 foeHeal:[['Cover me, healing!','غطّوني، عم داوي حالي!'],['Hold them off!','وقّفوهن عنّي!']],
 foeFire:[['Contact!','في حدا!'],['There! Open fire!','هونيك! قوّصوا!'],['I see one!','شايف واحد!']],
 // Said by whoever stands where a thrown thing first appears.
 frag:[['Grenade out!','رميت قنبلة!'],['Throwing one, heads down!','عم إرمي وحدة، وطّوا راسكن!'],['Frag away!','راحت القنبلة!']],
 smoke:[['Smoke out!','رميت دخان!'],['Smoke is up, use it.','طلع الدخان، تخبّوا فيه.']],
 flash:[['Flash out, look away!','قنبلة ضو، ديروا وجّكن!'],['Eyes shut!','غمّضوا عيونكن!']],
 // A squad mate opening fire says which way.
 spot:[['Enemy to the {where}!','عدو من صوب {where}!'],['Shooting, {where}!','عم قوّص، صوب {where}!'],['I see one, {where}!','شايف واحد، صوب {where}!']],
 ring:[['Ring\'s closing, move!','الدايرة عم تسكّر، مشّوا!'],['Time to go, the ring is moving.','صار لازم نفلّ، الدايرة عم تتحرّك.']],
 drive:[['Hold on tight!','كمّشوا منيح!'],['Out of the way!','وسّعوا الطريق!'],['Fast enough for you?','مبسوطين بهالسرعة؟']],
 back:[['I\'m back! Thanks.','رجعت! يسلمو.'],['Miss me?','اشتقتولي؟'],['Second chance. I won\'t waste it.','فرصة تانية، ما رح ضيّعها.']],
 // Answers to a quick call from a person in the squad.
 follow:[['On you.','وراك.'],['Right behind you.','أنا وراك دغري.'],['Lead the way.','امشي ونحنا وراك.']],
 hold:[['Holding here.','ثابت هون.'],['Staying put.','مش متحرّك من هون.'],['This spot is mine.','هالنقطة عليّي.']],
 attack:[['Moving in!','فايتين!'],['On it, pushing!','ماشي، هاجمين!'],['Going for it.','رايحين عليها.']],
 regroup:[['Coming to you!','جايي لعندك!'],['On my way.','أنا عالطريق.'],['Hang on, almost there.','طوّل بالك، قرّبت.']],
 go:[['Heading to the marker.','رايح عالعلامة.'],['Marker seen, moving.','شفت العلامة، ماشي.'],['See you at the marker.','منتلاقى عند العلامة.']],
 win:[['We won! Yalla!','ربحنا! يلا!'],['That is how it is done.','هيك بيكون الشغل.'],['Last ones standing!','آخر ناس واقفين!']],
}
// Rough talk, mixed in only when the player leaves "Bots swear" on: plain
// exclamations and name-calling for being hit, going down and scoring.
export const crude={
 hit:[['Shit, I\'m hit!','خرا، انصبت!'],['Ow! Which jackass is shooting at me?','آخ! مين هالحمار اللي عم يقوّص عليّي؟'],['Crap, that one stung!','تفو، هاي وجّعتني!']],
 down:[['Shit! I\'m down!','خرا! وقعت!'],['Crap, they got me. Get over here!','تفو، جابوني. تعوا لهون!']],
 kill:[['Sit down, loser!','قعود يا فاشل!'],['One less jackass.','نقصوا جحش.'],['Eat dirt, clown!','كول تراب يا مهرّج!']],
 foeHit:[['Shit, that stings!','خرا، وجّعتني!'],['Which donkey shot me?','أيّا حمار قوّص عليّي؟']],
 foeDown:[['Crap, I\'m down!','تفو، وقعت!'],['Shit! Get me up!','خرا! قوّموني!']],
 foeKill:[['Too slow, loser!','بطيء يا فاشل!'],['Trash. Who\'s next?','زبالة. مين بعدو؟']],
}
// The eight compass points, clockwise from north, as {where} in a line.
const points=[['north','الشمال'],['north-east','الشمال الشرقي'],['east','الشرق'],['south-east','الجنوب الشرقي'],['south','الجنوب'],['south-west','الجنوب الغربي'],['west','الغرب'],['north-west','الشمال الغربي']]
// North is −z and east is +x, as on the radar.
export const compass=(dx,dz)=>(Math.round(Math.atan2(dx,-dz)/(Math.PI/4))+8)%8
// Most urgent first.
const rank=['win','follow','hold','attack','regroup','go','down','lost','up','back','foeDown','kill','hit','foeFire','spot','foeHit','foeKill','frag','flash','smoke','ring','heal','foeHeal','ride','drive','landed']
export function chatter(){
 let before=new Map(),quiet=0,thrown=0,closing=false,won=false,bid=''
 // Each kind of line takes its wordings in turn.
 const spoke=new Map(),slow=new Map(),turn={}
 // Called every frame with the visible players, the listener and their
 // position. Returns {id,text,ar,d,mate,kind,crude} for the one line worth
 // saying, or null. `text` is English and `ar` the same line in Arabic.
 // `seen` adds what else is in view: {zone, bombs, won, call} from the match, and
 // `swear` to allow the rough lines.
 function hear(players,self,at,t,seen={}){
   const found=[]
   const say=(kind,p,d,name)=>{if(t-(spoke.get(p.id)??-1e9)>=80)found.push({kind,p,d,name})}
   // A line a bot says rarely, however often the moment comes.
   const seldom=(kind,p,d,gap,name)=>{if(t-(slow.get(kind+p.id)??-1e9)>=gap)say(kind,p,d,name)}
   const away=p=>Math.hypot(p.x-at.x,p.z-at.z)
   const fit=p=>p!==self&&p.bot&&!p.hidden&&p.hp>0&&!p.down&&before.has(p.id)
   for(const p of players){
     const was=before.get(p.id)
     if(!was||p===self||!p.bot||p.hidden||was.hidden)continue
     const mate=p.team===self.team,d=away(p)
     if(!mate&&d>hearing)continue
     if(was.hp>0&&p.hp<=0){
       // Somebody who is out says nothing; a squad mate reports it.
       const other=mate&&players.find(q=>q!==p&&q!==self&&q.bot&&q.team===self.team&&q.hp>0&&!q.down)
       if(other)say('lost',other,away(other),p.id)
       continue
     }
     if(p.hp<=0)continue
     // Bought back at a station.
     if(was.hp<=0){mate&&say('back',p,d);continue}
     if(p.down&&!was.down)say(mate?'down':'foeDown',p,d)
     else if(!p.down&&was.down)mate&&say('up',p,d)
     else if(p.down)continue
     else if(p.kills>was.kills)say(mate?'kill':'foeKill',p,d)
     else if(was.hp-p.hp>=12)say(mate?'hit':'foeHit',p,d)
     else if(p.heal&&!was.heal)say(mate?'heal':'foeHeal',p,d)
     else if(!mate&&p.shot&&!was.shot&&t-(spoke.get(p.id)??-1e9)>=300)say('foeFire',p,d)
     else if(mate&&p.shot&&!was.shot)seldom('spot',p,d,300,compass(p.shot.x-p.x,p.shot.z-p.z))
     else if(mate&&was.air&&!p.air)say('landed',p,d)
     else if(mate&&p.ride&&!was.ride&&!p.air)say('ride',p,d)
     else if(mate&&p.ride&&was.ride&&!p.air&&t>was.t&&Math.hypot(p.x-was.x,p.z-was.z)/(t-was.t)>.45)seldom('drive',p,d,1200)
   }
   // Something newly thrown belongs to whoever stands where it appears.
   const bombs=seen.bombs||[]
   if(bombs.length>thrown){
     const b=bombs.at(-1)
     let who=null,best=4
     for(const p of players)if(fit(p)&&!p.air){const d=Math.hypot(p.x-b.x,p.z-b.z);if(d<best){best=d;who=p}}
     if(who&&(who.team===self.team||away(who)<=hearing))say(b.kind==='smoke'?'smoke':b.kind==='flash'?'flash':'frag',who,away(who))
   }
   thrown=bombs.length
   // The nearest squad mate on their feet speaks for the squad.
   const voice=()=>players.filter(p=>fit(p)&&p.team===self.team).sort((a,b)=>away(a)-away(b))[0]
   const moving=!!seen.zone?.moving,victory=!!seen.won
   if(moving&&!closing&&before.size){const p=voice();if(p&&!p.air)say('ring',p,away(p))}
   if(victory&&!won&&before.size){const p=voice();if(p){spoke.delete(p.id);quiet=0;say('win',p,away(p))}}
   // A quick call is answered at once by the nearest mate able to act on it.
   const c=seen.call,key=c?c.by+c.kind+c.t:''
   if(key!==bid&&c&&lines[c.kind]&&before.size){const p=voice();if(p&&p.id!==c.by){spoke.delete(p.id);quiet=0;say(c.kind,p,away(p))}}
   closing=moving;won=victory;bid=key
   before=new Map(players.map(p=>[p.id,{hp:p.hp,down:p.down,kills:p.kills,heal:p.heal,shot:!!p.shot,ride:!!p.ride,air:!!p.air,hidden:!!p.hidden,x:p.x,z:p.z,t}]))
   if(!found.length||t<quiet)return null
   found.sort((a,b)=>rank.indexOf(a.kind)-rank.indexOf(b.kind)||a.d-b.d)
   const {kind,p,d,name}=found[0],rough=seen.swear&&crude[kind]||[]
   // With rough talk allowed, every other wording of such a moment is rough.
   const set=rough.length?lines[kind].flatMap((line,i)=>rough[i]?[line,rough[i]]:[line]):lines[kind]
   const line=set[(turn[kind]=(turn[kind]??-1)+1)%set.length],fill=n=>text=>kind==='spot'?text.replace('{where}',points[name][n]):text.replace('{name}',name)
   spoke.set(p.id,t);slow.set(kind+p.id,t);quiet=t+36
   return {id:p.id,text:fill(0)(line[0]),ar:fill(1)(line[1]),d,mate:p.team===self.team,kind,crude:rough.includes(line)}
 }
 return {hear,clear(){before=new Map();spoke.clear();slow.clear();quiet=0;thrown=0;closing=false;won=false;bid=''}}
}
// The parts of a caption in the chosen language (en, ar or both), in the
// order they are shown: [{text, ar}]. Both puts the Arabic first.
export const wording=(line,lang)=>lang==='ar'?[{text:line.ar,ar:true}]:lang==='both'?[{text:line.ar,ar:true},{text:line.text,ar:false}]:[{text:line.text,ar:false}]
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
