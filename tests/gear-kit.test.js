import {canvasStub} from './canvas-stub.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {guns,order,damage,muzzles,unheard,slots,powers,mounts,choked,trim} from '../src/arsenal.js'
import {loadout,limits,names,notes,goods,services,throws,capacity,steadiest,room} from '../src/loadout.js'
import {district} from '../src/district.js'
import {field} from '../src/field.js'
import {royale,strikeZone,burnRadius,burnTicks,burnEvery,burnDamage,scanRadius,scanTicks,scanned,callHeight} from '../src/royale.js'
import {snapshot,blankState,restore} from '../src/duty.js'
import {valid} from '../src/orders.js'
import {zoomFov,lenses,normalFov,holoFov,midFov,farFov,dotFov,opticFov,scopeFov,longFov} from '../src/sight.js'
import {sample,burning} from '../src/effects.js'
globalThis.document={createElement:canvasStub}
const level=district(0),grid=field(level.site.ground,level.solids,level.site.base)
const flat=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const run=(s,n)=>{for(let i=0;i<n;i++)s.tick()}
const later=['holo','scope3','scope8','comp','choke','angled','stop','quick','quickext','pad','lite']
const mains=order.slice(1).filter(id=>!guns[id].side),sides=order.slice(1).filter(id=>guns[id].side)
// A loadout holding `id`, with `bag` added to what it carries.
function armed(id,bag={}){
 const s=loadout()
 if(id!=='carbine'){
   if(id!=='pistol')assert.equal(s.take({[id]:1},id,1),1)
   s.action(guns[id].side?'sidearm':'swap')
 }
 assert.equal(s.held(),id)
 Object.assign(s.bag,bag,{[guns[id].ammo]:90});s.mag=guns[id].mag;s.reload=0;s.cool=0
 return s
}
// The kick one shot leaves, from rest.
const kick=(id,bag,moving=false)=>{const s=armed(id,bag);s.moving=moving;assert.equal(s.fire(),true);return s.kick}
// A flat stretch of open ground `long` metres long with room on both sides.
function stretch(g,long=24){
 for(const k of g.open){
   const a=g.center(k),b={x:a.x+long,z:a.z}
   if(Math.abs(a.x)<40&&Math.abs(a.z)<40)continue
   let clear=g.direct(a,b)
   for(let u=-3;u<=long+3&&clear;u+=3)for(const w of [-9,-6,-3,3,6,9])if(!g.walkable(a.x+u,a.z+w))clear=false
   if(clear&&Math.abs(g.ground(a.x,a.z)-g.ground(b.x,b.z))<1.5)return {a,b,mid:{x:a.x+long/2,z:a.z}}
 }
 throw Error('no open stretch')
}
const place=(p,at,more={})=>Object.assign(p,{air:false,boarded:false,chute:false,x:at.x,z:at.z,y:grid.ground(at.x,at.z),speed:0,...more})

test('every later fitting has a place, a name, a line about what it does, a price and a command',()=>{
 const placed=Object.values(slots).flat()
 assert.equal(new Set(placed).size,placed.length,'one place each')
 assert.deepEqual(Object.keys(slots),['sight','muzzle','grip','mag','stock'])
 for(const item of placed){
   assert.equal(limits[item],1,item);assert.ok(names[item],item);assert.ok(notes[item],item+' says what it does')
   assert.ok(goods[item]&&goods[item][0]===item&&goods[item][1]===1&&goods[item][2]>0,item+' is sold')
   assert.ok(trim[item]&&trim[item][0]>=1&&trim[item][1]<=1,item+' is worth something to a bot')
   assert.ok(valid({n:1,a:0,b:0,f:0,y:0,k:['buy:'+item,'drop:'+item]}),item)
   assert.equal(room(item,3),1,'a backpack does not make room for a second '+item)
   assert.equal(loadout().bag[item],0)
 }
 for(const item of later)assert.ok(placed.includes(item),item)
 // The sights are listed strongest first, so the strongest that suits is the one in use.
 assert.deepEqual(slots.sight.map(k=>powers[k]),[8,6,4,3,2,1.75,1.5])
 // A fire grenade and a self-revive kit are carried, thrown or kept, and sold.
 assert.deepEqual(throws.slice(0,3),['frag','smoke','flash'],'the wire order only grew');assert.deepEqual(throws.slice(3),['burn'])
 assert.equal(limits.burn,2);assert.equal(room('burn',2),4);assert.equal(limits.revive,1);assert.equal(room('revive',3),1)
 for(const item of ['burn','revive'])assert.ok(names[item]&&notes[item]&&goods[item][2]>0&&valid({n:1,a:0,b:0,f:0,y:0,k:['buy:'+item,'drop:'+item]}),item)
 assert.ok(valid({n:1,a:0,b:0,f:0,y:0,k:['burn']}))
 // The scan and the called crate are bought, never carried.
 assert.deepEqual(Object.keys(services),['scan','crate'])
 for(const [id,[price,name,line]] of Object.entries(services)){
   assert.ok(price>0&&name&&line,id);assert.ok(valid({n:1,a:0,b:0,f:0,y:0,k:['buy:'+id]}),id);assert.equal(limits[id],undefined);assert.equal(goods[id],undefined)
 }
 assert.equal(valid({n:1,a:0,b:0,f:0,y:0,k:['buy:tank']}),false)
 // Everything carried still has a name, and the bag lists the older things first.
 assert.deepEqual(Object.keys(names),Object.keys(limits));assert.deepEqual(Object.keys(loadout().bag),Object.keys(limits))
 assert.deepEqual(Object.keys(limits).slice(0,26),['ammo','med','plate','optic','grip','shell','heavy','scope','helmet','frag','bandage','drink','clip','smoke','flash','vest','pack','cash','light','magnum','kit','pills','silencer','hider','dot','scope6'])
 assert.deepEqual(Object.keys(goods).slice(0,39).at(-1),'bolt','the buy list only grew at its end')
})

test('a fitting goes only on the weapons it makes sense on',()=>{
 const on=item=>order.slice(1).filter(id=>mounts(item,id))
 const long=['dmr','sniper','scout','bolt'],shot=['shotgun','auto12']
 assert.deepEqual(on('scope8'),long);assert.deepEqual(on('scope6'),long)
 assert.deepEqual(on('choke'),shot)
 assert.deepEqual(on('scope3'),mains.filter(id=>!shot.includes(id)))
 assert.deepEqual(on('comp'),order.slice(1).filter(id=>!shot.includes(id)&&id!=='hush'),'not a shotgun, nor a weapon built quiet')
 for(const item of ['angled','stop','pad','lite'])assert.deepEqual(on(item),mains,item+' needs a weapon held at the shoulder')
 for(const item of ['quick','quickext'])assert.deepEqual(on(item),order.slice(1).filter(id=>!shot.includes(id)&&id!=='revolver'),item+' needs a box magazine')
 // The oldest fittings still go on anything.
 for(const item of ['dot','optic','scope','grip','clip','silencer','hider','holo'])assert.deepEqual(on(item),order.slice(1),item)
 assert.equal(mounts('choke','nothing'),false);assert.equal(mounts('dot',undefined),true)
 // In the hand: what does not suit the weapon is carried and does nothing.
 const s=armed('carbine',{choke:1,scope8:1,pad:1})
 assert.equal(s.fitted('muzzle'),null);assert.equal(s.fitted('sight'),null);assert.equal(s.fitted('stock'),'pad')
 assert.equal(s.zoom(),1);assert.equal(s.muzzle(),0);assert.equal(s.spec(),guns.carbine)
 const p=armed('pistol',{pad:1,angled:1,scope3:1,quick:1,comp:1})
 assert.deepEqual(['stock','grip','sight','mag','muzzle'].map(k=>p.fitted(k)),[null,null,null,'quick','comp'])
})

