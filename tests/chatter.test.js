import test from 'node:test'
import assert from 'node:assert/strict'
import {chatter,speaker,hearing} from '../src/chatter.js'
const me={id:'You',team:0,hp:100,x:0,z:0,kills:0}
const bot=(id,team,x,more={})=>({id,team,bot:true,hp:100,x,z:0,kills:0,down:0,heal:0,shot:null,ride:false,air:false,...more})
test('a squad mate calls out going down, and is heard at any distance',()=>{
 const c=chatter(),mate=bot('Rami',0,400)
 assert.equal(c.hear([me,mate],me,me,0),null,'nothing on the first frame')
 mate.down=1
 const line=c.hear([me,mate],me,me,1)
 assert.equal(line.id,'Rami');assert.equal(line.kind,'down');assert.equal(line.mate,true);assert.match(line.text,/down|help|get up/i)
 assert.equal(c.hear([me,mate],me,me,2),null,'said once')
})
test('a rival is heard only nearby and only while in view',()=>{
 for(const [x,hidden,heard] of [[hearing-3,false,true],[hearing+3,false,false],[5,true,false]]){
   const c=chatter(),foe=bot('Dana',1,x,{hidden})
   c.hear([me,foe],me,me,0)
   foe.hp=70
   const line=c.hear([me,foe],me,me,1)
   assert.equal(!!line,heard,x+' '+hidden)
   if(line){assert.equal(line.kind,'foeHit');assert.equal(line.mate,false);assert.equal(Math.round(line.d),x)}
 }
})
test('the player and other people never get a line',()=>{
 const c=chatter(),person={...bot('Sam',0,3),bot:false}
 c.hear([me,person],me,me,0)
 person.down=1;me.hp=50
 assert.equal(c.hear([me,person],me,me,1),null)
 me.hp=100
})
test('a lost squad mate is reported by one who still stands',()=>{
 const c=chatter(),a=bot('Rami',0,4),b=bot('Nour',0,9)
 c.hear([me,a,b],me,me,0)
 a.hp=0
 const line=c.hear([me,a,b],me,me,1)
 assert.equal(line.id,'Nour');assert.equal(line.kind,'lost');assert.match(line.text,/Rami/)
 // With nobody left to say it, nothing is said.
 const d=chatter(),only=bot('Rami',0,4)
 d.hear([me,only],me,me,0);only.hp=0
 assert.equal(d.hear([me,only],me,me,1),null)
})
test('lines are spaced out, the most urgent wins, and a bot does not repeat itself at once',()=>{
 const c=chatter(),a=bot('Rami',0,4),b=bot('Nour',0,9)
 c.hear([me,a,b],me,me,0)
 a.kills=1;b.down=1
 const first=c.hear([me,a,b],me,me,1)
 assert.equal(first.id,'Nour');assert.equal(first.kind,'down')
 a.kills=2
 assert.equal(c.hear([me,a,b],me,me,10),null,'too soon after the last line')
 a.kills=3
 assert.equal(c.hear([me,a,b],me,me,40).kind,'kill')
 a.kills=4
 assert.equal(c.hear([me,a,b],me,me,90),null,'Rami spoke under four seconds ago')
 a.kills=5
 assert.equal(c.hear([me,a,b],me,me,130).id,'Rami')
 // Wording rotates.
 const texts=new Set()
 const e=chatter(),m=bot('Ziad',0,2)
 e.hear([me,m],me,me,0)
 for(let i=1;i<=3;i++){m.kills=i;texts.add(e.hear([me,m],me,me,i*100).text)}
 assert.equal(texts.size,3)
})
test('landing, healing, riding, reviving and opening fire each have a line',()=>{
 const run=(team,change,x=5)=>{
   const c=chatter(),p=bot('Hala',team,x,team?{}:{air:true})
   if(change.down===0)p.down=1
   c.hear([me,p],me,me,0);Object.assign(p,change)
   return c.hear([me,p],me,me,1)?.kind
 }
 assert.equal(run(0,{air:false}),'landed')
 assert.equal(run(0,{heal:1,air:true}),'heal')
 assert.equal(run(0,{ride:true,air:false}),'landed','landing is said before riding')
 assert.equal(run(0,{down:0}),'up')
 assert.equal(run(1,{shot:{x:0,y:0,z:0}}),'foeFire')
 assert.equal(run(1,{heal:1}),'foeHeal')
 assert.equal(run(1,{kills:1}),'foeKill')
 assert.equal(run(1,{down:1}),'foeDown')
 const c=chatter(),p=bot('Hala',0,5)
 c.hear([me,p],me,me,0);p.ride=true
 assert.equal(c.hear([me,p],me,me,1).kind,'ride')
})
test('clear forgets the last frame so a new match starts silent',()=>{
 const c=chatter(),a=bot('Rami',0,4)
 c.hear([me,a],me,me,0);c.clear();a.down=1
 assert.equal(c.hear([me,a],me,me,1),null)
})
test('speech uses only a voice on the device, with a steady pitch per bot',()=>{
 const said=[]
 class U{constructor(text){this.text=text}}
 const voices=[{localService:false,lang:'en-US',name:'cloud'},{localService:true,lang:'ar-LB'},{localService:true,lang:'en-GB',name:'local'}]
 const speech={getVoices:()=>voices,cancel(){said.push('cancel')},speak(m){said.push(m)}}
 const s=speaker(speech,U)
 assert.equal(s.ready(),true)
 assert.equal(s.say({id:'Rami',text:'Got one!',d:0,mate:true},.5),true)
 const m=said.at(-1)
 assert.equal(m.voice.name,'local');assert.equal(m.text,'Got one!');assert.equal(m.volume,.5)
 s.say({id:'Rami',text:'Again',d:0,mate:true},1);assert.equal(said.at(-1).pitch,m.pitch)
 assert.ok(m.pitch>=.7&&m.pitch<=1.3)
 // A rival far away is quieter; silence is not spoken at all.
 s.say({id:'Dana',text:'Contact!',d:hearing*.5,mate:false},1);assert.equal(said.at(-1).volume,.5)
 const n=said.length;assert.equal(s.say({id:'Dana',text:'x',d:1,mate:false},0),false);assert.equal(said.length,n)
 // No device voice: nothing is spoken.
 const none=speaker({getVoices:()=>voices.slice(0,2),cancel(){},speak(){throw Error('remote voice used')}},U)
 assert.equal(none.ready(),false);assert.equal(none.say({id:'A',text:'x',d:0,mate:true},1),false)
 assert.equal(speaker(undefined,undefined).say({id:'A',text:'x',d:0,mate:true},1),false)
})
// Bilingual lines, more moments and the "Bots swear" setting.
const {lines,crude,compass,wording}=await import('../src/chatter.js')
const rough=/shit|crap|jackass|donkey|loser|clown|trash|dirt|خرا|تفو|حمار|جحش|فاشل|مهرّج|زبالة/i
test('every line has an English and a Lebanese Arabic wording',()=>{
 const seen=new Set()
 for(const [table,rows] of [['lines',lines],['crude',crude]])for(const [kind,set] of Object.entries(rows)){
   assert.ok(set.length>=2,kind)
   for(const [en,ar] of set){
     assert.match(en,/^[ -~]+[.!?]$/,table+' '+kind+': '+en)
     assert.match(ar,/^[\u0600-\u06FF {}a-z،؟!.]+$/,table+' '+kind+': '+ar)
     assert.match(ar.replace(/\{\w+\}/g,''),/[\u0621-\u064A]{2}/,'Arabic script: '+ar)
     assert.ok(!/[a-z]/.test(ar.replace(/\{(name|where)\}/g,'')),'no Latin text in '+ar)
     assert.deepEqual(en.match(/\{\w+\}/g),ar.match(/\{\w+\}/g),'same blanks: '+en)
     assert.ok(!seen.has(en)&&!seen.has(ar),'said one way only: '+en);seen.add(en);seen.add(ar)
     assert.equal(rough.test(en)||rough.test(ar),table==='crude','rough words only in the rough table: '+en)
   }
 }
 // Rough talk exists only for being hit, going down and scoring.
 assert.deepEqual(Object.keys(crude).sort(),['down','foeDown','foeHit','foeKill','hit','kill'])
 for(const kind of Object.keys(crude))assert.ok(crude[kind].length<=lines[kind].length,kind)
})
// Plays every moment many times over and returns each line heard.
function session(swear){
 const heard=[],c=chatter()
 const mates=[bot('Rami',0,3),bot('Nour',0,6)],foes=[bot('Dana',1,8),bot('Ziad',1,12)]
 const all=[me,...mates,...foes],seen={swear,zone:{moving:false},bombs:[],won:false}
 let t=0
 const step=()=>{t+=120;const line=c.hear(all,me,me,t,seen);if(line)heard.push(line);return line}
 step()
 for(let round=0;round<14;round++)for(const p of [...mates,...foes]){
   p.hp-=20;step();p.hp=100;step()
   p.down=1;step();p.down=0;step()
   p.kills++;step()
   p.heal=1;step();p.heal=0;step()
   p.shot={x:p.x+30,y:1,z:-30,t};step();p.shot=null;step()
   seen.bombs=[{x:p.x+.5,y:1,z:.5,kind:['smoke','flash',undefined][round%3]}];step();seen.bombs=[];step()
   seen.zone.moving=true;step();seen.zone.moving=false;step()
 }
 return heard
}
test('with Bots swear off no rough line is ever said; with it on they are mixed in',()=>{
 const clean=session(false)
 assert.ok(clean.length>300)
 for(const line of clean){
   assert.equal(line.crude,false,line.text)
   assert.ok(!rough.test(line.text)&&!rough.test(line.ar),line.text+' / '+line.ar)
 }
 const said=new Set(clean.map(l=>l.kind))
 for(const kind of ['hit','down','kill','foeHit','foeDown','foeKill'])assert.ok(said.has(kind),kind+' was exercised')
 // Leaving the setting out is the same as off.
 const c=chatter(),m=bot('Rami',0,3)
 c.hear([me,m],me,me,0)
 for(let i=1;i<=12;i++){m.kills=i;assert.equal(c.hear([me,m],me,me,i*100).crude,false)}
 const loud=session(true),swears=loud.filter(l=>l.crude)
 assert.equal(loud.length,clean.length,'the same moments are spoken either way')
 assert.ok(swears.length>20)
 for(const line of loud){
   assert.equal(line.crude,rough.test(line.text),line.text)
   assert.equal(rough.test(line.text),rough.test(line.ar),'both wordings agree: '+line.text)
   if(line.crude)assert.ok(line.kind in crude,line.kind)
 }
 for(const kind of Object.keys(crude)){
   const of=loud.filter(l=>l.kind===kind)
   assert.ok(of.some(l=>l.crude)&&of.some(l=>!l.crude),kind+' mixes both')
 }
 // Every rough line is one written here.
 const written=new Set(Object.values(crude).flat().map(l=>l[0]))
 for(const line of swears)assert.ok(written.has(line.text))
})
test('throwing, spotting, the ring, driving, a buy-back and winning each have a line',()=>{
 const start=(more={})=>{const c=chatter(),p=bot('Hala',0,5,more);const seen={zone:{moving:false},bombs:[],won:false};c.hear([me,p],me,me,0,seen);return {c,p,seen}}
 for(const [kind,said] of [[undefined,'frag'],['smoke','smoke'],['flash','flash']]){
   const {c,p,seen}=start()
   seen.bombs=[{x:5.6,y:1.4,z:.3,...(kind?{kind}:{})}]
   const line=c.hear([me,p],me,me,1,seen)
   assert.equal(line.kind,said);assert.equal(line.id,'Hala')
   assert.equal(c.hear([me,p],me,me,200,seen),null,'one throw, one line')
 }
 // A throw with nobody beside it (the player's own) is nobody's line; a rival's is heard only nearby.
 let s=start();s.seen.bombs=[{x:0,y:1,z:0}]
 assert.equal(s.c.hear([me,s.p],me,me,1,s.seen),null)
 for(const [x,heard] of [[10,true],[hearing+20,false]]){
   const c=chatter(),foe=bot('Dana',1,x),seen={bombs:[]}
   c.hear([me,foe],me,me,0,seen);seen.bombs=[{x:x+1,y:1,z:0}]
   assert.equal(!!c.hear([me,foe],me,me,1,seen),heard)
 }
 // North is −z, east is +x.
 assert.deepEqual([compass(0,-5),compass(5,-5),compass(5,0),compass(0,5),compass(-5,0),compass(-5,-5)],[0,1,2,4,6,7])
 s=start();s.p.shot={x:5,y:1,z:-40,t:1}
 let line=s.c.hear([me,s.p],me,me,1,s.seen)
 assert.equal(line.kind,'spot');assert.match(line.text,/north\b/);assert.match(line.ar,/الشمال/);assert.ok(!/\{/.test(line.text+line.ar))
 s.p.shot=null;s.c.hear([me,s.p],me,me,100,s.seen);s.p.shot={x:45,y:1,z:0,t:2}
 assert.equal(s.c.hear([me,s.p],me,me,200,s.seen),null,'not every burst is called out')
 s.p.shot=null;s.c.hear([me,s.p],me,me,300,s.seen);s.p.shot={x:45,y:1,z:0,t:3}
 line=s.c.hear([me,s.p],me,me,400,s.seen)
 assert.match(line.text,/\beast\b/);assert.match(line.ar,/الشرق/)
 // The ring starting to close, said once by the nearest mate on their feet.
 const c=chatter(),near=bot('Rami',0,4),far=bot('Nour',0,90),seen={zone:{moving:false},bombs:[]}
 c.hear([me,near,far],me,me,0,seen);seen.zone.moving=true
 line=c.hear([me,near,far],me,me,1,seen)
 assert.equal(line.kind,'ring');assert.equal(line.id,'Rami')
 assert.equal(c.hear([me,near,far],me,me,200,seen),null)
 // Driving fast, now and then.
 s=start({ride:true})
 s.p.x+=12;assert.equal(s.c.hear([me,s.p],me,me,20,s.seen).kind,'drive')
 s.p.x+=12;assert.equal(s.c.hear([me,s.p],me,me,140,s.seen),null)
 s=start({ride:true});s.p.x+=2;assert.equal(s.c.hear([me,s.p],me,me,20,s.seen),null,'a slow roll is not worth a word')
 // Bought back after being out.
 s=start();s.p.hp=0;s.c.hear([me,s.p],me,me,1,s.seen);s.p.hp=100
 assert.equal(s.c.hear([me,s.p],me,me,200,s.seen).kind,'back')
 // The win, even just after another line.
 s=start();s.p.kills=1;assert.equal(s.c.hear([me,s.p],me,me,1,s.seen).kind,'kill')
 s.seen.won=true
 line=s.c.hear([me,s.p],me,me,2,s.seen)
 assert.equal(line.kind,'win');assert.equal(s.c.hear([me,s.p],me,me,300,s.seen),null)
})
test('a caption is English, Arabic or both, and Arabic speech needs an Arabic voice on the device',()=>{
 const line={id:'Rami',text:'Got one!',ar:'جبت واحد!',d:0,mate:true}
 assert.deepEqual(wording(line,'en'),[{text:'Got one!',ar:false}])
 assert.deepEqual(wording(line,'ar'),[{text:'جبت واحد!',ar:true}])
 assert.deepEqual(wording(line,'both'),[{text:'جبت واحد!',ar:true},{text:'Got one!',ar:false}])
 const said=[]
 class U{constructor(text){this.text=text}}
 const voices=[{localService:false,lang:'ar-LB',name:'cloud'},{localService:true,lang:'en-GB',name:'english'}]
 const speech={getVoices:()=>voices,cancel(){},speak(m){said.push(m)}}
 const s=speaker(speech,U)
 assert.equal(s.ready('ar'),false,'a remote Arabic voice does not count')
 assert.equal(s.say({...line,text:line.ar,lang:'ar'},1),false);assert.equal(said.length,0)
 voices.push({localService:true,lang:'ar-EG',name:'arabic'})
 assert.equal(s.ready('ar'),true)
 assert.equal(s.say({...line,text:line.ar,lang:'ar'},1),true)
 assert.equal(said[0].voice.name,'arabic');assert.equal(said[0].text,'جبت واحد!')
})
