// Ranked play: the rating rule, which matches count, what is stored, and that
// nothing a browser sends can move a rating. The district match is a stand-in
// whose result the test sets the way the server's own match would.
import test from 'node:test'
import assert from 'node:assert/strict'
import {generateKeyPairSync,sign} from 'node:crypto'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {accounts} from '../server/accounts.js'
import {hub} from '../server/hub.js'
import {districts} from '../server/district-host.js'
import {check} from '../src/orders.js'
import {RATING_START,BOT_RATING,RATED_MIN_SQUADS,K_START,K_MIN,KILL_SHARE,KILL_CAP,LEADERS,tiers,tier,factor,expected,score,change,fieldOf} from '../server/rating.js'

function identity(){
 const {publicKey,privateKey}=generateKeyPairSync('ec',{namedCurve:'prime256v1'})
 const pub=publicKey.export({type:'spki',format:'der'}).subarray(-65).toString('hex')
 return nonce=>({pub,proof:sign('sha256',Buffer.from(nonce),{key:privateKey,dsaEncoding:'ieee-p1363'}).toString('hex')})
}
const day=86400000,opening=Date.UTC(2027,0,2)
function world(file=':memory:',clock={now:opening}){
 const db=accounts(file,()=>clock.now),games=[]
 const district={known:a=>Number.isInteger(a)&&a>=0&&a<27,count:()=>20,start({ids,teams,size,skill,plant}){
   const state={mode:'District',t:0,winner:null,failed:false,teams:plant?2:Math.ceil(20/size),places:{},players:ids.map((id,i)=>({id,team:teams[i],hp:100,kills:0,bot:false}))}
   // Orders pass the same check as in server/district-host.js and steer nothing here.
   const game={state,skill,step(){},receive(id,data){check(data)},report:()=>({t:state.t,winner:state.winner}),release(id){const q=state.players.find(p=>p.id===id);if(q)q.bot=true},close(){}}
   games.push(game);return game
 }}
 const h=hub(db,district)
 // network is what a trusted proxy would report for this visitor.
 function person(key=identity(),network=null){
   const s=h.request({op:'hello'},network),act=(op,data={})=>h.request({key:s.key,op,...data},network)
   act.id=s.id;act.key=key
   act.signIn=()=>{h.advance();act.account=act('identify',key(act('challenge').nonce)).self.id;return act}
   return act
 }
 const wait=n=>{for(let i=0;i<n;i++)h.advance()}
 // Squads leave the match the way src/royale.js records it.
 const out=(game,team)=>{game.state.places[team]=game.state.teams--}
 const win=(game,team)=>{game.state.places[team]=1;game.state.winner=team}
 const rating=who=>db.profile(who.account).ranked
 return {db,h,games,person,wait,out,win,rating,clock}
}
const ladder={mode:'District',size:1,cap:16,area:3,skill:1,transport:true,ladder:true}
// Signed-in people in one ranked queue, launched by the server: a number of
// new profiles, or the people given.
function ranked(w,who=RATED_MIN_SQUADS,cfg=ladder){
 const people=Array.isArray(who)?who:Array.from({length:who},()=>w.person().signIn())
 for(const p of people)p('queue',cfg)
 w.wait(90)
 return {people,game:w.games.at(-1),room:[...w.h.rooms.values()].at(-1)}
}