test('sights: a holographic sight, a 3× scope and an 8× scope for long rifles, each with its own view',()=>{
 assert.equal(armed('carbine',{holo:1}).zoom(),1.75);assert.equal(armed('pistol',{holo:1}).zoom(),1.75)
 assert.equal(armed('carbine',{holo:1,dot:1}).zoom(),1.75,'the stronger of two');assert.equal(armed('carbine',{holo:1,optic:1}).zoom(),2)
 assert.equal(armed('carbine',{scope3:1}).zoom(),3);assert.equal(armed('lmg',{scope3:1,optic:1}).zoom(),3)
 assert.equal(armed('shotgun',{scope3:1}).zoom(),1,'no use on a shotgun');assert.equal(armed('shotgun',{scope3:1,dot:1}).zoom(),1.5)
 assert.equal(armed('revolver',{scope3:1}).zoom(),1)
 assert.equal(armed('carbine',{scope3:1,scope:1}).zoom(),4)
 assert.equal(armed('carbine',{scope8:1}).zoom(),1,'only a long rifle takes it');assert.equal(armed('lmg',{scope8:1,scope6:1,dot:1}).zoom(),1.5)
 for(const id of ['dmr','scout','sniper','bolt'])assert.equal(armed(id,{scope8:1,scope6:1,scope:1}).zoom(),8,id)
 assert.equal(armed('sniper',{scope3:1}).zoom(),4,'its own glass is stronger');assert.equal(armed('dmr',{scope3:1}).zoom(),3)
 // Aim follows the sight: it opens with one and closes when it is dropped.
 const s=armed('dmr',{scope8:1});s.action('aim');assert.equal(s.aim,true)
 s.drop({},'scope8',1);assert.equal(s.zoom(),2);assert.equal(s.aim,true,'the rifle keeps its own glass')
 const t=armed('carbine',{holo:1});t.action('aim');t.drop({},'holo',1);assert.equal(t.aim,false)
 // Every power narrows the view more than the one before, and the old views stand.
 assert.deepEqual([1,1.5,2,4,6].map(zoomFov),[normalFov,dotFov,opticFov,scopeFov,longFov])
 assert.deepEqual([1.75,3,8].map(zoomFov),[holoFov,midFov,farFov])
 const views=[1,1.5,1.75,2,3,4,6,8].map(zoomFov)
 for(let i=1;i<views.length;i++)assert.ok(views[i]<views[i-1],'power '+i)
 // Over a wider chosen field of view each sight keeps its magnification.
 const wide=lenses(90),std=lenses(70),half=f=>Math.tan(f*Math.PI/360)
 assert.deepEqual([1.75,3,8].map(std.at),[holoFov,midFov,farFov])
 for(const z of [1.75,3,8])assert.ok(Math.abs(half(wide.at(z))/half(90)-half(zoomFov(z))/half(70))<1e-9,z+'×')
})

test('muzzles: a compensator takes kick away, a choke tightens a shotgun and lets it reach farther',()=>{
 assert.deepEqual(muzzles.slice(0,3),[null,'silencer','hider'],'the wire order only grew');assert.deepEqual(muzzles.slice(3),['comp','choke'])
 assert.equal(unheard.length,muzzles.length);assert.equal(unheard[3],Infinity);assert.equal(unheard[4],Infinity)
 const plain=kick('carbine',{})
 assert.ok(Math.abs(kick('carbine',{comp:1})-plain*.75)<1e-12);assert.ok(Math.abs(kick('carbine',{hider:1})-plain*.8)<1e-12)
 assert.equal(armed('carbine',{comp:1}).muzzle(),3)
 // One muzzle device at a time: the suppressor first, then a flash hider, then the compensator.
 assert.equal(armed('carbine',{comp:1,hider:1}).muzzle(),2);assert.equal(armed('carbine',{comp:1,hider:1,silencer:1}).muzzle(),1)
 assert.equal(armed('hush',{comp:1}).muzzle(),1,'a weapon built quiet takes none')
 assert.equal(kick('shotgun',{comp:1}),kick('shotgun',{}),'no use on a shotgun')
 // The choke: only a shotgun, and before a flash hider.
 const s=armed('shotgun',{choke:1,hider:1}),g=s.spec()
 assert.equal(s.muzzle(),4);assert.equal(s.gun(),guns.shotgun);assert.notEqual(g,guns.shotgun);assert.equal(choked(guns.shotgun),g,'one choked copy per weapon')
 assert.ok(Math.abs(g.cone-guns.shotgun.cone*.7)<1e-12);assert.ok(Math.abs(g.near-guns.shotgun.near*1.4)<1e-12);assert.ok(Math.abs(g.far-guns.shotgun.far*1.2)<1e-12)
 assert.deepEqual([g.mag,g.cool,g.reload,g.pellets,g.dmg],[6,46,150,9,11],'nothing else changes')
 assert.equal(kick('shotgun',{choke:1}),kick('shotgun',{}),'a choke does nothing for the kick')
 assert.equal(armed('shotgun',{choke:1,silencer:1}).muzzle(),1);assert.equal(armed('carbine',{choke:1}).spec(),guns.carbine)
 // Farther out more of the pattern arrives, and beyond the old reach it still hits.
 for(const d of [12,20,30])assert.ok(damage(g,d)>damage(guns.shotgun,d),d+' m')
 assert.equal(damage(g,5),damage(guns.shotgun,5),'the same up close')
 // The pattern is a narrower cone: a near miss that a plain shotgun lands is a miss.
 const target=[{x:0,y:0,z:20,hp:100}],aim=off=>{const n=Math.hypot(off,20);return {x:off/n,y:0,z:20/n}},eye={x:0,y:1.15,z:0}
 assert.ok(strikeZone(target,eye,aim(.9),guns.shotgun.far,guns.shotgun.cone));assert.equal(strikeZone(target,eye,aim(.9),g.far,g.cone),null)
 assert.ok(strikeZone(target,eye,aim(.5),g.far,g.cone))
 // Neither hides the shooter from a bot that is hit: only a suppressor and a flash hider do.
 for(const m of [3,4]){
   const match=royale({field:grid,count:2,seed:3,humans:[{id:'A'}]}),[a,bot]=match.state.players
   for(const p of match.state.players)p.air=false
   Object.assign(a,{x:0,z:0,muzzle:m});Object.assign(bot,{x:0,z:200})
   match.hit(bot,5,a);assert.equal(bot.alert,a,muzzles[m])
 }
})

