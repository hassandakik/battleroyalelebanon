import {canvasStub} from './canvas-stub.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {guns,order,damage,fill,muzzles,unheard} from '../src/arsenal.js'
import {loadout,limits,names,goods,cures,pillTicks,room} from '../src/loadout.js'
import {district} from '../src/district.js'
import {field} from '../src/field.js'
import {royale} from '../src/royale.js'
import {snapshot,blankState,restore} from '../src/duty.js'
import {valid} from '../src/orders.js'
import {zoomFov,normalFov,opticFov,scopeFov} from '../src/sight.js'
import {gunfire} from '../src/effects.js'
globalThis.document={createElement:canvasStub}
const level=district(0),grid=field(level.site.ground,level.solids,level.site.base)
const run=(s,n)=>{for(let i=0;i<n;i++)s.tick()}

test('the weapon list only grew at its end, and every later weapon borrows an earlier shape',()=>{
 assert.deepEqual(order.slice(0,8),[null,'carbine','smg','shotgun','dmr','sniper','lmg','pistol'])
 assert.equal(order.length,17);assert.ok(order.length<=32,'five bits on the wire')
 const early=new Set(order.slice(1,8))
 for(const id of order.slice(8)){
   const g=guns[id]
   assert.ok(early.has(g.look),id+' looks like an earlier weapon');assert.equal(typeof g.tint,'number')
   assert.ok(Object.hasOwn(fill,g.ammo)&&Object.hasOwn(limits,g.ammo)&&names[g.ammo],id)
   assert.ok(goods[id]&&goods[id][0]===id&&goods[id][2]>0,id+' is sold')
   assert.equal(!!g.side,g.look==='pistol',id)
 }
 // New ammunition is carried in bulk like the old kinds.
 assert.equal(room('light',2),limits.light*2);assert.equal(room('magnum',1),Math.round(limits.magnum*1.5))
 // The heavy sniper outranges and outhits the sniper rifle, and fires slower.
 assert.ok(guns.bolt.far>guns.sniper.far&&damage(guns.bolt,100)>damage(guns.sniper,100)&&guns.bolt.cool>guns.sniper.cool)
 assert.ok(damage(guns.pdw,5)<damage(guns.smg,5)&&guns.pdw.cool<guns.smg.cool)
 for(const id of Object.keys(goods))assert.ok(valid({n:1,a:0,b:0,f:0,y:0,k:['buy:'+id]}),id)
 for(const item of ['kit','pills','silencer','hider','dot','scope6','light','magnum'])assert.ok(valid({n:1,a:0,b:0,f:0,y:0,k:['drop:'+item]}),item)
})

test('a found sidearm takes the holster: the issued pistol is not left behind, another sidearm is',()=>{
 const s=loadout(),crate={revolver:1,magnum:8}
 assert.equal(order[s.sg],'pistol')
 const rounds=s.bag.ammo
 assert.ok(s.collect(crate)>0);assert.equal(order[s.sg],'revolver')
 assert.deepEqual(crate,{revolver:0,magnum:0},'no pistol in the case')
 assert.equal(s.bag.ammo,rounds+guns.pistol.mag,'its rounds came back');assert.equal(s.side,0)
 assert.equal(s.held(),'carbine','the weapon in hand stays')
 s.action('sidearm');assert.equal(s.held(),'revolver');assert.equal(s.mag,0)
 run(s,guns.revolver.reload+20);assert.deepEqual([s.mag,s.bag.magnum],[6,2])
 assert.equal(s.fire(),true);assert.equal(s.cool,guns.revolver.cool)
 // A second sidearm waits for a second press, and the revolver stays in the case.
 const next={burst:1}
 assert.equal(s.collect(next),1,'the second pass exchanges');assert.equal(order[s.sg],'burst')
 assert.deepEqual(next,{burst:0,revolver:1});assert.equal(s.bag.magnum,2+5,'rounds in the cylinder came back')
 assert.equal(s.held(),'burst');assert.equal(s.mag,0)
 // The same sidearm twice is refused.
 assert.equal(s.take({burst:1},'burst',1),0)
 // Bought, it comes loaded whether or not it is in hand.
 const b=loadout();b.bag.cash=1000
 assert.equal(b.buy('hush',{}),1);assert.deepEqual([order[b.sg],b.side,b.held()],['hush',guns.hush.mag,'carbine'])
 b.action('sidearm');assert.equal(b.buy('revolver',{}),1);assert.deepEqual([b.held(),b.mag],['revolver',6])
 // Down or out, nothing changes hands.
 const d=loadout();d.hurt(200);assert.equal(d.collect({revolver:1}),0)
})