test('the rating rule: placement against the field, a shrinking K and a bounded share for eliminations',()=>{
 assert.equal(expected(1000,1000),.5)
 assert.ok(Math.abs(expected(1200,1000)+expected(1000,1200)-1)<1e-12)
 assert.ok(expected(1400,1000)>.9&&expected(1000,1400)<.1)
 assert.equal(factor(0),K_START);assert.equal(factor(10),K_START-10);assert.equal(factor(500),K_MIN)
 for(let g=0;g<60;g++)assert.ok(factor(g+1)<=factor(g)&&factor(g)>=K_MIN)
 // Last of 20 scores nothing, first scores everything placement can give.
 assert.equal(score(20,20,0),0);assert.equal(score(1,20,0),1-KILL_SHARE)
 assert.ok(Math.abs(score(1,20,KILL_CAP)-1)<1e-12)
 assert.equal(score(1,20,KILL_CAP),score(1,20,500))
 assert.equal(score(7,20,-4),score(7,20,0))
 for(let place=1;place<20;place++)assert.ok(score(place,20,0)>score(place+1,20,0))
 for(const [place,squads,kills] of [[0,20,0],[99,20,0],[1,1,0],[3,2,9],[-5,20,99]]){
   const s=score(place,squads,kills);assert.ok(s>=0&&s<=1,String(s))
 }
 const base={games:0,own:1000,field:1000,squads:20}
 // A result that rounds to nothing is a plain zero, never a negative one.
 assert.ok(Object.is(change({games:0,own:1300,field:900,squads:20,place:1,kills:0}),0))
 assert.equal(change({...base,place:1,kills:0}),Math.round(K_START*(.9-.5)))
 assert.equal(change({...base,place:20,kills:0}),-K_START/2)
 // Eliminations can add at most a tenth of K, and never beat a better place by much.
 assert.equal(change({...base,place:10,kills:5})-change({...base,place:10,kills:0}),K_START*KILL_SHARE)
 assert.equal(change({...base,place:10,kills:5}),change({...base,place:10,kills:50}))
 // No match can move a rating by more than K, whoever the field is.
 for(const own of [0,600,1000,1800,3000])for(const field of [400,900,1600])for(const place of [1,10,20])for(const games of [0,30])
   assert.ok(Math.abs(change({games,own,field,place,squads:20,kills:5}))<=factor(games))
 // A favourite gains little for winning and loses a lot for going out first.
 const strong={games:40,own:1600,field:900,squads:20,kills:0}
 assert.ok(change({...strong,place:1})<=1&&change({...strong,place:20})<=-K_MIN+1)
 // The field is the average of the other squads, bots at their fixed rating.
 assert.equal(fieldOf(0,new Map([[0,1500]]),20),BOT_RATING)
 assert.equal(fieldOf(0,new Map([[0,1000],[1,1300],[2,1100]]),4),(1300+1100+BOT_RATING)/3)
 assert.deepEqual(tiers.map(t=>t[0]),[...tiers.map(t=>t[0])].sort((a,b)=>a-b))
 assert.equal(new Set(tiers.map(t=>t[1])).size,tiers.length)
 assert.equal(tier(RATING_START,0),'Unplaced');assert.equal(tier(0),tiers[0][1]);assert.equal(tier(899),tiers[0][1])
 assert.equal(tier(900),tiers[1][1]);assert.equal(tier(RATING_START),'Foothill');assert.equal(tier(9999),tiers.at(-1)[1])
})
test('only a public ranked battle royale queue of signed-in squads is rated',()=>{
 const w=world()
 try{
   const guest=w.person(),a=w.person().signIn()
   assert.throws(()=>guest('queue',ladder),/Sign in/)
   // Not for invite rooms, arena modes, Sabotage 3D or the featured queue.
   assert.throws(()=>a('create',ladder),/Invalid ranked queue/)
   for(const mode of ['Royale','TDM','FFA','Control','Circuit','Relay','Sabotage'])assert.throws(()=>a('queue',{mode,size:1,cap:10,ladder:true}),/Invalid ranked queue/)
   assert.throws(()=>a('queue',{...ladder,transport:undefined,cap:10,plant:true}),/Invalid ranked queue/)
   assert.throws(()=>a('queue',{...ladder,ladder:'yes'}),/Invalid ranked queue/)
   assert.throws(()=>a('queue',{...ladder,ladder:false}),/Invalid ranked queue/)
   assert.throws(()=>a('queue',{...ladder,size:4,cap:8}),/Invalid ranked queue/)
   // The ranked queue is its own queue, with Regular bots whatever was asked.
   const plain=w.person().signIn()
   plain('queue',{...ladder,ladder:undefined})
   const first=a('queue',{...ladder,skill:0})
   assert.notEqual(first.code,plain('poll').code)
   assert.equal(first.ladder,true);assert.equal(first.rated,false)
   assert.equal(first.waiting.need,RATED_MIN_SQUADS-1)
   assert.equal(w.h.rooms.get(first.code).skill,1)
   // Two signed-in squads are not enough, and the host cannot force a start.
   const b=w.person().signIn();b('queue',ladder)
   w.wait(200)
   assert.equal(w.games.length,0)
   assert.throws(()=>a('start'),/needs 3 squads/)
   const c=w.person().signIn();c('queue',ladder)
   assert.equal(c('poll').waiting.need,0)
   w.wait(90)
   assert.equal(w.games.length,1)
   assert.equal(a('poll').rated,true)
   assert.equal(w.games[0].skill,1)
   const room=w.h.rooms.get(first.code)
   assert.equal(room.rated.squads,20)
   // Each is measured against 19 other squads: two people and 17 bots.
   assert.equal(room.rated.people.get(a.id).field,(2*RATING_START+17*BOT_RATING)/19)
 }finally{w.db.close()}
})
test('behind a proxy that names networks, squads sharing one count as a single squad',()=>{
 // Three profiles from one address: the match runs, and is not rated.
 let w=world()
 let people=['10.0.0.1','10.0.0.1','10.0.0.1'].map(net=>w.person(undefined,net).signIn())
 let m=ranked(w,people)
 assert.ok(m.game,'the match still starts');assert.equal(m.room.rated,null)
 assert.equal(people[0]('poll').rated,false)
 w.win(m.game,m.room.members.get(people[0].id).team);w.wait(2)
 for(const p of people)assert.equal(w.rating(p).games,0)
 // Two addresses are still two squads.
 w=world()
 people=['10.0.0.1','10.0.0.1','10.0.0.2'].map(net=>w.person(undefined,net).signIn())
 assert.equal(ranked(w,people).room.rated,null)
 // Three addresses are three squads, and a fourth squad sharing one changes nothing.
 w=world()
 people=['10.0.0.1','10.0.0.2','10.0.0.3','10.0.0.3'].map(net=>w.person(undefined,net).signIn())
 m=ranked(w,people)
 assert.ok(m.room.rated);assert.equal(m.room.rated.people.size,4)
 assert.equal(people[0]('poll').rated,true)
 // Duos, asked of the ledger directly: a squad spread over two addresses
 // joins every squad it shares one with.
 w=world()
 const ids=Array.from({length:6},()=>w.person().signIn().account)
 const room=seats=>({ladder:true,public:true,mode:'District',size:2,members:new Map(seats.map(([team,source],i)=>['P'+i,{id:'P'+i,account:ids[i],team,source}]))})
 assert.equal(w.db.rate(room([[0,'a'],[0,'b'],[1,'b'],[1,'c'],[2,'c'],[2,'d']]),20),null,'a chain of shared addresses is one group')
 assert.equal(w.db.rate(room([[0,'a'],[0,'b'],[1,'c'],[1,'c'],[2,'d'],[2,'a']]),20),null,'two groups')
 assert.ok(w.db.rate(room([[0,'a'],[0,'a'],[1,'b'],[1,'c'],[2,'d'],[2,'e']]),20),'three squads apart')
 assert.ok(w.db.rate(room([[0,null],[0,null],[1,null],[1,null],[2,null],[2,null]]),20),'no proxy, nothing known')
 // With no proxy header nothing is known and the earlier rule stands.
 w=world()
 assert.ok(ranked(w).room.rated)
})