test('grips: one at a time, each with its own trade',()=>{
 const plain=kick('carbine',{})
 assert.ok(Math.abs(kick('carbine',{grip:1})-plain*.45)<1e-12,'the grip steadies a spray most')
 assert.ok(Math.abs(kick('carbine',{angled:1})-plain*.85)<1e-12);assert.ok(Math.abs(kick('carbine',{stop:1})-plain*.9)<1e-12)
 // The first listed that is carried is the one in use; the others are spare.
 assert.equal(armed('carbine',{grip:1,angled:1,stop:1}).fitted('grip'),'grip')
 assert.ok(Math.abs(kick('carbine',{grip:1,angled:1,stop:1})-plain*.45)<1e-12)
 const s=armed('carbine',{grip:1,angled:1});s.drop({},'grip',1);assert.equal(s.fitted('grip'),'angled')
 // An angled grip lets the kick settle sooner.
 const settle=bag=>{const s=armed('carbine',bag);s.kick=.1;run(s,10);return s.kick}
 assert.ok(Math.abs(settle({})-.1*.86**10)<1e-12);assert.ok(Math.abs(settle({grip:1})-.1*.86**10)<1e-12);assert.ok(Math.abs(settle({angled:1})-.1*.78**10)<1e-12)
 // A hand stop brings a weapon up in half the time.
 const draw=bag=>{const s=loadout();s.take({smg:1,ammo:1},'smg',1);Object.assign(s.bag,bag);s.action('swap');assert.equal(s.held(),'smg');return s.cool}
 assert.equal(draw({}),18);assert.equal(draw({grip:1}),18);assert.equal(draw({stop:1}),9)
 const side=loadout();side.bag.stop=1;side.action('sidearm');assert.equal(side.cool,18,'a sidearm takes no grip of this kind')
 side.action('sidearm');assert.equal(side.cool,9)
 assert.equal(kick('pistol',{angled:1,stop:1}),kick('pistol',{}))
})

test('magazines: a quick one reloads faster, an extended quick one holds more as well',()=>{
 const reload=(id,bag)=>{const s=armed(id,bag);s.mag=1;s.action('reload');return s.reload}
 assert.equal(reload('carbine',{}),102);assert.equal(reload('carbine',{clip:1}),102)
 assert.equal(reload('carbine',{quick:1}),Math.round(102*.67));assert.equal(reload('carbine',{quickext:1}),Math.round(102*.8))
 assert.equal(armed('carbine',{quick:1}).loads(),68)
 // One magazine at a time: the extended quick one, then the extended one, then the quick one.
 assert.equal(armed('carbine',{quick:1,clip:1,quickext:1}).fitted('mag'),'quickext');assert.equal(armed('carbine',{quick:1,clip:1}).fitted('mag'),'clip')
 assert.equal(reload('carbine',{quick:1,clip:1}),102,'the extended magazine in use reloads as before')
 // What each holds.
 const full=(id,bag)=>{const s=armed(id,bag);s.mag=0;s.action('reload');run(s,400);return s.mag}
 assert.equal(full('carbine',{quick:1}),24);assert.equal(full('carbine',{quickext:1}),36);assert.equal(full('carbine',{clip:1}),36)
 assert.equal(capacity(guns.carbine,{quickext:1},'carbine'),36);assert.equal(capacity(guns.carbine,{clip:1}),36);assert.equal(capacity(guns.carbine,{}),24)
 // Neither suits a shotgun's tube or a revolver's cylinder; the old extended magazine still does.
 for(const id of ['shotgun','revolver']){
   assert.equal(reload(id,{quick:1,quickext:1}),guns[id].reload,id);assert.equal(full(id,{quick:1,quickext:1}),guns[id].mag,id)
   assert.equal(full(id,{clip:1,quickext:1}),Math.ceil(guns[id].mag*1.5),id)
 }
 assert.equal(reload('pistol',{quick:1}),Math.round(66*.67))
})

test('stocks: a padded one takes a third of the kick, a light one half of it on the move',()=>{
 const plain=kick('carbine',{})
 assert.ok(Math.abs(kick('carbine',{pad:1})-plain*.67)<1e-12);assert.ok(Math.abs(kick('carbine',{pad:1},true)-plain*.67)<1e-12)
 assert.equal(kick('carbine',{lite:1}),plain,'standing still it changes nothing');assert.ok(Math.abs(kick('carbine',{lite:1},true)-plain*.5)<1e-12)
 assert.equal(kick('carbine',{},true),plain,'moving costs nothing without it')
 assert.equal(armed('carbine',{pad:1,lite:1}).fitted('stock'),'pad');assert.equal(kick('pistol',{pad:1,lite:1},true),kick('pistol',{}))
 // Everything together never takes more than seven tenths of the kick.
 assert.equal(steadiest,.3)
 assert.ok(Math.abs(kick('carbine',{grip:1,comp:1,pad:1})-plain*.3)<1e-12,'.45 × .75 × .67 would be less')
 assert.ok(Math.abs(kick('carbine',{grip:1,hider:1})-plain*.36)<1e-12,'the older pair is as it was')
})

// Everything decided before this gear: every case, what it held of every
// thing that existed then, where and with what everybody starts, the buy
// stations and the first supply drop. Taken from the rules as they stood.
const known=['ammo','med','plate','optic','grip','shell','heavy','scope','helmet','frag','bandage','drink','clip','smoke','flash','vest','pack','cash','light','magnum','kit','pills','silencer','hider','dot','scope6','carbine','smg','shotgun','dmr','sniper','lmg','pistol','assault','battle','pdw','auto12','scout','bolt','revolver','burst','hush']
function digest(area,seed,more={}){
 const l=district(area),m=royale({field:field(l.site.ground,l.solids,l.site.base),count:20,size:2,seed,...more})
 let h=2166136261
 const mix=v=>{h=Math.imul(h^Math.round(v*100),16777619)>>>0}
 for(const c of m.state.loot){mix(c.id);mix(c.x);mix(c.y);mix(c.z);for(const k of known)mix(c.stock[k]||0)}
 for(const p of m.state.players){mix(p.x);mix(p.y);mix(p.z);mix(p.helmet?1:0);mix(p.frag||0);mix(order.indexOf(p.gun))}
 for(const s of m.state.shops){mix(s.x);mix(s.z)}
 for(const d of m.state.drops){mix(d.x);mix(d.z)}
 return [h,m]
}
test('the later gear rolls on its own sequence: earlier cases, landings, weapons and stations keep their course',()=>{
 for(const [area,seed,want] of [[0,961,1004024203],[5,7,1503793083],[12,2024,1065153705],[9,31,889084961]]){
   const [h,m]=digest(area,seed)
   assert.equal(h,want,area+' '+seed);assert.equal(digest(area,seed,{extras:false})[0],want,'and without it '+area)
   // The older sequences stand where they stood.
   assert.equal(m.random(),digest(area,seed,{extras:false})[1].random())
 }
 // The later things do turn up: in cases, in houses and on high places.
 const seen=new Set(),plainSeen=new Set()
 let perched=0
 for(let seed=1;seed<=30;seed++){
   const m=royale({field:grid,count:20,seed}),plain=royale({field:grid,count:20,seed,extras:false})
   for(const c of m.state.loot)for(const k of Object.keys(c.stock)){seen.add(k);if(c.perch&&k==='scope8')perched++}
   for(const c of plain.state.loot)for(const k of Object.keys(c.stock))plainSeen.add(k)
   assert.equal(m.state.loot.length,plain.state.loot.length)
   // Whatever a case held before, it still holds.
   for(const [i,c] of plain.state.loot.entries())for(const k of Object.keys(c.stock))assert.equal(m.state.loot[i].stock[k],c.stock[k],k)
 }
 for(const k of [...later,'burn'])assert.ok(seen.has(k),k+' is found')
 for(const k of [...later,'burn','revive'])assert.ok(!plainSeen.has(k),k+' is left out with the gear switched off')
 assert.ok(!seen.has('revive'),'the kit is bought, not found');assert.ok(perched>0)
 // Same seed, same match, with bots that pick the gear up.
 const a=royale({field:grid,count:20,seed:77}),b=royale({field:grid,count:20,seed:77})
 for(let i=0;i<600;i++){a.step();b.step()}
 assert.deepEqual(a.state.players.map(p=>[p.x,p.z,p.hp,p.gun,p.cash||0,p.fit||null,p.burn||0]),b.state.players.map(p=>[p.x,p.z,p.hp,p.gun,p.cash||0,p.fit||null,p.burn||0]))
 assert.ok(a.state.players.some(p=>p.fit),'some bot fitted something')
})