test('a red dot lets any weapon aim a little closer, and the 6× scope fits only rifles built for glass',()=>{
 const s=loadout()
 assert.equal(s.zoom(),1);s.action('aim');assert.equal(s.aim,false)
 s.bag.dot=1;assert.equal(s.zoom(),1.5)
 s.action('aim');assert.equal(s.aim,true,'a red dot aims')
 s.action('swap');assert.equal(s.aim,true,'an empty slot changes nothing')
 s.drop({},'dot',1);assert.equal(s.aim,false,'aim ends with the sight')
 s.bag.scope6=1;assert.equal(s.zoom(),1,'no use on a carbine')
 assert.equal(s.take({scout:1},'scout',1),1);s.action('swap')
 assert.equal(s.held(),'scout');assert.equal(s.zoom(),6)
 s.bag.scope6=0;assert.equal(s.zoom(),2,'its own glass')
 s.bag.scope=1;assert.equal(s.zoom(),4)
 // Each power narrows the view, in order.
 const views=[1,1.5,2,4,6].map(zoomFov)
 assert.deepEqual(views.slice(0,1),[normalFov]);assert.equal(views[2],opticFov);assert.equal(views[3],scopeFov)
 for(let i=1;i<views.length;i++)assert.ok(views[i]<views[i-1])
})

test('a suppressor hides the shot, a flash hider steadies it, and a weapon built quiet needs neither',()=>{
 assert.deepEqual(muzzles,[null,'silencer','hider','comp','choke'])
 const plain=loadout(),steady=loadout()
 assert.equal(plain.muzzle(),0)
 steady.bag.hider=1;assert.equal(steady.muzzle(),2)
 plain.fire();steady.fire();assert.ok(Math.abs(steady.kick-plain.kick*.8)<1e-9)
 steady.bag.silencer=1;assert.equal(steady.muzzle(),1,'the suppressor counts first')
 const q=loadout();q.collect({hush:1});assert.equal(q.muzzle(),0)
 q.action('sidearm');assert.equal(q.muzzle(),1);q.action('sidearm');assert.equal(q.muzzle(),0)
 // What others hear: a suppressed shot carries a short way and is thin.
 const camera={position:{x:0,y:0,z:0},rotation:{y:0}},at=d=>({x:d,y:0,z:0,gun:'carbine'})
 const loud=gunfire([{...at(30),shot:{t:5}}],0,camera),soft=gunfire([{...at(30),shot:{t:5,m:1}}],0,camera)
 assert.equal(loud.length,1);assert.equal(soft.length,1);assert.ok(soft[0].level<loud[0].level*.4&&soft[0].rate>loud[0].rate)
 assert.equal(gunfire([{...at(60),shot:{t:5,m:1}}],0,camera).length,0);assert.equal(gunfire([{...at(60),shot:{t:5,m:2}}],0,camera).length,1)
})

test('a medkit restores everything and painkillers return sixty over time',()=>{
 assert.deepEqual(cures.slice(4).map(c=>c.item),['kit','pills'])
 const s=loadout();Object.assign(s.bag,{med:0,kit:1,pills:1})
 assert.equal(s.remedy(),0)
 s.hurt(80);assert.equal(s.hp,20);assert.equal(s.remedy(),4)
 s.action('heal');assert.deepEqual([s.cure,s.heal],[4,300])
 assert.equal(s.fire(),false,'no shooting meanwhile')
 run(s,300);assert.deepEqual([s.hp,s.bag.kit],[100,0])
 s.hurt(70);assert.equal(s.remedy(),5)
 s.action('heal');run(s,90);assert.deepEqual([s.bag.pills,s.boost,s.hp],[0,pillTicks,30])
 run(s,pillTicks);assert.deepEqual([s.hp,s.boost],[90,0])
 // First aid still comes before a medkit above thirty.
 const t=loadout();Object.assign(t.bag,{med:1,kit:1});t.hurt(50);assert.equal(t.remedy(),1)
 // Hurt stops a medkit in progress and keeps it.
 const u=loadout();Object.assign(u.bag,{med:0,kit:1});u.hurt(80);u.action('heal');run(u,100);u.hurt(5);assert.deepEqual([u.heal,u.bag.kit],[0,1])
})

