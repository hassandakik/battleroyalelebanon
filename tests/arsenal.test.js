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