test('bots take one fitting for each place on the weapon, shoot the better for it and leave it where they fall',()=>{
 const m=royale({field:grid,count:2,size:1,seed:5,humans:[]}),[bot,other]=m.state.players,c=m.state.loot.find(c=>!c.house&&!c.node&&!c.perch)
 const here=grid.center(grid.closest(c.x,c.z))
 place(bot,here,{gun:'carbine',next:0,route:[],armor:100,med:4,helmet:true,frag:2});place(other,grid.center(grid.open[0]),{wait:1e9,next:1e9})
 Object.assign(c,{x:here.x,z:here.z,y:bot.y});c.stock={scope8:1,scope3:1,holo:1,comp:1,hider:1,choke:1,grip:1,angled:1,quick:1,pad:1,lite:1,burn:2,ammo:10}
 m.state.zone.until=1e9
 for(let i=0;i<30&&!bot.fit;i++)m.step()
 assert.deepEqual(bot.fit,{sight:'scope3',muzzle:'hider',grip:'grip',mag:'quick',stock:'pad'},'the first listed that suits a carbine')
 assert.equal(bot.burn,1)
 assert.deepEqual(c.stock,{scope8:1,holo:1,comp:1,choke:1,angled:1,lite:1,burn:1,ammo:10},'the rest stays in the case')
 // Eliminated, it leaves them, with the fire grenade.
 m.hit(bot,500,null)
 const gear=m.state.loot.at(-1).stock
 for(const k of ['scope3','hider','grip','quick','pad'])assert.equal(gear[k],1,k)
 assert.equal(gear.burn,1)
 // With the gear switched off a bot takes none of it.
 const off=royale({field:grid,count:2,size:1,seed:5,humans:[],extras:false}),[plain,idle]=off.state.players,d=off.state.loot.find(c=>!c.house&&!c.node&&!c.perch)
 place(plain,here,{gun:'carbine',next:0,route:[]});place(idle,grid.center(grid.open[0]),{wait:1e9,next:1e9})
 Object.assign(d,{x:here.x,z:here.z,y:plain.y});d.stock={scope3:1,grip:1,burn:1,ammo:10};off.state.zone.until=1e9
 for(let i=0;i<30;i++)off.step()
 assert.equal(plain.fit,undefined);assert.equal(plain.burn,undefined);assert.equal(d.stock.scope3,1)
 // What the fittings are worth: the same duel, many times, with and without.
 const {a,b}=stretch(grid,30)
 function duel(fit,seed){
   const m=royale({field:grid,count:2,size:1,seed,humans:[],crates:0,home:false}),[p,q]=m.state.players
   place(p,a,{gun:'carbine',next:1e9,wait:0,target:q,since:-1e9,...(fit?{fit}:{})});place(q,b,{next:1e9,wait:1e9,armor:0})
   m.state.zone.until=1e9
   let shots=0,hits=0,last=0,device=0
   for(let i=0;i<20*20&&q.hp>0;i++){
     m.step();p.target=q
     if(p.shot&&p.shot.t!==last){last=p.shot.t;shots++;hits+=p.shot.hit;device=p.shot.m||0}
   }
   return {shots,hits,t:m.state.t,device,muzzle:p.muzzle}
 }
 let plainHits=0,plainShots=0,fitHits=0,fitShots=0,plainT=0,fitT=0
 for(let seed=1;seed<=40;seed++){
   const x=duel(null,seed),y=duel({sight:'scope',grip:'grip',mag:'quickext',stock:'pad',muzzle:'comp'},seed)
   plainHits+=x.hits;plainShots+=x.shots;plainT+=x.t;fitHits+=y.hits;fitShots+=y.shots;fitT+=y.t
   assert.equal(y.device,3,'the compensator goes out with the shot');assert.equal(y.muzzle,3);assert.equal(x.device,0);assert.equal(x.muzzle,undefined)
 }
 assert.ok(fitHits/fitShots>plainHits/plainShots*1.1,'surer: '+fitHits/fitShots+' against '+plainHits/plainShots)
 assert.ok(fitT<plainT,'and sooner done')
 // A fitting that does not suit the weapon in hand does nothing for a bot either.
 assert.equal(duel({muzzle:'choke',sight:'scope8'},3).device,0)
 // A suppressor keeps a bot's place from the bot it hits from afar, as it does a person's.
 const far=royale({field:grid,count:2,size:1,seed:3,humans:[]}),[s,t]=far.state.players
 for(const p of far.state.players)p.air=false
 Object.assign(s,{x:0,z:0,muzzle:1});Object.assign(t,{x:0,z:unheard[1]+30})
 far.hit(t,5,s);assert.equal(t.alert??null,null)
})