test('ordinary queues, invite rooms, Sabotage 3D and arena matches never change a rating',()=>{
 const w=world()
 try{
   const people=Array.from({length:4},()=>w.person().signIn())
   const finish=()=>{const game=w.games.at(-1);w.out(game,0);w.out(game,1);w.win(game,2);w.wait(2)}
   // An ordinary public queue with four signed-in squads.
   for(const p of people)p('queue',{...ladder,ladder:undefined})
   w.wait(90);assert.equal(people[0]('poll').ladder,undefined);finish()
   for(const p of people)p('leave')
   // An invite room, even when its request says ladder.
   const {code}=people[0]('create',{...ladder,ladder:undefined})
   for(const p of people.slice(1))p('join',{code,transport:true})
   people[0]('start');finish()
   for(const p of people)p('leave')
   // Sabotage 3D.
   for(const p of people)p('queue',{mode:'District',size:1,cap:10,area:3,skill:1,plant:true})
   w.wait(90);assert.equal(w.games.at(-1).state.teams,2)
   w.games.at(-1).state.places={0:1,1:2};w.games.at(-1).state.winner=0;w.wait(2)
   for(const p of people)p('leave')
   // A rooftop arena match.
   for(const p of people)p('queue',{mode:'Royale',size:1,cap:8})
   w.wait(90)
   for(let i=0;i<2500;i++){w.h.advance();if(i%100===0)for(const p of people)p('poll')}
   for(const p of people)p('leave')
   for(const p of people)assert.deepEqual([w.rating(p).rating,w.rating(p).games,w.rating(p).last],[RATING_START,0,0])
   assert.deepEqual(w.db.leaderboard(people[0].account).top,[])
 }finally{w.db.close()}
})
test('results follow the squad place the server recorded, with bots as fixed opponents',()=>{
 const w=world()
 try{
   const {people:[a,b,c],game,room}=ranked(w)
   const field=(2*RATING_START+17*BOT_RATING)/19
   // Seventeen bot squads and c go out; b is second; a wins with three eliminations.
   for(let team=3;team<20;team++)w.out(game,team)
   w.out(game,2);w.out(game,1)
   game.state.players[0].kills=3;game.state.players[1].kills=9
   w.win(game,0)
   assert.equal(a('poll').rank,undefined)
   w.wait(1)
   const expectA=change({games:0,own:RATING_START,field,place:1,squads:20,kills:3})
   const expectB=change({games:0,own:RATING_START,field,place:2,squads:20,kills:9})
   const expectC=change({games:0,own:RATING_START,field,place:3,squads:20,kills:0})
   assert.ok(expectA>0&&expectB>0&&expectA>expectB-1)
   assert.deepEqual(a('poll').rank,{change:expectA,rating:RATING_START+expectA,tier:tier(RATING_START+expectA),place:1,squads:20})
   assert.equal(b('poll').rank.change,expectB);assert.equal(c('poll').rank.change,expectC)
   assert.equal(c('poll').rank.rating,w.rating(c).rating)
   assert.deepEqual([w.rating(a).games,w.rating(a).last,w.rating(a).peak],[1,expectA,RATING_START+expectA])
   assert.equal(room.rated,null)
   // Nobody sees another person's result.
   assert.ok(!JSON.stringify(b('poll')).includes('"rating":'+(RATING_START+expectA))||expectA===expectB)
   // Settled once: nothing moves while the finished room stays open.
   w.wait(200)
   assert.equal(w.rating(a).games,1)
   // A lower finish against the same field loses rating, and K has shrunk.
   for(const p of [a,b,c])p('leave')
   const g2=ranked(w,[a,b,c]).game
   w.out(g2,0)
   for(let team=3;team<20;team++)w.out(g2,team)
   w.out(g2,1);w.win(g2,2);w.wait(1)
   const r=a('poll').rank
   assert.equal(r.place,20);assert.ok(r.change<0)
   assert.equal(w.rating(a).games,2)
   assert.ok(Math.abs(r.change)<=factor(1))
 }finally{w.db.close()}
})
test('a disconnect still takes its result, and a squad plays on for a mate who left',()=>{
 const w=world()
 try{
   // Three duos: a1+a2, b1+b2, c1+c2.
   const cfg={...ladder,size:2},{people:[a1,a2,b1,b2,c1,c2],game,room}=ranked(w,6,cfg)
   assert.equal(room.rated.squads,10)
   assert.deepEqual(game.state.players.map(p=>p.team),[0,0,1,1,2,2])
   // a1 leaves early; a2 plays on, so nothing is settled yet.
   game.state.players[0].kills=2
   a1('leave')
   assert.equal(w.rating(a1).games,0)
   // The whole b squad stops answering while eight squads are alive: next out.
   w.out(game,9);w.out(game,8)
   for(let i=0;i<700;i++){w.h.advance();if(i%100===0)for(const p of [a2,c1,c2])p('poll')}
   assert.equal(room.members.has(b1.id),false)
   assert.equal(w.rating(b1).games,1);assert.equal(w.rating(b2).games,1)
   const own=(2*RATING_START)/2,field=(2*RATING_START+7*BOT_RATING)/9
   assert.equal(w.rating(b1).last,change({games:0,own,field,place:8,squads:10,kills:0}))
   assert.ok(w.rating(b1).last<0)
   // The bots that took over b may win later; b's result does not improve.
   // a2 is knocked out fifth; the mate who left takes the same place.
   w.out(game,7);w.out(game,6);w.out(game,5);w.out(game,0)
   assert.equal(game.state.places[0],5)
   for(let team=3;team<5;team++)w.out(game,team)
   game.state.players[0].kills=40 // the bot in a1's seat keeps scoring
   w.win(game,1);w.wait(1)
   assert.equal(w.rating(a2).last,change({games:0,own,field,place:5,squads:10,kills:0}))
   assert.equal(w.rating(a1).last,change({games:0,own,field,place:5,squads:10,kills:2}))
   assert.equal(w.rating(b1).games,1)
   assert.equal(w.rating(c1).last,change({games:0,own,field,place:2,squads:10,kills:0}))
   assert.equal(c2('poll').rank.place,2)
 }finally{w.db.close()}
})
test('leaving before the end, an emptied room and a crashed match',()=>{
 const w=world()
 try{
   // Everyone walks out of a running match: each squad is the next one out.
   let {people:[a,b,c],game}=ranked(w)
   w.out(game,19)
   a('leave')
   assert.equal(w.rating(a).last,change({games:0,own:RATING_START,field:(2*RATING_START+17*BOT_RATING)/19,place:19,squads:20,kills:0}))
   b('leave');c('leave')
   assert.equal(w.h.rooms.size,0)
   assert.deepEqual([a,b,c].map(p=>w.rating(p).games),[1,1,1])
   // The last person leaves in the very tick the match ended: still settled.
   ;({game}=ranked(w,[a,b,c]))
   for(let team=3;team<20;team++)w.out(game,team)
   w.out(game,2);w.out(game,1)
   b('leave');c('leave')
   w.win(game,0)
   a('leave')
   assert.equal(w.h.rooms.size,0)
   assert.deepEqual([a,b,c].map(p=>w.rating(p).games),[2,2,2])
   assert.ok(w.rating(a).last>0)
   // A crashed district worker is not a result for anyone.
   const before=[a,b,c].map(p=>w.rating(p).rating)
   ;({game}=ranked(w,[a,b,c]))
   game.state.winner=-1;game.state.failed=true
   w.wait(2)
   assert.equal(w.h.rooms.size,0)
   assert.deepEqual([a,b,c].map(p=>w.rating(p).rating),before)
   assert.deepEqual([a,b,c].map(p=>w.rating(p).games),[2,2,2])
 }finally{w.db.close()}
})
test('nothing a browser sends can set or move a rating',()=>{
 const w=world()
 try{
   const {people:[a,b,c],game,room}=ranked(w)
   const round=a('poll').round,forged={rating:3000,change:500,place:1,kills:99,rank:{change:500,rating:3000},rated:true,ladder:true,winner:0,places:{0:1}}
   // Extra fields on real requests are ignored.
   a('poll',{round,...forged,input:{dx:0,dz:0,yaw:0,kills:99,place:1}})
   a('prefs',{...forged,text:true});a('text',{body:'gg',...forged})
   a('list',forged);a('leaderboard',forged)
   // Requests that do not exist are refused.
   for(const op of ['rate','rated','settle','finish','credit','result','rank','places','win','conclude','begin','leaderboardSet'])
     assert.throws(()=>a(op,{...forged,id:b.id}),Error,op)
   // Orders for the match pass the shared check: an unknown action is refused,
   // and a field the match does not read is simply not read.
   assert.throws(()=>a('poll',{round,duty:{commands:[{n:1,a:0,b:0,y:0,f:0,k:['win']}]}}),/Invalid commands/)
   assert.throws(()=>a('poll',{round,duty:{commands:'settle'}}),/Invalid commands/)
   a('poll',{round,duty:{commands:[{n:1,a:0,b:0,y:0,f:0,place:1,kills:9}],places:{0:1},winner:0}})
   // The first person in the queue is its host, and cannot remove a rival mid-match.
   assert.throws(()=>a('remove',{id:b.id}),/running ranked match/)
   assert.equal(room.members.has(b.id),true);assert.equal(w.rating(b).games,0)
   // The room cannot be turned into a ranked one, or out of one, afterwards.
   assert.throws(()=>a('party',forged));assert.throws(()=>a('listing',{listed:true}),/host of a private/)
   assert.deepEqual(game.state.places,{});assert.equal(game.state.winner,null)
   assert.deepEqual([w.rating(a).rating,w.rating(a).games],[RATING_START,0])
   assert.equal(room.results.size,0)
   // The honest result still arrives from the match, and only that.
   for(let team=3;team<20;team++)w.out(game,team)
   w.out(game,0);w.out(game,1);w.win(game,2)
   a('poll',{round,...forged})
   w.wait(1)
   assert.equal(a('poll',forged).rank.place,3)
   assert.ok(w.rating(a).rating<RATING_START+K_START&&w.rating(a).games===1)
   // After the result the same tricks change nothing either.
   const settled=w.rating(a).rating
   a('poll',{round,...forged});assert.throws(()=>a('settle',forged))
   w.wait(50)
   assert.equal(w.rating(a).rating,settled)
   // The ledger refuses a second settlement of the same match and person.
   const entry={account:a.account,team:0,games:0,own:RATING_START,field:BOT_RATING}
   const match={id:'f'.repeat(32),season:0,squads:20}
   assert.ok(w.db.rated(match,entry,{place:1,kills:5}))
   assert.equal(w.db.rated(match,entry,{place:1,kills:5}),null)
   // Out-of-range values are clamped to what a match can produce.
   const odd=w.db.rated({...match,id:'e'.repeat(32)},entry,{place:-7,kills:1e9})
   assert.equal(odd.place,1);assert.ok(odd.change<=K_START)
 }finally{w.db.close()}
})
test('ratings persist, old ledgers open unchanged, and the leaderboard shows display names only',()=>{
 const dir=mkdtempSync(join(tmpdir(),'brl-rating-')),file=join(dir,'ledger.sqlite'),old=join(dir,'old.sqlite')
 let w
 try{
   w=world(file)
   const {people:[a,b,c],game}=ranked(w)
   for(let team=3;team<20;team++)w.out(game,team)
   w.out(game,2);w.out(game,1);w.win(game,0);w.wait(1)
   const spectator=w.person()
   const board=spectator('leaderboard')
   assert.deepEqual(board.top.map(r=>r.name),['Cedar '+a.account,'Cedar '+b.account,'Cedar '+c.account])
   assert.deepEqual(board.top.map(r=>r.place),[1,2,3])
   assert.equal(board.self,null)
   assert.throws(()=>spectator('leaderboard'),/Slow down/)
   assert.deepEqual(Object.keys(board.top[0]).sort(),['games','name','place','rating','tier'])
   assert.deepEqual(board.rule,{squads:RATED_MIN_SQUADS,bots:BOT_RATING,start:RATING_START})
   for(const p of [a,b,c])assert.ok(!JSON.stringify(board).includes(p.key('x').pub))
   for(const p of [a,b,c])p('leave')
   w.wait(40)
   const mine=c('leaderboard').self
   assert.deepEqual([mine.place,mine.name,mine.games],[3,'Cedar '+c.account,1])
   assert.equal(mine.last,w.rating(c).last)
   const kept=[a,b,c].map(p=>w.rating(p))
   w.db.close()
   // The same file after a restart.
   w=world(file)
   const back=w.person(a.key).signIn()
   assert.deepEqual(w.rating(back),kept[0])
   assert.equal(back('profile').ranked.rating,kept[0].rating)
   assert.equal(back('leaderboard').self.place,1)
   // An unplaced profile is not on the board and has no place.
   const fresh=w.person().signIn()
   assert.equal(fresh('leaderboard').self.place,null)
   assert.equal(fresh('profile').ranked.tier,'Unplaced')
   // More profiles than the board shows: it stays bounded and ordered.
   for(let i=0;i<LEADERS+5;i++){
     const id=w.person().signIn().account
     w.db.rated({id:String(i).padStart(32,'0'),season:0,squads:20},{account:id,team:0,games:0,own:RATING_START,field:BOT_RATING},{place:1+i%20,kills:i%6})
   }
   w.wait(120)
   const full=fresh('leaderboard').top
   assert.equal(full.length,LEADERS)
   for(let i=1;i<full.length;i++)assert.ok(full[i-1].rating>=full[i].rating)
   // The next season starts halfway back to the starting rating, unplaced.
   const top=w.rating(back)
   w.clock.now+=29*day
   const next=w.rating(back)
   assert.equal(next.season,top.season+1)
   assert.deepEqual([next.rating,next.games,next.tier],[RATING_START+Math.round((top.rating-RATING_START)/2),0,'Unplaced'])
   assert.deepEqual(w.db.leaderboard().top,[])
   w.db.prune()
   w.db.close();w=null
   // A ledger written before ranked play existed: same tables and rows as then.
   const legacy=new DatabaseSync(old)
   legacy.exec(`CREATE TABLE players(id INTEGER PRIMARY KEY, pub TEXT NOT NULL UNIQUE, played INTEGER DEFAULT 0, wins INTEGER DEFAULT 0, kills INTEGER DEFAULT 0, xp INTEGER DEFAULT 0);
     CREATE TABLE credits(game TEXT NOT NULL, player INTEGER REFERENCES players(id), PRIMARY KEY(game,player));
     CREATE TABLE blocks(owner INTEGER REFERENCES players(id), target INTEGER REFERENCES players(id), PRIMARY KEY(owner,target));
     CREATE TABLE friends(owner INTEGER REFERENCES players(id), target INTEGER REFERENCES players(id), PRIMARY KEY(owner,target), CHECK(owner<>target));
     CREATE TABLE flags(owner INTEGER REFERENCES players(id), target INTEGER REFERENCES players(id), room TEXT, created INTEGER, PRIMARY KEY(owner,target,room));`)
   const key=identity(),pub=key('x').pub
   legacy.prepare('INSERT INTO players(pub,played,wins,kills,xp) VALUES(?,?,?,?,?)').run(pub,12,3,40,900)
   legacy.close()
   w=world(old)
   const veteran=w.person(key).signIn()
   assert.deepEqual({...veteran('profile').self},{id:1,played:12,wins:3,kills:40,xp:900})
   assert.deepEqual([w.rating(veteran).rating,w.rating(veteran).games,w.rating(veteran).tier],[RATING_START,0,'Unplaced'])
   w.db.rated({id:'a'.repeat(32),season:0,squads:20},{account:1,team:0,games:0,own:RATING_START,field:BOT_RATING},{place:1,kills:0})
   assert.equal(w.rating(veteran).games,1)
   w.db.close();w=null
   // What the earlier server read is still there, in the same shape.
   const reread=new DatabaseSync(old)
   assert.deepEqual({...reread.prepare('SELECT id,played,wins,kills,xp FROM players WHERE pub=?').get(pub)},{id:1,played:12,wins:3,kills:40,xp:900})
   assert.deepEqual(reread.prepare("SELECT name FROM pragma_table_info('players')").all().map(r=>r.name),['id','pub','played','wins','kills','xp'])
   reread.close()
 }finally{try{w?.db.close()}catch{};rmSync(dir,{recursive:true})}
})
test('the district thread tells the host how many squads remain and the order they went out in',async()=>{
 const host=districts(1),game=host.start({ids:['P1','P2','P3'],teams:[0,1,2],size:1,area:22,seed:6,skill:1,count:20})
 try{
   const until=async(done,limit)=>{for(let i=0;i<limit&&!done();i++){game.step();await new Promise(r=>setTimeout(r,1))}assert.ok(done())}
   assert.deepEqual(game.state.places,{});assert.equal(game.state.teams,undefined)
   await until(()=>game.state.teams===20,4000)
   assert.deepEqual(game.state.places,{})
   // The first squad out is placed twentieth, and the count drops with it.
   await until(()=>Object.keys(game.state.places).length>0,60000)
   const gone=Object.keys(game.state.places).length
   assert.equal(game.state.teams,20-gone)
   assert.deepEqual(Object.values(game.state.places).sort((a,b)=>b-a),Array.from({length:gone},(_,i)=>20-i))
 }finally{game.close()}
})
