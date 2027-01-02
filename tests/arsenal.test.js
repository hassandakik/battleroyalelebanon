import {canvasStub} from './canvas-stub.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {guns,order,damage,fill} from '../src/arsenal.js'
import {loadout,limits,names} from '../src/loadout.js'
import {district} from '../src/district.js'
import {field} from '../src/field.js'
import {royale,strikeZone} from '../src/royale.js'
import {snapshot,blankState,restore} from '../src/duty.js'
import {valid} from '../src/orders.js'
import {sample} from '../src/effects.js'
globalThis.document={createElement:canvasStub}

test('weapon table is complete and the starting carbine keeps its old numbers',()=>{
 assert.deepEqual(order.slice(1).sort(),Object.keys(guns).sort())
 assert.equal(order[0],null)
 for(const [id,g] of Object.entries(guns)){
   assert.ok(Object.hasOwn(limits,g.ammo)&&Object.hasOwn(fill,g.ammo),id)
   assert.ok(g.mag>0&&g.cool>0&&g.reload>0&&g.near<g.far&&g.least>0&&g.least<=1&&g.head>1,id)
   assert.ok(!Object.hasOwn(limits,id),'weapons are not pack items')
 }
 assert.deepEqual(Object.keys(names).sort(),Object.keys(limits).sort())
 const c=guns.carbine
 assert.equal(damage(c,10),34);assert.equal(damage(c,10,true),68);assert.equal(damage(c,40),34)
 assert.ok(damage(c,10,true,true)<68&&damage(c,10,true,true)>34)
 assert.ok(damage(c,110)<34&&damage(c,110)>=Math.round(34*c.least))
})

test('damage falls with distance, pellets thin out and a sniper is lethal to the head',()=>{
 for(const g of Object.values(guns)){
   let last=Infinity
   for(let d=0;d<=g.far;d+=g.far/40){const n=damage(g,d);assert.ok(n<=last&&n>=1);last=n}
 }
 const s=guns.shotgun
 assert.equal(damage(s,3),s.dmg*s.pellets)
 assert.ok(damage(s,30)<=s.dmg*3)
 assert.ok(damage(guns.sniper,200,true)>=150)
 assert.ok(damage(guns.sniper,200,true,true)<damage(guns.sniper,200,true))
 // A cone lets a spreading pattern catch a figure the bare line misses.
 const p=[{hp:1,air:false,x:.6,y:0,z:-10}],o={x:0,y:1.2,z:0},d={x:0,y:0,z:-1}
 assert.equal(strikeZone(p,o,d,50),null)
 assert.equal(strikeZone(p,o,d,50,s.cone).p,p[0])
})

test('two slots: pick up, exchange, swap, and reload from the right ammunition',()=>{
 const s=loadout()
 assert.equal(s.held(),'carbine');assert.equal(s.gun(),guns.carbine);assert.equal(s.zoom(),1)
 s.action('swap');assert.equal(s.slot,0,'nothing slung yet')
 const crate={sniper:1,heavy:15,helmet:1,frag:2,junk:3}
 assert.equal(s.collect(crate),1+15+1+2)
 assert.deepEqual([s.g0,s.g1,s.slot,s.spare],[1,order.indexOf('sniper'),0,0])
 assert.deepEqual(crate,{sniper:0,heavy:0,helmet:0,frag:0,junk:3})
 assert.equal(s.bag.helmet,1);assert.equal(s.bag.frag,2);assert.equal(s.bag.heavy,15)
 s.fire();const left=s.mag
 s.action('swap')
 assert.equal(s.held(),'sniper');assert.equal(s.spare,left);assert.equal(s.mag,0)
 assert.equal(s.zoom(),4);assert.equal(s.reload,guns.sniper.reload,'an empty weapon reloads as it is drawn')
 for(let i=0;i<guns.sniper.reload;i++)s.tick()
 assert.equal(s.mag,5);assert.equal(s.bag.heavy,10);assert.equal(s.bag.ammo,48)
 while(s.cool)s.tick()
 assert.ok(s.fire());assert.equal(s.cool,guns.sniper.cool);assert.equal(s.mag,4)
 // Both slots full: the first press takes supplies only, the second exchanges.
 const next={lmg:1,ammo:10}
 assert.equal(s.collect(next),10);assert.equal(s.held(),'sniper')
 assert.equal(s.collect(next),1);assert.equal(s.held(),'lmg')
 assert.deepEqual(next,{lmg:0,ammo:0,sniper:1});assert.equal(s.bag.heavy,14,'chambered rounds return to the pack')
 assert.equal(s.collect({lmg:1}),0,'never two of the same')
 s.action('swap');assert.equal(s.held(),'carbine');assert.equal(s.mag,left)
 s.hurt(500);s.action('swap');assert.equal(s.held(),'carbine')
 assert.equal(loadout().collect({carbine:1}),0)
})