test('a fire grenade leaves a patch that burns rivals and the thrower, not the squad, for nine seconds',()=>{
 const s=loadout()
 assert.equal(s.toss('burn'),false);s.bag.burn=2
 assert.equal(s.toss('burn'),true);assert.equal(s.bag.burn,1);assert.equal(s.cool,30)
 const m=royale({field:grid,seed:9,count:6,size:2,crates:0,home:false,humans:[{id:'A'},{id:'B'}]}),st=m.state,[a,mate]=st.players
 const rival=st.players.find(p=>p.team!==a.team),rider=st.players.find(p=>p.team!==a.team&&p!==rival),{a:spot,b:away}=stretch(grid)
 st.zone.until=1e9
 for(const p of st.players)place(p,away,{hp:p===a||p===mate||p===rival||p===rider?100:0,wait:1e9,next:1e9,armor:0})
 for(const p of [a,mate,rival,rider])place(p,spot,{armor:0})
 rider.ride={crew:[rider.id],speed:0,hp:100,x:spot.x,z:spot.z,y:a.y,yaw:0,w:2,l:4};rider.next=1e9
 rival.next=rider.next=1e9
 m.toss(a,{x:a.x,y:a.y+1.2,z:a.z},{x:0,y:0,z:0},'burn')
 assert.equal(st.bombs[0].kind,'burn')
 // In flight it is told apart on the wire.
 const flying=blankState();restore(flying,JSON.parse(JSON.stringify(snapshot(st,'A',{}))),'A');assert.equal(flying.bombs[0].kind,'burn')
 for(let i=0;i<40&&!st.burns.length;i++)m.step()
 assert.ok(st.t<15,'it breaks where it lands, before any fuse');assert.equal(st.bombs.length,0)
 const f=st.burns[0]
 assert.ok(flat(f,a)<.5);assert.equal(f.until-f.t,burnTicks);assert.equal(burnTicks,180);assert.equal(f.by,'A')
 assert.equal(st.blasts[0].kind,'burn','one flash and thump where it broke');assert.equal(st.clouds.length,0)
 assert.deepEqual([a.hp,mate.hp,rival.hp,rider.hp],[100,100,100,100],'the breaking itself hurts nobody')
 // Twice a second, to whoever stands in it. People here take it through the plain rule for a hit.
 const before=st.t
 while(st.t<before+20){m.step();Object.assign(rival,{x:spot.x,z:spot.z})}
 const burns=[...Array(21).keys()].filter(i=>(before+i)%burnEvery===0&&i>0).length
 assert.equal(burns,2);assert.equal(a.hp,100-burnDamage*burns,'the thrower burns');assert.equal(rival.hp,100-burnDamage*burns,'a rival burns')
 assert.equal(mate.hp,100,'a squad mate does not');assert.equal(rider.hp,100,'nor somebody riding through')
 assert.equal(a.dealt,burnDamage*burns,'and it counts for whoever threw it')
 // It travels in the snapshot, to friend and rival alike.
 for(const id of ['A',rival.id]){
   const view=blankState()
   if(id!=='A')rival.bot=false
   restore(view,JSON.parse(JSON.stringify(snapshot(st,id,{}))),id)
   assert.equal(view.burns.length,1);assert.ok(Math.abs(view.burns[0].x-f.x)<.01&&Math.abs(view.burns[0].y-f.y)<.01);assert.deepEqual([view.burns[0].t,view.burns[0].until],[f.t,f.until])
   assert.equal(view.blasts[0].kind,'burn')
   rival.bot=true
 }
 // Step out and it stops; step back in and it starts again. Height counts.
 place(a,away);const out=a.hp
 for(let i=0;i<20;i++)m.step()
 assert.equal(a.hp,out)
 Object.assign(a,{x:f.x+burnRadius-.1,z:f.z});for(let i=0;i<10;i++)m.step()
 assert.equal(a.hp,out-burnDamage,'the edge burns')
 Object.assign(a,{x:f.x+burnRadius+.1});const edge=a.hp;for(let i=0;i<10;i++)m.step()
 assert.equal(a.hp,edge,'just outside does not')
 Object.assign(a,{x:f.x,y:f.y+4});for(let i=0;i<10;i++)m.step()
 assert.equal(a.hp,edge,'nor a floor above')
 place(a,away)
 // Smoke does not put it out, and it ends on time.
 m.toss(a,{x:f.x,y:f.y+.5,z:f.z},{x:0,y:0,z:0},'smoke')
 for(let i=0;i<40&&!st.clouds.length;i++)m.step()
 assert.equal(st.clouds.length,1);assert.equal(st.burns.length,1)
 while(st.t<f.until-1)m.step()
 assert.equal(st.burns.length,1);m.step();assert.equal(st.burns.length,0)
 const gone=blankState();restore(gone,JSON.parse(JSON.stringify(snapshot(st,'A',{}))),'A');assert.deepEqual(gone.burns,[])
 // Fire finishes somebody, and the elimination is the thrower's.
 rival.hp=3;Object.assign(rider,{ride:null,hp:0});st.alive--
 place(a,away);m.toss(a,{x:rival.x,y:rival.y+1,z:rival.z},{x:0,y:0,z:0},'burn')
 const held={x:rival.x,z:rival.z}
 for(let i=0;i<40&&!rival.down&&rival.hp>0;i++){m.step();Object.assign(rival,held)}
 assert.ok(rival.down||rival.hp<=0);assert.equal(a.downs||a.kills,1)
 // At most six patches burn at once.
 const many=royale({field:grid,seed:9,count:2,crates:0,home:false,humans:[{id:'A'}]}),[p,q]=many.state.players
 place(p,away);place(q,away,{wait:1e9,next:1e9});many.state.zone.until=1e9
 for(let i=0;i<8;i++){many.toss(p,{x:spot.x+i*8-20,y:grid.ground(spot.x,spot.z)+1,z:spot.z},{x:0,y:0,z:0},'burn');for(let j=0;j<6;j++)many.step()}
 assert.equal(many.state.burns.length,6)
 // The sound: a crackle that loops, heard from the nearest fire out to forty metres.
 const wave=sample('flame',8000);assert.equal(wave.length,8000*1.6);assert.ok(wave.some(v=>Math.abs(v)>.2)&&wave.every(v=>Math.abs(v)<=1))
 assert.equal(burning([],{x:0,y:0,z:0}),0);assert.equal(burning([{x:40,y:0,z:0}],{x:0,y:0,z:0}),0)
 assert.ok(burning([{x:3,y:0,z:0}],{x:0,y:0,z:0})>burning([{x:20,y:0,z:0}],{x:0,y:0,z:0}));assert.ok(burning([{x:20,y:0,z:0}],{x:0,y:0,z:0})>0)
 assert.equal(burning([{x:80,y:0,z:0},{x:3,y:0,z:0}],{x:0,y:0,z:0}),burning([{x:3,y:0,z:0}],{x:0,y:0,z:0}))
})

