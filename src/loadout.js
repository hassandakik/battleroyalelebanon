// The offline range runs at the same 60 Hz as the controller.
import {guns,order,knife,muzzles} from './arsenal.js'
export const actionTicks={reload:102,heal:90}
export const limits={ammo:144,med:4,plate:3,optic:1,grip:1,shell:32,heavy:60,scope:1,helmet:1,frag:3,bandage:5,drink:3,clip:1,smoke:2,flash:2,vest:3,pack:3,cash:9999,light:160,magnum:24,kit:2,pills:3,silencer:1,hider:1,dot:1,scope6:1}
// What Heal can use: first aid restores 45, a bandage 15 up to 75, and a drink
// returns 40 over half a minute. A medkit restores everything and painkillers
// return 60 over three quarters of a minute. Index 0 is nothing; append only.
export const cures=[null,{item:'med',ticks:90,name:'First aid'},{item:'bandage',ticks:42,name:'Bandage'},{item:'drink',ticks:60,name:'Energy drink'},{item:'kit',ticks:300,name:'Medkit'},{item:'pills',ticks:90,name:'Painkillers'}]
export const boostTicks=1800,pillTicks=2700
export const names={ammo:'Rounds',med:'First aid',plate:'Armor',optic:'2× optic',grip:'Grip',shell:'Shells',heavy:'Heavy rounds',scope:'4× scope',helmet:'Helmet',frag:'Grenade',bandage:'Bandage',drink:'Energy drink',clip:'Extended mag',smoke:'Smoke grenade',flash:'Flash grenade',vest:'Vest',pack:'Backpack',cash:'Cash',light:'Light rounds',magnum:'Magnum rounds',kit:'Medkit',pills:'Painkillers',silencer:'Suppressor',hider:'Flash hider',dot:'Red dot',scope6:'6× scope'}
// A vest and a backpack are worn one at a time; the number is the level.
export const levelled=['vest','pack']
// Armor each vest level can hold. Plates fill it.
export const plating=[100,125,150,200]
const bulk=new Set(['ammo','shell','heavy','light','magnum']),spares=new Set(['med','plate','frag','bandage','drink','smoke','flash','kit','pills'])
// How many of an item fit with a backpack of this level: half as much
// ammunition again per level, and one more of each small item.
export const room=(item,pack=0)=>bulk.has(item)?Math.round(limits[item]*(1+.5*pack)):spares.has(item)?limits[item]+pack:limits[item]
// What a buy station sells: the item, how many (or which level), and the price.
export const goods={
 ammo:['ammo',48,60],shell:['shell',12,60],heavy:['heavy',15,90],
 bandage:['bandage',2,60],drink:['drink',1,90],med:['med',1,150],plate:['plate',1,120],
 frag:['frag',1,150],smoke:['smoke',1,100],flash:['flash',1,100],
 helmet:['helmet',1,250],vest:['vest',2,450],pack:['pack',2,350],
 optic:['optic',1,200],grip:['grip',1,200],clip:['clip',1,300],scope:['scope',1,450],
 smg:['smg',1,350],shotgun:['shotgun',1,350],dmr:['dmr',1,600],lmg:['lmg',1,700],sniper:['sniper',1,900],
 // Later stock. Append only: the buy panel lists these in order.
 light:['light',40,60],magnum:['magnum',8,120],pills:['pills',1,120],kit:['kit',1,300],
 dot:['dot',1,120],hider:['hider',1,180],silencer:['silencer',1,350],scope6:['scope6',1,650],
 burst:['burst',1,200],hush:['hush',1,220],revolver:['revolver',1,300],
 pdw:['pdw',1,380],auto12:['auto12',1,500],assault:['assault',1,450],battle:['battle',1,650],scout:['scout',1,750],bolt:['bolt',1,1200]
}
// Bringing a squad mate back, what an elimination pays, and how near a station must be.
export const buyBack=1000,bounty=150,shopReach=4.5
// What can be thrown, in wire order.
export const throws=['frag','smoke','flash']
// An extended magazine holds half as many rounds again.
export const capacity=(g,bag)=>bag.clip?Math.ceil(g.mag*1.5):g.mag
export function loadout(){
  const bag={ammo:48,med:1,plate:0,optic:0,grip:0,shell:0,heavy:0,scope:0,helmet:0,frag:0,bandage:0,drink:0,clip:0,smoke:0,flash:0,vest:0,pack:0,cash:0,light:0,magnum:0,kit:0,pills:0,silencer:0,hider:0,dot:0,scope6:0}
  // Two weapon slots as indexes into `order`. `mag` belongs to the weapon
  // in hand and `spare` to the slung one, so every field stays a number.
  // Slot 2 is the pistol: while it is holstered `side` holds its rounds, and
  // while it is drawn `side` keeps those of the weapon in slot `main`.
  // `sg` is the sidearm in the holster, as an index into `order`.
  const pistol=order.indexOf('pistol')
  const state={hp:100,armor:0,mag:24,cool:0,reload:0,kick:0,heal:0,cure:0,boost:0,shots:0,aim:false,eliminated:false,down:0,slot:0,g0:1,g1:0,spare:0,side:guns.pistol.mag,main:0,sg:pistol,bag}
  const held=()=>state.slot===2?order[state.sg]||'pistol':order[state.slot?state.g1:state.g0],gun=()=>guns[held()]
  // The muzzle device that counts, as an index into `muzzles`. A weapon built
  // quiet needs none.
  const muzzle=()=>gun()?.quiet||bag.silencer?1:bag.hider?2:0
  // The item Heal would use now, as an index into `cures`, or 0.
  const remedy=()=>{
    const {hp}=state
    if(hp>=100)return 0
    if(hp<=30&&bag.kit)return 4
    if(hp<=55&&bag.med)return 1
    if(hp<75&&bag.bandage)return 2
    if(bag.drink&&!state.boost)return 3
    if(bag.pills&&!state.boost)return 5
    return bag.med?1:bag.kit?4:0
  }
  // A 6× scope fits only the rifles built for glass. A red dot is the least.
  const zoom=()=>bag.scope6&&gun()?.zoom?6:bag.scope||gun()?.zoom===4?4:bag.optic||gun()?.zoom===2?2:bag.dot?1.5:1
  function transfer(src,dst,item,n,cap){
    if(state.eliminated||state.down||!Object.hasOwn(limits,item)||!Number.isSafeInteger(n)||n<1)return 0
    if(levelled.includes(item)){
      // Worn gear changes hands whole. Taking leaves the old one behind, and
      // only a better one is taken.
      const mine=src===bag,have=src[item]||0,there=dst[item]||0
      if(!have||have>limits[item]||(!mine&&have<=there))return 0
      dst[item]=mine?Math.max(have,there):have;src[item]=mine?0:there
      if(item==='vest')state.armor=Math.min(state.armor,plating[bag.vest])
      return 1
    }
    const amount=Math.min(n,src[item]||0,cap-(dst[item]||0))
    if(amount<=0||!Number.isSafeInteger(amount))return 0
    dst[item]=(dst[item]||0)+amount;src[item]-=amount
    return amount
  }
  // Rounds left in a weapon go back to the pack, never beyond its limit.
  function unload(id,rounds){
    const kind=guns[id].ammo
    bag[kind]=Math.min(Math.max(bag[kind],room(kind,bag.pack)),bag[kind]+rounds)
  }
  const settle=()=>{
    state.reload=0;state.cool=18;state.kick=0
    if(zoom()<=1)state.aim=false
    if(!state.mag)state.action('reload')
  }
  // Draw the pistol, or put it away for the weapon that was in hand.
  function draw(){
    if(state.slot===2&&!state['g'+state.main]){
      // The slot the pistol came from is empty: go to the other weapon, or
      // keep the pistol when there is none.
      if(!state['g'+(state.main^1)])return
      state.main^=1;state.side=state.spare;state.spare=0
    }
    const rounds=state.mag
    state.mag=state.side;state.side=rounds
    if(state.slot===2)state.slot=state.main
    else{state.main=state.slot;state.slot=2}
    settle()
  }
  // Change between the two main weapons.
  function flip(){
    const rounds=state.mag
    state.mag=state.spare;state.spare=rounds;state.slot^=1
    settle()
  }
  // A found sidearm replaces the issued pistol at once, and any other one
  // only when asked. The issued pistol is not left behind.
  function holster(crate,id,n,swap){
    const old=order[state.sg]
    if(old!=='pistol'&&!swap)return 0
    unload(old,state.slot===2?state.mag:state.side)
    if(old!=='pistol')crate[old]=(crate[old]||0)+1
    state.sg=n
    if(state.slot===2){state.mag=0;state.reload=0;state.aim=false;state.cool=18}else state.side=0
    crate[id]--
    return 1
  }
  // Take a weapon into a free slot, or exchange it for the one in hand.
  function equip(crate,id,swap){
    const n=order.indexOf(id)
    if(state.eliminated||state.down||n<1||!crate[id]||state.g0===n||state.g1===n||state.sg===n)return 0
    if(guns[id].side)return holster(crate,id,n,swap)
    const free=!state.g0?0:!state.g1?1:-1
    if(free<0&&!swap)return 0
    if(state.slot===2)draw()
    state.reload=0;state.aim=false
    if(free<0||free===state.slot){
      const old=held()
      if(old){unload(old,state.mag);crate[old]=(crate[old]||0)+1}
      state['g'+state.slot]=n;state.mag=0;state.cool=18
    }else{
      state['g'+free]=n;state.spare=0
      // With only the pistol before, the new weapon comes to hand.
      if(state.slot===2)draw()
    }
    crate[id]--
    return 1
  }
  return Object.assign(state,{
    gun,held,zoom,remedy,muzzle,
    // The most armor the vest in use can hold.
    plated:()=>plating[bag.vest],
    take(crate,item,n){return guns[item]?equip(crate,item,true):transfer(crate,bag,item,n,room(item,bag.pack))},
    // Everything within reach. A second press exchanges the weapon in hand.
    collect(crate){
      let count=0
      // A backpack goes on first, so the rest is counted against its room.
      for(const item of Object.keys(crate).sort((a,b)=>(b==='pack')-(a==='pack')))count+=guns[item]?equip(crate,item,false):transfer(crate,bag,item,crate[item],room(item,bag.pack))
      if(!count)for(const item of Object.keys(crate))if(guns[item]&&(count=equip(crate,item,true)))break
      if(count&&!state.mag&&gun())state.action('reload')
      return count
    },
    drop(crate,item,n){
      const moved=transfer(bag,crate,item,n,Number.MAX_SAFE_INTEGER)
      if(zoom()<=1)state.aim=false
      if(state.heal&&!bag[cures[state.cure]?.item])state.heal=0
      if(gun()&&!bag[gun().ammo])state.reload=0
      return moved
    },
    hurt(n){
      if(!Number.isFinite(n)||n<=0||state.eliminated)return
      const shield=state.down?0:Math.min(state.armor,Math.ceil(n*.65))
      state.armor-=shield;state.hp=Math.max(0,state.hp-n+shield);state.heal=0
      if(!state.hp){state.eliminated=true;state.reload=0;state.aim=false}
    },
    // Down but not out: the squad can still bring this player back.
    knock(){Object.assign(state,{eliminated:false,down:1,hp:100,reload:0,heal:0,aim:false})},
    rise(hp){if(state.down&&!state.eliminated){state.down=0;state.hp=hp}},
    action(key){
      if(state.eliminated||state.down)return
      if(key==='aim'&&zoom()>1)state.aim=!state.aim
      if(key==='sidearm'&&!state.heal)return draw()
      if(key==='swap'&&!state.heal){
        if(state.slot===2)draw()
        else if(state.slot?state.g0:state.g1)flip()
        return
      }
      // A chosen slot: 0 and 1 are the main weapons, 2 the pistol.
      if(key==='slot:0'||key==='slot:1'||key==='slot:2'){
        const n=+key[5]
        if(state.heal||n===state.slot||n<2&&!state['g'+n])return
        if(n===2||state.slot===2)draw()
        if(n<2&&state.slot!==n&&state.slot<2)flip()
        return
      }
      // Exchange the two main slots. The weapon in hand stays in hand.
      if(key==='reorder'){
        if(state.heal||!state.g0||!state.g1)return
        const first=state.g0
        state.g0=state.g1;state.g1=first
        if(state.slot<2)state.slot^=1;else state.main^=1
        return
      }
      if(state.heal||state.reload)return
      const g=gun()
      if(key==='reload'&&g&&bag[g.ammo]&&state.mag<capacity(g,bag))state.reload=g.reload
      if(key==='heal'){
        const cure=remedy()
        if(cure){state.cure=cure;state.heal=cures[cure].ticks}
      }
      if(key==='plate'&&bag.plate&&state.armor<=plating[bag.vest]-50){bag.plate--;state.armor+=50}
    },
    // A grenade leaves the hand. The match owns its flight.
    toss(kind='frag'){
      if(state.eliminated||state.down||state.heal||state.cool||!throws.includes(kind)||!bag[kind])return false
      bag[kind]--;state.cool=30;state.reload=0
      return true
    },
    // Leave the weapon in main slot `n` on the ground. Its rounds go back to
    // the pack, and the hand takes the other weapon or the pistol.
    shed(crate,n){
      if(state.eliminated||state.down||state.heal||n!==0&&n!==1||!state['g'+n])return 0
      const id=order[state['g'+n]],held=state.slot===n,behind=state.slot===2&&state.main===n
      unload(id,held?state.mag:behind?state.side:state.spare)
      crate[id]=(crate[id]||0)+1;state['g'+n]=0
      if(held){
        if(state['g'+(n^1)]){state.mag=state.spare;state.spare=0;state.slot=n^1}
        else{state.mag=state.side;state.side=0;state.main=n;state.slot=2}
        settle()
      }else if(behind){
        state.side=0
        if(state['g'+(n^1)]){state.main=n^1;state.side=state.spare;state.spare=0}
      }else state.spare=0
      return 1
    },
    // Pay for one thing at a buy station. Whatever is exchanged or does not
    // fit goes into `spill`, to be left at the buyer's feet.
    buy(id,spill){
      if(state.eliminated||state.down||state.heal||!Object.hasOwn(goods,id))return 0
      const [item,n,price]=goods[id]
      if(bag.cash<price)return 0
      const crate={[item]:n}
      if(!(guns[item]?equip(crate,item,true):transfer(crate,bag,item,n,room(item,bag.pack))))return 0
      bag.cash-=price
      // A bought weapon comes loaded.
      if(guns[item]){
        if(held()===item)state.mag=guns[item].mag
        else if(guns[item].side)state.side=guns[item].mag
        else state.spare=guns[item].mag
      }
      for(const k of Object.keys(crate))if(crate[k])spill[k]=(spill[k]||0)+crate[k]
      return 1
    },
    // A knife stroke. The match decides whom it reaches.
    slash(){
      if(state.eliminated||state.down||state.heal||state.cool)return false
      state.cool=knife.cool;state.reload=0
      return true
    },
    fire(){
      const g=gun()
      if(!g||state.down)return false
      if(!state.mag){state.action('reload');return false}
      if(state.eliminated||state.cool||state.heal||state.reload)return false
      state.cool=g.cool;state.mag--;state.shots++
      state.kick=Math.min(.14,state.kick+g.kick*(bag.grip?.45:1)*(muzzle()===2?.8:1))
      if(!state.mag)state.action('reload')
      return true
    },
    tick(){
      if(state.eliminated)return
      if(state.cool)state.cool--
      state.kick*=.86
      if(state.reload&&!--state.reload){
        const g=gun(),n=Math.max(0,Math.min(capacity(g,bag)-state.mag,bag[g.ammo]))
        bag[g.ammo]-=n;state.mag+=n
      }
      if(state.boost&&!(--state.boost%45)&&state.hp<100&&!state.down&&!state.eliminated)state.hp++
      if(state.heal&&!--state.heal){
        const {item}=cures[state.cure]||cures[1]
        bag[item]--
        if(item==='med')state.hp=Math.min(100,state.hp+45)
        else if(item==='bandage')state.hp=Math.max(state.hp,Math.min(75,state.hp+15))
        else if(item==='kit')state.hp=100
        else state.boost=item==='pills'?pillTicks:boostTicks
      }
    }
  })
}