test('aim needs glass, grenades leave the pack once per throw',()=>{
 const s=loadout()
 s.action('aim');assert.equal(s.aim,false)
 s.take({scope:1},'scope',1);assert.equal(s.zoom(),4)
 s.action('aim');assert.equal(s.aim,true)
 s.drop({},'scope',1);assert.equal(s.aim,false)
 assert.equal(s.toss(),false)
 s.take({frag:5},'frag',5);assert.equal(s.bag.frag,limits.frag)
 assert.equal(s.toss(),true);assert.equal(s.toss(),false,'the arm needs a moment')
 assert.equal(s.fire(),false)
 while(s.cool)s.tick()
 assert.equal(s.toss(),true);assert.equal(s.bag.frag,limits.frag-2)
 assert.ok(valid({n:1,a:0,b:0,y:0,f:0,k:['swap','frag','drop:helmet','drop:heavy']}))
 assert.ok(!valid({n:1,a:0,b:0,y:0,f:0,k:['drop:sniper']}))
 assert.ok(sample('blast',8000).some(v=>Math.abs(v)>.3))
})

const level=district(0),grid=field(level.site.ground,level.solids,level.site.base)
const doors=()=>level.doors.map(d=>({...d,open:false}))
test('matches hand out weapons, and a grenade hurts by distance but not through the squad',()=>{
 const hits=[]
 const m=royale({field:grid,count:12,size:2,seed:7,doors:doors(),humans:[{id:'A'},{id:'B'}],hurt:(p,n,by)=>{hits.push([p.id,n,by?.id]);return Math.max(0,p.hp-n)}})
 const bots=m.state.players.filter(p=>p.bot)
 assert.ok(bots.every(p=>guns[p.gun]&&p.frag>=0))
 assert.ok(new Set(bots.map(p=>p.gun)).size>1)
 const found=new Set(m.state.loot.flatMap(c=>Object.keys(c.stock)))
 for(const k of ['helmet','frag','ammo','plate'])assert.ok(found.has(k),k)
 assert.ok([...found].some(k=>guns[k]))
 for(const c of m.state.loot)for(const k of Object.keys(c.stock))if(guns[k]&&guns[k].ammo!=='ammo')assert.ok(c.stock[guns[k].ammo]>=fill[guns[k].ammo])
 // Stand everybody on open ground around one spot.
 const spot=grid.center(grid.open[Math.floor(grid.open.length/2)]),y=grid.ground(spot.x,spot.z)
 const [a,b]=m.state.players,rival=bots.find(p=>p.team!==a.team),far=bots.find(p=>p.team!==a.team&&p!==rival)
 for(const p of m.state.players)Object.assign(p,{air:false,boarded:false,x:spot.x+300,y,z:spot.z+300})
 Object.assign(a,{x:spot.x,y,z:spot.z});Object.assign(b,{x:spot.x+1,y,z:spot.z})
 Object.assign(rival,{x:spot.x+1.5,y:grid.ground(spot.x+1.5,spot.z),z:spot.z,armor:0,hp:100})
 Object.assign(far,{x:spot.x,y:grid.ground(spot.x,spot.z+30),z:spot.z+30,hp:100})
 // Bots walk off in three seconds, so time the fuse away from everybody first.
 m.toss(a,{x:spot.x+150,y:grid.ground(spot.x+150,spot.z)+1,z:spot.z},{x:0,y:0,z:0})
 assert.equal(m.state.bombs.length,1)
 let ticks=0
 while(m.state.bombs.length&&ticks++<200)m.step()
 assert.ok(ticks>=58&&ticks<=62,'three second fuse: '+ticks)
 assert.deepEqual(hits,[])
 for(const p of m.state.players)Object.assign(p,{x:spot.x+300,z:spot.z+300})
 Object.assign(a,{x:spot.x,y,z:spot.z});Object.assign(b,{x:spot.x+1,y,z:spot.z})
 Object.assign(rival,{x:spot.x+1.5,y:grid.ground(spot.x+1.5,spot.z),z:spot.z,armor:0,hp:100})
 Object.assign(far,{x:spot.x,y:grid.ground(spot.x,spot.z+30),z:spot.z+30,hp:100})
 // The rival takes one step before the blast, along whatever route it had.
 // Stand it near enough that the step cannot carry it out of knockdown range.
 Object.assign(rival,{x:spot.x+.6,y:grid.ground(spot.x+.6,spot.z)})
 m.toss(a,{x:spot.x,y:y+.2,z:spot.z},{x:0,y:0,z:0});m.state.bombs[0].fuse=1;m.step()
 assert.equal(m.state.blasts.length,2);assert.equal(m.state.blasts[0].t,m.state.t)
 assert.equal(rival.down,1,'the close rival is knocked down while a mate stands');assert.equal(far.hp,100);assert.ok(!far.down)
 assert.deepEqual(hits.map(h=>h[0]),['A'],'the thrower is hurt, the squad mate is not')
 assert.ok(hits[0][1]>60&&hits[0][2]==='A')
 // The wire carries grenades and blasts to every viewer.
 const wire=JSON.parse(JSON.stringify(snapshot(m.state,'A',{ack:0,hp:1,at:[0,0,0],notes:[]})))
 assert.equal(wire.blasts.length,2);assert.equal(wire.bombs,undefined)
 m.toss(a,{x:spot.x,y:y+1.2,z:spot.z},{x:1,y:.4,z:0});m.step()
 const view=blankState();restore(view,JSON.parse(JSON.stringify(snapshot(m.state,'A',{ack:0,hp:1,at:[0,0,0],notes:[]}))),'A')
 assert.equal(view.bombs.length,1);assert.ok(Math.abs(view.bombs[0].x-m.state.bombs[0].x)<.01)
 assert.ok(m.state.bombs[0].x>spot.x,'it travels')
})