test('bots leave a fire they stand in, walk round one in their way and throw their own',()=>{
 const {a,b,mid}=stretch(grid)
 const make=()=>{
   const m=royale({field:grid,seed:4,count:2,size:1,crates:0,home:false,humans:[]}),[bot,other]=m.state.players
   place(other,grid.center(grid.open[0]),{wait:1e9,next:1e9});m.state.zone.until=1e9
   return {m,bot,other}
 }
 // Standing in it: out by the shortest way, at once, whatever it was doing.
 for(const busy of [{},{heal:60},{route:[{x:mid.x,z:mid.z}]}]){
   const {m,bot,other}=make()
   place(bot,{x:mid.x+.8,z:mid.z+.4},{next:1e9,route:[],med:2,...busy})
   m.toss(other,{x:mid.x,y:bot.y+.6,z:mid.z},{x:0,y:0,z:0},'burn')
   for(let i=0;i<40&&!m.state.burns.length;i++){m.step();Object.assign(bot,{x:mid.x+.8,z:mid.z+.4})}
   const f=m.state.burns[0],hp=bot.hp
   for(let i=0;i<30;i++)m.step()
   assert.ok(flat(bot,f)>burnRadius+.5,'out of the fire '+JSON.stringify(busy));assert.ok(flat(bot,f)<burnRadius+6,'and no farther than it needs')
   assert.ok(hp-bot.hp<=burnDamage*2,'after two burns at most')
   assert.ok(grid.walkable(bot.x,bot.z))
   // It stays out while the patch burns, with nothing else to do.
   for(let i=0;i<60;i++){m.step();assert.ok(flat(bot,f)>burnRadius,'stays out')}
 }
 // A way that runs through a fire: the bot walks round it and arrives, unburned.
 {
   const {m,bot,other}=make()
   place(bot,a,{next:1e9,route:[{x:b.x,z:b.z}]})
   m.state.burns.push({x:mid.x,y:grid.ground(mid.x,mid.z),z:mid.z,t:0,until:1e9,by:other.id})
   let nearest=Infinity
   for(let i=0;i<400&&flat(bot,b)>.1;i++){m.step();nearest=Math.min(nearest,flat(bot,mid))}
   assert.ok(flat(bot,b)<.1,'it arrives');assert.ok(nearest>burnRadius,'never nearer than '+nearest.toFixed(2));assert.ok(nearest<burnRadius+3.5,'a short way round');assert.equal(bot.hp,100)
   // Without the fire the same bot walks straight down the middle.
   const plain=make();place(plain.bot,a,{next:1e9,route:[{x:b.x,z:b.z}]})
   let straight=Infinity
   for(let i=0;i<400&&flat(plain.bot,b)>.1;i++){plain.m.step();straight=Math.min(straight,flat(plain.bot,mid))}
   assert.ok(straight<.5)
 }
 // A way that ends inside a fire: the bot waits at its edge until it is out.
 {
   const {m,bot,other}=make()
   place(bot,a,{next:1e9,route:[{x:mid.x,z:mid.z}]})
   m.state.burns.push({x:mid.x,y:grid.ground(mid.x,mid.z),z:mid.z,t:0,until:200,by:other.id})
   for(let i=0;i<190;i++){m.step();assert.ok(flat(bot,mid)>burnRadius,'waits outside')}
   assert.ok(flat(bot,mid)<burnRadius+3,'at the edge');assert.equal(bot.hp,100)
   for(let i=0;i<80;i++)m.step()
   assert.ok(flat(bot,mid)<.1,'and goes on when it is out')
 }
 // A bot that carries one throws it at a rival who holds still, on the later gear's own sequence.
 let thrown=0
 for(let seed=1;seed<=12&&!thrown;seed++){
   const m=royale({field:grid,seed,count:2,size:1,crates:0,home:false,humans:[]}),[bot,other]=m.state.players
   place(bot,a,{next:1e9,wait:0,burn:1,frag:0,target:other,since:-1e9});place(other,{x:a.x+15,z:a.z},{next:1e9,wait:1e9,armor:100})
   m.state.zone.until=1e9
   const plain=royale({field:grid,seed,count:2,size:1,crates:0,home:false,humans:[]})
   for(let i=0;i<200&&!m.state.burns.length&&other.hp>0;i++){m.step();bot.target=other;other.hp=100}
   if(m.state.burns.length){thrown++;assert.equal(bot.burn,0);assert.ok(flat(m.state.burns[0],other)<9,'near its mark')}
 }
 assert.ok(thrown,'thrown in some match')
})

test('a self-revive kit: down instead of out, and up alone once by holding Use',()=>{
 // Alone in a solo match, a person with the kit is knocked down where they would have been out.
 const solo=(bag)=>{
   const calls=[],m=royale({field:grid,seed:6,count:3,size:1,crates:0,home:false,humans:[{id:'A'}],knock:q=>calls.push('knock '+q.id),rise:q=>calls.push('rise '+q.id),out:q=>calls.push('out '+q.id)})
   const [a,b,c]=m.state.players
   m.state.zone.until=1e9
   place(a,grid.center(grid.open[0]),{bag});place(b,grid.center(grid.open[5]),{wait:1e9,next:1e9});place(c,grid.center(grid.open[9]),{wait:1e9,next:1e9})
   return {m,a,b,c,calls}
 }
 const none=solo({revive:0});none.m.hit(none.a,500,none.b)
 assert.equal(none.a.hp,0);assert.deepEqual(none.calls,['out A']);assert.equal(none.m.state.alive,2)
 const {m,a,b,calls}=solo({revive:1})
 m.hit(a,500,b)
 assert.deepEqual([a.hp,a.down,m.state.alive],[100,1,3],'down, not out');assert.deepEqual(calls,['knock A']);assert.equal(b.downs,1);assert.equal(b.kills,0)
 // Without Use it bleeds like anybody who is down.
 for(let i=0;i<40;i++)m.step()
 assert.equal(a.hp,100-8);assert.equal(a.rescue,0)
 // Use held: six seconds, no bleeding meanwhile, then up with thirty and the kit is spent.
 a.use=true
 const hp=a.hp
 for(let i=0;i<119;i++)m.step()
 assert.deepEqual([a.down,a.rescue,a.hp],[1,119,hp]);assert.equal(a.bag.revive,1)
 // Letting go starts it over.
 a.use=false;m.step();assert.equal(a.rescue,0);a.use=true
 for(let i=0;i<119;i++)m.step()
 assert.equal(a.down,1);m.step()
 assert.deepEqual([a.down,a.hp,a.rescue,a.bag.revive],[0,30,0,0]);assert.deepEqual(calls,['knock A','rise A'])
 // The next fall is final.
 m.hit(a,500,b);assert.equal(a.hp,0);assert.equal(b.kills,1);assert.deepEqual(calls.at(-1),'out A')
 // Finished off while down, the kit is lost with everything else.
 const fin=solo({revive:1});fin.m.hit(fin.a,500,fin.b);fin.m.hit(fin.a,500,fin.b)
 assert.equal(fin.a.hp,0);assert.equal(fin.m.state.loot.at(-1).stock.revive,1,'it lies with the gear')
 // The last two: the match is not won while the other is down with a kit, and is won when they bleed out.
 const last=solo({revive:1});last.m.hit(last.c,500,last.b);assert.equal(last.m.state.winner,null)
 last.m.hit(last.a,500,last.b);assert.equal(last.m.state.winner,null,'down is not out')
 for(let i=0;i<20*30&&last.m.state.winner===null;i++)last.m.step()
 assert.equal(last.a.hp,0);assert.equal(last.m.state.winner,last.b.team);assert.equal(last.b.kills,2)
 // In a squad: the last one standing goes down with the kit instead of ending the squad, and gets the others up.
 const sq=royale({field:grid,seed:6,count:4,size:2,crates:0,home:false,humans:[{id:'A'},{id:'B'}]}),[p,q,r]=sq.state.players
 sq.state.zone.until=1e9
 const at=grid.center(grid.open[0]);place(p,at,{bag:{revive:1}});place(q,at,{bag:{revive:0}})
 for(const x of sq.state.players)if(x.team!==p.team)place(x,grid.center(grid.open[9]),{wait:1e9,next:1e9})
 sq.hit(q,500,r);assert.equal(q.down,1)
 sq.hit(p,500,r);assert.deepEqual([p.down,p.hp,q.down,q.hp],[1,100,1,100],'both down, the squad still in it')
 p.use=true;for(let i=0;i<120;i++)sq.step()
 assert.equal(p.down,0);assert.equal(q.down,1)
 for(let i=0;i<125;i++)sq.step()
 assert.equal(q.down,0,'the one who got up revives the other');assert.equal(q.hp,30)
 // The other way round: a mate is down with the kit when the last one standing falls. Nobody is out yet.
 const sq2=royale({field:grid,seed:6,count:4,size:2,crates:0,home:false,humans:[{id:'A'},{id:'B'}]}),[p2,q2,r2]=sq2.state.players
 sq2.state.zone.until=1e9;place(p2,at,{bag:{revive:1}});place(q2,at,{bag:{}})
 for(const x of sq2.state.players)if(x.team!==p2.team)place(x,grid.center(grid.open[9]),{wait:1e9,next:1e9})
 sq2.hit(p2,500,r2);sq2.hit(q2,500,r2)
 assert.deepEqual([p2.down,q2.down,q2.hp>0],[1,1,true])
 // When the one with the kit is finished, the rest of the squad goes too.
 sq2.hit(p2,500,r2);assert.equal(p2.hp,0);assert.equal(q2.hp,0);assert.ok(sq2.state.places[p2.team])
 // A squad mate close by still comes first and the kit is kept.
 const sq3=royale({field:grid,seed:6,count:4,size:2,crates:0,home:false,humans:[{id:'A'},{id:'B'}]}),[p3,q3,r3]=sq3.state.players
 sq3.state.zone.until=1e9;place(p3,at,{bag:{revive:1},use:true});place(q3,at,{bag:{}})
 for(const x of sq3.state.players)if(x.team!==p3.team)place(x,grid.center(grid.open[9]),{wait:1e9,next:1e9})
 sq3.hit(p3,500,r3);for(let i=0;i<120;i++)sq3.step()
 assert.equal(p3.down,0);assert.equal(p3.bag.revive,1)
 // The loadout: the kit is carried once, bought at a station, and a person who is down keeps it.
 const s=loadout();s.bag.cash=2000
 assert.equal(s.buy('revive',{}),1);assert.equal(s.bag.revive,1);assert.equal(s.bag.cash,2000-goods.revive[2])
 assert.equal(s.buy('revive',{}),0,'one at a time');assert.equal(s.take({revive:1},'revive',1),0)
 s.knock();assert.equal(s.down,1);assert.equal(s.bag.revive,1);s.rise(30);assert.deepEqual([s.down,s.hp],[0,30])
 // A mode with rounds has no kits: a fall there is what it always was.
 const rounds=solo({revive:1});rounds.m.govern({think:()=>false,step(){},spare:()=>false,fell:()=>false})
 rounds.m.hit(rounds.a,500,rounds.b);assert.equal(rounds.a.hp,0)
})