// Everything decided before the later rules: where cases and people are, what
// the cases held, and where the buy stations stand.
const old=['ammo','plate','med','optic','grip','smg','shotgun','dmr','lmg','sniper','helmet','frag','scope','bandage','drink','clip','vest','pack','smoke','flash','cash']
function digest(area,seed){
 const l=district(area),m=royale({field:field(l.site.ground,l.solids,l.site.base),count:20,size:2,seed})
 let h=0
 const mix=v=>{h=Math.imul(h^Math.round(v*100),16777619)>>>0}
 for(const c of m.state.loot){mix(c.x);mix(c.z);for(const k of old)mix(c.stock[k]||0)}
 for(const p of m.state.players){mix(p.x);mix(p.z);mix(p.helmet?1:0);mix(p.frag||0)}
 for(const s of m.state.shops){mix(s.x);mix(s.z)}
 return [h,m]
}
test('later loot rolls on its own sequence: earlier cases, landings and stations keep their course',()=>{
 // These numbers were taken from the rules as they stood before the later
 // weapons, on the maps with the later buildings and landmarks.
 for(const [area,seed,want] of [[0,961,1812255616],[5,7,143490428],[12,2024,3153601760]])assert.equal(digest(area,seed)[0],want,area+' '+seed)
 // The later things do turn up, in cases, houses and on some bots.
 const seen=new Set(),carried=new Set()
 for(let seed=1;seed<=12;seed++){
   const m=royale({field:grid,count:20,seed})
   for(const c of m.state.loot)for(const k of Object.keys(c.stock))seen.add(k)
   for(const p of m.state.players)if(p.bot)carried.add(p.gun)
   for(const c of m.state.loot)for(const k of Object.keys(c.stock))if(guns[k]&&guns[k].ammo!=='ammo')assert.ok(c.stock[guns[k].ammo]>=fill[guns[k].ammo],k+' comes with rounds')
 }
 for(const k of ['assault','pdw','auto12','battle','scout','burst','hush','revolver','light','pills','kit','dot','hider','silencer'])assert.ok(seen.has(k),k)
 for(const k of ['assault','pdw','battle'])assert.ok(carried.has(k),k)
 for(const id of carried)assert.ok(!guns[id].side,'bots carry main weapons')
 // Same seed, same match.
 const a=royale({field:grid,count:20,seed:77}),b=royale({field:grid,count:20,seed:77})
 for(let i=0;i<400;i++){a.step();b.step()}
 assert.deepEqual(a.state.players.map(p=>[p.x,p.z,p.hp,p.gun,p.cash||0]),b.state.players.map(p=>[p.x,p.z,p.hp,p.gun,p.cash||0]))
})

test('damage, assists, knockdowns and times out are counted for the scoreboard',()=>{
 const m=royale({field:grid,count:6,size:2,seed:5,humans:[{id:'A'},{id:'B'}]}),[a,b]=m.state.players,rival=m.state.players.find(p=>p.team!==a.team),mate=m.state.players.find(p=>p.team===rival.team&&p!==rival)
 for(const p of m.state.players)Object.assign(p,{air:false,y:grid.ground(p.x,p.z)})
 rival.armor=0
 assert.equal(m.hit(rival,30,a),true);assert.equal(a.dealt,30)
 assert.equal(m.hit(rival,200,b),true)
 assert.equal(b.dealt,70,'only what was there to take');assert.equal(rival.down,1);assert.equal(b.downs,1)
 assert.equal(a.assists||0,0,'a knockdown is not yet an elimination')
 m.hit(rival,200,b)
 assert.equal(rival.hp,0);assert.equal(b.kills,1);assert.equal(a.assists,1);assert.equal(rival.deaths,1);assert.equal(b.assists||0,0)
 // Nothing for hurting your own side, and old hurt does not count.
 assert.equal(m.hit(b,10,a),false);assert.equal(a.dealt,30)
 m.hit(mate,10,a)
 for(let i=0;i<20*16;i++)m.state.t++
 m.hit(mate,500,b)
 assert.equal(mate.hp,0);assert.equal(a.assists,1,'too long ago')
})

test('a bot hit from far away by a suppressed weapon cannot tell where from',()=>{
 const make=()=>{
   const m=royale({field:grid,count:2,seed:3,humans:[{id:'A'}]}),[a,bot]=m.state.players
   for(const p of m.state.players)Object.assign(p,{air:false})
   Object.assign(a,{x:0,z:0});Object.assign(bot,{x:0,z:unheard[1]+20})
   return {m,a,bot}
 }
 const loud=make();loud.m.hit(loud.bot,5,loud.a);assert.equal(loud.bot.alert,loud.a)
 const quiet=make();quiet.a.muzzle=1;quiet.m.hit(quiet.bot,5,quiet.a);assert.equal(quiet.bot.alert??null,null)
 const near=make();near.a.muzzle=1;near.bot.z=unheard[1]-5;near.m.hit(near.bot,5,near.a);assert.equal(near.bot.alert,near.a)
 const hider=make();hider.a.muzzle=2;hider.m.hit(hider.bot,5,hider.a);assert.equal(hider.bot.alert,hider.a,'a flash hider hides less')
})