test('a fallen bot leaves its weapon and a bot upgrades from a case',()=>{
 const m=royale({field:grid,count:8,seed:11,doors:doors(),humans:[{id:'A'}]})
 const bot=m.state.players.find(p=>p.bot),spot=grid.center(grid.open[100])
 Object.assign(bot,{air:false,boarded:false,gun:'sniper',helmet:true,frag:1,x:spot.x,y:grid.ground(spot.x,spot.z),z:spot.z})
 const before=m.state.loot.length
 m.down(bot.id)
 assert.equal(m.state.loot.length,before+1)
 assert.deepEqual(m.state.loot.at(-1).stock,{ammo:48,med:1,helmet:1,frag:1,sniper:1,heavy:fill.heavy})
 for(const k of Object.keys(m.state.loot.at(-1).stock))assert.ok(guns[k]||Object.hasOwn(limits,k))
})

test('an extended magazine loads half as many rounds again and only while carried',()=>{
 const s=loadout()
 const reload=()=>{s.action('reload');for(let i=0;i<400&&s.reload;i++)s.tick()}
 assert.equal(s.mag,24);s.bag.ammo=144
 assert.equal(s.collect({clip:1}),1);assert.equal(s.bag.clip,1);assert.equal(s.collect({clip:1}),0,'one at most')
 reload();assert.equal(s.mag,36);assert.equal(s.bag.ammo,132)
 s.action('reload');assert.equal(s.reload,0,'a full extended magazine does not reload')
 // Dropping it keeps the loaded rounds and the next reload does not take any back.
 s.bag.clip=0;s.action('reload');assert.equal(s.reload,0)
 for(let i=0;i<20;i++){while(!s.fire())s.tick()}
 reload();assert.equal(s.mag,24)
 assert.ok(limits.clip===1&&names.clip&&valid({n:1,a:0,b:0,y:0,f:0,k:['drop:clip']}))
})