test('a bot with money to spare buys a self-revive kit and uses it when it goes down',()=>{
 const m=royale({field:grid,count:2,size:1,seed:11,humans:[]}),[bot,other]=m.state.players,shop=m.state.shops[0]
 place(bot,shop,{gun:'lmg',armor:100,med:2,helmet:true,cash:goods.revive[2]+300,route:[],next:0,wait:0});place(other,grid.center(grid.open[0]),{wait:1e9,next:1e9})
 m.state.zone.until=1e9
 for(let i=0;i<200&&!bot.revive;i++)m.step()
 assert.equal(bot.revive,1);assert.equal(bot.cash,300)
 for(let i=0;i<40;i++)m.step()
 assert.equal(bot.cash,300,'one is enough');assert.equal(bot.stocked,true)
 // Just short of it, the bot keeps its money.
 const n=royale({field:grid,count:2,size:1,seed:11,humans:[]}),[poor]=n.state.players
 place(poor,shop,{gun:'lmg',armor:100,med:2,helmet:true,cash:goods.revive[2]+299,route:[],next:0,wait:0});n.state.zone.until=1e9
 for(let i=0;i<200;i++)n.step()
 assert.equal(poor.revive,undefined);assert.equal(poor.cash,goods.revive[2]+299)
 // Nor with the later gear switched off.
 const off=royale({field:grid,count:2,size:1,seed:11,humans:[],extras:false}),[old]=off.state.players
 place(old,shop,{gun:'lmg',armor:100,med:2,helmet:true,cash:5000,route:[],next:0,wait:0});off.state.zone.until=1e9
 for(let i=0;i<200;i++)off.step()
 assert.equal(old.revive,undefined);assert.equal(old.cash,5000)
 // Knocked down alone, it gets up by itself after six seconds, once.
 m.hit(bot,500,other)
 assert.deepEqual([bot.down,bot.hp],[1,100]);assert.equal(m.state.alive,2)
 for(let i=0;i<119;i++)m.step()
 assert.equal(bot.down,1);m.step()
 assert.deepEqual([bot.down,bot.hp,bot.revive],[0,30,0])
 m.hit(bot,500,other);assert.equal(bot.hp,0);assert.equal(m.state.winner,other.team)
 // A bot that falls with an unused kit leaves it.
 const k=royale({field:grid,count:3,size:1,seed:11,humans:[]}),[x,y]=k.state.players
 place(x,shop,{revive:1,next:1e9});place(y,grid.center(grid.open[0]),{next:1e9,wait:1e9})
 k.hit(x,500,y);k.hit(x,500,y);assert.equal(x.hp,0);assert.equal(k.state.loot.at(-1).stock.revive,1)
})

test('a scan shows the buyer\'s squad the rivals within ninety metres of where it was bought, for twelve seconds',()=>{
 assert.equal(scanRadius,90);assert.equal(scanTicks,240)
 const m=royale({field:grid,seed:8,count:8,size:2,crates:0,home:false,humans:[{id:'A'},{id:'B'},{id:'C'}]}),st=m.state,[a,b,c]=st.players
 const rivals=st.players.filter(p=>p.team!==a.team&&p!==c),at={x:10,z:-20}
 st.zone.until=1e9
 for(const p of st.players)Object.assign(p,{air:false,boarded:false,wait:1e9,next:1e9,x:300,z:300,y:0})
 Object.assign(a,at);Object.assign(b,{x:at.x+150,z:at.z})
 const spots=[[at.x+30,at.z],[at.x,at.z+scanRadius-1],[at.x,at.z+scanRadius+1],[at.x-60,at.z-60],[at.x+200,at.z]]
 spots.forEach(([x,z],i)=>Object.assign(rivals[i],{x,z}))
 assert.equal(c.team,1);Object.assign(c,{x:at.x+5,z:at.z+5})
 assert.equal(scanned(st,a.team),null);assert.equal(snapshot(st,'A',{}).scan,undefined)
 assert.equal(m.scan(a),true)
 const s=scanned(st,a.team)
 assert.deepEqual([s.x,s.z,s.until],[at.x,at.z,st.t+scanTicks])
 const shown=q=>scanned(st,a.team).seen.some(p=>p.x===q.x&&p.z===q.z)
 assert.deepEqual(rivals.slice(0,5).map(shown),[true,true,false,true,false],'inside the radius, measured from where it was bought')
 assert.ok(shown(c),'another squad\'s person is a rival too');assert.ok(!s.seen.some(p=>p.x===b.x&&p.z===b.z),'never a squad mate')
 // The squad sees it, wherever its members are; nobody else does.
 for(const id of ['A','B']){
   const view=blankState();restore(view,JSON.parse(JSON.stringify(snapshot(st,id,{}))),id)
   assert.deepEqual([view.scan.x,view.scan.z,view.scan.until],[at.x,at.z,s.until]);assert.equal(view.scan.seen.length,s.seen.length)
   for(const q of s.seen)assert.ok(view.scan.seen.some(p=>Math.abs(p.x-q.x)<=.5&&Math.abs(p.z-q.z)<=.5))
 }
 // B is 150 m away: the rivals beside A are hidden rows for B, and the scan still shows them.
 assert.equal(snapshot(st,'B',{}).players[rivals[3].n][2]>=0,true)
 Object.assign(b,{x:at.x+400});assert.equal(snapshot(st,'B',{}).players[rivals[0].n][2],-1);assert.ok(snapshot(st,'B',{}).scan[3].length>=4)
 assert.equal(snapshot(st,'C',{}).scan,undefined);assert.equal(scanned(st,c.team),null)
 const other=blankState();restore(other,JSON.parse(JSON.stringify(snapshot(st,'C',{}))),'C');assert.equal(other.scan,null)
 // It follows those who move, drops the fallen and those in the air, and stays where it was bought.
 Object.assign(rivals[2],{z:at.z+scanRadius-5});rivals[0].hp=0;rivals[1].air=true;Object.assign(a,{x:at.x+100})
 assert.deepEqual(rivals.slice(0,5).map(shown),[false,false,true,true,false]);assert.equal(scanned(st,a.team).x,at.x)
 // Twelve seconds, then nothing; a new one replaces the old.
 for(let i=0;i<scanTicks-1;i++)m.step()
 assert.ok(scanned(st,a.team));m.step();assert.equal(scanned(st,a.team),null);assert.equal(st.scans.length,0);assert.equal(snapshot(st,'A',{}).scan,undefined)
 assert.equal(m.scan(a),true);for(let i=0;i<50;i++)m.step()
 assert.equal(m.scan(b),true);assert.equal(st.scans.length,1);assert.equal(scanned(st,a.team).x,b.x);assert.equal(scanned(st,a.team).until,st.t+scanTicks)
 assert.equal(m.scan(c),true);assert.equal(st.scans.length,2);assert.ok(scanned(st,c.team).seen.length>0)
 // Not for the fallen, the downed or anybody in the air.
 a.hp=0;assert.equal(m.scan(a),false);a.hp=100;a.down=1;assert.equal(m.scan(a),false);a.down=0;a.air=true;assert.equal(m.scan(a),false);assert.equal(m.scan(null),false)
})

