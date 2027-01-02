import {canvasStub} from './canvas-stub.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {loadout,limits,names,cures,boostTicks} from '../src/loadout.js'
import {valid} from '../src/orders.js'
import {district} from '../src/district.js'
import {field} from '../src/field.js'
import {royale} from '../src/royale.js'
globalThis.document={createElement:canvasStub}
const run=(s,n)=>{for(let i=0;i<n;i++)s.tick()}
const kit=stock=>{const s=loadout();for(const [k,n] of Object.entries(stock))s.take({[k]:n},k,n);return s}

test('Heal picks first aid when badly hurt, a bandage for a light wound and a drink to top up',()=>{
 for(const k of ['bandage','drink'])assert.ok(limits[k]>0&&names[k])
 assert.deepEqual(cures.slice(1,4).map(c=>c.item),['med','bandage','drink'])
 const s=kit({bandage:2,drink:1,med:1})
 assert.equal(s.remedy(),0,'nothing to do at full health')
 s.action('heal');assert.equal(s.heal,0)
 s.hurt(60);assert.equal(s.hp,40)
 assert.equal(s.remedy(),1)
 s.action('heal');assert.deepEqual([s.cure,s.heal],[1,90])
 run(s,90);assert.deepEqual([s.hp,s.bag.med],[85,1])
 // Above 75 a bandage is no use: the drink goes first, then first aid.
 assert.equal(s.remedy(),3)
 s.hurt(20);assert.equal(s.hp,65);assert.equal(s.remedy(),2)
 s.action('heal');assert.deepEqual([s.cure,s.heal],[2,42])
 assert.equal(s.fire(),false,'no shooting while bandaging')
 run(s,42);assert.deepEqual([s.hp,s.bag.bandage],[75,1])
 s.hurt(5);s.action('heal');run(s,42);assert.deepEqual([s.hp,s.bag.bandage],[75,0],'a bandage stops at 75')
 s.action('heal');assert.deepEqual([s.cure,s.heal],[3,60])
 run(s,60);assert.deepEqual([s.bag.drink,s.boost,s.hp],[0,boostTicks,75])
 run(s,45);assert.equal(s.hp,76)
 run(s,boostTicks-45);assert.deepEqual([s.hp,s.boost],[100,0])
 run(s,200);assert.equal(s.hp,100)
})

test('a drink never revives, a hit cancels treatment and dropping the item stops it',()=>{
 const s=kit({bandage:1,drink:2})
 s.drop({},'med',1)
 s.hurt(40);s.action('heal');assert.equal(s.cure,2)
 s.hurt(5);assert.equal(s.heal,0);assert.equal(s.bag.bandage,1,'the bandage is kept')
 s.action('heal');const crate={}
 s.drop(crate,'bandage',1);assert.equal(s.heal,0);assert.equal(crate.bandage,1)
 s.action('heal');assert.equal(s.cure,3);run(s,60);assert.equal(s.boost,boostTicks)
 assert.equal(s.remedy(),0,'one drink at a time')
 // Down or out: the boost keeps counting but gives nothing.
 s.knock();const hp=s.hp;s.hurt(30);run(s,450);assert.equal(s.hp,hp-30)
 s.hurt(500);assert.ok(s.eliminated);run(s,450);assert.equal(s.hp,0)
 assert.ok(valid({n:1,a:0,b:0,y:0,f:0,k:['drop:bandage']})&&valid({n:1,a:0,b:0,y:0,f:0,k:['drop:drink']}))
})

test('cases carry bandages and drinks without moving earlier loot',()=>{
 const level=district(0),grid=field(level.site.ground,level.solids,level.site.base)
 const m=royale({field:grid,count:4,seed:11,crates:120,doors:level.doors.map(d=>({...d,open:false})),humans:[]})
 const stocks=m.state.loot.map(c=>c.stock)
 const with_=k=>stocks.filter(s=>s[k]).length
 assert.ok(with_('bandage')>40&&with_('bandage')<80,'bandages: '+with_('bandage'))
 assert.ok(with_('drink')>12&&with_('drink')<45,'drinks: '+with_('drink'))
 for(const s of stocks)for(const k of ['bandage','drink'])if(s[k])assert.ok(s[k]<=limits[k])
})
