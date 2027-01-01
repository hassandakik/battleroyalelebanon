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