test('a called crate comes down near the buyer like any supply drop, on the later gear\'s own sequence',()=>{
 const make=()=>{
   const m=royale({field:grid,seed:12,count:4,size:2,crates:6,home:false,humans:[{id:'A'}]}),[a]=m.state.players
   m.state.zone.until=1e9
   for(const p of m.state.players)place(p,grid.center(grid.open[p.n*7]),{wait:1e9,next:1e9})
   place(a,grid.center(grid.open[Math.floor(grid.open.length/2)]))
   return {m,a}
 }
 const {m,a}=make(),st=m.state,plain=make()
 assert.equal(st.drops.length,0)
 assert.equal(m.summon(a),true)
 const d=st.drops[0]
 assert.equal(d.called,1);assert.ok(flat(d,a)>=4&&flat(d,a)<=22,'a few steps away: '+flat(d,a).toFixed(1));assert.ok(grid.walkable(d.x,d.z))
 assert.equal(d.y,grid.ground(d.x,d.z)+callHeight);assert.equal(d.done,0)
 // The older sequences were not touched, so everything else in the match keeps its course.
 assert.equal(m.random(),plain.m.random())
 // On the wire it is a supply drop with a mark, and an older row without the mark reads as before.
 const view=blankState(),wire=JSON.parse(JSON.stringify(snapshot(st,'A',{})));restore(view,wire,'A')
 assert.deepEqual(wire.drops[0].length,5);assert.equal(view.drops[0].called,1);assert.ok(Math.abs(view.drops[0].x-d.x)<.01)
 wire.drops[0].length=4;const old=blankState();restore(old,wire,'A');assert.equal(old.drops[0].called,undefined);assert.equal(old.drops[0].done,0)
 // It sinks at six metres a second and opens where it lands.
 const cases=st.loot.length
 for(let i=0;i<20;i++)m.step()
 assert.ok(Math.abs(d.y-(d.land+callHeight-6))<1e-6)
 for(let i=0;i<20*20&&!d.done;i++)m.step()
 assert.equal(d.y,d.land);assert.ok(Math.abs(st.t-callHeight/6*20)<=1,'sixteen seconds down')
 assert.equal(st.loot.length,cases+1)
 const crate=st.loot.at(-1)
 assert.deepEqual([crate.x,crate.z,crate.y,crate.drop],[d.x,d.z,d.land,true])
 const arm=Object.keys(crate.stock).find(k=>guns[k])
 assert.ok(['assault','battle','dmr','lmg'].includes(arm));assert.ok(crate.stock.plate>=3&&crate.stock.med>=2&&crate.stock.kit&&crate.stock.ammo>=96&&crate.stock.heavy>=30)
 assert.equal(crate.stock.sniper,undefined,'a good crate, not the best')
 // No more than three are in the air or on the map at once; the match can go on calling when they clear.
 assert.equal(m.summon(a),true);assert.equal(m.summon(a),true);assert.equal(m.summon(a),false);assert.equal(st.drops.length,3)
 for(let i=0;i<20*92;i++)m.step()
 assert.equal(st.drops.length,2,'the first has cleared');assert.equal(m.summon(a),true)
 // Not for the fallen, the downed or anybody in the air.
 const {m:n,a:b}=make()
 b.hp=0;assert.equal(n.summon(b),false);b.hp=100;b.down=1;assert.equal(n.summon(b),false);b.down=0;b.air=true;assert.equal(n.summon(b),false);assert.equal(n.state.drops.length,0)
 // A ring's own supply drop is not marked and holds the best of the match, now with the later gear.
 const ring=royale({field:grid,seed:12,count:4,size:2,humans:[]})
 ring.state.drops.push({id:9999,x:a.x,z:a.z,y:a.y+.1,land:a.y,t:0,done:0})
 ring.step()
 const best=ring.state.loot.at(-1).stock
 assert.ok(best.sniper||best.lmg);assert.ok(best.scope8&&best.quickext&&best.pad&&best.comp&&best.burn)
 assert.equal(snapshot(ring.state,ring.state.players[0].id,{}).drops.at(-1).length,4)
})

test('the later gear travels in the snapshot and an older row still reads',()=>{
 const m=royale({field:grid,count:4,size:2,seed:9,humans:[{id:'A'},{id:'B'}]}),[a,b,c]=m.state.players
 for(const p of m.state.players)Object.assign(p,{air:false,x:p.n*3,z:0,y:0})
 c.shot={x:1,y:2,z:3,t:m.state.t,m:3};m.state.players[3].shot={x:1,y:2,z:3,t:m.state.t,m:4}
 const s=loadout();Object.assign(s.bag,{comp:1,quickext:1,scope3:1,pad:1,burn:2,revive:1,angled:1})
 const wire=JSON.parse(JSON.stringify(snapshot(m.state,'A',{bag:s.bag,hp:100,ack:0,notes:[]}))),view=blankState();restore(view,wire,'A')
 assert.equal(view.players[2].shot.m,3);assert.equal(view.players[3].shot.m,4)
 // One's own bag comes whole, so the browser knows every fitting the room knows.
 for(const k of ['comp','quickext','scope3','pad','burn','revive','angled'])assert.equal(wire.me.bag[k],s.bag[k],k)
 assert.deepEqual(Object.keys(wire.me.bag),Object.keys(limits))
 // Nothing new is sent while there is nothing new to say.
 for(const k of ['burns','scan'])assert.equal(wire[k],undefined,k)
 assert.deepEqual(view.burns,[]);assert.equal(view.scan,null)
 // A snapshot from before all this restores as it did.
 const old=JSON.parse(JSON.stringify(wire));delete old.burns;delete old.scan
 const before=blankState();restore(before,old,'A');assert.deepEqual(before.burns,[]);assert.equal(before.scan,null);assert.deepEqual(before.drops,[])
})
