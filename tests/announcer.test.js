import test from 'node:test'
import assert from 'node:assert/strict'
import {announcer,announcements,phrase,herald} from '../src/announcer.js'
import {speaker} from '../src/chatter.js'

const match=(more={})=>({t:1,alive:20,zone:{moving:false},drops:[],places:{},players:[],...more})
const player=(id,team,more={})=>({id,team,hp:100,down:0,...more})
test('every announcement has English and Lebanese Arabic text',()=>{
 assert.deepEqual(Object.keys(announcements),['start','ring','drop','mateDown','few','victory','out'])
 for(const [key,line] of Object.entries(announcements)){
   assert.match(line.en,/^[A-Z{][ -~]+[.!]$/,key)
   assert.match(line.ar,/^[\u0600-\u06FF0-9 {}n،!.]+$/,key+' is written in Arabic script')
   assert.equal(line.en.includes('{n}'),line.ar.includes('{n}'))
   // The notice line of the HUD is laid out for 36 characters.
   assert.ok(line.en.replace('{n}','Ghassan').length<=36&&line.ar.replace('{n}','Ghassan').length<=36,key)
 }
 assert.equal(phrase('few','en',4),'Only 4 left alive.')
 assert.equal(phrase('mateDown','en','Rami'),'Rami is down. Get to them!')
 assert.match(phrase('few','ar',4),/4/)
 assert.equal(phrase('nothing','en'),'')
})
test('the match start, ring, supply drop, squad mate down and last few are each announced once',()=>{
 const a=announcer(),me=player('You',0),mate=player('Rami',0),foe=player('Dana',1)
 const s=match({players:[me,mate,foe]})
 assert.deepEqual(a.watch(s,me),{key:'start'})
 s.t=2;assert.equal(a.watch(s,me),null)
 s.t=3;s.zone.moving=true;assert.equal(a.watch(s,me).key,'ring')
 s.t=4;assert.equal(a.watch(s,me),null,'said once')
 s.t=5;s.drops.push({done:0});assert.equal(a.watch(s,me).key,'drop')
 s.t=6;s.drops[0].done=6;assert.equal(a.watch(s,me),null,'a drop that has landed is old news')
 s.t=7;foe.down=1;assert.equal(a.watch(s,me),null,'a rival going down is not announced')
 s.t=8;mate.down=1;assert.deepEqual(a.watch(s,me),{key:'mateDown',n:'Rami'})
 s.t=9;s.alive=6;assert.equal(a.watch(s,me),null)
 s.t=10;s.alive=5;assert.deepEqual(a.watch(s,me),{key:'few',n:5})
 s.t=11;s.alive=4;assert.equal(a.watch(s,me),null,'only when the count first falls to five')
 // The most important of several at once.
 s.t=12;s.zone.moving=false;a.watch(s,me)
 s.t=13;s.zone.moving=true;s.drops.push({done:0});mate.down=0;a.watch(s,me)
 s.t=14;s.zone.moving=false;a.watch(s,me)
 s.t=15;s.zone.moving=true;s.drops.push({done:0});mate.down=1
 assert.equal(a.watch(s,me).key,'mateDown')
})
test('victory and elimination are announced once, and nothing after the match is decided',()=>{
 const a=announcer(),me=player('You',0),mate=player('Rami',0)
 const s=match({players:[me,mate]})
 a.watch(s,me)
 s.t=5;me.hp=0;assert.equal(a.watch(s,me).key,'out','out while the squad plays on')
 s.t=6;s.zone.moving=true;assert.equal(a.watch(s,me).key,'ring','the watched squad still hears the ring')
 s.t=7;s.places[0]=1;assert.equal(a.watch(s,me).key,'victory','the squad can still win')
 s.t=8;s.drops.push({done:0});assert.equal(a.watch(s,me),null)
 const b=announcer(),solo=player('You',0),t=match({players:[solo]})
 b.watch(t,solo)
 t.t=9;solo.hp=0;t.places[0]=7;t.alive=1
 assert.equal(b.watch(t,solo).key,'out')
 t.t=10;assert.equal(b.watch(t,solo),null,'not repeated')
 // Joining late, or a first look at a finished match, says nothing; a new match starts afresh.
 const c=announcer()
 assert.equal(c.watch(match({t:900,players:[me]}),me),null)
 assert.equal(announcer().watch(match({t:5,places:{0:3},players:[me]}),me),null)
 c.clear();assert.deepEqual(c.watch(match({players:[solo]}),player('You',0)),{key:'start'})
 const d=announcer(),u=match({t:50,players:[me]})
 d.watch(u,me);u.t=2
 assert.deepEqual(d.watch(u,player('You',0)),{key:'start'},'the clock going back is a new match')
})
test('captions follow the chosen language and direction; speech uses only a device voice in that language',()=>{
 const shown=[],said=[]
 class U{constructor(text){this.text=text}}
 const voices=[{localService:false,lang:'ar-LB',name:'cloud'},{localService:true,lang:'ar-SA',name:'arabic'},{localService:true,lang:'en-GB',name:'english'}]
 const speech={getVoices:()=>voices,cancel(){},speak(m){said.push(m)}}
 let now=1000
 const me=player('You',0)
 const run=(mode,lang,volume,speechVoices=voices,state=match({players:[me]}))=>{
   const h=herald((...a)=>shown.push(a),speaker({...speech,getVoices:()=>speechVoices},U),()=>now)
   return [h,h.update(state,me,mode,lang,volume)]
 }
 let [h,key]=run('text','en',1)
 assert.equal(key,'start');assert.deepEqual(shown.at(-1),[announcements.start.en,false,false])
 assert.equal(said.length,0,'captions only')
 assert.equal(h.recent(),false,'nothing was spoken')
 ;[h,key]=run('voice','ar',.5)
 assert.deepEqual(shown.at(-1),[announcements.start.ar,true,false])
 assert.equal(said.at(-1).voice.name,'arabic','a device Arabic voice, never the remote one')
 assert.equal(said.at(-1).text,announcements.start.ar);assert.equal(said.at(-1).volume,.5)
 assert.equal(h.recent(),true);now+=6000;assert.equal(h.recent(),false)
 const lebanese=[...voices,{localService:true,lang:'ar-LB',name:'lebanese'}]
 run('voice','ar',1,lebanese);assert.equal(said.at(-1).voice.name,'lebanese','a Lebanese voice is preferred')
 run('voice','en',1);assert.equal(said.at(-1).voice.name,'english')
 // No Arabic voice on the device: the caption still shows and nothing is spoken.
 const n=said.length
 ;[h]=run('voice','ar',1,voices.filter(v=>v.name!=='arabic'))
 assert.equal(said.length,n);assert.equal(shown.at(-1)[0],announcements.start.ar);assert.equal(h.recent(),false)
 // Sound off, or the announcer off.
 run('voice','en',0);assert.equal(said.length,n)
 const count=shown.length
 ;[h,key]=run('off','en',1)
 assert.equal(key,null);assert.equal(shown.length,count);assert.equal(said.length,n)
 // The line that ends the match is marked, to be shown over the result.
 const s=match({players:[me]});[h]=run('text','en',1,voices,s)
 s.t=9;s.places[0]=1;h.update(s,me,'text','en',1)
 assert.deepEqual(shown.at(-1),[announcements.victory.en,false,true])
})