test('later weapons, muzzle devices and the scoreboard numbers travel in the snapshot',()=>{
 const m=royale({field:grid,count:4,size:2,seed:9,humans:[{id:'A'},{id:'B'}]}),[a,b,c]=m.state.players
 for(const p of m.state.players)Object.assign(p,{air:false,x:p.n*3,z:0,y:0})
 Object.assign(a,{gun:'bolt',guns:['bolt','scout'],bag:{cash:650}});Object.assign(b,{gun:'revolver',guns:['auto12',null,'revolver']})
 Object.assign(c,{gun:'hush',shot:{x:1,y:2,z:3,t:m.state.t,m:1},assists:2,dealt:345,downs:1,cash:300})
 const view=blankState();restore(view,JSON.parse(JSON.stringify(snapshot(m.state,'A',{}))),'A')
 assert.deepEqual([view.players[0].gun,view.players[0].back],['bolt','scout'])
 assert.deepEqual([view.players[1].gun,view.players[1].back],['revolver','auto12'])
 assert.equal(view.players[2].gun,'hush');assert.equal(view.players[2].shot.m,1)
 assert.deepEqual([view.players[2].assists,view.players[2].dealt,view.players[2].downs],[2,345,1])
 assert.equal(view.players[0].cash,650);assert.equal(view.players[2].cash,undefined,'a rival squad keeps its cash to itself')
 // Between the seconds the numbers are left out.
 m.state.t+=7;const s=snapshot(m.state,'A',{});assert.equal(s.stats,undefined);assert.equal(s.purse,undefined)
 // A tick that was skipped only delays them.
 m.state.t+=14;assert.ok(snapshot(m.state,'A',{}).stats);m.state.t+=1;assert.equal(snapshot(m.state,'A',{}).stats,undefined)
 // An older page reads the low bits and still gets a weapon it knows.
 const bits=snapshot(m.state,'A',{}).players[0][2]
 assert.ok(order[bits>>9&7]!==undefined)
})

test('somebody holding a long rifle is sent the rivals it can reach',()=>{
 const m=royale({field:grid,count:2,seed:9,humans:[{id:'A'},{id:'B'}]}),[a,b]=m.state.players
 Object.assign(a,{air:false,x:0,z:0,gun:'carbine'});Object.assign(b,{air:false,x:0,z:300})
 assert.equal(snapshot(m.state,'A',{}).players[1][2],-1,'hidden from a carbine')
 a.gun='sniper';assert.ok(snapshot(m.state,'A',{}).players[1][2]>=0)
 b.z=guns.sniper.far+30;assert.equal(snapshot(m.state,'A',{}).players[1][2],-1)
 a.gun='bolt';assert.ok(snapshot(m.state,'A',{}).players[1][2]>=0)
})

test('a bot with cash buys armor, first aid, a better weapon and a helmet at a station close by',()=>{
 const m=royale({field:grid,count:2,size:2,seed:11,humans:[]}),[bot]=m.state.players,shop=m.state.shops[0]
 Object.assign(bot,{air:false,x:shop.x,z:shop.z,y:shop.y,gun:'carbine',armor:0,med:0,helmet:false,cash:1400,route:[],next:0,wait:0})
 for(let i=0;i<20*20&&!bot.helmet;i++)m.step()
 assert.equal(bot.armor,100);assert.equal(bot.med,2);assert.equal(bot.helmet,true)
 assert.ok(['assault','battle','dmr','lmg'].includes(bot.gun));assert.equal(bot.cash,1400-300-300-450-250)
 // Without the money a bot walks past.
 const n=royale({field:grid,count:2,size:2,seed:11,humans:[]}),[poor]=n.state.players
 Object.assign(poor,{air:false,x:shop.x,z:shop.z,y:shop.y,armor:0,cash:250,route:[],next:0})
 for(let i=0;i<200;i++)n.step()
 assert.equal(poor.armor,0);assert.equal(poor.cash,250)
 // Cash in a case goes to the bot that searches it.
 const k=royale({field:grid,count:2,size:2,seed:11,humans:[]}),[finder]=k.state.players,c=k.state.loot.find(c=>!c.house&&!c.node)
 Object.assign(finder,{air:false,x:c.x,z:c.z,y:c.y,cash:0,route:[],next:0});c.stock.cash=200
 for(let i=0;i<40&&!finder.cash;i++)k.step()
 assert.equal(finder.cash,200)
})

test('a hundred and fifty can start a match: thirty squads of five with their own names',()=>{
 const make=()=>royale({field:grid,count:150,size:5,seed:21,humans:[{id:'You'}]})
 const a=make(),b=make()
 assert.equal(a.state.players.length,150);assert.equal(a.state.teams,30);assert.equal(new Set(a.state.players.map(p=>p.id)).size,150)
 for(let team=0;team<30;team++)assert.equal(a.state.players.filter(p=>p.team===team).length,5)
 for(let i=0;i<300;i++){a.step();b.step()}
 assert.ok(a.state.alive<=150&&a.state.alive>0)
 assert.deepEqual(a.state.players.map(p=>[p.x,p.z,p.hp]),b.state.players.map(p=>[p.x,p.z,p.hp]))
})