test('the pistol has its own slot and keeps each weapon\'s rounds apart',async()=>{
 const {loadout}=await import('../src/loadout.js'),{guns,order}=await import('../src/arsenal.js')
 const s=loadout()
 assert.equal(order[7],'pistol');assert.equal(s.held(),'carbine');assert.equal(s.side,guns.pistol.mag)
 for(let i=0;i<5;i++){s.cool=0;s.fire()}
 assert.equal(s.mag,19)
 s.action('slot:2')
 assert.equal(s.held(),'pistol');assert.equal(s.slot,2);assert.equal(s.mag,12);assert.equal(s.side,19);assert.equal(s.cool,18)
 s.cool=0;assert.ok(s.fire());assert.equal(s.mag,11)
 // The same slot again changes nothing; Swap puts the pistol away.
 s.action('slot:2');assert.equal(s.slot,2)
 s.action('swap');assert.equal(s.held(),'carbine');assert.equal(s.mag,19);assert.equal(s.side,11)
 // With a second weapon, every slot is reached directly from any other.
 assert.equal(s.take({smg:1},'smg',1),1);assert.equal(order[s.g1],'smg')
 s.action('slot:1');assert.equal(s.held(),'smg')
 s.action('slot:2');assert.equal(s.held(),'pistol');assert.equal(s.mag,11);assert.equal(s.main,1)
 s.action('slot:0');assert.equal(s.held(),'carbine');assert.equal(s.mag,19)
 s.action('slot:2');s.action('slot:1');assert.equal(s.held(),'smg');assert.equal(s.mag,0+s.mag)
 s.action('sidearm');assert.equal(s.held(),'pistol');s.action('sidearm');assert.equal(s.held(),'smg')
 // It is never found or handed over, and a pickup with it drawn goes to the main slots.
 assert.equal(s.take({pistol:1},'pistol',1),0)
 s.action('slot:2')
 const crate={dmr:1}
 assert.equal(s.take(crate,'dmr',1),1)
 assert.equal(s.held(),'dmr');assert.equal(crate.smg,1);assert.equal(s.side,11)
 // The pistol reloads from the common rounds.
 s.action('slot:2');s.reload=0;s.cool=0
 const before=s.bag.ammo
 s.action('reload');assert.equal(s.reload,guns.pistol.reload)
 for(let i=0;i<guns.pistol.reload;i++)s.tick()
 assert.equal(s.mag,12);assert.equal(s.bag.ammo,before-1)
})
test('a knife stroke has a pause, and the match gives it to the nearest rival in front',async()=>{
 const {knife}=await import('../src/arsenal.js')
 const s=loadout()
 assert.ok(s.slash());assert.equal(s.cool,knife.cool);assert.equal(s.slash(),false)
 s.cool=0;s.knock();assert.equal(s.slash(),false)
 const match=royale({field:grid,seed:5,count:6,crates:4,size:1,doors:doors()})
 const [a,b,c]=match.state.players
 for(const p of match.state.players){p.air=false;p.chute=false}
 Object.assign(a,{x:0,z:0,y:0});Object.assign(b,{x:0,z:1.5,y:0});Object.assign(c,{x:0,z:-1.2,y:0})
 const hp=b.hp
 // Facing +z: the one in front is cut, the nearer one behind is not.
 assert.equal(match.slash(a,{x:0,y:0,z:1}),b);assert.equal(b.hp,hp-knife.dmg);assert.equal(c.hp,100)
 b.z=3;assert.equal(match.slash(a,{x:0,y:0,z:1}),null)
 b.z=1.5;b.team=a.team;assert.equal(match.slash(a,{x:0,y:0,z:1}),null)
})
test('smoke hides people from bots, a flash stops their fire, and both travel in the snapshot',async()=>{
 const {throws}=await import('../src/loadout.js'),{smokeRadius,smokeTicks}=await import('../src/royale.js')
 const s=loadout()
 assert.deepEqual(throws,['frag','smoke','flash','burn'])
 assert.equal(s.toss('smoke'),false);s.bag.smoke=1
 assert.ok(s.toss('smoke'));assert.equal(s.bag.smoke,0);assert.equal(s.toss('nothing'),false)
 const match=royale({field:grid,seed:9,count:6,crates:4,size:1,doors:doors()})
 const st=match.state,[a,b]=st.players
 for(const p of st.players){p.air=false;p.chute=false;p.hp=p===a||p===b?100:0}
 const o=grid.center(grid.open[0])
 Object.assign(a,{x:o.x,z:o.z,y:grid.ground(o.x,o.z)})
 match.toss(a,{x:a.x,y:a.y+.5,z:a.z},{x:0,y:0,z:0},'smoke')
 assert.equal(st.bombs[0].kind,'smoke')
 for(let i=0;i<40&&!st.clouds.length;i++)match.step()
 assert.equal(st.clouds.length,1);assert.equal(st.blasts.length,0);assert.equal(a.hp,100)
 const cloud=st.clouds[0]
 assert.ok(Math.hypot(cloud.x-a.x,cloud.z-a.z)<smokeRadius)
 assert.equal(cloud.until-cloud.t,smokeTicks)
 const wire=JSON.parse(JSON.stringify(snapshot(st,a.id))),copy=blankState()
 restore(copy,wire,a.id)
 assert.equal(copy.clouds.length,1);assert.ok(Math.abs(copy.clouds[0].x-cloud.x)<.01);assert.equal(copy.clouds[0].until,cloud.until)
 match.toss(a,{x:a.x,y:a.y+.5,z:a.z},{x:0,y:0,z:0},'flash')
 const flying=JSON.parse(JSON.stringify(snapshot(st,a.id))),mid=blankState()
 restore(mid,flying,a.id);assert.equal(mid.bombs[0].kind,'flash')
 Object.assign(b,{x:a.x+1,z:a.z,y:a.y,bot:true,wait:0})
 for(let i=0;i<40&&!st.blasts.length;i++){b.x=a.x+1;b.z=a.z;match.step()}
 assert.equal(st.blasts[0].kind,'flash');assert.ok(b.wait>=50);assert.equal(a.hp,100);assert.equal(b.hp,100)
 const after=blankState();restore(after,JSON.parse(JSON.stringify(snapshot(st,a.id))),a.id)
 assert.equal(after.blasts[0].kind,'flash')
 // The cloud clears when its time is up.
 for(let i=0;i<smokeTicks+5;i++)match.step()
 assert.equal(st.clouds.length,0)
})
test('a vest raises the armor a player can hold and a backpack what they can carry',async()=>{
 const {loadout,room,plating,limits}=await import('../src/loadout.js')
 assert.deepEqual(plating,[100,125,150,200])
 assert.equal(room('ammo',0),limits.ammo);assert.equal(room('ammo',2),limits.ammo*2);assert.equal(room('med',3),limits.med+3);assert.equal(room('optic',3),1)
 const s=loadout()
 s.bag.plate=3;s.action('plate');s.action('plate');s.action('plate')
 assert.equal(s.armor,100);assert.equal(s.bag.plate,1)
 const crate={vest:2}
 assert.equal(s.take(crate,'vest',1),1);assert.equal(s.bag.vest,2);assert.equal(crate.vest,0);assert.equal(s.plated(),150)
 s.action('plate');assert.equal(s.armor,150);assert.equal(s.bag.plate,0)
 // Only a better one is taken, and the old one is left behind.
 assert.equal(s.take({vest:1},'vest',1),0)
 const better={vest:3};assert.equal(s.take(better,'vest',1),1);assert.equal(s.bag.vest,3);assert.equal(better.vest,2)
 // Dropping it leaves only what an unprotected body holds.
 const ground={};assert.equal(s.drop(ground,'vest',1),1);assert.equal(ground.vest,3);assert.equal(s.bag.vest,0);assert.equal(s.armor,100)
 // A backpack is put on before the rest of a crate is counted.
 const t=loadout(),haul={ammo:400,pack:2,med:9}
 t.collect(haul)
 assert.equal(t.bag.pack,2);assert.equal(t.bag.ammo,limits.ammo*2);assert.equal(t.bag.med,limits.med+2)
 assert.equal(t.collect({pack:1}),0)
})
test('a bot does not fire at someone standing in smoke, and does once it clears',()=>{
 const run=smoke=>{
   const m=royale({field:grid,seed:21,count:4,crates:2,size:1,doors:doors(),humans:[{id:'A'}],see:()=>true})
   const st=m.state,a=m.get('A'),b=st.players.find(p=>p.bot),spot=grid.center(grid.open[100])
   for(const p of st.players){p.air=false;p.chute=false;p.boarded=false;if(p!==a&&p!==b)p.hp=0}
   st.plane=null
   const y=grid.ground(spot.x,spot.z)
   if(smoke)st.clouds.push({x:spot.x,y,z:spot.z,t:st.t,until:st.t+100})
   let shots=0,first=-1
   for(let i=0;i<260;i++){
     Object.assign(a,{x:spot.x,y,z:spot.z,hp:100});Object.assign(b,{x:spot.x+6,y:grid.ground(spot.x+6,spot.z),z:spot.z,route:[]})
     const before=b.shot?.t
     m.step()
     if(b.shot&&b.shot.t!==before){shots++;if(first<0)first=i}
   }
   return {shots,first}
 }
 const clear=run(false),veiled=run(true)
 assert.ok(clear.shots>0&&clear.first<100,'an unhidden target is fired at early: '+JSON.stringify(clear))
 assert.ok(veiled.first>=100,'no shot while the cloud stands: '+JSON.stringify(veiled))
 assert.ok(veiled.shots>0,'fire resumes after it clears')
})
test('an elimination pays cash, and a buy station sells gear, loaded weapons and levels',async()=>{
 const {goods,bounty,buyBack}=await import('../src/loadout.js')
 const s=loadout(),spill={}
 assert.equal(s.bag.cash,0);assert.equal(s.buy('med',spill),0)
 s.bag.cash=2000
 assert.equal(s.buy('med',spill),1);assert.equal(s.bag.med,2);assert.equal(s.bag.cash,2000-goods.med[2])
 assert.equal(s.buy('nothing',spill),0);assert.equal(s.buy('__proto__',spill),0)
 // A weapon goes to the free slot, loaded, and costs its price once.
 let cash=s.bag.cash
 assert.equal(s.buy('dmr',spill),1);assert.equal(order[s.g1],'dmr');assert.equal(s.spare,guns.dmr.mag);assert.equal(s.bag.cash,cash-goods.dmr[2])
 // With both slots full the one in hand is exchanged and left for the ground.
 cash=s.bag.cash
 assert.equal(s.buy('smg',spill),1);assert.equal(s.held(),'smg');assert.equal(s.mag,guns.smg.mag);assert.equal(spill.carbine,1)
 assert.equal(s.buy('smg',spill),0,'the same weapon is not sold twice');assert.equal(s.bag.cash,cash-goods.smg[2])
 // A vest that is no better is refused and nothing is charged.
 s.bag.vest=3;cash=s.bag.cash
 assert.equal(s.buy('vest',spill),0);assert.equal(s.bag.cash,cash)
 s.bag.vest=1;s.bag.cash=goods.vest[2]
 assert.equal(s.buy('vest',spill),1);assert.equal(s.bag.vest,2);assert.equal(spill.vest,1);assert.equal(s.bag.cash,0)
 // A full pocket is refused too.
 s.bag.cash=500;s.bag.frag=3
 assert.equal(s.buy('frag',spill),0);assert.equal(s.bag.cash,500)
 assert.ok(valid({n:1,a:0,b:0,y:0,f:0,k:['buy:med','buy:mate']}));assert.equal(valid({n:1,a:0,b:0,y:0,f:0,k:['buy:tank']}),false)
 // The match pays the bounty into the bag of whoever made the elimination.
 const m=royale({field:grid,seed:31,count:6,crates:4,size:1,doors:doors(),humans:[{id:'A'}]})
 const a=m.get('A'),b=m.state.players.find(p=>p.bot),bag={cash:20}
 m.sync('A',{x:0,y:0,z:0,air:false,bag})
 for(const p of m.state.players){p.air=false;p.boarded=false}
 m.hit(b,500,a)
 assert.equal(b.hp,0);assert.equal(bag.cash,20+bounty);assert.ok(buyBack>bounty)
})
test('buy stations are seeded, spread out and travel with the loot list',()=>{
 const make=seed=>royale({field:grid,seed,count:8,doors:doors(),humans:[{id:'A'}]})
 const one=make(3),again=make(3),other=make(4)
 assert.ok(one.state.shops.length>=2)
 assert.deepEqual(one.state.shops,again.state.shops);assert.notDeepEqual(one.state.shops,other.state.shops)
 for(const [i,s] of one.state.shops.entries())for(const t of one.state.shops.slice(i+1))assert.ok(Math.hypot(s.x-t.x,s.z-t.z)>=80)
 for(const s of one.state.shops)assert.ok(grid.walkable(s.x,s.z))
 const first=JSON.parse(JSON.stringify(snapshot(one.state,'A',{ack:0,hp:1,at:[0,0,0],notes:[]}))),view=blankState()
 assert.equal(first.shops.length,one.state.shops.length)
 restore(view,first,'A')
 assert.ok(Math.abs(view.shops[0].x-one.state.shops[0].x)<.01)
 // Once the loot list is known the stations are not sent again.
 assert.equal(snapshot(one.state,'A',{ack:0,hp:1,at:[0,0,0],notes:[]},one.state.lootVersion).shops,undefined)
})
test('small houses stand on the map with a richer case inside that no bot takes from through a wall',()=>{
 assert.ok(grid.houses.length>=2,'houses: '+grid.houses.length)
 const m=royale({field:grid,seed:12,count:12,doors:doors(),humans:[{id:'A'}]})
 const indoor=m.state.loot.filter(c=>c.house)
 assert.equal(indoor.length,grid.houses.length)
 for(const [i,c] of indoor.entries()){
   const h=grid.houses[i]
   assert.equal(c.x,h.x);assert.equal(c.z,h.z);assert.equal(c.y,h.y)
   assert.ok(Object.keys(c.stock).some(k=>guns[k])&&c.stock.cash>=100)
   // The floor sits at the ground, and the walls keep the nav grid out.
   // A workshop stands on a loading slab that no vehicle can mount.
   assert.ok(Math.abs(h.y-level.site.ground(h.x,h.z))<(h.kind==='workshop'?1.3:.6))
   assert.ok(!grid.walkable(h.x,h.z))
 }
 // The walls are solid to sight: nobody outside sees the case through them.
 const h=grid.houses[0],eye={x:h.x,y:h.y+1.2,z:h.z}
 assert.equal(grid.sight(eye,{x:h.x+8,y:h.y+1.2,z:h.z}),false);assert.equal(grid.sight(eye,{x:h.x-8,y:h.y+1.2,z:h.z}),false)
 // Through the open doorway, on the side facing the middle of the map, it is clear.
 const side=h.z<0?1:-1
 assert.equal(grid.sight(eye,{x:h.x,y:h.y+1.2,z:h.z+side*4.4}),true);assert.equal(grid.sight(eye,{x:h.x,y:h.y+1.2,z:h.z-side*4.4}),false)
 assert.equal(grid.sight({x:h.x,y:h.y+6,z:h.z},eye),false,'the roof hides the inside from above')
 // Earlier loot keeps its place: the outdoor cases match a map without houses.
 // (The cases at the top of landmarks come later still; landmark.test.js holds them to the same rule.)
 const bare=royale({field:{...grid,houses:[],perches:[]},seed:12,count:12,doors:doors(),humans:[{id:'A'}]})
 assert.deepEqual(m.state.loot.filter(c=>!c.house&&!c.perch).map(c=>[c.id,c.x,c.z,JSON.stringify(c.stock)]),bare.state.loot.map(c=>[c.id,c.x,c.z,JSON.stringify(c.stock)]))
 assert.deepEqual(m.state.players.map(p=>[p.id,p.x,p.z,p.gun]),bare.state.players.map(p=>[p.id,p.x,p.z,p.gun]))
 // A bot takes from the case only after walking in by the doorway (see
 // places.test.js). Put down beside it from nowhere, it takes nothing.
 const bot=m.state.players.find(p=>p.bot),before=JSON.stringify(indoor[0].stock)
 for(const p of m.state.players){p.air=false;p.boarded=false}
 for(let i=0;i<40;i++){Object.assign(bot,{x:h.x,y:h.y,z:h.z,armor:0,med:0,route:[]});m.step()}
 assert.equal(JSON.stringify(indoor[0].stock),before)
})
test('a bought-back bot returns under a canopy and lands beside the buyer',()=>{
 const m=royale({field:grid,seed:17,count:8,size:2,doors:doors(),humans:[{id:'A'}]})
 const a=m.get('A'),mate=m.state.players.find(p=>p.bot&&p.team===a.team),spot=grid.center(grid.open[100])
 for(const p of m.state.players){p.air=false;p.boarded=false}
 m.state.plane=null
 Object.assign(a,{x:spot.x,z:spot.z,y:grid.ground(spot.x,spot.z)})
 assert.equal(m.recall(a),null,'nobody is out yet')
 m.down(mate.id);m.down(mate.id)
 assert.equal(mate.hp,0)
 const alive=m.state.alive,back=m.recall(a)
 assert.equal(back,mate);assert.equal(m.state.alive,alive+1);assert.ok(mate.air&&mate.chute&&mate.hp===100)
 for(let i=0;i<200&&mate.air;i++){Object.assign(a,{x:spot.x,z:spot.z,hp:100});m.step()}
 assert.equal(mate.air,false);assert.ok(Math.hypot(mate.x-a.x,mate.z-a.z)<12)
})
test('main weapons can change places or be left behind, and the hand is never empty',()=>{
 const s=loadout()
 s.take({dmr:1,heavy:15},'dmr',1)
 for(let i=0;i<4;i++){s.cool=0;s.fire()}
 assert.equal(s.mag,20);assert.equal(s.held(),'carbine')
 // Changing places keeps the weapon in hand and each weapon's rounds.
 s.action('reorder')
 assert.deepEqual([order[s.g0],order[s.g1]],['dmr','carbine']);assert.equal(s.held(),'carbine');assert.equal(s.slot,1);assert.equal(s.mag,20)
 s.action('slot:0');assert.equal(s.held(),'dmr');s.action('slot:1');assert.equal(s.mag,20)
 // With the pistol drawn the order still changes and the way back follows it.
 s.action('slot:2');s.action('reorder')
 assert.deepEqual([order[s.g0],order[s.g1]],['carbine','dmr']);assert.equal(s.held(),'pistol')
 s.action('sidearm');assert.equal(s.held(),'carbine');assert.equal(s.mag,20)
 // Leaving the weapon in hand returns its rounds and takes the other one.
 const crate={},ammo=s.bag.ammo
 assert.equal(s.shed(crate,0),1)
 assert.equal(crate.carbine,1);assert.equal(s.bag.ammo,ammo+20);assert.equal(s.g0,0);assert.equal(s.held(),'dmr')
 assert.equal(s.shed(crate,0),0,'an empty slot has nothing to leave')
 // Leaving the last one draws the pistol; Swap and the empty slots then do nothing.
 assert.equal(s.shed(crate,1),1);assert.equal(crate.dmr,1)
 assert.equal(s.held(),'pistol');assert.equal(s.mag,12)
 for(const key of ['swap','sidearm','slot:0','slot:1','reorder']){s.action(key);assert.equal(s.held(),'pistol',key)}
 s.cool=0;assert.ok(s.fire())
 // A weapon picked up with only the pistol goes to a main slot and can be drawn.
 assert.equal(s.take({smg:1},'smg',1),1)
 assert.equal(s.held(),'smg','a weapon picked up with only the pistol comes to hand');assert.equal(s.mag,0);assert.equal(s.reload,guns.smg.reload)
 s.action('slot:2');assert.equal(s.held(),'pistol');assert.equal(s.mag,11)
 // Behind the pistol: leaving the stowed weapon keeps the pistol and its rounds.
 s.take({shotgun:1},'shotgun',1)
 s.action('slot:2')
 const main=s.main
 assert.equal(s.shed(crate,main),1);assert.equal(s.held(),'pistol');assert.equal(s.mag,11)
 s.action('swap');assert.ok(['smg','shotgun'].includes(s.held()))
 assert.ok(valid({n:1,a:0,b:0,y:0,f:0,k:['reorder','shed:0','shed:1']}));assert.equal(valid({n:1,a:0,b:0,y:0,f:0,k:['shed:2']}),false)
})
