// The offline range runs at the same 60 Hz as the controller.
import {guns,order} from './arsenal.js'
export const actionTicks={reload:102,heal:90}
export const limits={ammo:144,med:4,plate:3,optic:1,grip:1,shell:32,heavy:60,scope:1,helmet:1,frag:3,bandage:5,drink:3,clip:1}
// What Heal can use: first aid restores 45, a bandage 15 up to 75, and a drink
// returns 40 over half a minute. Index 0 is nothing.
export const cures=[null,{item:'med',ticks:90,name:'First aid'},{item:'bandage',ticks:42,name:'Bandage'},{item:'drink',ticks:60,name:'Energy drink'}]
export const boostTicks=1800
export const names={ammo:'Rounds',med:'First aid',plate:'Armor',optic:'2× optic',grip:'Grip',shell:'Shells',heavy:'Heavy rounds',scope:'4× scope',helmet:'Helmet',frag:'Grenade',bandage:'Bandage',drink:'Energy drink',clip:'Extended mag'}
// An extended magazine holds half as many rounds again.
export const capacity=(g,bag)=>bag.clip?Math.ceil(g.mag*1.5):g.mag
export function loadout(){
  const bag={ammo:48,med:1,plate:0,optic:0,grip:0,shell:0,heavy:0,scope:0,helmet:0,frag:0,bandage:0,drink:0,clip:0}
  // Two weapon slots as indexes into `order`. `mag` belongs to the weapon
  // in hand and `spare` to the slung one, so every field stays a number.
  const state={hp:100,armor:0,mag:24,cool:0,reload:0,kick:0,heal:0,cure:0,boost:0,shots:0,aim:false,eliminated:false,down:0,slot:0,g0:1,g1:0,spare:0,bag}
  const held=()=>order[state.slot?state.g1:state.g0],gun=()=>guns[held()]
  // The item Heal would use now, as an index into `cures`, or 0.
  const remedy=()=>{
    const {hp}=state
    if(hp>=100)return 0
    if(hp<=55&&bag.med)return 1
    if(hp<75&&bag.bandage)return 2
    if(bag.drink&&!state.boost)return 3
    return bag.med?1:0
  }
  const zoom=()=>bag.scope||gun()?.zoom===4?4:bag.optic||gun()?.zoom===2?2:1
  function transfer(src,dst,item,n,cap){
    if(state.eliminated||state.down||!Object.hasOwn(limits,item)||!Number.isSafeInteger(n)||n<1)return 0
    const amount=Math.min(n,src[item]||0,cap-(dst[item]||0))
    if(amount<=0||!Number.isSafeInteger(amount))return 0
    dst[item]=(dst[item]||0)+amount;src[item]-=amount
    return amount
  }
  // Rounds left in a weapon go back to the pack, never beyond its limit.
  function unload(id,rounds){
    const kind=guns[id].ammo
    bag[kind]=Math.min(limits[kind],bag[kind]+rounds)
  }
  // Take a weapon into a free slot, or exchange it for the one in hand.
  function equip(crate,id,swap){
    const n=order.indexOf(id)
    if(state.eliminated||state.down||n<1||!crate[id]||state.g0===n||state.g1===n)return 0
    const free=!state.g0?0:!state.g1?1:-1
    if(free<0&&!swap)return 0
    state.reload=0;state.aim=false
    if(free<0||free===state.slot){
      const old=held()
      if(old){unload(old,state.mag);crate[old]=(crate[old]||0)+1}
      state['g'+state.slot]=n;state.mag=0;state.cool=18
    }else{state['g'+free]=n;state.spare=0}
    crate[id]--
    return 1
  }
  return Object.assign(state,{
    gun,held,zoom,remedy,
    take(crate,item,n){return guns[item]?equip(crate,item,true):transfer(crate,bag,item,n,limits[item])},
    // Everything within reach. A second press exchanges the weapon in hand.
    collect(crate){
      let count=0
      for(const item of Object.keys(crate))count+=guns[item]?equip(crate,item,false):transfer(crate,bag,item,crate[item],limits[item])
      if(!count)for(const item of Object.keys(crate))if(guns[item]&&(count=equip(crate,item,true)))break
      if(count&&!state.mag&&gun())state.action('reload')
      return count
    },
    drop(crate,item,n){
      const moved=transfer(bag,crate,item,n,Number.MAX_SAFE_INTEGER)
      if(zoom()<2)state.aim=false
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
      if(key==='swap'&&!state.heal&&(state.slot?state.g0:state.g1)){
        const mag=state.mag
        state.mag=state.spare;state.spare=mag;state.slot^=1
        state.reload=0;state.cool=18;state.kick=0
        if(zoom()<2)state.aim=false
        if(!state.mag)state.action('reload')
        return
      }
      if(state.heal||state.reload)return
      const g=gun()
      if(key==='reload'&&g&&bag[g.ammo]&&state.mag<capacity(g,bag))state.reload=g.reload
      if(key==='heal'){
        const cure=remedy()
        if(cure){state.cure=cure;state.heal=cures[cure].ticks}
      }
      if(key==='plate'&&bag.plate&&state.armor<=50){bag.plate--;state.armor+=50}
    },
    // A grenade leaves the hand. The match owns its flight.
    toss(){
      if(state.eliminated||state.down||state.heal||state.cool||!bag.frag)return false
      bag.frag--;state.cool=30;state.reload=0
      return true
    },
    fire(){
      const g=gun()
      if(!g||state.down)return false
      if(!state.mag){state.action('reload');return false}
      if(state.eliminated||state.cool||state.heal||state.reload)return false
      state.cool=g.cool;state.mag--;state.shots++
      state.kick=Math.min(.14,state.kick+g.kick*(bag.grip?.45:1))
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
        else state.boost=boostTicks
      }
    }
  })
}
